import { getRegisteredWidgets } from './widget-registry.js'
import { WidgetOrchestrator } from './widget-orchestrator.js'

function widgetOrchestrator(module) {
  if (!module) {
    return
  }
  const registry = getRegisteredWidgets()
  const widgets = [...module.querySelectorAll('[data-widget]')].map(
    (element) => {
      const Widget = registry[element.dataset.widget]
      if (!Widget) throw new Error(`Unknown widget: ${element.dataset.widget}`)
      return new Widget(element)
    }
  )
  new WidgetOrchestrator({
    root: module,
    resourceUrl: module.dataset.resourceUrl,
    widgets
  }).init()
}
export { widgetOrchestrator }
