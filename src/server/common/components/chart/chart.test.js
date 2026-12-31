import { JSDOM } from 'jsdom'
import nunjucks from 'nunjucks'
import { renderChart, destroyChart } from './chart.js'

const env = new nunjucks.Environment(
  new nunjucks.FileSystemLoader('src/server/common/components')
)
const markup = env.renderString(
  '{% from "chart/macro.njk" import chart %}{{ chart() }}'
)

function createChart() {
  const dom = new JSDOM(`<article>${markup}</article>`)
  return { dom, root: dom.window.document.querySelector('article') }
}

describe('shared chart component', () => {
  test('renders configurable compact, single-series charts with units and no legend', () => {
    const { dom, root } = createChart()
    renderChart(root, {
      title: 'Calves by year',
      labels: ['Calves'],
      rows: [
        ['2023', 1],
        ['2024', 2]
      ],
      type: 'bar',
      unit: 'Calves',
      height: 170,
      showLegend: false
    })
    const svg = root.querySelector('svg')
    expect(svg.getAttribute('viewBox')).toBe('0 0 640 170')
    expect(root.querySelector('[data-legend]').hidden).toBe(true)
    expect(root.querySelector('[data-unit]').textContent).toBe('Calves')
    expect(root.querySelectorAll('svg > rect')).toHaveLength(2)
    expect(root.querySelector('tbody').textContent).toContain('2023')
    expect(root.querySelector('tbody').textContent).toContain('2')
    destroyChart(root)
    dom.window.close()
  })

  test('supports decimal and negative values, missing data and non-colour series distinctions', () => {
    const { dom, root } = createChart()
    renderChart(root, {
      title: 'Intervals',
      labels: ['A', 'B', 'C', 'D'],
      type: 'line',
      rows: [
        ['2024-01', -0.5, 1.25, null, 2],
        ['2024-02', 0.5, '', 'bad', 3]
      ],
      valueFormatter: (value) => `${value} days`
    })
    expect(root.querySelector('tbody').textContent).toContain('-0.5 days')
    expect(root.querySelector('tbody').textContent).toContain('Not recorded')
    expect(root.querySelectorAll('svg circle')).toHaveLength(2)
    expect(root.querySelectorAll('svg polygon').length).toBeGreaterThan(0)
    const ticks = [...root.querySelectorAll('svg > text')].map(
      (node) => node.textContent
    )
    expect(ticks).toContain('-1 days')
    expect(ticks).toContain('0 days')
    expect(
      root.querySelector('[data-pattern="1"]').hasAttribute('data-line')
    ).toBe(true)
    expect(root.querySelector('svg').outerHTML).not.toContain('NaN')
    destroyChart(root)
    dom.window.close()
  })

  test('renders empty and all-missing datasets without fabricating zero values', () => {
    const { dom, root } = createChart()
    renderChart(root, { title: 'Births', labels: ['Births'], rows: [] })
    expect(root.querySelector('[data-empty]').hidden).toBe(false)
    expect(root.querySelector('svg').hasAttribute('hidden')).toBe(true)
    renderChart(root, {
      title: 'Births',
      labels: ['Births'],
      rows: [['2024', null]]
    })
    expect(root.querySelector('tbody').textContent).toContain('Not recorded')
    expect(root.querySelector('svg').hasAttribute('hidden')).toBe(true)
    renderChart(root, {
      title: 'Births',
      labels: ['Births'],
      rows: [['2024', 0]]
    })
    expect(root.querySelector('[data-empty]').hidden).toBe(true)
    const ticks = [...root.querySelectorAll('svg > text')].map(
      (node) => node.textContent
    )
    expect(ticks.filter((text) => text === '0')).toHaveLength(1)
    destroyChart(root)
    dom.window.close()
  })

  test('supports repeated category labels and independently addressable charts', () => {
    const dom = new JSDOM(`<article>${markup}${markup}</article>`)
    const roots = dom.window.document.querySelectorAll('[data-chart-content]')
    const options = {
      title: 'Calving interval',
      labels: ['Days'],
      line: true,
      rows: [
        ['2024', 320],
        ['2024', 370]
      ]
    }
    renderChart(roots[0], options)
    renderChart(roots[1], { ...options, title: 'Second chart' })
    expect(roots[0].querySelectorAll('tbody tr')).toHaveLength(2)
    const circles = roots[0].querySelectorAll('svg circle')
    expect(circles[0].getAttribute('cx')).not.toBe(
      circles[1].getAttribute('cx')
    )
    expect(roots[1].querySelector('caption').textContent).toBe('Second chart')
    roots.forEach(destroyChart)
    dom.window.close()
  })

  test('draws negative bars from zero and breaks lines at missing values', () => {
    const { dom, root } = createChart()
    renderChart(root, {
      title: 'Changes',
      labels: ['Change'],
      rows: [['One', -3]]
    })
    const bar = root.querySelector('svg > rect')
    expect(Number(bar.getAttribute('height'))).toBeGreaterThan(0)
    expect(root.querySelector('svg').outerHTML).not.toContain('NaN')
    renderChart(root, {
      title: 'Intervals',
      labels: ['Days'],
      type: 'line',
      rows: [
        ['One', 1],
        ['Two', null],
        ['Three', 3]
      ]
    })
    expect(root.querySelectorAll('svg polyline')).toHaveLength(2)
    expect(root.querySelectorAll('svg circle')).toHaveLength(2)
    destroyChart(root)
    dom.window.close()
  })

  test('assigns unique pattern IDs to each chart and redraws on resize', () => {
    const dom = new JSDOM(`<article>${markup}${markup}</article>`)
    const roots = dom.window.document.querySelectorAll('[data-chart-content]')
    const callbacks = []
    dom.window.ResizeObserver = class {
      constructor(callback) {
        callbacks.push(callback)
      }

      observe() {}
      disconnect() {}
    }
    const plot = roots[0].querySelector('[data-plot]')
    Object.defineProperty(plot, 'clientWidth', {
      configurable: true,
      value: 320
    })
    const options = {
      title: 'Moves',
      labels: ['On', 'Off'],
      rows: [['2024', 1, 2]]
    }
    roots.forEach((root) => renderChart(root, options))
    const patterns = [...dom.window.document.querySelectorAll('svg pattern')]
    expect(patterns[0].id).not.toBe(patterns[1].id)
    expect(roots[0].querySelector('svg').getAttribute('viewBox')).toBe(
      '0 0 320 255'
    )
    Object.defineProperty(plot, 'clientWidth', {
      configurable: true,
      value: 480
    })
    callbacks[0]()
    expect(roots[0].querySelector('svg').getAttribute('viewBox')).toBe(
      '0 0 480 255'
    )
    roots.forEach(destroyChart)
    dom.window.close()
  })

  test('supports keyboard inspection and safely displays untrusted labels', () => {
    const { dom, root } = createChart()
    renderChart(root, {
      title: 'Movements',
      labels: ['Moves'],
      rows: [
        ['<b>2023</b>', 1],
        ['2024', 2]
      ]
    })
    const svg = root.querySelector('svg')
    svg.dispatchEvent(new dom.window.Event('focus'))
    svg.dispatchEvent(
      new dom.window.KeyboardEvent('keydown', { key: 'ArrowRight' })
    )
    expect(root.querySelector('[data-chart-notice]').textContent).toContain(
      '2024: Moves 2'
    )
    expect(root.querySelector('[data-chart-hint]').hidden).toBe(false)
    svg.dispatchEvent(
      new dom.window.KeyboardEvent('keydown', { key: 'Escape' })
    )
    expect(root.querySelector('[data-chart-hint]').hidden).toBe(true)
    expect(root.querySelector('tbody b')).toBeNull()
    expect(root.querySelector('tbody').textContent).toContain('<b>2023</b>')
    destroyChart(root)
    dom.window.close()
  })

  test('disconnects old resize observers on update and disposal', () => {
    const { dom, root } = createChart()
    const disconnect = vi.fn()
    dom.window.ResizeObserver = class {
      observe() {}
      disconnect() {
        disconnect()
      }
    }
    const options = { title: 'Moves', labels: ['Moves'], rows: [['2024', 1]] }
    renderChart(root, options)
    renderChart(root, options)
    expect(disconnect).toHaveBeenCalledTimes(1)
    destroyChart(root)
    expect(disconnect).toHaveBeenCalledTimes(2)
    dom.window.close()
  })
})
