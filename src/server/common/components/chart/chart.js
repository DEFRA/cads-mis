const colors = ['#078477', '#6757b9', '#ad6811', '#b84759']
const dashes = ['', '7 4', '2 4', '10 3 2 3']
const svgNamespace = 'http://www.w3.org/2000/svg'
const charts = new WeakMap()
let nextChartId = 0

function svgElement(parent, name, attributes = {}, text) {
  const node = parent.ownerDocument.createElementNS(svgNamespace, name)
  for (const [key, value] of Object.entries(attributes)) {
    node.setAttribute(key, value)
  }
  if (text !== undefined) {
    node.textContent = text
  }
  parent.append(node)
  return node
}

function clone(root, selector) {
  return root.querySelector(selector).content.firstElementChild.cloneNode(true)
}

function numeric(value) {
  if (
    value == null ||
    (typeof value !== 'number' && typeof value !== 'string')
  ) {
    return null
  }
  if (typeof value === 'string' && !value.trim()) {
    return null
  }
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function niceStep(range, integers) {
  const raw = range / 4
  const power = 10 ** Math.floor(Math.log10(raw))
  const fraction = raw / power
  const step =
    (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * power
  return integers ? Math.max(1, step) : step
}

function addPatterns(svg, id, count) {
  const defs = svgElement(svg, 'defs')
  for (let index = 1; index < count; index++) {
    const pattern = svgElement(defs, 'pattern', {
      id: `${id}-pattern-${index}`,
      patternUnits: 'userSpaceOnUse',
      width: 8,
      height: 8
    })
    svgElement(pattern, 'rect', { width: 8, height: 8, fill: colors[index] })
    const path =
      index === 1
        ? 'M-2 8L8 -2M2 10L10 2'
        : index === 2
          ? 'M-2 0L8 10M2 -2L10 6'
          : 'M0 4H8'
    svgElement(pattern, 'path', {
      d: path,
      stroke: '#fff',
      'stroke-width': 1.5
    })
  }
}

function addMarker(svg, index, x, y, color) {
  if (index === 0) {
    return svgElement(svg, 'circle', { cx: x, cy: y, r: 4, fill: color })
  }
  if (index === 1) {
    return svgElement(svg, 'rect', {
      x: x - 4,
      y: y - 4,
      width: 8,
      height: 8,
      fill: color
    })
  }
  const points =
    index === 2
      ? `${x},${y - 5} ${x + 5},${y} ${x},${y + 5} ${x - 5},${y}`
      : `${x},${y - 5} ${x + 5},${y + 4} ${x - 5},${y + 4}`
  return svgElement(svg, 'polygon', { points, fill: color })
}

/**
 * Render a vertical bar or line chart into an instance of chart/macro.njk.
 * Rows are [category, ...values]. Null, blank and invalid values are missing.
 */
export function renderChart(root, options) {
  const {
    rows,
    labels,
    title,
    line = false,
    type = line ? 'line' : 'bar',
    unit = '',
    height = 255,
    showLegend = true,
    valueFormatter = (value) =>
      value.toLocaleString('en-GB', { maximumFractionDigits: 10 }),
    categoryFormatter = (value) => String(value ?? 'Not recorded'),
    emptyMessage = 'No data in this period.'
  } = options
  if (
    !Array.isArray(rows) ||
    !Array.isArray(labels) ||
    !labels.length ||
    labels.length > colors.length
  ) {
    throw new TypeError(
      'Chart requires rows and between one and four series labels'
    )
  }
  if (
    !['bar', 'line'].includes(type) ||
    !Number.isFinite(height) ||
    height < 100
  ) {
    throw new TypeError(
      'Chart requires a bar or line type and a height of at least 100'
    )
  }

  const content = root.matches('[data-chart-content]')
    ? root
    : root.querySelector('[data-chart-content]')
  const svg = root.querySelector('[data-chart]')
  const heading = root.querySelector('[data-headings]')
  const body = root.querySelector('[data-rows]')
  const legend = root.querySelector('[data-legend]')
  const hint = root.querySelector('[data-chart-hint]')
  const notice = root.querySelector('[data-chart-notice]')
  const plot = root.querySelector('[data-plot]')
  const previous = charts.get(root)
  previous?.observer?.disconnect()
  const id = previous?.id || `app-chart-${++nextChartId}`
  const data = rows.map((row, rowIndex) => ({
    category: String(categoryFormatter(row[0], rowIndex)),
    values: labels.map((_, index) => numeric(row[index + 1]))
  }))
  const format = (value, index) =>
    value === null ? 'Not recorded' : String(valueFormatter(value, index))
  const values = data
    .flatMap((row) => row.values)
    .filter((value) => value !== null)
  const isLine = type === 'line'

  content.hidden = false
  root.querySelector('[data-unit]').textContent = unit
  root.querySelector('[data-caption]').textContent = title
  root.querySelector('[data-table-region]').setAttribute('aria-label', title)
  const empty = root.querySelector('[data-empty]')
  empty.textContent = emptyMessage
  empty.hidden = values.length > 0
  svg.toggleAttribute('hidden', values.length === 0)
  legend.hidden = !showLegend
  heading.replaceChildren()
  body.replaceChildren()
  legend.replaceChildren()
  hint.hidden = true
  notice.textContent = ''

  for (const text of ['Category', ...labels]) {
    const cell = clone(root, '[data-heading-template]')
    cell.textContent = text
    heading.append(cell)
  }
  labels.forEach((label, index) => {
    const item = clone(root, '[data-legend-template]')
    const swatch = item.querySelector('i')
    swatch.style.setProperty('--app-chart-colour', colors[index])
    swatch.dataset.pattern = String(index)
    swatch.toggleAttribute('data-line', isLine)
    item.querySelector('[data-label]').textContent = label
    legend.append(item)
  })
  for (const row of data) {
    const tr = clone(root, '[data-row-template]')
    const cells = [row.category, ...row.values.map(format)]
    for (const value of cells) {
      const cell = clone(root, '[data-cell-template]')
      cell.textContent = value
      tr.append(cell)
    }
    body.append(tr)
  }

  svg.replaceChildren()
  svg.onkeydown = null
  svg.onfocus = null
  svg.onblur = null
  svg.onpointermove = null
  svg.onpointerleave = null
  if (!values.length) {
    svg.removeAttribute('tabindex')
    charts.set(root, { id })
    return
  }

  let min = 0
  let max = 0
  let integers = true
  for (const value of values) {
    min = Math.min(min, value)
    max = Math.max(max, value)
    integers &&= Number.isInteger(value)
  }
  const step = niceStep(max - min || 1, integers)
  const axisMin = Math.floor(min / step) * step
  const axisMax = min === 0 && max === 0 ? step : Math.ceil(max / step) * step
  let current = 0
  let width = 640
  const left = 52
  const rightMargin = 16
  const top = 25
  const bottom = height - 34
  const y = (value) =>
    bottom - ((value - axisMin) / (axisMax - axisMin)) * (bottom - top)
  const describe = (index) =>
    `${data[index].category}: ${labels.map((label, series) => `${label} ${format(data[index].values[series], series)}`).join(', ')}`
  function inspect(index, announce) {
    current = Math.max(0, Math.min(data.length - 1, index))
    hint.textContent = describe(current)
    hint.style.left = `${Math.min(75, Math.max(0, ((current + 0.5) * 100) / data.length))}%`
    hint.style.top = '8px'
    hint.hidden = false
    if (announce) {
      notice.textContent = describe(current)
    }
  }
  function draw() {
    width = Math.max(300, plot.clientWidth || 640)
    const right = width - rightMargin
    const band = (right - left) / data.length
    const centre = (index) => left + band * (index + 0.5)
    svg.replaceChildren()
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
    svgElement(svg, 'title', {}, title)
    if (!isLine) {
      addPatterns(svg, id, labels.length)
    }
    const ticks = Math.round((axisMax - axisMin) / step)
    for (let index = 0; index <= ticks; index++) {
      const tick = Number((axisMin + index * step).toPrecision(12))
      svgElement(svg, 'line', {
        x1: left,
        x2: right,
        y1: y(tick),
        y2: y(tick),
        stroke: '#dbe5e9',
        'stroke-dasharray': tick === 0 ? '0' : '3 3'
      })
      svgElement(
        svg,
        'text',
        { x: left - 8, y: y(tick) + 4, 'text-anchor': 'end' },
        format(tick)
      )
    }
    const labelEvery = Math.max(
      1,
      Math.ceil(data.length / Math.max(1, Math.floor((right - left) / 75)))
    )
    data.forEach((row, index) => {
      if (index % labelEvery === 0) {
        const text = svgElement(
          svg,
          'text',
          { x: centre(index), y: bottom + 22, 'text-anchor': 'middle' },
          row.category.length > 16
            ? `${row.category.slice(0, 15)}…`
            : row.category
        )
        svgElement(text, 'title', {}, row.category)
      }
    })
    labels.forEach((label, series) => {
      if (isLine) {
        let segment = []
        const flush = () => {
          if (segment.length) {
            svgElement(svg, 'polyline', {
              points: segment.join(' '),
              fill: 'none',
              stroke: colors[series],
              'stroke-width': 2.6,
              'stroke-dasharray': dashes[series] || 'none'
            })
          }
          segment = []
        }
        data.forEach((row, index) => {
          if (row.values[series] === null) {
            flush()
          } else {
            segment.push(`${centre(index)},${y(row.values[series])}`)
          }
        })
        flush()
      }
      data.forEach((row, index) => {
        const value = row.values[series]
        if (value === null) {
          return
        }
        const barWidth = Math.min(35, (band * 0.7) / labels.length)
        const x = centre(index) + (series - (labels.length - 1) / 2) * barWidth
        const mark = isLine
          ? addMarker(svg, series, centre(index), y(value), colors[series])
          : svgElement(svg, 'rect', {
              x: x - barWidth / 2,
              y: Math.min(y(value), y(0)),
              width: barWidth,
              height: Math.abs(y(value) - y(0)),
              fill: series ? `url(#${id}-pattern-${series})` : colors[series]
            })
        svgElement(
          mark,
          'title',
          {},
          `${row.category} · ${label} · ${format(value, series)}`
        )
      })
    })
  }
  svg.setAttribute('tabindex', '0')
  svg.setAttribute(
    'aria-label',
    `${title}. Use the left and right arrow keys to inspect values. Tabular data follows.`
  )
  svg.onfocus = () => inspect(current, true)
  svg.onblur = () => {
    hint.hidden = true
  }
  svg.onpointerleave = () => {
    hint.hidden = true
  }
  svg.onkeydown = (event) => {
    if (event.key === 'Escape') {
      hint.hidden = true
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      inspect(current + (event.key === 'ArrowRight' ? 1 : -1), true)
    }
  }
  svg.onpointermove = (event) => {
    const bounds = svg.getBoundingClientRect()
    if (!bounds.width) {
      return
    }
    const x = ((event.clientX - bounds.left) * width) / bounds.width
    inspect(
      Math.floor(((x - left) / (width - rightMargin - left)) * data.length),
      false
    )
  }
  const ResizeObserver = root.ownerDocument.defaultView?.ResizeObserver
  const observer = ResizeObserver ? new ResizeObserver(draw) : null
  observer?.observe(plot)
  charts.set(root, { id, observer })
  draw()
}

export function destroyChart(root) {
  const chart = charts.get(root)
  chart?.observer?.disconnect()
  const svg = root.querySelector('[data-chart]')
  if (svg) {
    svg.onkeydown = null
    svg.onfocus = null
    svg.onblur = null
    svg.onpointermove = null
    svg.onpointerleave = null
  }
  charts.delete(root)
}
