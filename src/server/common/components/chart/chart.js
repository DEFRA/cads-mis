const colors = ['#078477', '#6757b9', '#ad6811', '#b84759']
const dashes = ['', '7 4', '2 4', '10 3 2 3']
const patternPaths = [
  '',
  'M-2 8L8 -2M2 10L10 2',
  'M-2 0L8 10M2 -2L10 6',
  'M0 4H8'
]
const geometry = {
  minimumWidth: 300,
  defaultWidth: 640,
  axisLeft: 52,
  axisRight: 16,
  axisTop: 25,
  axisBottom: 34,
  categoryLabelWidth: 75,
  maxCategoryLength: 16,
  truncatedCategoryLength: 15,
  labelEllipsis: '…',
  valuePrecision: 12,
  labelPadding: 8,
  tickLabelOffset: 4,
  categoryLabelOffset: 22,
  tooltipMaxLeft: 75,
  tooltipTop: 8,
  barMaximumWidth: 35,
  barBandRatio: 0.7,
  markerRadius: 4,
  markerHalfSize: 5,
  patternSize: 8,
  patternStroke: 1.5,
  minimumHeight: 100,
  tickCount: 4
}
const svgNamespace = 'http://www.w3.org/2000/svg'
const charts = new WeakMap()
let nextChartId = 0

function svgElement(parent, name, attributes, text) {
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
  const raw = range / geometry.tickCount
  const power = 10 ** Math.floor(Math.log10(raw))
  const fraction = raw / power
  const factors = [1, 2, 5, 10]
  const thresholds = [1, 2, 5]
  let factor = factors[factors.length - 1]
  for (let index = 0; index < thresholds.length; index++) {
    if (fraction <= thresholds[index]) {
      factor = factors[index]
      break
    }
  }
  const step = factor * power
  return integers ? Math.max(1, step) : step
}

function addPatterns(svg, id, count) {
  const defs = svgElement(svg, 'defs', {})
  for (let index = 1; index < count; index++) {
    const pattern = svgElement(defs, 'pattern', {
      id: `${id}-pattern-${index}`,
      patternUnits: 'userSpaceOnUse',
      width: geometry.patternSize,
      height: geometry.patternSize
    })
    svgElement(pattern, 'rect', {
      width: geometry.patternSize,
      height: geometry.patternSize,
      fill: colors[index]
    })
    svgElement(pattern, 'path', {
      d: patternPaths[index],
      stroke: '#fff',
      'stroke-width': geometry.patternStroke
    })
  }
}

function addMarker(svg, index, x, y, color) {
  if (index === 0) {
    return svgElement(svg, 'circle', {
      cx: x,
      cy: y,
      r: geometry.markerRadius,
      fill: color
    })
  }
  if (index === 1) {
    return svgElement(svg, 'rect', {
      x: x - geometry.markerRadius,
      y: y - geometry.markerRadius,
      width: geometry.markerRadius * 2,
      height: geometry.markerRadius * 2,
      fill: color
    })
  }
  const points = markerPoints(index, x, y)
  return svgElement(svg, 'polygon', { points, fill: color })
}

function markerPoints(index, x, y) {
  const size = geometry.markerHalfSize
  if (index === 2) {
    return `${x},${y - size} ${x + size},${y} ${x},${y + size} ${x - size},${y}`
  }
  return `${x},${y - size} ${x + size},${y + size - 1} ${x - size},${y + size - 1}`
}

function createChartId() {
  nextChartId += 1
  return `app-chart-${nextChartId}`
}

function parseOptions(options) {
  const { rows, labels, title } = options
  const type = resolveChartType(options)
  const height = options.height ?? 255
  validateSeries(rows, labels)
  validateRendering(type, height)
  return {
    rows,
    labels,
    title,
    type,
    unit: options.unit ?? '',
    height,
    showLegend: options.showLegend ?? true,
    valueFormatter: options.valueFormatter ?? defaultValueFormatter,
    categoryFormatter: options.categoryFormatter ?? defaultCategoryFormatter,
    emptyMessage: options.emptyMessage ?? 'No data in this period.'
  }
}

function validateSeries(rows, labels) {
  const validRows = Array.isArray(rows)
  const validLabels = Array.isArray(labels)
  const hasSeries = validLabels && labels.length > 0
  const withinSeriesLimit = validLabels && labels.length <= colors.length
  if (!validRows || !hasSeries || !withinSeriesLimit) {
    throw new TypeError(
      'Chart requires rows and between one and four series labels'
    )
  }
}

function validateRendering(type, height) {
  const validType = type === 'bar' || type === 'line'
  const validHeight =
    Number.isFinite(height) && height >= geometry.minimumHeight
  if (!validType || !validHeight) {
    throw new TypeError(
      'Chart requires a bar or line type and a height of at least 100'
    )
  }
}

function resolveChartType(options) {
  if (options.type !== undefined) {
    return options.type
  }
  return options.line ? 'line' : 'bar'
}

function defaultValueFormatter(value) {
  return value.toLocaleString('en-GB', { maximumFractionDigits: 10 })
}

function defaultCategoryFormatter(value) {
  return String(value ?? 'Not recorded')
}

function chartElements(root) {
  const content = root.matches('[data-chart-content]')
    ? root
    : root.querySelector('[data-chart-content]')
  return {
    content,
    svg: content.querySelector('[data-chart]'),
    heading: content.querySelector('[data-headings]'),
    body: content.querySelector('[data-rows]'),
    legend: content.querySelector('[data-legend]'),
    hint: content.querySelector('[data-chart-hint]'),
    notice: content.querySelector('[data-chart-notice]'),
    plot: content.querySelector('[data-plot]'),
    unit: content.querySelector('[data-unit]'),
    caption: content.querySelector('[data-caption]'),
    tableRegion: content.querySelector('[data-table-region]'),
    empty: content.querySelector('[data-empty]')
  }
}

function formatValue(value, seriesIndex, valueFormatter) {
  if (value === null) {
    return 'Not recorded'
  }
  return String(valueFormatter(value, seriesIndex))
}

function prepareData(options) {
  return options.rows.map((row, rowIndex) => ({
    category: String(options.categoryFormatter(row[0], rowIndex)),
    values: options.labels.map((_, index) => numeric(row[index + 1]))
  }))
}

function renderTable(root, elements, options, data) {
  for (const text of ['Category', ...options.labels]) {
    const cell = clone(root, '[data-heading-template]')
    cell.textContent = text
    elements.heading.append(cell)
  }
  for (const row of data) {
    const tr = clone(root, '[data-row-template]')
    const values = row.values.map((value, index) =>
      formatValue(value, index, options.valueFormatter)
    )
    for (const value of [row.category, ...values]) {
      const cell = clone(root, '[data-cell-template]')
      cell.textContent = value
      tr.append(cell)
    }
    elements.body.append(tr)
  }
}

function renderLegend(root, elements, options) {
  elements.legend.hidden = !options.showLegend
  for (const [index, label] of options.labels.entries()) {
    const item = clone(root, '[data-legend-template]')
    const swatch = item.querySelector('i')
    swatch.style.setProperty('--app-chart-colour', colors[index])
    swatch.dataset.pattern = String(index)
    swatch.toggleAttribute('data-line', options.type === 'line')
    item.querySelector('[data-label]').textContent = label
    elements.legend.append(item)
  }
}

function resetChart(root, elements, options, data) {
  const values = data
    .flatMap((row) => row.values)
    .filter((value) => value !== null)
  elements.content.hidden = false
  elements.unit.textContent = options.unit
  elements.caption.textContent = options.title
  elements.tableRegion.setAttribute('aria-label', options.title)
  elements.empty.textContent = options.emptyMessage
  elements.empty.hidden = values.length > 0
  elements.svg.toggleAttribute('hidden', values.length === 0)
  elements.heading.replaceChildren()
  elements.body.replaceChildren()
  elements.legend.replaceChildren()
  elements.hint.hidden = true
  elements.notice.textContent = ''
  renderTable(root, elements, options, data)
  renderLegend(root, elements, options)
  resetInteractions(elements.svg)
  elements.svg.replaceChildren()
  return values
}

function resetInteractions(svg) {
  svg.onkeydown = null
  svg.onfocus = null
  svg.onblur = null
  svg.onpointermove = null
  svg.onpointerleave = null
}

function getScale(values, height) {
  let minimum = 0
  let maximum = 0
  let integers = true
  for (const value of values) {
    minimum = Math.min(minimum, value)
    maximum = Math.max(maximum, value)
    integers = integers && Number.isInteger(value)
  }
  const step = niceStep(maximum - minimum || 1, integers)
  const axisMinimum = Math.floor(minimum / step) * step
  let axisMaximum
  if (minimum === 0 && maximum === 0) {
    axisMaximum = step
  } else {
    axisMaximum = Math.ceil(maximum / step) * step
  }
  const bottom = height - geometry.axisBottom
  return {
    step,
    axisMinimum,
    axisMaximum,
    top: geometry.axisTop,
    bottom,
    y: (value) =>
      bottom -
      ((value - axisMinimum) / (axisMaximum - axisMinimum)) *
        (bottom - geometry.axisTop)
  }
}

function formatDescription(row, labels, formatter) {
  const seriesText = labels.map((label, index) => {
    const value = formatValue(row.values[index], index, formatter)
    return `${label} ${value}`
  })
  return `${row.category}: ${seriesText.join(', ')}`
}

function inspectPoint(chart, index, announce) {
  chart.current = Math.max(0, Math.min(chart.data.length - 1, index))
  const description = formatDescription(
    chart.data[chart.current],
    chart.options.labels,
    chart.options.valueFormatter
  )
  chart.elements.hint.textContent = description
  const position = ((chart.current + 0.5) * 100) / chart.data.length
  chart.elements.hint.style.left = `${Math.min(geometry.tooltipMaxLeft, Math.max(0, position))}%`
  chart.elements.hint.style.top = `${geometry.tooltipTop}px`
  chart.elements.hint.hidden = false
  if (announce) {
    chart.elements.notice.textContent = description
  }
}

function drawAxis(svg, layout, scale, valueFormatter) {
  const tickCount = Math.round(
    (scale.axisMaximum - scale.axisMinimum) / scale.step
  )
  for (let index = 0; index <= tickCount; index++) {
    const tick = Number(
      (scale.axisMinimum + index * scale.step).toPrecision(
        geometry.valuePrecision
      )
    )
    svgElement(svg, 'line', {
      x1: geometry.axisLeft,
      x2: layout.right,
      y1: scale.y(tick),
      y2: scale.y(tick),
      stroke: '#dbe5e9',
      'stroke-dasharray': tick === 0 ? '0' : '3 3'
    })
    svgElement(
      svg,
      'text',
      {
        x: geometry.axisLeft - geometry.labelPadding,
        y: scale.y(tick) + geometry.tickLabelOffset,
        'text-anchor': 'end'
      },
      formatValue(tick, undefined, valueFormatter)
    )
  }
}

function visibleCategory(category) {
  if (category.length <= geometry.maxCategoryLength) {
    return category
  }
  return `${category.slice(0, geometry.truncatedCategoryLength)}${geometry.labelEllipsis}`
}

function drawCategories(svg, data, layout, scale) {
  const availableLabels = Math.max(
    1,
    Math.floor(layout.plotWidth / geometry.categoryLabelWidth)
  )
  const labelEvery = Math.max(1, Math.ceil(data.length / availableLabels))
  for (let index = 0; index < data.length; index++) {
    if (index % labelEvery !== 0) {
      continue
    }
    const row = data[index]
    const label = svgElement(
      svg,
      'text',
      {
        x: layout.centre(index),
        y: scale.bottom + geometry.categoryLabelOffset,
        'text-anchor': 'middle'
      },
      visibleCategory(row.category)
    )
    svgElement(label, 'title', {}, row.category)
  }
}

function drawLineSeries(svg, chart, seriesIndex, layout, scale) {
  let segment = []
  const appendSegment = () => {
    if (segment.length > 0) {
      svgElement(svg, 'polyline', {
        points: segment.join(' '),
        fill: 'none',
        stroke: colors[seriesIndex],
        'stroke-width': 2.6,
        'stroke-dasharray': dashes[seriesIndex] || 'none'
      })
    }
    segment = []
  }
  chart.data.forEach((row, index) => {
    const value = row.values[seriesIndex]
    if (value === null) {
      appendSegment()
    } else {
      segment.push(`${layout.centre(index)},${scale.y(value)}`)
    }
  })
  appendSegment()
}

function barRectangle(chart, seriesIndex, rowIndex, value, layout, scale) {
  const seriesCount = chart.options.labels.length
  const barWidth = Math.min(
    geometry.barMaximumWidth,
    (layout.band * geometry.barBandRatio) / seriesCount
  )
  const x =
    layout.centre(rowIndex) + (seriesIndex - (seriesCount - 1) / 2) * barWidth
  const valueY = scale.y(value)
  const zeroY = scale.y(0)
  let fill = colors[seriesIndex]
  if (seriesIndex > 0) {
    fill = `url(#${chart.id}-pattern-${seriesIndex})`
  }
  return svgElement(chart.elements.svg, 'rect', {
    x: x - barWidth / 2,
    y: Math.min(valueY, zeroY),
    width: barWidth,
    height: Math.abs(valueY - zeroY),
    fill
  })
}

function drawMark(svg, chart, seriesIndex, rowIndex, value, layout, scale) {
  if (chart.options.type === 'line') {
    return addMarker(
      svg,
      seriesIndex,
      layout.centre(rowIndex),
      scale.y(value),
      colors[seriesIndex]
    )
  }
  return barRectangle(chart, seriesIndex, rowIndex, value, layout, scale)
}

function drawSeries(svg, chart, seriesIndex, layout, scale) {
  if (chart.options.type === 'line') {
    drawLineSeries(svg, chart, seriesIndex, layout, scale)
  }
  const label = chart.options.labels[seriesIndex]
  chart.data.forEach((row, rowIndex) => {
    const value = row.values[seriesIndex]
    if (value === null) {
      return
    }
    const mark = drawMark(
      svg,
      chart,
      seriesIndex,
      rowIndex,
      value,
      layout,
      scale
    )
    const title = `${row.category} · ${label} · ${formatValue(value, seriesIndex, chart.options.valueFormatter)}`
    svgElement(mark, 'title', {}, title)
  })
}

function createLayout(data, width) {
  const actualWidth = Math.max(
    geometry.minimumWidth,
    width || geometry.defaultWidth
  )
  const right = actualWidth - geometry.axisRight
  const plotWidth = right - geometry.axisLeft
  const band = plotWidth / data.length
  return {
    width: actualWidth,
    right,
    plotWidth,
    band,
    centre: (index) => geometry.axisLeft + band * (index + 0.5)
  }
}

function drawChart(chart, scale) {
  const svg = chart.elements.svg
  const layout = chart.layout
  svg.replaceChildren()
  svg.setAttribute('viewBox', `0 0 ${layout.width} ${chart.options.height}`)
  svgElement(svg, 'title', {}, chart.options.title)
  if (chart.options.type === 'bar') {
    addPatterns(svg, chart.id, chart.options.labels.length)
  }
  drawAxis(svg, layout, scale, chart.options.valueFormatter)
  drawCategories(svg, chart.data, layout, scale)
  chart.options.labels.forEach((_, seriesIndex) => {
    drawSeries(svg, chart, seriesIndex, layout, scale)
  })
}

function bindChartEvents(chart) {
  const { svg, hint } = chart.elements
  svg.setAttribute('tabindex', '0')
  svg.setAttribute(
    'aria-label',
    `${chart.options.title}. Use the left and right arrow keys to inspect values. Tabular data follows.`
  )
  svg.onfocus = () => inspectPoint(chart, chart.current, true)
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
      const direction = event.key === 'ArrowRight' ? 1 : -1
      inspectPoint(chart, chart.current + direction, true)
    }
  }
  svg.onpointermove = (event) => {
    const bounds = svg.getBoundingClientRect()
    if (!bounds.width) {
      return
    }
    const x =
      ((event.clientX - bounds.left) * chart.layout.width) / bounds.width
    const plotIndex = Math.floor(
      ((x - geometry.axisLeft) / chart.layout.plotWidth) * chart.data.length
    )
    inspectPoint(chart, plotIndex, false)
  }
}

/**
 * Render a vertical bar or line chart into an instance of chart/macro.njk.
 * Rows are [category, ...values]. Null, blank and invalid values are missing.
 */
export function renderChart(root, rawOptions) {
  const options = parseOptions(rawOptions)
  const elements = chartElements(root)
  const previous = charts.get(root)
  previous?.observer?.disconnect()
  const id = previous?.id || createChartId()
  const data = prepareData(options)
  const chart = { root, elements, options, id, data, current: 0 }
  const values = resetChart(root, elements, options, data)
  if (!values.length) {
    elements.svg.removeAttribute('tabindex')
    charts.set(root, { id })
    return
  }
  setupChart(chart, values)
}

function setupChart(chart, values) {
  const scale = getScale(values, chart.options.height)
  const redraw = () => {
    chart.layout = createLayout(chart.data, chart.elements.plot.clientWidth)
    drawChart(chart, scale)
  }
  redraw()
  bindChartEvents(chart)
  const ResizeObserver = chart.root.ownerDocument.defaultView?.ResizeObserver
  const observer = ResizeObserver ? new ResizeObserver(redraw) : null
  observer?.observe(chart.elements.plot)
  charts.set(chart.root, { id: chart.id, observer })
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
