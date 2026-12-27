/** The gallery: each chart in `pie.tsx`, `axes.tsx` drawn in Node, with text measured from the Inter fixtures, and
 *  compared with its file in `svg/`. `pnpm vitest run src/gallery -u` rewrites the files and `README.md`, which
 *  shows them all, for review in the diff. */
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { fontMeasureText } from '../svg/fontMeasure'
import { AXES_GALLERY } from './axes'
import { PIE_GALLERY, type GalleryEnv, type GalleryItem } from './pie'

const inter = (weight: number) => ({
  family: 'Inter', weight, data: new Uint8Array(readFileSync(new URL(`../svg/fixtures/Inter-${weight}.ttf`, import.meta.url))),
})
const env: GalleryEnv = { font: { family: 'Inter', size: 12 }, measureText: fontMeasureText([inter(400), inter(600)]) }

/** An element per line, so diffs show what changed. */
const pretty = (svg: string) => `${svg.replace(/></g, '>\n<')}\n`

const SECTIONS: [string, GalleryItem[]][] = [['Pies', PIE_GALLERY], ['Axes, lines and bars', AXES_GALLERY]]

for (const [section, items] of SECTIONS) {
  describe(section, () => {
    for (const item of items) {
      test(item.name, async () => {
        await expect(pretty(renderToStaticMarkup(item.render(env)))).toMatchFileSnapshot(`./svg/${item.name}.svg`)
      })
    }
  })
}

test('README', async () => {
  const body = SECTIONS.flatMap(([section, items]) => [
    `## ${section}`,
    '',
    ...items.flatMap(({ name, title, desc }) => [`### ${title}`, '', desc, '', `![${title}][${name}]`, '']),
  ])
  const links = SECTIONS.flatMap(([, items]) => items.map(({ name }) => `[${name}]: svg/${name}.svg`))
  await expect([
    '# Gallery',
    '',
    'Charts as pltly draws them, in Node, with text measured from the Inter fixtures (a browser without Inter draws these in another font, so text may sit a little off). Configs are in `*.tsx` here; `gallery.test.tsx` compares each with its file in `svg/`, and `pnpm vitest run src/gallery -u` rewrites them (and this page) for review in the diff. The demo\'s `pie.html` shows the same charts live.',
    '',
    ...body,
    ...links,
    '',
  ].join('\n')).toMatchFileSnapshot('./README.md')
})
