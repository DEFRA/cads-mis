import { renderChart } from '../../components/chart/chart.js'
import { eventsChart, movementChart } from '../movement-data.js'

export class MovementTrendsWidget {
  constructor(element) {
    this.element = element
    this.resources = ['movement-trends', 'livestock']
    this.data = {}
    this.line = true
  }

  init() {
    this.element
      .querySelector('[data-filter]')
      .addEventListener('change', () => this.update())
    this.element.querySelector('[data-mode]').addEventListener('click', () => {
      this.line = !this.line
      this.update()
    })
  }

  load(resource, data) {
    this.data[resource] = data
    this.update()
  }

  update() {
    const filter = this.element.querySelector('[data-filter]')
    const mode = this.element.querySelector('[data-mode]')
    const type = filter.value
    const timeSeries = type === 'year' || type === 'speciesYear'
    mode.hidden = !timeSeries
    mode.textContent = this.line ? 'Show bars' : 'Show lines'
    const data = this.data[type === 'events' ? 'livestock' : 'movement-trends']
    if (!data) {
      this.element.querySelector('[data-chart-content]').hidden = true
      return
    }
    const chart =
      type === 'events' ? eventsChart(data) : movementChart(data, type)
    renderChart(this.element, {
      ...chart,
      title:
        type === 'events'
          ? 'Events by species in the previous 12 months'
          : filter.selectedOptions[0].textContent,
      line: timeSeries && this.line,
      unit: type === 'events' ? 'Events' : 'Movements'
    })
  }
}
