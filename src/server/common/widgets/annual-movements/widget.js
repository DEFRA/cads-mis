import { renderChart } from '../../components/chart/chart.js'
import { movementChart } from '../movement-data.js'

export class AnnualMovementsWidget {
  constructor(element) {
    this.element = element
    this.resources = ['movement-trends']
    this.line = true
  }

  init() {
    this.element.querySelector('[data-mode]').addEventListener('click', () => {
      this.line = !this.line
      this.update()
    })
  }

  load(_resource, data) {
    this.data = data
    this.update()
  }

  update() {
    this.element.querySelector('[data-mode]').textContent = this.line
      ? 'Show bars'
      : 'Show lines'
    if (!this.data) {
      return
    }
    renderChart(this.element, {
      ...movementChart(this.data, 'year'),
      title: 'Annual moves on and off',
      unit: 'Movements',
      line: this.line
    })
  }
}
