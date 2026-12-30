import { HoldingKeeperWidget } from './holding-keeper/widget.js'
import { MovementTrendsWidget } from './movement-trends/widget.js'
import { AnnualMovementsWidget } from './annual-movements/widget.js'

function getRegisteredWidgets() {
  // Keys match the data-widget attributes in report templates.
  return {
    'holding-keeper': HoldingKeeperWidget,
    'movement-trends': MovementTrendsWidget,
    'annual-movements': AnnualMovementsWidget
  }
}

export { getRegisteredWidgets }
