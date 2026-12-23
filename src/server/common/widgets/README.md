# Report widgets

Each widget lives in its own directory with a Nunjucks template and a browser
module. Templates are rendered as part of the report shell; JavaScript binds
data into their existing elements rather than compiling templates in the
browser. The shared chart component lives in `../components/chart`; the
resource-status template lives alongside the widget directories.

A widget instance exposes:

- `element`: its root element, marked with `data-widget` in the template.
- `resources`: the names of all data resources it needs.
- `init()`: initialise controls and listeners before requests begin.
- `load(resource, data)`: accept a resource as it arrives.
- `update()`: update the view using loaded data and current filters.

The report entry point registers the widget classes and creates an orchestrator.
The orchestrator calls `init()`, collects and deduplicates resource names, and
requests them concurrently. It stores successful responses for the page
lifetime and notifies each dependent widget independently. A failed request can
be retried from any affected widget; filtering uses loaded data and does not
make a new request. Each dependency needs a matching `resourceStatus` block in
the widget template.

For this prototype, the holding-overview resource endpoint accepts a JSON
`resource` name and a CPH in the URL. It returns data from the original demo
fixtures after a random delay of three to eight seconds. All CPHs currently
return the same sample data. The endpoint requires a session but does not yet
enforce report-specific or holding-specific permissions; these are required
before connecting real data. The fixture reader is temporary and uses the
original JavaScript fixture from `public` or its built `.public` copy.
