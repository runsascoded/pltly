# Legend items: narrower symbols, a set symbol–text gap, rows that fill, custom items (from crashes)

From Ryan's phone review of crashes' SVG charts (Pixel 7, 412px CSS; also 360px).

## Context

crashes' year legends have 25–26 entries ('01–'26), 27 from January:
- Last 12 Months / YTD Deaths (`YtdDeathsPlot`): line symbols, bottom legend on phones.
- Fatalities by Month (`FatalitiesByMonthBarsPlot`): bar symbols (squares), bottom legend on phones.

Today a horizontal legend at 412px fits 5 line entries per row, or 6 bar entries: 5 rows. Each entry is ~63px: 5px, the 30px symbol slot, a gap, the text ("'02", ~20px at 12px), the item gap. Bar squares are ~12px, centered in the 30px slot, so their text starts ~13px after the square. Ryan:
- "If we narrow the color swatch LI lines, could we fit 6 or even 7 across?"
- "pltly should allow such/arbitrary customization of LIs (including passing a custom renderer component)."
- "I can even imagine 26 as 2 rows of 7 and 2 of 6, in 'all'-justification (expand to fill line)."
- "distance bw LI swatch and label is too large, pltly should let that config'able too."

## Asks

1. **`legend.itemwidth`**: plotly's symbol-slot width (default 30; plotly's minimum is 30). Honor it, allowing less (say down to 8) as pltly's extension. Lines and fills span the slot; marker and bar squares are centered in it.
2. **A symbol–text gap**, e.g. pltly-only `legend.itemtextgap`. Default: plotly's text position (`itemwidth + 2 * itemGap`). For bar and marker squares, measure the gap from the drawn square, so a square sits as close to its text as a line does.
3. **Rows that fill**, for horizontal legends:
   - Balanced rows: with at most 7 per row, 26 entries make rows of 7, 7, 6, 6, not 7, 7, 7, 5.
   - Each row's entries spread across the legend's width ("all"-justified), at least where entries have room to spare.
   - Option names are your call (e.g. `legend.entrywidthmode: 'fill'`, or `legend.rows: 'balanced'` + `legend.justify: 'fill'`).
   - A bottom legend can use the figure's whole width (plotly's `legend.xref: 'container'`), not only the plot area, which leaves out the y-axis tick margin.
4. **Custom items**: a React prop on the SVG plot (e.g. `renderLegendItem`) receiving each entry's name, trace index, color(s), symbol kind (line / bar / marker / fill), dash, and state (hovered / pinned / dimmed). It returns SVG content of a declared width and height. pltly keeps the hover, pin and drag behavior.

## Target in crashes

- 412px: 7 year entries per row (25 entries: rows of 7, 6, 6, 6); 360px: 6 per row.
- Line symbols ~14px long with a ~4px gap to the text, and squares ~10px with the same gap.
- crashes will set `itemwidth`, the gap and the fill options on its year legends, on phones at least.
