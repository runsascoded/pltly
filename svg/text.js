/**
 * Text content: line breaks, bold runs, and `%{…}` templates.
 *
 * Provenance (tripwire rule; paths in the `runsascoded/plotly.js` fork's `src/`):
 * - `lib/svg_text_utils.ts#buildSVGText` (`<br>`, `<b>`; a `<b>` spanning a `<br>` continues on the
 *   next line) and `#plainText` (truncation).
 * - `lib/index.ts#templateFormatString`: `%{key}` lookup (nested `a.b[0]`), `%{key:d3format}`,
 *   `%{key|d3timeformat}`, the `*Label` fallback for unformatted keys, `xother`/`yother`, the fork's
 *   `hovertemplatefallback` / `texttemplatefallback` default `'-'`.
 */
import { dateInputToMs, formatDateWith, templateNumberFormat } from './ticks.js';
const { max } = Math;
/** plotly: constants/alignment.ts */
export const LINE_SPACING = 1.3;
const BREAK_OR_BOLD = /(<br\s*\/?>|<\/?b>)/i;
/**
 * Split pseudo-HTML into lines. Bold runs stay marked up, balanced within each line
 * (`'a<b>b<br>c</b>'` → `['a<b>b</b>', '<b>c</b>']`); see `lineRuns`.
 */
export function splitLines(text) {
    const lines = [''];
    let bold = false;
    for (const part of text.split(BREAK_OR_BOLD)) {
        const tag = part.toLowerCase();
        if (tag === '<b>')
            bold = true;
        else if (tag === '</b>')
            bold = false;
        else if (/^<br\s*\/?>$/.test(tag))
            lines.push('');
        else if (part)
            lines[lines.length - 1] += bold ? `<b>${part}</b>` : part;
    }
    return lines;
}
/** The bold / regular runs of one line from `splitLines`. */
export function lineRuns(line) {
    return line.split(/<b>([\s\S]*?)<\/b>/).map((text, i) => ({ text, bold: i % 2 === 1 })).filter(r => r.text);
}
/** Measure one line from `splitLines`, bold runs included. */
export function measureLine(line, font, measure) {
    if (!line.includes('<b>'))
        return measure(line, font);
    return lineRuns(line)
        .map(r => measure(r.text, r.bold ? { ...font, weight: 'bold' } : font))
        .reduce((a, b) => ({ ...a, width: a.width + b.width }));
}
/** SVG bounding box of `text` (lines at `LINE_SPACING` em), from the injected measurement. */
export function textBox(text, font, measure) {
    const lines = splitLines(text);
    const ms = lines.map(line => measureLine(line, font, measure));
    const ascent = ms[0].ascent ?? 0.8 * font.size;
    const descent = ms[0].descent ?? 0.2 * font.size;
    return {
        width: max(...ms.map(m => m.width)),
        height: (lines.length - 1) * LINE_SPACING * font.size + ascent + descent,
        ascent,
        lines,
    };
}
const TAG = /(<[^<>]*>)/;
const ONE_TAG = /<(\/?)([^ >]*)(\s+(.*))?>/i;
/** plotly: lib/svg_text_utils.ts#plainText — truncate to `len` visible chars (tags don't count). */
export function plainText(str, len) {
    const limit = len !== undefined && len !== -1 ? len : Infinity;
    const allowed = ['br', 'sub', 'sup', 'b', 'i', 'em', 's', 'u'];
    const ellipsis = '...';
    const parts = str.split(TAG);
    const out = [];
    let prevTag = '';
    let l = 0;
    for (const p of parts) {
        const m = p.match(ONE_TAG);
        const tagType = m && m[2].toLowerCase();
        if (tagType) {
            if (allowed.includes(tagType)) {
                out.push(p);
                prevTag = tagType;
            }
        }
        else {
            const pLen = p.length;
            if (l + pLen < limit) {
                out.push(p);
                l += pLen;
            }
            else if (l < limit) {
                const pLen2 = limit - l;
                if (prevTag && (prevTag !== 'br' || pLen2 <= ellipsis.length || pLen <= ellipsis.length))
                    out.pop();
                out.push(limit > ellipsis.length ? p.slice(0, max(0, pLen2 - ellipsis.length)) + ellipsis : p.slice(0, pLen2));
                break;
            }
            prevTag = '';
        }
    }
    return out.join('');
}
// plotly: lib/index.ts
const TEMPLATE_STRING_REGEX = /%{([^\s%{}:]*)([:|\|][^}]*)?}/g;
const SIMPLE_PROPERTY_REGEX = /^\w*$/;
/** The fork's `hovertemplatefallback` / `texttemplatefallback` default (stock 2.x has none). */
const TEMPLATE_FALLBACK = '-';
/** plotly `nestedProperty(obj, 'a.b[0].c').get()` */
function nestedGet(obj, path) {
    let cur = obj;
    for (const part of path.split('.')) {
        const m = /^([^[\]]*)((?:\[\d+\])*)$/.exec(part);
        if (!m)
            return undefined;
        if (m[1]) {
            if (cur === null || typeof cur !== 'object')
                return undefined;
            cur = cur[m[1]];
        }
        for (const idx of m[2].matchAll(/\[(\d+)\]/g)) {
            if (!Array.isArray(cur))
                return undefined;
            cur = cur[Number(idx[1])];
        }
    }
    return cur;
}
/** plotly: lib/index.ts#templateFormatString, as `hovertemplateString` / `texttemplateString` call it. */
export function templateString(template, data, labels) {
    return template.replace(TEMPLATE_STRING_REGEX, (match, key, format) => {
        const isOther = ['xother', 'yother'].includes(key);
        const isSpaceOther = ['_xother', '_yother'].includes(key);
        const isSpaceOtherSpace = ['_xother_', '_yother_'].includes(key);
        const isOtherSpace = ['xother_', 'yother_'].includes(key);
        const hasOther = isOther || isSpaceOther || isOtherSpace || isSpaceOtherSpace;
        if (isSpaceOther || isSpaceOtherSpace)
            key = key.substring(1);
        if (isOtherSpace || isSpaceOtherSpace)
            key = key.substring(0, key.length - 1);
        let value;
        if (hasOther) {
            if (labels[key] === undefined)
                return '';
            value = labels[key];
        }
        else if (Object.prototype.hasOwnProperty.call(data, key)) {
            value = data[key];
        }
        else if (!SIMPLE_PROPERTY_REGEX.test(key)) {
            value = nestedGet(data, key);
        }
        if (value === undefined)
            return TEMPLATE_FALLBACK;
        if (format) {
            if (format[0] === ':' && value !== '')
                value = templateNumberFormat(format.slice(1))(value);
            if (format[0] === '|')
                value = formatDateWith(dateInputToMs(value), format.slice(1));
        }
        else if (Object.prototype.hasOwnProperty.call(labels, key + 'Label')) {
            value = labels[key + 'Label'];
        }
        if (hasOther) {
            value = '(' + value + ')';
            if (isSpaceOther || isSpaceOtherSpace)
                value = ' ' + value;
            if (isOtherSpace || isSpaceOtherSpace)
                value = value + ' ';
        }
        return String(value);
    });
}
const TEXT_OFFSET_SIGN = { start: 1, end: -1, middle: 0, bottom: 1, top: -1 };
/**
 * Where a scatter label sits around its point (plotly: drawing#textPointPosition): the offset of its first line's
 * baseline, and its anchor. `markerRadius`: the drawn marker's (0 without markers), which labels stay clear of.
 */
export function pointTextOffset(position, fontSize, markerRadius, nLines) {
    const v = position.includes('top') ? 'top' : position.includes('bottom') ? 'bottom' : 'middle';
    const anchor = position.includes('left') ? 'end' : position.includes('right') ? 'start' : 'middle';
    const r = markerRadius ? markerRadius / 0.8 + 1 : 0;
    const numLines = (nLines - 1) * LINE_SPACING + 1;
    const sv = TEXT_OFFSET_SIGN[v];
    return {
        dx: TEXT_OFFSET_SIGN[anchor] * r,
        dy: fontSize * 0.75 + sv * r + ((sv - 1) * numLines * fontSize) / 2,
        anchor,
    };
}
