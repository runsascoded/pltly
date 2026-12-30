/**
 * `schema.ts` describes its schema twice: TS types (`ScatterTrace`, `Layout`, …), and the spec objects strict mode
 * validates against (`SCATTER_SPEC`, `LAYOUT_SPEC`, …). These tests walk each spec object against its type with the
 * TypeScript compiler, key by key (through spreads and consts), and compare literal value sets (`side: ['bottom']`
 * against `side?: 'bottom'`), so an attribute one side accepts and the other doesn't fails here, by its path.
 */
import { describe, expect, it } from 'vitest'
import ts from 'typescript'
import { resolve } from 'path'
import { UnsupportedFeatureError, validate, type Layout, type Trace } from './schema'

/** A spec object, its name in rows, and the type it validates. */
type Root = [path: string, spec: string, type: string]

const ROOTS: Root[] = [
  ['scatter', 'SCATTER_SPEC', 'ScatterTrace'],
  ['scattergl', 'SCATTERGL_SPEC', 'ScatterGlTrace'],
  ['bar', 'BAR_SPEC', 'BarTrace'],
  ['histogram', 'HISTOGRAM_SPEC', 'HistogramTrace'],
  ['heatmap', 'HEATMAP_SPEC', 'HeatmapTrace'],
  ['layout', 'LAYOUT_SPEC', 'Layout'],
  ['shape', 'SHAPE_SPEC', 'ShapeLayout'],
  ['image', 'IMAGE_SPEC', 'ImageLayout'],
  ['annotation', 'ANNOTATION_SPEC', 'AnnotationLayout'],
  ['line segment', 'LINE_SEGMENT_SPEC', 'LineSegment'],
]

type Literal = string | number | boolean

/** Where the spec objects in `file` and their types differ, one row per attribute (or value), sorted. `files`: sources
 *  to read instead of the disk's. */
function schemaDrift(file: string, roots: Root[], files: Record<string, string> = {}): string[] {
  const options: ts.CompilerOptions = { strict: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, skipLibCheck: true, noEmit: true }
  const host = ts.createCompilerHost(options)
  const { getSourceFile, fileExists, readFile } = host
  host.getSourceFile = (f, lang, ...rest) => f in files ? ts.createSourceFile(f, files[f], lang) : getSourceFile.call(host, f, lang, ...rest)
  host.fileExists = f => f in files || fileExists.call(host, f)
  host.readFile = f => files[f] ?? readFile.call(host, f)
  const program = ts.createProgram([file], options, host)
  const checker = program.getTypeChecker()
  const src = program.getSourceFile(file)
  if (!src) throw new Error(`no ${file}`)
  const at = src.statements[0]

  const unwrap = (e: ts.Expression): ts.Expression => {
    while (ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isParenthesizedExpression(e)) e = e.expression
    return e
  }
  /** An identifier's const initializer (imported or not), else the expression. */
  const deref = (e: ts.Expression): ts.Expression => {
    e = unwrap(e)
    if (!ts.isIdentifier(e)) return e
    let sym = checker.getSymbolAtLocation(e)
    if (sym && sym.flags & ts.SymbolFlags.Alias) sym = checker.getAliasedSymbol(sym)
    const decl = sym?.valueDeclaration
    return decl && ts.isVariableDeclaration(decl) && decl.initializer ? deref(decl.initializer) : e
  }
  const isIgnored = (e: ts.Expression) => { e = unwrap(e); return ts.isIdentifier(e) && e.text === 'IGNORED' }
  const keyOf = (name: ts.PropertyName) => ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : name.getText(src)
  /** A spec object's keys → their checks, through spreads; null for a leaf check. */
  function entries(e: ts.Expression): Map<string, ts.Expression> | null {
    e = deref(e)
    if (!ts.isObjectLiteralExpression(e)) return null
    const out = new Map<string, ts.Expression>()
    for (const p of e.properties) {
      if (ts.isSpreadAssignment(p)) for (const [k, v] of entries(p.expression) ?? []) out.set(k, v)
      else if (ts.isPropertyAssignment(p)) out.set(keyOf(p.name), p.initializer)
      else if (ts.isShorthandPropertyAssignment(p)) out.set(p.name.text, p.name)
      else throw new Error(`spec member ${p.getText(src)}`)
    }
    return out
  }
  /** A leaf check's values, if it's a list of literals. */
  function literals(e: ts.Expression): Literal[] | null {
    e = deref(e)
    if (!ts.isArrayLiteralExpression(e)) return null
    const out: Literal[] = []
    for (const el of e.elements) {
      if (ts.isStringLiteral(el) || ts.isNoSubstitutionTemplateLiteral(el)) out.push(el.text)
      else if (ts.isNumericLiteral(el)) out.push(+el.text)
      else if (ts.isPrefixUnaryExpression(el) && el.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(el.operand)) out.push(-el.operand.text)
      else if (el.kind === ts.SyntaxKind.TrueKeyword) out.push(true)
      else if (el.kind === ts.SyntaxKind.FalseKeyword) out.push(false)
      else return null
    }
    return out
  }
  const parts = (type: ts.Type) => {
    type = checker.getNonNullableType(type)
    return type.isUnion() ? type.types : [type]
  }
  /** The object member of a type (not an array, function or `Date`), if exactly one. */
  function objectPart(type: ts.Type): ts.Type | null {
    const objs = parts(type).filter(t =>
      t.flags & ts.TypeFlags.Object && !checker.isArrayType(t) && !checker.isTupleType(t) && !t.getCallSignatures().length && t.symbol?.name !== 'Date')
    return objs.length === 1 && checker.getPropertiesOfType(objs[0]).length ? objs[0] : null
  }

  const rows: string[] = []
  const show = (v: Literal) => JSON.stringify(v)
  function compareValues(path: string, values: Literal[], type: ts.Type) {
    const typed: Literal[] = []
    const open: ts.Type[] = []
    for (const t of parts(type)) {
      if (t.isStringLiteral() || t.isNumberLiteral()) typed.push(t.value)
      else if (t.flags & ts.TypeFlags.BooleanLiteral) typed.push(checker.typeToString(t) === 'true')
      else open.push(t)
    }
    const covers = (v: Literal) => typed.includes(v) || open.some(t =>
      t.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)
      || (t.flags & ts.TypeFlags.String && typeof v === 'string')
      || (t.flags & ts.TypeFlags.Number && typeof v === 'number'))
    for (const v of values) if (!covers(v)) rows.push(`runtime only: ${path} = ${show(v)}`)
    for (const v of typed) if (!values.includes(v)) rows.push(`types only: ${path} = ${show(v)}`)
    for (const t of open) rows.push(`types only: ${path}: ${checker.typeToString(t)}`)
  }
  function compare(path: string, check: ts.Expression, type: ts.Type) {
    const spec = entries(check)
    if (!spec) {
      const values = literals(check)
      if (values) compareValues(path, values, type)
      return
    }
    const obj = objectPart(type)
    if (!obj) return void rows.push(`runtime only: ${path} (an object; types: ${checker.typeToString(type)})`)
    const props = new Map(checker.getPropertiesOfType(obj).map(s => [s.name, s]))
    for (const [k, v] of spec) {
      const prop = props.get(k)
      if (prop) compare(`${path}.${k}`, v, checker.getTypeOfSymbolAtLocation(prop, at))
      else rows.push(`runtime only: ${path}.${k}${isIgnored(v) ? ' (IGNORED)' : ''}`)
    }
    // (a key typed `undefined` takes no value, as one the spec leaves out)
    const takesNone = (p: ts.Symbol) => checker.getTypeOfSymbolAtLocation(p, at).flags & ts.TypeFlags.Undefined
    for (const [k, p] of props) if (!spec.has(k) && !takesNone(p)) rows.push(`types only: ${path}.${k}`)
  }

  const consts = new Map<string, ts.Expression>()
  const types = new Map<string, ts.Node>()
  ts.forEachChild(src, node => {
    if (ts.isVariableStatement(node)) {
      for (const d of node.declarationList.declarations) if (ts.isIdentifier(d.name) && d.initializer) consts.set(d.name.text, d.initializer)
    }
    if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) types.set(node.name.text, node.name)
  })
  for (const [path, specName, typeName] of roots) {
    const spec = consts.get(specName)
    const type = types.get(typeName)
    if (!spec || !type) throw new Error(`no ${spec ? typeName : specName} in ${file}`)
    compare(path, spec, checker.getTypeAtLocation(type))
  }
  return rows.sort()
}

describe('schema parity', () => {
  it('finds each difference, by path', () => {
    const file = resolve('virtual/schema.ts')
    const source = `
      const IGNORED = 'ignored' as const
      const isNumber = (v: unknown) => typeof v === 'number'
      export interface A {
        n?: number
        sub?: { side?: 'x' | 'y', on?: boolean }
        title?: string | { text?: string }
        wide?: number
        typed?: string
        none?: undefined
      }
      const COMMON = { n: isNumber, title: { text: isNumber, font: isNumber } }
      export const A_SPEC = { ...COMMON, sub: { side: ['x', 'z'], on: [true] }, wide: [0], dead: IGNORED, extra: isNumber }
    `
    expect(schemaDrift(file, [['a', 'A_SPEC', 'A']], { [file]: source })).toEqual([
      'runtime only: a.dead (IGNORED)',
      'runtime only: a.extra',
      'runtime only: a.sub.side = "z"',
      'runtime only: a.title.font',
      'types only: a.sub.on = false',
      'types only: a.sub.side = "y"',
      'types only: a.typed',
      'types only: a.wide: number',
    ])
  })

  it("`schema.ts`'s spec objects and types accept the same attributes and values", () => {
    expect(schemaDrift(resolve('src/svg/schema.ts'), ROOTS)).toEqual([])
  })
})

describe('schema', () => {
  /** The attribute strict mode rejects, or null. */
  const rejected = (layout: Layout) => {
    try { validate([], layout); return null } catch (e) { return e instanceof UnsupportedFeatureError ? e.attribute : e }
  }

  it("each axis takes its own `side`, `anchor` and `overlaying`, in its type and at runtime", () => {
    expect([
      // @ts-expect-error x axes have no `overlaying`
      rejected({ xaxis: { overlaying: false } }),
      // @ts-expect-error x axes are at the bottom
      rejected({ xaxis: { side: 'left' } }),
      // @ts-expect-error x axes are anchored to y
      rejected({ xaxis: { anchor: 'x' } }),
      // @ts-expect-error only `yaxis2` overlays
      rejected({ yaxis: { overlaying: 'y' } }),
      // @ts-expect-error y axes are left or right
      rejected({ yaxis2: { side: 'bottom' } }),
      rejected({ xaxis: { side: 'bottom', anchor: 'y' }, yaxis: { side: 'right', anchor: 'x', overlaying: false }, yaxis2: { side: 'right', overlaying: 'y' } }),
    ]).toEqual(['layout.xaxis.overlaying', 'layout.xaxis.side', 'layout.xaxis.anchor', 'layout.yaxis.overlaying', 'layout.yaxis2.side', null])
  })

  it("`legend.itemclick`: `'toggleothers'` (pltly's solo), `'toggle'` or `false`; `swatch` / `label`'s actions; `itemdoubleclick`: only `false`", () => {
    expect([
      rejected({ legend: { itemclick: 'toggleothers' } }),
      rejected({ legend: { itemclick: false } }),
      rejected({ legend: { itemclick: 'toggle' } }),
      // @ts-expect-error plotly's other value: pltly has no double-click isolate
      rejected({ legend: { itemclick: 'toggleothers+toggle' } }),
      rejected({ legend: { swatch: { click: 'toggle', hover: false }, label: { click: 'pin', hover: 'group' }, showall: true } }),
      // @ts-expect-error a target pins, toggles, or does nothing
      rejected({ legend: { swatch: { click: 'solo' } } }),
      // @ts-expect-error hover highlights a trace or its group
      rejected({ legend: { label: { hover: 'axis' } } }),
      rejected({ legend: { itemdoubleclick: false } }),
      // @ts-expect-error a double-click un-solos, or (`false`) does nothing
      rejected({ legend: { itemdoubleclick: 'toggleothers' } }),
    ]).toEqual([null, null, null, 'layout.legend.itemclick', null, 'layout.legend.swatch.click', 'layout.legend.label.hover', null, 'layout.legend.itemdoubleclick'])
  })

  it("a heatmap's `hovercross`: which of a cell's row and column, or how (`HoverCrossStyle`: each style a strength)", () => {
    const heat = (hovercross: unknown) => {
      try { validate([{ type: 'heatmap', z: [[1]], hovercross } as Trace], {}); return null } catch (e) { return e instanceof UnsupportedFeatureError ? e.attribute : e }
    }
    expect([
      heat('row+column'),
      heat({ show: 'column', fade: false, brighten: true, widen: 5, outline: 1 }),
      heat({ fade: 0.3, brighten: 0.1, widen: false, outline: true }),
      heat('diagonal'),
      heat({ fade: 2 }),
      heat({ fade: true }),
      heat({ widen: -1 }),
      heat({ glow: true }),
      heat(['row']),
    ]).toEqual([null, null, null, 'heatmap.hovercross', 'heatmap.hovercross', 'heatmap.hovercross', 'heatmap.hovercross', 'heatmap.hovercross', 'heatmap.hovercross'])
  })

  it("every trace type has a `marker` and a `text`, so apps' `Partial<Trace>` code reading them typechecks", () => {
    // (crashes' `trace.marker?.color` on `traces.filter(t => t.type === 'bar')`; `pnpm typecheck` is the check)
    const traces: Partial<Trace>[] = [{ type: 'bar', marker: { color: '#f00' }, text: ['a'] }, { type: 'heatmap', z: [[1]] }]
    expect(traces.map(t => [t.marker?.color, t.text])).toEqual([['#f00', ['a']], [undefined, undefined]])
  })

  it('no-ops pass, so plotly figures still validate', () => {
    expect(rejected({
      autosize: true, datarevision: 2, revision: 3,
      legend: { uirevision: 'a', groupclick: 'toggleitem', visible: false },
      shapes: [{ name: 'band', editable: false, x0: 0, x1: 1, y0: 0, y1: 1 }],
      images: [{ name: 'logo' }],
      annotations: [{ name: 'note', text: 'a', showarrow: false }],
    })).toBe(null)
  })
})
