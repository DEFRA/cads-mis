import { getRegisteredWidgets } from './widget-registry.js'
import { WidgetOrchestrator } from './widget-orchestrator.js'
import { showWidgetError } from './widget-error.js'

function widgetOrchestrator(module, { requestResource, fetchResource } = {}) {
  if (!module) {
    return
  }
  const registry = getRegisteredWidgets()
  const widgets = [...module.querySelectorAll('[data-widget]')].flatMap(
    (element) => {
      try {
        const Widget = registry[element.dataset.widget]
        if (
          !Object.hasOwn(registry, element.dataset.widget) ||
          typeof Widget !== 'function'
        ) {
          throw new Error(`Unknown widget: ${element.dataset.widget}`)
        }
        return [new Widget(element)]
      } catch (error) {
        showWidgetError(element, error)
        return []
      }
    }
  )
  new WidgetOrchestrator({
    root: module,
    resourceUrl: module.dataset.resourceUrl,
    widgets,
    requestResource,
    fetchResource
  }).init()
}
export { widgetOrchestrator }
