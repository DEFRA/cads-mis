import { WidgetOrchestrator } from '../../server/common/widgets/orchestrator.js'
import { HoldingKeeperWidget } from '../../server/common/widgets/holding-keeper/widget.js'
import { MovementTrendsWidget } from '../../server/common/widgets/movement-trends/widget.js'
import { AnnualMovementsWidget } from '../../server/common/widgets/annual-movements/widget.js'

const root = document.querySelector('[data-widget-report]')
if (root) {
  const registry = {
    'holding-keeper': HoldingKeeperWidget,
    'movement-trends': MovementTrendsWidget,
    'annual-movements': AnnualMovementsWidget
  }
  const widgets = [...root.querySelectorAll('[data-widget]')].map((element) => {
    const Widget = registry[element.dataset.widget]
    if (!Widget) throw new Error(`Unknown widget: ${element.dataset.widget}`)
    return new Widget(element)
  })
  new WidgetOrchestrator({
    root,
    resourceUrl: root.dataset.resourceUrl,
    widgets
  }).init()
}
document
  .getElementById('print')
  ?.addEventListener('click', () => window.print())
