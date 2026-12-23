const colors = ['#078477', '#6757b9', '#ad6811']
const svgNamespace = 'http://www.w3.org/2000/svg'

function svgElement(parent, name, attributes, text) {
  const node = parent.ownerDocument.createElementNS(svgNamespace, name)
  for (const [key, value] of Object.entries(attributes)) {
    node.setAttribute(key, value)
  }
  if (text !== undefined) node.textContent = text
  parent.append(node)
  return node
}

function clone(root, selector) {
  return root.querySelector(selector).content.firstElementChild.cloneNode(true)
}

export function renderChart(
  root,
  { rows, labels, title, line, unit = 'Movements' }
) {
  const content = root.querySelector('[data-chart-content]')
  const svg = root.querySelector('[data-chart]')
  const heading = root.querySelector('[data-headings]')
  const body = root.querySelector('[data-rows]')
  const legend = root.querySelector('[data-legend]')
  const number = (value) => Number(value).toLocaleString('en-GB')
  content.hidden = false
  root.querySelector('[data-unit]').textContent = unit
  root.querySelector('[data-caption]').textContent = title
  root.querySelector('[data-table-region]').setAttribute('aria-label', title)
  root.querySelector('[data-empty]').hidden = rows.length > 0
  svg.toggleAttribute('hidden', rows.length === 0)
  svg.setAttribute('aria-label', `${title}. Tabular data follows.`)
  svg.setAttribute('viewBox', '0 0 640 255')
  svg.replaceChildren()
  heading.replaceChildren()
  body.replaceChildren()
  legend.replaceChildren()
  for (const text of ['Category', ...labels]) {
    const cell = clone(root, '[data-heading-template]')
    cell.textContent = text
    heading.append(cell)
  }
  labels.forEach((label, index) => {
    const item = clone(root, '[data-legend-template]')
    item.querySelector('i').style.setProperty('--c', colors[index])
    item.querySelector('[data-label]').textContent = label
    legend.append(item)
  })
  for (const row of rows) {
    const tr = clone(root, '[data-row-template]')
    row.forEach((value, index) => {
      const cell = clone(root, '[data-cell-template]')
      cell.textContent = index ? number(value) : String(value)
      tr.append(cell)
    })
    body.append(tr)
  }
  if (!rows.length) return

  const left = 43
  const right = 627
  const top = 27
  const bottom = 221
  const max = Math.max(1, ...rows.flatMap((row) => row.slice(1)))
  const width = (right - left) / rows.length
  const y = (value) => bottom - (Number(value) / max) * (bottom - top)
  const centre = (index) => left + width * (index + 0.5)
  svgElement(svg, 'title', {}, title)
  for (let tick = 0; tick <= 4; tick++) {
    const value = Math.round((max * tick) / 4)
    svgElement(svg, 'line', {
      x1: left,
      x2: right,
      y1: y(value),
      y2: y(value),
      stroke: '#dbe5e9',
      'stroke-dasharray': '3 3'
    })
    svgElement(
      svg,
      'text',
      { x: left - 8, y: y(value) + 4, 'text-anchor': 'end' },
      number(value)
    )
  }
  rows.forEach((row, index) => {
    if (index % Math.max(1, Math.ceil(rows.length / 9)) === 0) {
      svgElement(
        svg,
        'text',
        { x: centre(index), y: bottom + 22, 'text-anchor': 'middle' },
        String(row[0])
      )
    }
  })
  labels.forEach((label, seriesIndex) => {
    if (line) {
      const points = rows
        .map((row, index) => `${centre(index)},${y(row[seriesIndex + 1])}`)
        .join(' ')
      svgElement(svg, 'polyline', {
        points,
        fill: 'none',
        stroke: colors[seriesIndex],
        'stroke-width': 2.6,
        'stroke-dasharray':
          seriesIndex === 1 ? '7 4' : seriesIndex === 2 ? '2 4' : 'none'
      })
    }
    rows.forEach((row, index) => {
      const value = Number(row[seriesIndex + 1])
      const barWidth = Math.min(35, (width * 0.7) / labels.length)
      const x =
        centre(index) + (seriesIndex - (labels.length - 1) / 2) * barWidth
      const mark = line
        ? svgElement(svg, 'circle', {
            cx: centre(index),
            cy: y(value),
            r: 4,
            fill: colors[seriesIndex]
          })
        : svgElement(svg, 'rect', {
            x: x - barWidth / 2,
            y: y(value),
            width: barWidth,
            height: bottom - y(value),
            fill: colors[seriesIndex]
          })
      svgElement(mark, 'title', {}, `${row[0]} · ${label} · ${number(value)}`)
    })
  })
}
