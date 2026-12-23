# Vertical chart component

Use `chart/macro.njk` to render the chart markup and import `renderChart` from
`chart.js` in the browser module. The component supports vertical bar and line
charts; stock distribution bars are intentionally separate.

Call `renderChart(root, options)` with an element containing a single chart, or
with the individual `[data-chart-content]` element when a widget has several
charts. The required options are:

- `title`: accessible name and table caption.
- `labels`: one to four series names, in the same order as the row values.
- `rows`: an array of `[category, ...values]` arrays. Supply one row per data
  point, in display order; repeated category labels remain distinct.

Optional configuration:

- `type`: `'bar'` (default) or `'line'`. The existing boolean `line` option is
  also supported when `type` is omitted.
- `unit`: a label shown beside the legend; the default is blank.
- `height`: SVG height in viewBox units (minimum 100, default 255).
- `showLegend`: whether to show the legend (default `true`).
- `valueFormatter(value, seriesIndex)` and `categoryFormatter(value, rowIndex)`:
  functions for display formatting. The value formatter is also used for axis
  ticks, for which the series index is undefined.
- `emptyMessage`: text displayed when there are no numeric values.

Finite numbers and numeric strings are displayed; null, blank or invalid values
are treated as missing and shown as `Not recorded` in the table. Line segments
are broken at missing values. Negative values are drawn around a zero baseline.
Widget code remains responsible for filtering, aggregation, date grouping and
filling any periods that should be represented by zero.

Each chart includes an accessible data table. The chart can be inspected with
pointer movement or left and right arrow keys; Escape closes the hint. Series
also use distinct patterns or line styles and marker shapes, not colour alone.
The chart redraws as its container changes width. Call `destroyChart(root)`
before removing a chart to disconnect its resize observer and event handlers.
