# Report widgets

Each widget lives in its own directory with a Nunjucks template and a browser
module. Templates are rendered as part of the report shell; JavaScript binds
data into their existing elements rather than compiling templates in the
browser. Each template exports a macro accepting an optional ID and heading;
provide different IDs when including the same widget more than once. The shared
chart component lives in `../components/chart`; the resource-status template
lives alongside the widget directories.

`src/client/stylesheets/report.scss` contains the shared report and widget
styles. A report-specific bundle can `@use` it and the partials for its widgets,
as `holding-overview.scss` does. Shared widget styles do not require an
`.app-report` ancestor. Chart and hidden-state styles are included through the
application stylesheet.

A widget instance exposes:

- `element`: its root element, marked with `data-widget` in the template.
- `resources`: the names or descriptors of all data resources it needs.
- `init()`: initialise controls and listeners before requests begin.
- `load(slot, data, descriptor)`: accept a resource as it arrives. Existing
  string resources are delivered as `load(name, data)`.
- `update()`: update the view using loaded data and current filters.

`widget-registry.js` maps names to classes; `widget-module.js` discovers them and
creates an orchestrator. Unknown widgets and constructor or initialisation
failures display a widget error without preventing other widgets from starting.
Every dependency needs a matching `resourceStatus` block in the widget template.
Failed requests can be retried from the affected widget. Filtering uses loaded
data and does not make another request.

A resource can be a string, or a descriptor such as
`{ name: 'holding', slot: 'first', params: { cph: '123' }, url: '/resources' }`.
`url` defaults to the report resource URL and `slot` defaults to `name`. Slots
must be unique within a widget and match its `resourceStatus` and retry names.
They let one widget depend on the same resource with different parameters. The
orchestrator deduplicates and caches by URL, name and canonical JSON parameters,
independently of slot, for that orchestrator's lifetime. Parameters must be JSON
values; object key order does not affect identity. Each dependant receives its
own slot and descriptor. A retry resolves the identity belonging to the widget
and slot, so a failed parameter set does not retry another.

The built-in transport deliberately supports only unparameterized resources and
preserves the prototype endpoint's request format. A future report can pass a
`requestResource(descriptor, fetchResource)` option to `widgetOrchestrator` or
`WidgetOrchestrator`. It must return a fetch-compatible response containing JSON
`{ resource: descriptor.name, data }`; it is responsible for serializing and
sending parameters according to its endpoint contract. This capability does not
add parameter support to the existing mock endpoint.

For this prototype, the holding-overview resource endpoint accepts a JSON
`resource` name and a CPH in the URL. It returns data from the original demo
fixtures after a random delay of three to eight seconds. All CPHs currently
return the same sample data. The endpoint requires a session but does not yet
enforce report-specific or holding-specific permissions; these are required
before connecting real data. The fixture reader is temporary and uses the
original JavaScript fixture from `public` or its built `.public` copy.
