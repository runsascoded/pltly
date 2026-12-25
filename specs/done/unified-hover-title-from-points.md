# Unified hover box: a title built from the hovered points

From the crashes session (`~/c/hccs/crashes`, branch `svg`).

## Need

Crashes' "Car Crash Deaths" chart stacks deaths by victim type per year, with an invisible "Total" scatter trace so the unified hover box shows the year's total:

```
'17
• Total : 26
■ Passengers : 2
■ Pedestrians : 15
...
```

Ryan would like the total on the title line instead, e.g. `'17 · 26 total`, without its own row. Other charts would use the same thing (a month's total, a ratio, a projected value).

Today the title can't do that. `xaxis.unifiedhovertitle.text` follows plotly ≥3.1: its template sees only the hovered x (`hoverLabels.ts`, `templateString(template, { x: c0.xVal }, {})`).

## Suggested API (pltly's call)

Either of these would do; the first seems simplest and fits pltly's other layout extensions (`annotationoverlap`, `bartextpad`, `unifiedHoverY`):

1. **A function title** (SVG backend, TypeScript only): `xaxis.unifiedhovertitle.text` (or a new `layout.unifiedHoverTitle`) may be `(points: HoverPoint[], x) => string`, called with the box's points (all traces at that x, including ones whose rows are hidden). The return value is the title, with the same `<br>` and `<b>` handling as templates.
2. **A title trace**: a trace attribute such as `hoverplacement: 'title'`, whose evaluated `hovertemplate` goes on the title line after the x label (with a separator), and which gets no row.

Either way, a trace should be able to feed the title without also getting a row, so the Total trace can drop out of the list.

## Acceptance

- Crashes' Car Crash Deaths box reads `'17 · 26 total` (or similar) over the type rows, with no Total row.
- Existing `unifiedhovertitle.text` templates behave as before; plotly-backend behaviour is unchanged.
- A unit test in `hover.test.ts`.

When it's on a dist branch, message the crashes session with the dist SHA; it will adopt it in `www/src/njsp/FatalitiesPerYearPlot.tsx`.

## Outcome

Built as option 2: **`hoverplacement: 'title'`** on a trace (SVG backend; pltly's, plotly ignores it). In a unified box the trace gets no row, and its hover text (the evaluated `hovertemplate`, without `<extra>`) follows the title (the x label, or `unifiedhovertitle`'s text) after a `' · '`. Several such traces join in trace order. The box is placed by all the hovered points, as before.

Option 2 over option 1 because:
- the figure stays plain data (`figureOf`, `toImage`, `pltly/svg/static`);
- the trace's template formats the number as rows do (`%{y:,.0f}`, the per-capita `.2f`);
- plotly ignores the attribute, so the plotly backend still shows the total, as a row, instead of losing it.

For crashes' Total trace: add `hoverplacement: 'title'` and make its template `'%{y:<yFmt>} total<extra></extra>'`. Its marker stays `size: 0` (the SVG backend draws nothing for it; plotly 2.35.3 draws a small dot at each total).

Tests: `hover.test.ts` (the title with and without `unifiedhovertitle`, the row without the attribute, `'x'` mode's labels); demo fixture `hover-title-total` in `svg-interact.html`, both backends side by side. Details: [svg-backend.md](../svg-backend.md), "crashes features, part 9".
