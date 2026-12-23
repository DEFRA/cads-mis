'use strict'

// Convert the public CADS/ICAR contract to the existing presentation model only in the browser.
function reportViewResponse(path, response) {
  const species = (s) => ({ Goat: 'Goats', Pig: 'Pigs' })[s] || s
  const stock = (rows) =>
    rows.map((s) => ({
      species: species(s.classification.species),
      numberOfAnimals: s.classification.count,
      ...s.cads
    }))
  const place = (h) => ({
    ...h,
    ...h.cads,
    ...(h.cads?.species ? { species: h.cads.species.map(species) } : {}),
    ...(h.cads?.herds
      ? {
          herds: h.cads.herds.map((r) => ({
            ...r,
            herdMark: r.identifier.id,
            species: species(r.specie)
          }))
        }
      : {}),
    ...(h.cads?.stockBySpecies
      ? { stockBySpecies: stock(h.cads.stockBySpecies) }
      : {})
  })
  const animal = (a) => ({
    identifier: a.identifier,
    species: species(a.specie),
    ...a.cads
  })
  const move = (m) => ({ ...m, animals: m.animals.map(animal) })
  return {
    ...response,
    results: response.results.map((r) => {
      if (path === '/holdings') return r
      if (path === '/holdings/H-001' || path === '/holdings/H-INDEX') {
        return place(r)
      }
      if (path.endsWith('/movement-summary')) {
        return {
          ...r.cads,
          directions: r.cads.directions.map((d) => ({
            ...d,
            ...(d.bySpecies
              ? {
                  bySpecies: d.bySpecies.map((s) => ({
                    ...s,
                    species: species(s.specie)
                  }))
                }
              : {})
          }))
        }
      }
      if (path.endsWith('/movement-trends')) {
        return {
          ...r.cads,
          observations: r.cads.observations.map((o) => ({
            ...o,
            species: species(o.specie)
          }))
        }
      }
      if (path.endsWith('/holding-map')) {
        return { ...r.cads, holdings: r.holdings.map(place) }
      }
      if (path.endsWith('/movement-map')) {
        return {
          ...r.cads,
          holdings: r.holdings.map(place),
          movements: r.movements.map(move)
        }
      }
      if (
        path.endsWith('/movement-identities') ||
        path.endsWith('/stock') ||
        (path.startsWith('/movements/') && path.endsWith('/animals'))
      ) {
        return animal(r)
      }
      if (
        path === '/holdings/H-INDEX/movements' ||
        path.startsWith('/movements/')
      ) {
        return move(r)
      }
      if (path === '/movement-thresholds') {
        return { id: r.identifier.id, ...r.cads }
      }
      if (path.endsWith('/movement-indicators')) {
        return { ...r.cads, thresholdRuleId: r.cads.thresholdRule.id }
      }
      if (path === '/reference-data/movement-filters') {
        return {
          ...r.cads,
          species: r.cads.speciesOptions.map((s) => s.species),
          directions: r.cads.directions.map((d) => (d === 'ON' ? 'On' : 'Off'))
        }
      }
      if (path.startsWith('/animals/')) {
        return path.endsWith('/movements')
          ? {
              ...r.cads,
              holdings: r.holdings.map(place),
              movements: r.movements.map(move)
            }
          : { ...r.cads, icarAnimal: r }
      }
      throw new Error('No report mapping for ' + path)
    })
  }
}
// Presentation adapter: CADS/ICAR DTOs stay independent of HTML and chart libraries.
function normalizeApiResponse(path, response) {
  if (!Array.isArray(response.results)) {
    throw new Error('Invalid CADS response: results must be an array.')
  }
  response = reportViewResponse(path, response)
  const rows = response.results
  const d = rows[0]
  const view = { fields: {}, tables: {} }
  const field = (key, text, href) =>
    (view.fields[key] = {
      text: String(text ?? 'Not recorded'),
      ...(href ? { href } : {})
    })
  const table = (key, data) =>
    (view.tables[key] = data.map((row) =>
      row.map((text) => ({ text: String(text ?? 'Not recorded') }))
    ))
  const number = (n) => Number(n).toLocaleString('en-GB')
  const date = (s) =>
    s
      ? new Date(s + 'T12:00:00Z').toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC'
        })
      : 'Not recorded'
  const point = (h) => ({
    id: h.cph,
    name: h.name,
    lon: h.coordinates.coordinates[0],
    lat: h.coordinates.coordinates[1],
    type: { Selected: 'selected', OnOnly: 'on', OffOnly: 'off', Both: 'both' }[
      h.movementRelationship
    ]
  })
  const animal = (a) => ({
    id: a.identifier.id,
    species: a.species,
    qty: a.numberOfAnimals,
    type: a.recordType
  })
  const move = (m) => {
    const e = m.event
    const a = e.animalMovement
    return {
      id: m.code,
      date: a.departureDate,
      arrival: a.arrivalDate,
      from: a.departureLocation,
      to: a.destinationLocation,
      direction: a.movementDirection === 'ON' ? 'On' : 'Off',
      species: e.species,
      qty: a.numberOfAnimals,
      status: m.cads.pairingStatus,
      type: m.cads.counterpartyHoldingType,
      query: m.cads.query,
      animals: m.animals.map(animal)
    }
  }
  const chart = (
    id,
    data,
    category,
    series,
    colors = ['#1d70b8', '#a84c00']
  ) => ({ id, rows: data, category, series, colors })
  if (path === '/holdings') {
    return {
      items: rows.map((h) => ({
        holdingId: h.id,
        cph: h.cph,
        name: h.name,
        searchText: (h.cph + ' ' + h.name).toLowerCase()
      }))
    }
  }
  if (path === '/holdings/H-001') {
    field('value_7', d.cphType)
    field('value_8', d.status)
    field(
      'value_9',
      date(d.effectiveFrom) +
        ' / ' +
        (d.effectiveTo ? date(d.effectiveTo) : 'no end date')
    )
    field('value_10', d.licence || 'No licence recorded')
    field(
      'value_11',
      d.eastings == null ? 'Not recorded' : d.eastings + ' / ' + d.northings
    )
    field('value_12', d.keeper.name)
    field('value_13', d.keeper.address)
    field('value_14', d.keeper.email)
    ;['Sheep', 'Cattle', 'Goats'].forEach((s, i) =>
      field(
        'value_' + (16 + i),
        d.stockBySpecies.find((v) => v.species === s)?.numberOfAnimals
      )
    )
    table('value_0', [
      [
        d.cph,
        d.holdingType || 'Not known',
        d.mapReference,
        d.keeper.name,
        d.keeper.address,
        d.localAuthority,
        d.keeper.telephone,
        d.species.join(', ')
      ]
    ])
    table(
      'value_15',
      d.herds.map((h) => [
        h.herdMark,
        h.species,
        h.status,
        h.productionPurpose,
        h.maleCount,
        h.femaleCount
      ])
    )
    return {
      holding: point(d),
      searchText: [
        d.cph,
        d.name,
        d.keeper.name,
        d.keeper.address,
        ...d.herds.map((h) => h.herdMark)
      ]
        .join(' ')
        .toLowerCase(),
      view
    }
  }
  if (path === '/holdings/H-INDEX') return { holding: point(d) }
  if (path.endsWith('/movement-summary')) {
    const index = path.includes('H-INDEX')
    d.directions.forEach((s) => {
      const on = s.movementDirection === 'ON'
      const keys = index
        ? on
          ? [0, 1, 2, 3, 4]
          : [5, 6, 7, 8, 9]
        : on
          ? [1, 2, 3]
          : [4, 5, 6]
      field('value_' + keys[0], number(s.numberOfMovements))
      field('value_' + keys[1], number(s.numberOfAnimals))
      if (index) {
        table(
          'value_' + keys[2],
          s.bySpecies.map((r) => [
            r.species,
            r.direct,
            on ? r.imported : r.exported,
            r.unknown
          ])
        )
        table(
          'value_' + keys[3],
          s.byCountry.map((r) => [
            r.departureRegion + ' to ' + r.destinationRegion,
            r.numberOfMovements
          ])
        )
        table(
          'value_' + keys[4],
          s.byHoldingType.map((r) => [r.holdingType, r.numberOfHoldings])
        )
      } else {
        table(
          'value_' + keys[2],
          s.byHoldingType.map((r) => [
            r.holdingType,
            number(r.numberOfMovements),
            number(r.numberOfAnimals)
          ])
        )
      }
    })
    return { view }
  }
  if (path.endsWith('/movement-trends')) {
    const groups = new Map()
    d.observations.forEach((o) => {
      const type =
        o.dimension === 'species'
          ? 'species'
          : o.movementDirection
            ? 'direction'
            : 'speciesYear'
      if (!groups.has(type)) groups.set(type, new Map())
      const key = o.dimension === 'species' ? o.species : o.period
      if (!groups.get(type).has(key)) {
        groups.get(type).set(key, { [o.dimension]: key })
      }
      groups.get(type).get(key)[
        o.movementDirection
          ? o.movementDirection === 'ON'
            ? 'On'
            : 'Off'
          : o.species
      ] = o.numberOfMovements
    })
    if (path.includes('H-INDEX')) {
      return {
        charts: [
          chart(
            'chart-movement-year',
            [...groups.get('direction').values()],
            'year',
            ['On', 'Off']
          )
        ]
      }
    }
    return {
      charts: [
        chart(
          'chart-moves-direction',
          [...groups.get('direction').values()],
          'year',
          ['On', 'Off']
        ),
        chart(
          'chart-moves-species',
          [...groups.get('species').values()],
          'species',
          ['On', 'Off']
        ),
        chart(
          'chart-species-year',
          [...groups.get('speciesYear').values()],
          'year',
          ['Sheep', 'Cattle', 'Goats'],
          ['#1d70b8', '#a84c00', '#00703c']
        )
      ]
    }
  }
  if (path.endsWith('/holding-map')) {
    return {
      points: d.holdings.map(point),
      stockSnapshot: Object.fromEntries(
        d.holdings.map((h) => [
          h.cph,
          Object.fromEntries(
            h.stockBySpecies.map((s) => [s.species, s.numberOfAnimals])
          )
        ])
      ),
      unmappedCount: d.unmappedHoldingCount
    }
  }
  if (path.endsWith('/movement-map')) {
    return {
      points: d.holdings.map(point),
      movements: d.movements.map(move),
      unmappedCount: d.unmappedHoldingCount,
      complete: d.isComplete,
      identities: normalizeApiResponse(
        '/holdings/H-INDEX/movement-identities',
        { results: d.movementIdentities }
      ),
      selectedHolding: normalizeApiResponse('/holdings/H-INDEX', {
        results: [d.selectedHolding]
      })
    }
  }
  if (path.endsWith('/movement-identities')) {
    return {
      items: rows.map((a) => ({
        id: a.identifier.id,
        species: a.species,
        type: a.recordType,
        label:
          a.identifier.id.replace(/^(UK)(\d{6})(\d{6})$/, '$1 $2 $3') +
          ' · ' +
          (a.recordType === 'Individual' ? '' : a.numberOfAnimals + ' ') +
          a.species
      }))
    }
  }
  if (path === '/holdings/H-INDEX/movements') {
    return { items: rows.map(move), complete: !response.hasNextPage }
  }
  if (path.startsWith('/movements/')) {
    return path.endsWith('/animals')
      ? { items: rows.map(animal) }
      : { movement: move(d) }
  }
  if (path.endsWith('/stock')) {
    return {
      items: rows.map((r) => ({
        ...animal(r),
        from: r.dateOnCPH,
        to: r.dateOffCPH || ''
      })),
      latestDate: rows[0]?.asOf
    }
  }
  if (path === '/movement-thresholds') return { items: rows }
  if (path.endsWith('/movement-indicators')) {
    return {
      count: d.numberOfMovements,
      year: d.year,
      thresholdRuleId: d.thresholdRuleId,
      threshold: { id: d.threshold.identifier.id, ...d.threshold.cads }
    }
  }
  if (path === '/reference-data/movement-filters') {
    return {
      ...d,
      holdingLookup: normalizeApiResponse('/holdings', {
        results: d.holdingLookup
      }).items
    }
  }
  if (path.startsWith('/animals/')) {
    if (path.endsWith('/movements')) {
      const items = d.movements.map(move)
      const years = new Map()
      items.forEach((m) =>
        years.set(m.date.slice(0, 4), (years.get(m.date.slice(0, 4)) || 0) + 1)
      )
      table('value_12', [
        [d.birth.date, 'Birth', d.birth.location.id, 'Confirmed'],
        ...items.map((m) => [m.date, m.from, m.to, m.status])
      ])
      return {
        items,
        profile: normalizeApiResponse('/animals/{eartag}', {
          results: [d.animalProfile]
        }),
        points: d.holdings.map(point),
        birth: { date: d.birth.date, holdingId: d.birth.location.id },
        view,
        charts: [
          chart(
            'chart-animal-year',
            [...years].map(([year, Moves]) => ({ year, Moves })),
            'year',
            ['Moves']
          )
        ]
      }
    }
    const a = d.animalDetails.animalDetail
    const tag = a.identifier.identifier
    const cph = a.currentLocation.fullIdentifier
    field('value_0', tag.replace(/^(UK)(\d{6})(\d{6})$/, '$1 $2 $3'))
    field('value_1', a.species + ' / ' + a.breedCode.breedName)
    field('value_2', a.sex)
    field('value_3', date(a.birthDate))
    field('value_4', a.state)
    field('value_5', a.parentage?.length ? 'Recorded' : 'Not recorded')
    field('value_6', d.passportHistory || 'Not recorded')
    field('value_7', cph, 'holding_summary.html?cph=' + encodeURIComponent(cph))
    field('value_8', date(a.dateOnCPH))
    field(
      'value_9',
      d.residencyDays +
        ' days, including arrival day, at ' +
        date(d.asOf.slice(0, 10))
    )
    field('value_10', d.offspringCount === 0 ? 'No records' : d.offspringCount)
    field('value_11', d.uniqueHoldingCount)
    return { eartag: tag, displayEartag: view.fields.value_0.text, view }
  }
  throw new Error('No adapter for ' + path)
}

function makeXlsx(rows) {
  const xml = (s) =>
    String(s).replace(
      /[<>&"']/g,
      (c) =>
        ({
          '<': '&lt;',
          '>': '&gt;',
          '&': '&amp;',
          '"': '&quot;',
          "'": '&apos;'
        })[c]
    )
  const sheet =
    '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
    rows
      .map(
        (r, i) =>
          '<row r="' +
          (i + 1) +
          '">' +
          r
            .map(
              (v, j) =>
                '<c r="' +
                String.fromCharCode(65 + j) +
                (i + 1) +
                '" ' +
                (typeof v === 'number'
                  ? 't="n"><v>' + v + '</v>'
                  : 't="inlineStr"><is><t xml:space="preserve">' +
                    xml(v) +
                    '</t></is>') +
                '</c>'
            )
            .join('') +
          '</row>'
      )
      .join('') +
    '</sheetData></worksheet>'
  const files = {
    '[Content_Types].xml':
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels':
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml':
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sample data" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': sheet
  }
  return zip(files)
}
function zip(files) {
  const enc = new TextEncoder()
  const parts = []
  const central = []
  let offset = 0
  const crc = (bytes) => {
    let c = 0xffffffff
    for (const b of bytes) {
      c ^= b
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0)
    }
    return (c ^ 0xffffffff) >>> 0
  }
  const buf = (n, entries) => {
    const b = new Uint8Array(n)
    const v = new DataView(b.buffer)
    entries.forEach(([o, val, size]) =>
      size === 2 ? v.setUint16(o, val, true) : v.setUint32(o, val, true)
    )
    return b
  }
  for (const [name, text] of Object.entries(files)) {
    const n = enc.encode(name)
    const d = enc.encode(text)
    const c = crc(d)
    const h = buf(30, [
      [0, 0x04034b50, 4],
      [4, 20, 2],
      [10, 0, 2],
      [12, 33, 2],
      [14, c, 4],
      [18, d.length, 4],
      [22, d.length, 4],
      [26, n.length, 2]
    ])
    parts.push(h, n, d)
    const ch = buf(46, [
      [0, 0x02014b50, 4],
      [4, 20, 2],
      [6, 20, 2],
      [14, 33, 2],
      [16, c, 4],
      [20, d.length, 4],
      [24, d.length, 4],
      [28, n.length, 2],
      [42, offset, 4]
    ])
    central.push(ch, n)
    offset += h.length + n.length + d.length
  }
  const size = central.reduce((s, b) => s + b.length, 0)
  const count = Object.keys(files).length
  return new Blob(
    [
      ...parts,
      ...central,
      buf(22, [
        [0, 0x06054b50, 4],
        [8, count, 2],
        [10, count, 2],
        [12, size, 4],
        [16, offset, 4]
      ])
    ],
    {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    }
  )
}

const $ = (id) => document.getElementById(id)
const threeWidgetReport = document.body.hasAttribute('data-three-widget-report')
const esc = (v) =>
  String(v ?? 'Not recorded').replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      })[c]
  )
const fmt = (v) => Number(v).toLocaleString('en-GB')
const date = (s) =>
  s
    ? new Date(s.slice(0, 10) + 'T12:00Z').toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC'
      })
    : '—'
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)
const icons = {
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  home: 'M3 10 12 3l9 7v11H3zM9 21v-8h6v8',
  swap: 'M3 7h17l-4-4m5 14H4l4 4M20 7l-4 4M4 17l4-4',
  stock: 'M5 5h14v17H5zM9 3h6v4H9zM9 12h6m-6 5h6',
  tag: 'M3 3h10l9 9-10 10-9-9ZM8 7a1 1 0 1 0 0 2 1 1 0 1 0 0-2',
  pulse: 'M2 12h5l3-8 4 16 3-8h5',
  print: 'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zm11-2h1',
  reset: 'M3 4v6h6M4 10a9 9 0 1 1 1 8',
  expand: 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6'
}
const icon = (k) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  icons[k] +
  '"/></svg>'
document
  .querySelectorAll('i[data-icon]')
  .forEach((e) => (e.innerHTML = icon(e.dataset.icon)))
const animals = {
  Cattle: [
    'Bovine',
    '#d9f2e9',
    '#086a54',
    'M17 17Q10 17 8 6Q12 10 20 10M19 19Q9 13 3 19Q5 29 17 28M17 18Q16 10 24 10H32Q40 10 39 18L37 36Q37 46 28 46Q19 46 19 36ZM18 38Q18 31 28 31Q38 31 38 38M23 37v1M22 23v2M29 11q-5 10-10 7'
  ],
  Sheep: [
    'Sheep',
    '#e5eafc',
    '#44569d',
    'M15 20Q8 16 3 23Q8 30 17 27M16 22Q12 15 17 13Q16 6 23 8Q28 1 33 8Q40 6 39 13Q44 15 40 22Q35 25 31 22Q28 26 25 22Q21 25 16 22M17 24Q18 44 28 45Q38 44 39 24M22 28v2M25 37l3 2v4'
  ],
  Goats: [
    'Goats',
    '#fff0d7',
    '#955313',
    'M18 17Q12 10 20 2Q18 11 24 14M17 21Q10 16 3 18Q5 28 17 27M16 24Q16 13 28 13Q40 13 40 24L34 39Q28 45 22 39ZM23 40Q22 46 28 51Q34 46 33 40M21 25h3M25 34l3 2v4M28 15l-2 6'
  ],
  Deer: [
    'Deer',
    '#f7e6df',
    '#984b36',
    'M21 22Q18 15 11 13Q5 10 6 3M14 14Q10 9 13 3M19 17Q16 11 20 7M17 27Q6 27 4 18Q13 17 20 23M17 28Q18 19 28 19Q38 19 39 28L33 44Q28 49 23 44ZM22 29l2 2M24 40h4v3L24 40'
  ]
}
function portrait(s) {
  const [, bg, ink, path] = animals[s]
  return (
    '<span class="portrait" style="--bg:' +
    bg +
    ';--ink:' +
    ink +
    '"><svg aria-hidden="true" viewBox="0 0 56 56" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    path +
    '"/><path transform="translate(56 0) scale(-1 1)" d="' +
    path +
    '"/></svg></span>'
  )
}
const H = '/holdings/H-001'
const M = '/holdings/H-INDEX'
const C = '1X/1XX/0XXX'
const D = '0X/1XX/0XX9'
const params = new URLSearchParams(location.search)
const seq = new Map()
const model = {}
const tagName = (s) => s.replace(/^(UK)(\d{6})(\d{6})$/, '$1 $2 $3')
const num = (xs, fn) => xs.reduce((n, x) => n + fn(x), 0)
const uniq = (xs) => [...new Set(xs)]
const sorted = (xs) => [...xs].sort((a, b) => a.date.localeCompare(b.date))
async function json(url) {
  if (!Object.hasOwn(embeddedData, url)) throw Error('Missing embedded data')
  return embeddedData[url]
}
async function api(path, mode = 'normal') {
  const route = (await json('api/routes.json'))[path]
  if (!route) throw Error('No matching resource')
  const response = await json(route)
  return mode === 'raw'
    ? reportViewResponse(path, response).results[0]
    : normalizeApiResponse(path, response)
}
// Share the fixture-backed resource between the overview and annual charts.
const movementTrendLoads = new Map()
function movementTrends(path) {
  if (!movementTrendLoads.has(path)) {
    const load = api(path).catch((error) => {
      movementTrendLoads.delete(path)
      throw error
    })
    movementTrendLoads.set(path, load)
  }
  return movementTrendLoads.get(path)
}
const extra = () => json('overview/data/livestock.json')
const journeys = () => json('overview/data/journeys.json')
async function widget(id, load, paint) {
  const el = $(id)
  if (threeWidgetReport && !el) return
  const token = Symbol('widget load')
  seq.set(id, token)
  el.dataset.apiWidget = id
  el.setAttribute('aria-busy', 'true')
  el.innerHTML = '<div class="loading" role="status">Loading…</div>'
  try {
    const data = await load()
    if (seq.get(id) !== token) return
    el.innerHTML = ''
    paint(data, el)
  } catch (err) {
    if (seq.get(id) !== token) return
    console.error(id, err.message)
    el.innerHTML =
      '<div class="notice" role="alert">Could not load this section. <button>Retry</button></div>'
    el.querySelector('button').onclick = () => {
      el.tabIndex = -1
      el.focus({ preventScroll: true })
      widget(id, load, paint)
    }
  } finally {
    if (seq.get(id) === token) el.setAttribute('aria-busy', 'false')
  }
}
const facts = (rows) =>
  '<dl class="facts">' +
  rows
    .map(
      ([k, v]) =>
        '<div><dt>' +
        esc(k) +
        '</dt><dd>' +
        esc(v ?? 'Not recorded') +
        '</dd></div>'
    )
    .join('') +
  '</dl>'
const detail = (title, body) =>
  '<details><summary>' + esc(title) + '</summary>' + body + '</details>'
const pill = (s) =>
  '<span class="badge ' +
  (['Paired', 'Confirmed', 'Alive', 'Active'].includes(s)
    ? ''
    : s === 'Unconfirmed'
      ? 'warn'
      : 'bad') +
  '">' +
  esc(s) +
  '</span>'
const act = (action, value, label) =>
  '<button type="button" class="plain" data-act="' +
  action +
  '" data-value="' +
  esc(value) +
  '">' +
  esc(label) +
  '</button>'
const select = (id, label, values, all = 'All') =>
  '<label class="govuk-label">' +
  esc(label) +
  '<select class="govuk-select" id="' +
  id +
  '">' +
  (all ? '<option value="">' + esc(all) + '</option>' : '') +
  values
    .map((v) => '<option value="' + esc(v) + '">' + esc(v) + '</option>')
    .join('') +
  '</select></label>'
const input = (id, label, value = '', type = 'date') =>
  '<label class="govuk-label">' +
  esc(label) +
  '<input class="govuk-input" type="' +
  type +
  '" id="' +
  id +
  '" value="' +
  esc(value) +
  '"></label>'
const empty = (text) => '<div class="empty">' + esc(text) + '</div>'
function table(title, headers, rows, id = '') {
  return (
    '<div class="scroll" tabindex="0" role="region" aria-label="' +
    esc(title) +
    '"><table class="govuk-table" ' +
    (id ? 'id="' + id + '"' : '') +
    '><caption class="govuk-table__caption govuk-visually-hidden">' +
    esc(title) +
    '</caption><thead class="govuk-table__head"><tr class="govuk-table__row">' +
    headers
      .map(
        (h) => '<th class="govuk-table__header" scope="col">' + esc(h) + '</th>'
      )
      .join('') +
    '</tr></thead><tbody class="govuk-table__body">' +
    rows
      .map(
        (row) =>
          '<tr class="govuk-table__row">' +
          row
            .map((v) => '<td class="govuk-table__cell">' + v + '</td>')
            .join('') +
          '</tr>'
      )
      .join('') +
    '</tbody></table></div>' +
    (rows.length ? '' : empty('No matching records.'))
  )
}
function exportsFor(id) {
  return (
    '<div class="actions">' +
    ['CSV', 'XLSX']
      .map(
        (t) =>
          '<button data-export="' +
          id +
          '" data-type="' +
          t.toLowerCase() +
          '" aria-label="Download ' +
          id +
          ' as ' +
          t +
          '">' +
          t +
          '</button>'
      )
      .join('') +
    '</div>'
  )
}
function download(id, type) {
  const rows = [...$(id).rows].map((r) =>
    [...r.cells].map((c) => c.textContent.trim())
  )
  const blob =
    type === 'xlsx'
      ? makeXlsx(rows)
      : new Blob(
          [
            '\ufeff' +
              rows
                .map((r) =>
                  r
                    .map(
                      (v) =>
                        '"' +
                        v.replace(/^[=+@-]/, "'$&").replaceAll('"', '""') +
                        '"'
                    )
                    .join(',')
                )
                .join('\r\n')
          ],
          { type: 'text/csv;charset=utf-8' }
        )
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = id + '.' + type
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 3000)
  $('notice').textContent = 'Downloaded ' + id + ' as ' + type.toUpperCase()
}
function dialog(title, html) {
  $('detail-title').textContent = title
  $('get_movement').innerHTML = html
  if (!$('detail').open) $('detail').showModal()
  $('detail').scrollTop = 0
  $('close').focus({ preventScroll: true })
}
if ($('close')) $('close').onclick = () => $('detail').close()
if ($('print')) $('print').onclick = () => window.print()
const colors = ['#078477', '#6757b9', '#ad6811', '#b84759']
const dot = (c, t) =>
  '<span><i class="dot" style="--c:' + c + '"></i>' + esc(t) + '</span>'
const lineKey = (label, i, color = 'currentColor') =>
  '<span><i aria-hidden="true" class="lineKey" style="border-top-style:' +
  ['solid', 'dashed', 'dotted'][i] +
  ';color:' +
  color +
  '"></i>' +
  esc(label) +
  '</span>'
const routeKey = (rows) =>
  lineKey('On', 0) +
  lineKey('Off', 1) +
  (rows.some((r) => r.direction === 'Transfer')
    ? lineKey('Other transfers', 2)
    : '')
const legend = (labels, line) =>
  '<div class="legend">' +
  labels
    .map((s, i) => (line ? lineKey(s, i, colors[i]) : dot(colors[i], s)))
    .join('') +
  '</div>'
function chart(
  el,
  rows,
  series,
  title,
  {
    line = false,
    height = 255,
    labels = series,
    legendOn = true,
    unit = series.length === 1
      ? series[0]
      : series[0] === 'Bovine'
        ? 'Events'
        : 'Movements'
  } = {}
) {
  if (el.observer) el.observer.disconnect()
  el.innerHTML =
    '<div class="chartKey">' +
    (legendOn ? legend(labels, line) : '') +
    '<span>' +
    esc(unit) +
    '</span></div><svg class="chart" role="img" aria-label="' +
    esc(title) +
    '"></svg>' +
    detail(
      'View chart data',
      table(
        title,
        ['Category', ...labels],
        rows.map((r) => r.map(esc))
      )
    )
  if (!rows.length) {
    el.innerHTML = empty('No data in this period.')
    return
  }
  const svg = d3.select(el.querySelector('svg'))
  el.classList.add('plot')
  const hint = d3
    .select(el)
    .append('div')
    .attr('class', 'chartHint')
    .attr('hidden', '')
  function plot() {
    const w = el.clientWidth
    if (!w) return
    const h = height
    const small = w < 470
    const l = small ? 33 : 43
    const r = 13
    const top = 27
    const base = h - 34
    svg.selectAll('*').remove()
    svg.attr('viewBox', '0 0 ' + w + ' ' + h)
    svg.append('title').text(title)
    const x = d3
      .scaleBand()
      .domain(rows.map((r) => r[0]))
      .range([l, w - r])
      .paddingInner(0.28)
      .paddingOuter(0.14)
    const y = d3
      .scaleLinear()
      .domain([
        0,
        Math.max(
          1,
          d3.max(rows, (r) => Math.max(...r.slice(1)))
        )
      ])
      .nice(5)
      .range([base, top])
    const group = d3
      .scaleBand()
      .domain(series)
      .range([0, x.bandwidth()])
      .padding(0.12)
    const ticks = y.ticks(5).filter(Number.isInteger)
    for (const v of ticks) {
      svg
        .append('line')
        .attr('x1', l)
        .attr('x2', w - r)
        .attr('y1', y(v))
        .attr('y2', y(v))
        .attr('stroke', '#dbe5e9')
        .attr('stroke-dasharray', v ? '3 3' : '0')
      svg
        .append('text')
        .attr('x', l - 8)
        .attr('y', y(v) + 4)
        .attr('text-anchor', 'end')
        .text(fmt(v))
    }
    rows.forEach((row, i) => {
      if (i % Math.max(1, Math.ceil((rows.length * 62) / w)) === 0) {
        svg
          .append('text')
          .attr('x', x(row[0]) + x.bandwidth() / 2)
          .attr('y', base + 22)
          .attr('text-anchor', 'middle')
          .text(row[0])
      }
    })
    series.forEach((name, j) => {
      const centre = (row) =>
        x(row[0]) +
        (line ? x.bandwidth() / 2 : group(name) + group.bandwidth() / 2)
      if (line) {
        svg
          .append('path')
          .attr(
            'd',
            d3
              .line()
              .x(centre)
              .y((row) => y(row[j + 1]))(rows)
          )
          .attr('fill', 'none')
          .attr('stroke', colors[j])
          .attr('stroke-width', 2.6)
          .attr('stroke-linejoin', 'round')
          .attr('stroke-dasharray', j === 1 ? '7 4' : j === 2 ? '2 4' : 'none')
      }
      rows.forEach((row) => {
        const v = row[j + 1]
        const cx = centre(row)
        const cy = y(v)
        const bw = Math.min(49, group.bandwidth())
        const label = row[0] + ' · ' + labels[j] + ' · ' + fmt(v)
        const g = svg.append('g').attr('aria-label', label).attr('role', 'img')
        g.append('title').text(label)
        if (line) {
          g.append('path')
            .attr(
              'd',
              d3
                .symbol()
                .type([d3.symbolCircle, d3.symbolSquare, d3.symbolTriangle][j])
                .size(rows.length > 30 ? 10 : 62)()
            )
            .attr('transform', 'translate(' + cx + ',' + cy + ')')
            .attr('fill', colors[j])
            .attr('stroke', 'white')
            .attr('stroke-width', 1.6)
        } else {
          g.append('rect')
            .attr('x', cx - bw / 2)
            .attr('y', cy)
            .attr('width', bw)
            .attr('height', base - cy)
            .attr('rx', Math.min(bw / 5, 4))
            .attr('fill', colors[j])
        }
        if (
          line ? rows.length * 50 < w && series.length <= 2 : group.step() > 28
        ) {
          g.append('text')
            .attr('class', 'val')
            .attr('x', cx)
            .attr(
              'y',
              cy +
                (line &&
                series.length === 2 &&
                j === 0 &&
                row[1] < row[2] &&
                cy < base - 22
                  ? 21
                  : -11)
            )
            .attr('text-anchor', 'middle')
            .text(fmt(v))
        }
      })
    })
    const cursor = svg
      .insert('line', 'g')
      .attr('y1', top)
      .attr('y2', base)
      .attr('stroke', '#546a79')
      .attr('stroke-dasharray', '3 3')
      .attr('visibility', 'hidden')
    const hide = () => {
      hint.attr('hidden', '')
      cursor.attr('visibility', 'hidden')
    }
    let ix = 0
    function inspect(i) {
      ix = Math.max(0, Math.min(rows.length - 1, i))
      const row = rows[ix]
      const cx = x(row[0]) + x.bandwidth() / 2
      cursor.attr('visibility', 'visible').attr('x1', cx).attr('x2', cx)
      hint
        .attr('hidden', null)
        .html(
          '<strong>' +
            esc(row[0]) +
            '</strong>' +
            labels
              .map(
                (s, k) =>
                  '<div>' + esc(s) + ' <b>' + fmt(row[k + 1]) + '</b></div>'
              )
              .join('')
        )
      hint.style(
        'left',
        Math.max(
          0,
          Math.min(
            w - hint.node().offsetWidth,
            cx > w / 2 ? cx - hint.node().offsetWidth - 12 : cx + 12
          )
        ) + 'px'
      )
    }
    hint.on('pointerleave', hide)
    el.dismissHint = hide
    svg
      .attr('tabindex', 0)
      .attr(
        'aria-label',
        title +
          '. Use the left and right arrow keys to inspect values. Tabular data follows.'
      )
      .on('pointermove', (e) =>
        inspect(Math.floor((d3.pointer(e)[0] - l) / x.step()))
      )
      .on('pointerleave', (e) => {
        if (!hint.node().contains(e.relatedTarget)) hide()
      })
      .on('focus', () => {
        inspect(ix)
        $('notice').textContent =
          rows[ix][0] +
          ' ' +
          labels.map((s, i) => s + ' ' + rows[ix][i + 1]).join(', ')
      })
      .on('blur', hide)
      .on('keydown', (e) => {
        if (e.key === 'Escape') hide()
        if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.preventDefault()
          inspect(ix + (e.key === 'ArrowRight' ? 1 : -1))
          $('notice').textContent =
            rows[ix][0] +
            ' ' +
            labels.map((s, i) => s + ' ' + rows[ix][i + 1]).join(', ')
        }
      })
  }
  el.observer = new ResizeObserver(plot)
  el.observer.observe(el)
  plot()
}
function plotData(el, c, title, options) {
  chart(
    el,
    c.rows.map((r) => [r[c.category], ...c.series.map((s) => r[s] || 0)]),
    c.series,
    title,
    options
  )
}
const scope = (cph, name) =>
  '<b>CPH ' + esc(cph) + '</b> &nbsp;·&nbsp; ' + esc(name)
widget(
  'get_location_details',
  () => api(H, 'raw'),
  (h, el) => {
    model.h = h
    el.innerHTML =
      '<div class="meta"><b>CPH ' +
      esc(h.cph) +
      '</b><span class="tag">' +
      esc(h.status) +
      '</span><span>' +
      esc(h.keeper.name) +
      '</span></div>'
    $('asof').textContent = 'Data as at ' + date(h.lastModified)
    $('stockContext').innerHTML = $('vitalContext').innerHTML = scope(
      h.cph,
      h.name
    )
  }
)
function holdingFacts(h) {
  return facts([
    ['Holding number', h.cph],
    ['Holding type', h.holdingType],
    ['CPH type', h.cphType],
    ['Status', h.status],
    ['Active from', date(h.effectiveFrom)],
    ['End date', date(h.effectiveTo)],
    ['Licence', h.licence],
    ['Map reference', h.mapReference],
    [
      'Eastings / northings',
      h.eastings && h.northings ? h.eastings + ' / ' + h.northings : null
    ],
    ['Keeper', h.keeper.name],
    ['Address', h.keeper.address],
    ['Telephone', h.keeper.telephone],
    ['Email', h.keeper.email],
    ['Local authority', h.localAuthority],
    ['Last update', date(h.lastModified)],
    ['Alternative identifiers', h.alternativeIdentifiers?.join(', ')]
  ])
}
$('holdingInfo')?.addEventListener('click', () => {
  dialog('Holding details', '')
  widget(
    'get_movement',
    () => api(H, 'raw'),
    (h, el) =>
      (el.innerHTML =
        holdingFacts(h) + act('linked', '', 'View linked holdings'))
  )
})
widget(
  'get_location_stock_total',
  () => api(H, 'raw'),
  (h, el) => {
    el.innerHTML = Object.entries(animals)
      .map(([s, [label]]) => {
        const a = h.stockBySpecies.find((v) => v.species === s)
        return (
          '<button data-act="species" data-value="' +
          s +
          '">' +
          portrait(s) +
          '<span class="metricText"><b>' +
          label +
          '</b><strong class="' +
          (a ? '' : 'na') +
          '">' +
          (a ? fmt(a.numberOfAnimals) : '—') +
          '</strong><small>' +
          (a
            ? a.isEstimate
              ? 'Estimated stock'
              : 'Current stock'
            : 'Not recorded') +
          '</small></span><span class="sr">View stock details</span></button>'
        )
      })
      .join('')
  }
)
function health(d) {
  return facts([
    ['CI enforcement', d.enforcement],
    ['In force since', date(d.enforced)],
    ['Restriction', d.restriction],
    ['In force since', date(d.restricted)],
    ['BVD status', d.bvd],
    ['BVD last updated', date(d.updated)]
  ])
}
widget(
  'get_location_keeper',
  () => api(H, 'raw'),
  (h, el) => {
    el.innerHTML =
      '<h3>Holding and keeper information</h3>' +
      holdingFacts(h) +
      '<div id="health"></div>'
    widget(
      'health',
      extra,
      (d, n) =>
        (n.innerHTML = detail('Health and restrictions', health(d.health)))
    )
  }
)
widget(
  'get_location_herds',
  () => api(H, 'raw'),
  (h, el) => {
    el.innerHTML =
      '<div class="head"><h3>Herds and flocks</h3>' +
      act('linked', '', 'Linked holdings →') +
      '</div><div class="filters">' +
      input(
        'herdSearch',
        'Holding, keeper, address or herd mark',
        '',
        'search'
      ) +
      select('herdSpecies', 'Species', Object.keys(animals)) +
      '</div><div id="herds"></div>'
    function draw() {
      const q = $('herdSearch').value.trim().toLowerCase()
      const rows = h.herds.filter(
        (a) =>
          (!$('herdSpecies').value || a.species === $('herdSpecies').value) &&
          [h.cph, h.name, h.keeper.name, h.keeper.address, a.herdMark].some(
            (v) => v && v.toLowerCase().includes(q)
          )
      )
      $('herds').innerHTML = table(
        'Herds and flocks',
        ['Mark', 'Species', 'Status', 'Purpose', 'Male', 'Female', 'Archived'],
        rows.map((a) => [
          esc(a.herdMark),
          act('species', a.species, a.species),
          pill(a.status),
          esc(a.productionPurpose),
          a.maleCount ?? '—',
          a.femaleCount ?? '—',
          date(a.archivedOn)
        ])
      )
    }
    $('herdSearch').oninput = $('herdSpecies').onchange = draw
    draw()
  }
)
function directionSummary(data, full = false, prefix = '') {
  return data.directions
    .map((d, i) => {
      const on = d.movementDirection === 'ON'
      const context =
        (prefix ? 'Overview' : 'Movements') +
        (on ? ' · moves on' : ' · moves off')
      return (
        '<h4 id="' +
        prefix +
        'get_movement_summary_' +
        (on ? 'on' : 'off') +
        '">' +
        dot(colors[i], on ? ' Moves on' : ' Moves off') +
        ' · ' +
        fmt(d.numberOfMovements) +
        ' moves · ' +
        fmt(d.numberOfAnimals) +
        ' animals</h4>' +
        table(
          context + ' by holding type',
          ['Holding type', ...(full ? ['Holdings'] : ['Moves', 'Animals'])],
          d.byHoldingType.map((r) => [
            esc(r.holdingType),
            ...(full
              ? [fmt(r.numberOfHoldings)]
              : [fmt(r.numberOfMovements), fmt(r.numberOfAnimals)])
          ])
        ) +
        (full
          ? detail(
              'Species and countries',
              table(
                context + ' by species',
                ['Species', 'Direct', on ? 'Imported' : 'Exported', 'Unknown'],
                d.bySpecies.map((s) => [
                  esc(s.species),
                  s.direct,
                  on ? s.imported : s.exported,
                  s.unknown
                ])
              ) +
                table(
                  context + ' by country',
                  ['From', 'To', 'Moves'],
                  d.byCountry.map((c) => [
                    esc(c.departureRegion),
                    esc(c.destinationRegion),
                    c.numberOfMovements
                  ])
                )
            )
          : '')
      )
    })
    .join('')
}
widget(
  'holdingBreakdown',
  () => api(H + '/movement-summary', 'raw'),
  (d, el) =>
    (el.innerHTML =
      '<h3>Movements by holding type</h3>' +
      directionSummary(d, false, 'overview_'))
)
widget(
  'get_movement_trends_direction',
  () => movementTrends(H + '/movement-trends'),
  (d, el) => {
    el.innerHTML = '<div id="trendPlot" class="chartBox"></div>'
    let lines = true
    const paint = () => {
      const ix = $('trend').selectedIndex
      const time = ix === 0 || ix === 2
      $('plotMode').hidden = !time
      $('plotMode').textContent = lines ? 'Show bars' : 'Show lines'
      seq.delete('trendPlot')
      if (ix === 3) {
        widget('trendPlot', extra, (e, n) =>
          chart(
            n,
            e.events,
            ['Bovine', 'Sheep', 'Goats'],
            'Events by species in the previous 12 months'
          )
        )
      } else {
        plotData($('trendPlot'), d.charts[ix], $('trend').value, {
          line: time && lines,
          labels:
            ix === 2 ? ['Sheep', 'Bovine', 'Goats'] : ['Moves on', 'Moves off']
        })
      }
    }
    $('plotMode').onclick = () => {
      lines = !lines
      paint()
    }
    $('trend').onchange = paint
    paint()
  }
)

const val = (id) => $(id)?.value || ''
const range = (v, p) =>
  (!val(p + 'From') && !val(p + 'To')) ||
  (!!v &&
    (!val(p + 'From') || v >= val(p + 'From')) &&
    (!val(p + 'To') || v <= val(p + 'To')))
const inverted = (p) => val(p + 'To') && val(p + 'From') > val(p + 'To')
const dateFields = (p) =>
  input(p + 'From', 'Departure from') +
  input(p + 'To', 'Departure to') +
  input(p + 'ArrFrom', 'Arrival from') +
  input(p + 'ArrTo', 'Arrival to')
function animalLink(a) {
  return a.type === 'Individual'
    ? act('animal', a.id, tagName(a.id))
    : esc(a.id)
}
function placeInfo(id, type) {
  const p = [
    ...(model.map?.points || []),
    ...(model.journey?.points || []),
    ...(model.history?.points || [])
  ].find((v) => v.id === id)
  return facts([
    ['CPH', id],
    ['Holding', p?.name],
    [
      'Type',
      p?.holdingType ?? type ?? (id === C ? model.h?.holdingType : null)
    ],
    ['Keeper', id === C ? model.h?.keeper?.name : null],
    ['Address', id === C ? model.h?.keeper?.address : null],
    ['Local authority', id === C ? model.h?.localAuthority : null],
    ['Country', p?.country]
  ])
}
function movementInfo(r) {
  return (
    facts([
      ['Event', r.event || 'Reported movement'],
      ['Status', r.status],
      ['Departure', date(r.date)],
      ['Arrival', r.arrival ? date(r.arrival) : 'Unconfirmed'],
      ['Direction', r.direction],
      ['Source', r.source || 'CADS'],
      ['Species', r.species],
      ['Animals', r.qty]
    ]) +
    (r.query ? '<p class="notice">' + esc(r.query) + '</p>' : '') +
    '<h3>Animals in movement</h3>' +
    table(
      'Animals in movement',
      [
        'Eartag or batch',
        'Type',
        'Species',
        'Reported',
        'Lot number',
        'Date',
        'Event ID'
      ],
      r.animals.map((a) => [
        animalLink(a),
        esc(a.type),
        esc(a.species),
        a.qty,
        esc(a.lot || '—'),
        date(r.date),
        esc(r.id)
      ])
    ) +
    '<h4>Departure holding</h4>' +
    placeInfo(r.from, r.direction === 'On' ? r.type : null) +
    '<h4>Destination holding</h4>' +
    placeInfo(r.to, r.direction === 'Off' ? r.type : null)
  )
}
function inspectMove(id) {
  const row =
    model.moves?.find((r) => r.id === id) ||
    model.history?.items.find((r) => r.id === id) ||
    model.journey?.movements.find((r) => r.id === id)
  if (!row) return
  dialog('Movement ' + id, '')
  widget(
    'get_movement',
    async () =>
      id.startsWith('MV-') ? (await api('/movements/' + id)).movement : row,
    (data, n) => (n.innerHTML = movementInfo(data))
  )
}
function indicators(d, el) {
  let threshold = d.threshold.value
  function draw() {
    el.innerHTML =
      '<div class="actions"><span class="tag ' +
      (d.count > threshold ? 'warn' : '') +
      '">' +
      d.year +
      ' · ' +
      fmt(d.count) +
      ' moves · ' +
      (d.count > threshold ? 'Above' : 'Within') +
      ' threshold of ' +
      fmt(threshold) +
      '</span><button id="setThreshold">Edit threshold</button></div>'
    $('setThreshold').onclick = () => {
      dialog(
        'Annual movement threshold',
        '<form id="rule" class="filters">' +
          input('limit', 'Number of movements', threshold, 'number') +
          '<button class="govuk-button primary">Apply</button></form><p class="muted">Applies until you reload this page.</p>'
      )
      $('limit').required = true
      $('limit').min = 0
      $('rule').onsubmit = (e) => {
        e.preventDefault()
        threshold = +$('limit').value
        $('detail').close()
        draw()
        $('setThreshold').focus()
        $('notice').textContent =
          'Threshold updated to ' + fmt(threshold) + ' movements.'
      }
    }
  }
  draw()
}
function loadAnnualMovements(base) {
  widget(
    'get_movement_trends',
    () => movementTrends(base + '/movement-trends'),
    (d, el) => {
      el.innerHTML =
        '<div class="head"><h3>Annual movements</h3><button type="button">Show bars</button></div><div class="chartBox"></div>'
      const button = el.querySelector('button')
      let line = true
      function paint() {
        button.textContent = line ? 'Show bars' : 'Show lines'
        plotData(el.lastChild, d.charts[0], 'Annual moves on and off', {
          line,
          labels: ['Moves on', 'Moves off']
        })
      }
      button.onclick = () => {
        line = !line
        paint()
      }
      paint()
    }
  )
}
function loadMovement(cph) {
  const base = cph === C ? H : M
  model.cph = cph
  model.active = null
  model.journey = null
  model.moves = null
  disposeMap('moveMap')
  widget(
    'movementTotals',
    () => api(base + '/movement-summary', 'raw'),
    (d, el) =>
      (el.innerHTML =
        '<h3>On and off movements</h3>' + directionSummary(d, base === M))
  )
  loadAnnualMovements(base)
  $('get_movement_indicators').hidden = base !== M
  if (base === M) {
    widget(
      'get_movement_indicators',
      () => api(M + '/movement-indicators'),
      indicators
    )
  }
  widget(
    'get_movement_map',
    () => (base === M ? api(M + '/movement-map') : journeys()),
    (d, el) => {
      model.journey = d
      el.innerHTML =
        '<div class="routeGrid">' +
        mapFrame(
          'moveMap',
          'Movement routes',
          routeKey(d.movements) +
            '<span>Arrows show travel direction</span><span>' +
            d.unmappedCount +
            ' unmapped holdings</span>'
        ) +
        '<div><div class="head"><h3>Journeys</h3><button id="fit">Show all routes</button></div><div class="journeys" id="journeys"></div></div></div>'
      createMap('moveMap', d.points, { select: focusRoute })
      $('fit').onclick = () => {
        model.active = null
        drawMoves()
      }
      drawMoves()
    }
  )
  widget(
    'get_location_movements',
    async () =>
      base === M
        ? (await api(M + '/movements')).items
        : (await journeys()).movements,
    (rows, el) => {
      model.moves = rows
      drawMoves()
    }
  )
}
function focusRoute(id) {
  model.active = model.active === id ? null : id
  drawMoves()
  const b = [...document.querySelectorAll('[data-route]')].find(
    (b) => b.dataset.route === id
  )
  if (b) {
    if (
      !document.fullscreenElement &&
      !document.querySelector('.mapShell.big')
    ) {
      b.focus({ preventScroll: true })
    }
    $('journeys').scrollTop = b.offsetTop - b.parentElement.offsetTop
  }
}
function drawMoves() {
  const bad = inverted('dep') || inverted('depArr')
  const filter = (r) =>
    !bad &&
    (!val('species') || r.species === val('species')) &&
    (!val('direction') || r.direction === val('direction')) &&
    (!val('pair') || r.status === val('pair')) &&
    (!val('kind') || r.animals.some((a) => a.type === val('kind'))) &&
    (!val('event') || (r.event || 'Reported movement') === val('event')) &&
    (!val('holdingType') || r.type === val('holdingType')) &&
    range(r.date, 'dep') &&
    range(r.arrival, 'depArr') &&
    [r.id, r.from, r.to, ...r.animals.map((a) => a.id)]
      .join(' ')
      .toLowerCase()
      .replaceAll(' ', '')
      .includes(val('search').toLowerCase().replaceAll(' ', ''))
  if ($('movementError')) $('movementError').hidden = !bad
  if (model.journey && $('journeys')) {
    const rows = sorted(model.journey.movements.filter(filter)).reverse()
    $('journeys').innerHTML =
      rows
        .map(
          (r) =>
            '<button data-route="' +
            esc(r.id) +
            '" style="--c:' +
            routeColor(r) +
            '" aria-pressed="' +
            (r.id === model.active) +
            '"><b>' +
            esc(r.direction) +
            ' · ' +
            r.qty +
            ' ' +
            esc(r.species) +
            '</b> &nbsp; ' +
            date(r.date) +
            '<small>' +
            esc(r.animals.map((a) => tagName(a.id)).join(', ')) +
            '</small><small>' +
            esc(r.from) +
            ' → ' +
            esc(r.to) +
            '</small>' +
            (r.id === model.active
              ? '<small>' + esc(r.id) + ' · ' + esc(r.status) + '</small>'
              : '') +
            '</button>'
        )
        .join('') || empty('No journeys match the filters.')
    routes('moveMap', rows, model.active)
  }
  if (!model.moves) return
  const list = sorted(model.moves.filter(filter)).reverse()
  $('get_location_movements').innerHTML =
    '<div class="head listHead"><h3>' +
    list.length +
    (list.length === 1 ? ' movement record · ' : ' movement records · ') +
    fmt(num(list, (r) => r.qty)) +
    (num(list, (r) => r.qty) === 1
      ? ' animal moved</h3>'
      : ' animals moved</h3>') +
    exportsFor('movement-records') +
    '</div><p class="infoLine">The records below are a selection of journeys. The annual totals cover all movements.</p>' +
    table(
      'Movement records',
      [
        'Event ID',
        'Direction',
        'Departure',
        'Arrival',
        'From',
        'To',
        'Species',
        'Reported',
        'Read',
        'Record type',
        'Status',
        'Event type',
        'Holding type'
      ],
      list.map((r) => [
        act('move', r.id, r.id),
        esc(r.direction),
        date(r.date),
        date(r.arrival),
        esc(r.from),
        esc(r.to),
        esc(r.species),
        fmt(r.qty),
        r.animals.filter((a) => a.type === 'Individual').length,
        esc(r.animals[0]?.type),
        pill(r.status),
        esc(r.event || 'Reported movement'),
        esc(r.type)
      ]),
      'movement-records'
    )
}
function filters(d, el) {
  $('moveContext').innerHTML = select(
    'moveHolding',
    'Movement holding (CPH)',
    [C, D],
    null
  )
  $('moveHolding').value = model.cph
  $('moveHolding').onchange = () => {
    $('moveFilters').reset()
    loadMovement(val('moveHolding'))
  }
  el.innerHTML =
    '<form id="moveFilters"><div class="filters">' +
    input('search', 'Eartag, batch, CPH or ID', '', 'search') +
    select('species', 'Species', uniq([...d.species, 'Deer'])) +
    select('direction', 'Direction', d.directions) +
    select('pair', 'Status', d.statuses) +
    select('kind', 'Record type', ['Individual', 'Batch']) +
    '</div><details><summary>Dates, event and holding type</summary><div class="filters">' +
    dateFields('dep') +
    select('event', 'Event type', ['Reported movement', 'Within business']) +
    select('holdingType', 'Holding type', d.holdingTypes) +
    '</div></details><p class="notice" id="movementError" role="alert" hidden>Each start date must be on or before its end date.</p></form>'
  $('moveFilters').onsubmit = (e) => e.preventDefault()
  $('moveFilters').oninput = () => {
    model.active = null
    drawMoves()
  }
  $('reset').onclick = () => {
    $('moveFilters').reset()
    model.active = null
    drawMoves()
  }
  if (params.has('species')) $('species').value = params.get('species')
  if (params.has('direction')) {
    $('direction').value = params.get('direction').split(' ')[0]
  }
  drawMoves()
}
function eventRows(a, h) {
  const rows = [
    {
      name: 'Birth',
      arrival: a.dob,
      to: a.birthCPH,
      reported: a.reported,
      id: 'Birth',
      status: 'Confirmed'
    },
    ...sorted(h.items).map((m) => ({
      ...m,
      name: m.event || 'Reported movement'
    }))
  ]
  if (a.death) {
    rows.push({
      name: a.deathType || 'Death',
      date: a.death,
      from: a.cph,
      status: 'Confirmed',
      id: a.deathType || 'Death',
      reported: a.deathReported
    })
  }
  return rows.map((e, i) => ({
    ...e,
    seq: i + 1,
    broken: i > 0 && rows[i - 1].to !== e.from,
    unmapped: [e.from, e.to]
      .filter(Boolean)
      .some((c) => !h.points.some((p) => p.id === c))
  }))
}
async function animalRecord(id) {
  if (id.startsWith('UK990000')) {
    const d = await extra()
    const a = d.cattle.find((a) => a.id === id)
    if (!a) throw Error('Unknown eartag')
    return {
      ...a,
      from: a.lastArrival || a.away?.at(-1)?.[1] || a.from,
      cph: a.lastCPH || C,
      asOf: d.asOf,
      registrationStatus: d.registration.status,
      version: d.registration.version,
      health: {
        enforcement: 'No enforcement',
        restriction: 'Not restricted',
        bvd: 'Unknown'
      },
      calves: d.cattle.filter((c) => c.dam === id),
      residency:
        days(
          a.lastArrival || a.away?.at(-1)?.[1] || a.from,
          a.death || d.asOf
        ) + 1
    }
  }
  const d = await api('/animals/' + id, 'raw')
  const a = d.animalDetails.animalDetail
  return {
    id,
    species: a.species,
    breed: a.breedCode.breedName,
    sex: a.sex,
    status: a.state,
    dob: a.birthDate,
    from: a.dateOnCPH,
    cph: a.currentLocation.fullIdentifier,
    asOf: d.asOf,
    calves: [],
    offspring: d.offspringCount,
    residency: d.residencyDays,
    passport: d.passportHistory
  }
}
async function animalHistoryFor(id) {
  if (!id.startsWith('UK990000')) return api('/animals/' + id + '/movements')
  const d = await journeys()
  const a = await animalRecord(id)
  if (d.life?.id === id) {
    return { ...d.life, birth: { date: a.dob, holdingId: a.birthCPH } }
  }
  return {
    points: d.points,
    items: d.movements.filter((r) => r.animals.some((a) => a.id === id)),
    birth: { date: a.dob, holdingId: a.birthCPH }
  }
}
function showAnimal(id) {
  if (!id) return
  $('animal').value = id
  model.liveStep = null
  disposeMap('animalMap')
  model.history = null
  const record = () => animalRecord(id)
  const hist = () => animalHistoryFor(id)
  const both = async () => {
    const [a, h] = await Promise.all([record(), hist()])
    return [{ ...a, birthCPH: h.birth.holdingId }, h]
  }
  widget('lifeStory', both, lifetime)
  widget('get_animal_details', record, (a, el) => {
    el.innerHTML =
      '<div class="head"><h3>' +
      esc(tagName(id)) +
      '</h3>' +
      pill(a.status) +
      '</div>' +
      facts([
        ['Species / breed', a.species + ' · ' + a.breed],
        ['Sex', a.sex],
        ['Date of birth', date(a.dob)],
        [a.deathType ? 'Date of slaughter' : 'Date of death', date(a.death)],
        ['Imported from', a.importedFrom],
        ['Calves', a.offspring ?? a.calves.length],
        [
          'Age at ' +
            (a.deathType ? 'slaughter' : a.death ? 'death' : 'last update'),
          fmt(days(a.dob, a.death || a.asOf.slice(0, 10))) + ' days'
        ],
        ['Last known CPH', a.cph],
        ['Arrival date', date(a.from)],
        ['Residency', fmt(a.residency) + ' days']
      ]) +
      '<div id="animalHoldings"></div>' +
      detail(
        'Parentage and registration',
        facts([
          ['Genetic dam', a.dam],
          ['Surrogate dam', a.surrogate],
          ['Sire', a.sire],
          ['Registration', a.registration],
          ['Status', a.registrationStatus],
          ['Passport version', a.version],
          ['Passport / retag history', a.passport],
          ['Health certificate', a.certificate]
        ])
      ) +
      detail('Health and enforcement restrictions', health(a.health || {}))
    widget('animalHoldings', hist, (h, n) => {
      const last = sorted(h.items).at(-1)
      n.innerHTML = detail(
        'Birth and last known holdings',
        '<h4>Birth holding</h4>' +
          placeInfo(h.birth.holdingId) +
          '<h4>Last known holding</h4>' +
          placeInfo(a.cph) +
          facts([
            ['Movement status', last?.status],
            [
              'Holdings visited',
              uniq(
                [
                  h.birth.holdingId,
                  ...h.items.flatMap((m) => [m.from, m.to])
                ].filter(Boolean)
              ).length
            ]
          ])
      )
    })
  })
  widget('get_animal_movements_map', both, ([a, h], el) => {
    const points = h.points
      .filter((p) =>
        [
          h.birth.holdingId,
          a.cph,
          ...h.items.flatMap((r) => [r.from, r.to])
        ].includes(p.id)
      )
      .map((p) => ({
        ...p,
        birth: h.birth.holdingId === p.id,
        death: a.death && p.id === a.cph
      }))
    el.innerHTML = mapFrame(
      'animalMap',
      'Animal journey',
      dot(pinColors.birth, 'Birth') +
        dot(pinColors.death, a.deathType || 'Death') +
        routeKey(h.items) +
        '<span>' +
        h.items.length +
        ' moves · ' +
        points.length +
        ' mapped holdings</span>'
    )
    const obj = createMap('animalMap', points, { select: inspectMove })
    if (!obj) return
    routes('animalMap', h.items, model.liveStep)
  })
  widget('get_animal_movements_table', both, ([a, h], el) => {
    model.history = h
    const all = eventRows(a, h)
    el.innerHTML =
      '<div class="head"><h3>Event history</h3>' +
      exportsFor('events') +
      '</div>' +
      detail(
        'Filter by departure and arrival dates',
        '<div class="filters" id="eventDates">' +
          dateFields('ev') +
          '<button id="resetEvents">Reset</button></div>'
      ) +
      '<div id="eventsArea"></div>'
    function refresh() {
      const rows = all.filter(
        (r) => range(r.date, 'ev') && range(r.arrival, 'ev')
      )
      document
        .querySelectorAll('[data-export="events"]')
        .forEach((b) => (b.disabled = !!(inverted('ev') || inverted('evArr'))))
      $('eventsArea').innerHTML =
        inverted('ev') || inverted('evArr')
          ? empty('Check the order of the dates.')
          : '<p class="infoLine">' +
            rows.filter((r) => r.unmapped).length +
            ' unmapped events · ' +
            rows.filter((r) => r.broken).length +
            ' breaks in the sequence</p>' +
            table(
              'Animal event history',
              [
                'Seq.',
                'Event',
                'Departure',
                'From',
                'Arrival',
                'To',
                'Status',
                'Source',
                'Event ID',
                'Lot',
                'Reported',
                'Checks'
              ],
              rows.map((e) => [
                e.seq,
                e.animals ? act('move', e.id, e.name) : esc(e.name),
                date(e.date),
                esc(e.from || '—'),
                date(e.arrival),
                esc(e.to || '—'),
                pill(e.status),
                esc(e.source || 'CADS'),
                esc(e.id),
                esc(e.lot || '—'),
                date(e.reported),
                e.broken ? 'Broken sequence' : e.unmapped ? 'Unmapped' : '—'
              ]),
              'events'
            )
    }
    $('eventDates').onchange = refresh
    $('resetEvents').onclick = () => {
      $('eventDates')
        .querySelectorAll('input')
        .forEach((i) => (i.value = ''))
      refresh()
    }
    refresh()
  })
  widget('get_animal_movements_chart', hist, (h, n) => {
    n.innerHTML = '<h3>Moves by year</h3><div class="chartBox"></div>'
    const counts = d3.rollup(
      sorted(h.items),
      (a) => a.length,
      (r) => r.date.slice(0, 4)
    )
    const years = [...counts.keys()]
    const annual =
      h.id && years.length
        ? d3
            .range(+h.birth.date.slice(0, 4), +years.at(-1) + 1)
            .map((y) => [String(y), counts.get(String(y)) || 0])
        : [...counts]
    chart(n.lastChild, annual, ['Moves'], 'Animal moves by year', {
      height: 175,
      legendOn: false
    })
  })
  widget('calving', record, calving)
}
function calving(a, n) {
  n.innerHTML = '<h3>Calving history</h3>'
  if (!a.calves.length) {
    n.innerHTML += empty(
      a.sex === 'Male'
        ? 'Not applicable to this animal.'
        : 'No calf records available for this animal.'
    )
    return
  }
  const births = uniq(a.calves.map((c) => c.dob)).sort()
  const interval = (c) => {
    const i = births.indexOf(c.dob)
    return i > 0 ? days(births[i - 1], c.dob) : null
  }
  n.innerHTML +=
    '<div class="duo"><div><h4>Calves by year</h4><div id="calfYear"></div></div><div><h4>Calving interval in days</h4><div id="interval"></div></div></div><div class="head"><h4>Calf details</h4>' +
    exportsFor('calves') +
    '</div>' +
    table(
      'Calf details',
      [
        'Eartag',
        'Breed',
        'Sex',
        'Born',
        'Birth type',
        'Multiple',
        'Dam age (days)',
        'Interval (days)',
        'Status',
        'Died'
      ],
      a.calves.map((c) => [
        animalLink(c),
        esc(c.breed),
        esc(c.sex),
        date(c.dob),
        'Genetic',
        a.calves.filter((k) => k.dob === c.dob).length > 1 ? 'Yes' : 'No',
        days(a.dob, c.dob),
        interval(c) ?? '—',
        pill(c.status),
        date(c.death)
      ]),
      'calves'
    ) +
    detail(
      'Calf birth and last known holdings',
      table(
        'Calf locations',
        ['Calf', 'Birth CPH', 'Last known CPH', 'Arrival', 'Keeper'],
        a.calves.map((c) => [
          animalLink(c),
          esc(c.birthCPH),
          C,
          date(c.from),
          esc(model.h?.keeper.name)
        ])
      ) + placeInfo(C)
    )
  chart(
    $('calfYear'),
    [
      ...d3.rollup(
        a.calves,
        (d) => d.length,
        (r) => r.dob.slice(0, 4)
      )
    ],
    ['Calves'],
    'Calves by year',
    { height: 170, legendOn: false }
  )
  chart(
    $('interval'),
    births.slice(1).map((d, i) => [d.slice(0, 4), days(births[i], d)]),
    ['Days'],
    'Days between calvings',
    { line: true, height: 170, legendOn: false }
  )
}

function vitalReport(d, el) {
  el.innerHTML =
    '<form class="filters" id="vitalFilters">' +
    input('vFrom', 'Event from') +
    input('vTo', 'Event to', d.asOf) +
    select('vSpecies', 'Species', Object.keys(animals)) +
    select('vPeriod', 'Group by', ['Year', 'Month'], null) +
    '<button type="reset">Reset</button></form><div id="vBody"></div>'
  function render() {
    const area = $('vBody')
    const monthly = val('vPeriod') === 'Month'
    if (inverted('v')) {
      area.innerHTML = empty(
        'The start date must be on or before the end date.'
      )
      return
    }
    if (val('vSpecies') && val('vSpecies') !== 'Cattle') {
      area.innerHTML = empty(
        'Individual birth and death records are available for bovine animals only.'
      )
      return
    }
    area.innerHTML =
      '<div class="duo"><div id="birthList"></div><div id="deathList"></div></div>'
    for (const [kind, key, reported, title] of [
      ['birth', 'dob', 'reported', 'Births'],
      ['death', 'death', 'deathReported', 'Deaths']
    ]) {
      const rows = d.cattle
        .filter(
          (a) =>
            a[key] &&
            range(a[key], 'v') &&
            (kind === 'death' ? (a.lastCPH || C) === C : a.birthCPH === C)
        )
        .sort((a, b) => b[key].localeCompare(a[key]))
      const avg = d3.mean(
        rows.filter((a) => a[reported]),
        (a) => days(a[key], a[reported])
      )
      const n = $(kind + 'List')
      n.innerHTML =
        '<div class="head"><h3>' +
        title +
        ' · ' +
        rows.length +
        '</h3>' +
        exportsFor(kind + 's') +
        '</div><p class="infoLine">Average time to report · ' +
        (avg != null ? avg.toFixed(1) + ' days' : '—') +
        '</p><div id="' +
        kind +
        'Chart"></div>' +
        table(
          title,
          [
            'Eartag',
            'Breed',
            'Sex',
            'Date of birth',
            ...(kind === 'death' ? ['Date of death'] : []),
            'Reported',
            'Days to report',
            'Genetic dam'
          ],
          rows.map((a) => [
            animalLink(a),
            esc(a.breed),
            esc(a.sex),
            date(a.dob),
            ...(kind === 'death' ? [date(a.death)] : []),
            date(a[reported]),
            a[reported] ? days(a[key], a[reported]) : '—',
            esc(a.dam || '—')
          ]),
          kind + 's'
        )
      const count = d3.rollup(
        rows,
        (g) => g.length,
        (a) => a[key].slice(0, monthly ? 7 : 4)
      )
      const interval = monthly ? d3.utcMonth : d3.utcYear
      const domain = d.cattle.map((a) => a.dob).sort()
      const start = new Date(val('vFrom') || domain[0])
      const end = new Date(val('vTo') || d.asOf)
      const times = interval.range(
        interval.floor(new Date(Math.max(+start, +new Date(domain[0])))),
        interval.offset(
          interval.floor(new Date(Math.min(+end, +new Date(d.asOf)))),
          1
        )
      )
      const data = times.map((t) => [
        t.toISOString().slice(0, monthly ? 7 : 4),
        count.get(t.toISOString().slice(0, monthly ? 7 : 4)) || 0
      ])
      chart(
        $(kind + 'Chart'),
        data,
        [title],
        title + ' by ' + val('vPeriod').toLowerCase(),
        {
          height: 200,
          legendOn: false,
          line: monthly
        }
      )
    }
  }
  $('vitalFilters').onchange = render
  $('vitalFilters').onreset = () => queueMicrotask(render)
  render()
}
function distribution(label, list, key) {
  const groups = [
    ...d3.rollup(
      list,
      (g) => num(g, (a) => a.qty),
      (a) => key(a) || 'Unknown'
    )
  ]
  const max = d3.max(groups, (g) => g[1])
  return (
    '<div><h4>' +
    esc(label) +
    '</h4>' +
    groups
      .map(
        ([name, q]) =>
          '<div class="miniChart"><span>' +
          esc(name) +
          '</span><i style="width:' +
          (q / max) * 40 +
          '%"></i><b>' +
          fmt(q) +
          '</b></div>'
      )
      .join('') +
    '</div>'
  )
}
function stockReport([d, h], el) {
  const estimates = h.stockBySpecies
    .filter((x) => x.isEstimate)
    .map((a) => ({
      species: a.species,
      qty: a.numberOfAnimals,
      id: 'Estimate',
      type: 'Estimate',
      event: 'Stock estimate'
    }))
  const register = [...d.cattle, ...estimates]
  el.innerHTML =
    '<form id="stockFilters"><div class="filters">' +
    input('stockDate', 'Stock as at', d.asOf) +
    select('stockSpecies', 'Species', Object.keys(animals)) +
    select('stockEvent', 'Event type', uniq(register.map((a) => a.event))) +
    select('stockBreed', 'Breed', uniq(d.cattle.map((a) => a.breed)).sort()) +
    '<button type="reset">Reset filters</button></div>' +
    detail(
      'Age and arrival date',
      '<div class="filters">' +
        input('ageMin', 'Minimum age (days)', '', 'number') +
        input('ageMax', 'Maximum age (days)', '', 'number') +
        input('since', 'Moved on since') +
        '</div>'
    ) +
    '</form><div id="stockBody"></div>'
  $('stockDate').max = d.asOf
  $('ageMin').min = $('ageMax').min = '0'
  function render() {
    const area = $('stockBody')
    const asAt = val('stockDate')
    const s = val('stockSpecies')
    if (
      !asAt ||
      asAt > d.asOf ||
      !$('stockFilters').checkValidity() ||
      (val('ageMax') && +val('ageMin') > +val('ageMax'))
    ) {
      area.innerHTML = empty(
        'Check the date and age range. The latest stock date is ' +
          date(d.asOf) +
          '.'
      )
      return
    }
    function at(t) {
      return register.filter(
        (a) =>
          (!s || s === a.species) &&
          (!val('stockBreed') || val('stockBreed') === a.breed) &&
          (!val('stockEvent') || val('stockEvent') === a.event) &&
          (!val('since') || a.from >= val('since')) &&
          (a.type === 'Estimate'
            ? t === d.asOf
            : a.from <= t &&
              (!a.to || a.to > t) &&
              !(a.away || []).some(([off, on]) => off <= t && t < on)) &&
          (!val('ageMin') || days(a.dob, t) >= +val('ageMin')) &&
          (!val('ageMax') || days(a.dob, t) <= +val('ageMax'))
      )
    }
    const rows = at(asAt)
    const current = at(d.asOf)
    const age = (a) => days(a.dob, asAt)
    const band = (a) =>
      !a.dob
        ? 'Unknown'
        : age(a) < 365
          ? 'Under 1 year'
          : age(a) < 730
            ? '1–2 years'
            : age(a) < 1826
              ? '2–5 years'
              : '5+ years'
    const count = (xs) => (xs.length ? fmt(num(xs, (a) => a.qty)) : '—')
    area.innerHTML =
      '<div class="head gapTop"><h3>' +
      count(rows) +
      ' as at ' +
      date(asAt) +
      ' · ' +
      count(current) +
      ' current</h3>' +
      (rows.length ? exportsFor('register') : '') +
      '</div>' +
      '<p class="infoLine">Individual bovine records include dates. Sheep and goat estimates apply only to ' +
      date(d.asOf) +
      '.</p>' +
      (rows.length
        ? '<div class="three">' +
          distribution('Sex and breed', rows, (a) =>
            a.sex ? a.sex + ' · ' + a.breed : 'Unclassified'
          ) +
          distribution('Age band', rows, band) +
          distribution('Event type', rows, (a) => a.event) +
          '</div>' +
          table(
            'Stock register',
            [
              'Eartag or estimate',
              'Species',
              'Animals',
              'Breed',
              'Sex',
              'Date of birth',
              'Age (days)',
              'Registration',
              'Genetic dam',
              'Surrogate dam',
              'Sire',
              'Event',
              'On date',
              'Off date'
            ],
            rows.map((a) => [
              animalLink(a),
              esc(a.species),
              fmt(a.qty),
              esc(a.breed || '—'),
              esc(a.sex || '—'),
              date(a.dob),
              a.dob ? fmt(age(a)) : '—',
              esc(a.registration || '—'),
              esc(a.dam || '—'),
              esc(a.surrogate || '—'),
              esc(a.sire || '—'),
              esc(a.event),
              date(a.from),
              date(a.to)
            ]),
            'register'
          )
        : empty(
            s === 'Deer'
              ? 'No deer count has been recorded for this holding.'
              : 'No matching stock records.'
          ))
  }
  $('stockFilters').onchange = render
  $('stockFilters').onreset = () => queueMicrotask(render)
  model.filterStock = (s) => {
    $('stockFilters').reset()
    $('stockSpecies').value = s
    render()
  }
  model.filterStock(model.stockSelection || '')
}
function registerHistory(d, el) {
  el.innerHTML =
    '<div class="head"><h3>Historical stock and passing batches</h3>' +
    exportsFor('batchRecords') +
    '</div><p class="infoLine">These are separate stock observations. They are excluded from the register totals above.</p><form class="filters" id="batchFilters">' +
    input('bFrom', 'Present from') +
    input('bTo', 'Present to') +
    select('bSpecies', 'Species', uniq(d.items.map((a) => a.species))) +
    '<label><input type="checkbox" checked id="through"> Include passing batches</label><button type="reset">Reset</button></form><div id="batchBody"></div>'
  function render() {
    const rows = d.items.filter(
      (a) =>
        (!val('bSpecies') || val('bSpecies') === a.species) &&
        ($('through').checked || !a.type.includes('passing')) &&
        (!val('bFrom') || !a.to || a.to >= val('bFrom')) &&
        (!val('bTo') || a.from <= val('bTo'))
    )
    document
      .querySelectorAll('[data-export="batchRecords"]')
      .forEach((b) => (b.disabled = !!inverted('b')))
    $('batchBody').innerHTML = inverted('b')
      ? empty('Check the order of the dates.')
      : table(
          'Historical observations',
          [
            'Identifier',
            'Species',
            'Record type',
            'Animals',
            'On date',
            'Off date'
          ],
          rows.map((a) => [
            animalLink(a),
            esc(a.species),
            esc(a.type),
            fmt(a.qty),
            date(a.from),
            date(a.to)
          ]),
          'batchRecords'
        )
  }
  $('batchFilters').onchange = render
  $('batchFilters').onreset = () => queueMicrotask(render)
  render()
}
function jump(id) {
  if ($('detail').open) $('detail').close()
  $(id).focus({ preventScroll: true })
  $(id).scrollIntoView({ block: 'start' })
}
// Announce short summaries from persistent live regions, without reading whole tables.
let announcement
function reportChange(e) {
  const control = e.target
  const area = control.closest(
    '#moveFilters,#vitalFilters,#stockFilters,#batchFilters,#eventDates,#directory,#get_location_herds,#tagPicker,#moveContext'
  )
  if (!area && !['reset', 'resetEvents'].includes(control.id)) return
  clearTimeout(announcement)
  announcement = setTimeout(() => {
    const region =
      area?.id || (control.id === 'resetEvents' ? 'eventDates' : 'moveFilters')
    const read = (selector) =>
      [...document.querySelectorAll(selector)]
        .map((n) => n.textContent.trim())
        .join('. ')
    const count = (selector) =>
      document.querySelectorAll(selector + ' tbody tr').length
    const summaries = {
      moveFilters:
        read('#movementError:not([hidden])') ||
        read('#get_location_movements h3'),
      moveContext: read('#get_location_movements h3'),
      stockFilters: read('#stockBody .empty') || read('#stockBody h3'),
      vitalFilters: read('#vBody>.empty') || read('#vBody h3'),
      eventDates:
        read('#eventsArea .empty') || count('#events') + ' animal events',
      batchFilters:
        read('#batchBody .empty') ||
        count('#batchRecords') + ' historical stock records',
      directory: read('#results h3'),
      get_location_herds: count('#herds') + ' matching herds or flocks',
      tagPicker: read('#get_animal_details .head')
    }
    if (summaries[region]) {
      $(region === 'directory' ? 'dialogNotice' : 'notice').textContent =
        summaries[region]
    }
  }, 350)
}
function initReport() {
  for (const event of ['input', 'change', 'reset']) {
    document.addEventListener(event, reportChange)
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('#reset,#resetEvents')) reportChange(e)
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.plot').forEach((el) => el.dismissHint?.())
    }
  })
  loadMovement(params.get('cph') === D || params.has('movement') ? D : C)
  widget(
    'get_movement_filters',
    () => api('/reference-data/movement-filters'),
    filters
  )
  widget('vitalReport', extra, vitalReport)
  widget(
    'get_location_stock',
    () => Promise.all([extra(), api(H, 'raw')]),
    stockReport
  )
  widget('observations', () => api(H + '/stock'), registerHistory)
  widget(
    'tagPicker',
    () => Promise.all([extra(), json('api/routes.json')]),
    ([d, routes], n) => {
      const ids = [
        d.featured,
        ...d.cattle.map((a) => a.id).filter((x) => x !== d.featured),
        ...Object.keys(routes)
          .filter((r) => /^\/animals\/[^/]+$/.test(r))
          .map((r) => r.split('/').at(-1))
      ]
      n.innerHTML =
        '<label class="govuk-label inline">Eartag<select class="govuk-select" id="animal">' +
        ids
          .map(
            (id) =>
              '<option value="' +
              esc(id) +
              '">' +
              esc(tagName(id)) +
              (id === d.featured ? ' · Birth to slaughter' : '') +
              '</option>'
          )
          .join('') +
        '</select></label>'
      $('animal').onchange = () => showAnimal(val('animal'))
      const id = model.requestTag || params.get('eartag')
      showAnimal(ids.includes(id) ? id : ids[0])
    }
  )
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    const { act, value: v, route, export: id, type } = b.dataset
    if (id && $(id)) download(id, type)
    if (route) focusRoute(route)
    if (act === 'species') {
      model.stockSelection = v
      model.filterStock?.(v)
      jump('stock')
    }
    if (act === 'animal') {
      model.requestTag = v
      if ($('animal')) showAnimal(v)
      jump('animals')
    }
    if (act === 'move') inspectMove(v)
    if (act === 'holding') {
      jump('overview')
      $('holdingInfo').click()
    }
    if (act === 'viewMovements') {
      jump('movements')
      if ($('moveHolding')) {
        $('moveHolding').value = v
        $('moveHolding').dispatchEvent(new Event('change'))
      } else loadMovement(v)
    }
    if (act === 'linked') {
      dialog(
        'Linked holdings',
        model.linked || empty('No linked holdings available.')
      )
    }
    if (act === 'point') {
      jump('get_location_map')
      const obj = mapInstances.get('holding-map')
      if (!obj) return
      const marker = obj.markers[obj.points.findIndex((p) => p.id === v)]
      obj.map.jumpTo({ center: marker.getLngLat(), zoom: 8 })
      if (!marker.getPopup().isOpen()) marker.togglePopup()
      marker.getElement().focus({ preventScroll: true })
    }
  })
  const links = [...document.querySelectorAll('.sections a')]
  function current() {
    const active =
      links
        .filter((a) => $(a.hash.slice(1)).getBoundingClientRect().top < 110)
        .at(-1) || links[0]
    for (const a of links) {
      if (active === a) {
        if (!a.hasAttribute('aria-current')) {
          a.setAttribute('aria-current', 'location')
          const rail = a.parentNode
          rail.scrollLeft = a.offsetLeft - rail.offsetLeft - 16
        }
      } else a.removeAttribute('aria-current')
    }
  }
  window.addEventListener('scroll', current, { passive: true })
  current()
  const target = links.find((a) => a.hash === location.hash)
  if (target) {
    const startY = window.scrollY
    const tick = setInterval(() => {
      if (!document.querySelector('[aria-busy="true"]')) {
        clearInterval(tick)
        if (
          location.hash === target.hash &&
          Math.abs(window.scrollY - startY) < 10
        ) {
          $(target.hash.slice(1)).scrollIntoView({ behavior: 'instant' })
        }
      }
    }, 75)
    setTimeout(() => clearInterval(tick), 5000)
  }
}

function lifetime([a, h], el) {
  const events = eventRows(a, h)
  const holding = (id) => h.points.find((p) => p.id === id)
  const timeline = events
    .map((e, i) => {
      const loc = holding(e.to || e.from)
      const terminal = e.name === 'Slaughter' || e.name === 'Death'
      const title = terminal
        ? e.name
        : i === 0
          ? 'Birth'
          : loc?.name || e.to || 'Unmapped holding'
      return (
        '<li class="' +
        (terminal ? 'terminal' : '') +
        '"><b>' +
        e.seq +
        '</b><strong>' +
        esc(title) +
        '</strong><time>' +
        date(e.arrival || e.date) +
        '</time><small>' +
        esc(e.to || e.from || '—') +
        '</small>' +
        (e.animals
          ? '<button type="button" class="plain" data-leg="' +
            esc(e.id) +
            '" aria-pressed="false">Show move ' +
            i +
            '</button>'
          : terminal
            ? '<small>Reported ' + date(a.deathReported) + '</small>'
            : '<small>' + esc(loc?.name || '') + '</small>') +
        '</li>'
      )
    })
    .join('')
  el.innerHTML =
    '<div class="head"><h3>' +
    (a.deathType ? 'Birth to slaughter' : 'Life history') +
    '</h3><button type="button" id="wholeLife">Show full journey</button></div><ol class="life">' +
    timeline +
    '</ol><div id="legDetails" aria-live="polite"></div>'
  function selectLeg(id) {
    const row = h.items.find((m) => m.id === id)
    model.liveStep = row?.id || null
    el.querySelectorAll('[data-leg]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.leg === model.liveStep))
    )
    routes('animalMap', h.items, model.liveStep)
    $('legDetails').innerHTML = row
      ? '<div class="legBar">' +
        esc(tagName(a.id)) +
        ' · ' +
        esc(holding(row.from)?.name || row.from) +
        ' → ' +
        esc(holding(row.to)?.name || row.to) +
        ' · ' +
        date(row.date) +
        ' · ' +
        act('move', id, 'View record') +
        '</div>'
      : ''
    const mapPanel = $('get_animal_movements_map')
    mapPanel.querySelector('[data-expand]')?.focus({ preventScroll: true })
    mapPanel.scrollIntoView({ block: 'start' })
  }
  el.querySelectorAll('[data-leg]').forEach(
    (b) => (b.onclick = () => selectLeg(b.dataset.leg))
  )
  $('wholeLife').onclick = () => selectLeg(null)
}

$('findRecords')?.addEventListener('click', () => {
  dialog('Find records', '<div id="directory"></div>')
  widget(
    'directory',
    () =>
      Promise.all([
        api('/holdings'),
        api(H, 'raw'),
        extra(),
        json('api/routes.json')
      ]),
    ([data, h, d, routes], el) => {
      const known = [
        ...d.cattle.map((a) => [a.id, a.breed, a.status]),
        ...Object.keys(routes)
          .filter((p) => p.startsWith('/animals/') && p.split('/').length === 3)
          .map((p) => [p.split('/').at(-1), '—', '—'])
      ]
      el.innerHTML =
        '<div class="filters">' +
        input(
          'lookup',
          'CPH, keeper, address, herd mark or eartag',
          '',
          'search'
        ) +
        select('lookupSpecies', 'Species', Object.keys(animals)) +
        '</div><div id="results"></div>'
      const key = (s) =>
        String(s || '')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '')
      function show() {
        const q = key(val('lookup'))
        const s = val('lookupSpecies')
        const matches = data.items.filter((x) => {
          const values = [x.cph, x.name]
          if (x.cph === C) {
            values.push(
              h.keeper.name,
              h.keeper.address,
              ...h.herds.map((r) => r.herdMark)
            )
          }
          return (
            values.some((v) => key(v).includes(q)) &&
            (!s ||
              (x.cph === C
                ? h.stockBySpecies.some((a) => a.species === s)
                : model.indexSpecies?.includes(s)))
          )
        })
        const tags = known.filter(
          ([id]) => (!s || s === 'Cattle') && key(id).includes(q)
        )
        $('results').innerHTML =
          '<h3>' +
          matches.length +
          (matches.length === 1 ? ' holding · ' : ' holdings · ') +
          tags.length +
          (tags.length === 1 ? ' animal</h3>' : ' animals</h3>') +
          (matches.length
            ? table(
                'Holding matches',
                ['CPH', 'Holding', 'Available reports'],
                matches.map((x) => [
                  esc(x.cph),
                  esc(x.name),
                  (x.cph === C ? act('holding', C, 'Details') + ' · ' : '') +
                    act('viewMovements', x.cph, 'Movements')
                ])
              )
            : '') +
          (tags.length
            ? table(
                'Bovine matches',
                ['Eartag', 'Breed', 'Status'],
                tags.map(([id, b, s]) => [
                  act('animal', id, tagName(id)),
                  esc(b),
                  esc(s)
                ])
              )
            : '') +
          (matches.length + tags.length
            ? ''
            : empty('No matching records in the loaded data.'))
      }
      $('lookup').oninput = $('lookupSpecies').onchange = show
      show()
      $('lookup').focus()
      api(M + '/movements')
        .then((r) => {
          model.indexSpecies = uniq(r.items.map((x) => x.species))
          if (
            el.isConnected &&
            !$('results').contains(document.activeElement)
          ) {
            show()
          }
        })
        .catch(() => {})
    }
  )
})

const relationship = {
  selected: 'Selected holding',
  on: 'On only',
  off: 'Off only',
  both: 'Both directions'
}
const mapInstances = new Map()
const pinColors = {
  selected: '#113e55',
  on: '#00776e',
  off: '#6551b5',
  both: '#a25b00',
  other: '#405b71',
  birth: '#006c59',
  death: '#a33848'
}
function disposeMap(id) {
  const obj = mapInstances.get(id)
  if (!obj) return
  obj.resize.disconnect()
  obj.map.remove()
  mapInstances.delete(id)
}
function mapFrame(id, title, legendHtml = '', list = '') {
  return (
    '<div class="mapShell"><div class="head"><h3>' +
    esc(title) +
    '</h3><button type="button" aria-label="Full screen for ' +
    esc(title) +
    '" aria-pressed="false" data-expand="' +
    id +
    '"><i data-icon="expand">' +
    icon('expand') +
    '</i>Full screen</button></div><div class="map" id="' +
    id +
    '" role="region" aria-label="' +
    esc(title) +
    '"></div><div class="legend">' +
    legendHtml +
    '</div>' +
    list +
    '</div>'
  )
}
function curve(a, b, bend) {
  const p = maplibregl.MercatorCoordinate.fromLngLat([a.lon, a.lat])
  const q = maplibregl.MercatorCoordinate.fromLngLat([b.lon, b.lat])
  const cx = (p.x + q.x) / 2 - (q.y - p.y) * bend
  const cy = (p.y + q.y) / 2 + (q.x - p.x) * bend
  return d3.range(41).map((i) => {
    const t = i / 40
    const u = 1 - t
    const v = new maplibregl.MercatorCoordinate(
      u * u * p.x + 2 * u * t * cx + t * t * q.x,
      u * u * p.y + 2 * u * t * cy + t * t * q.y
    ).toLngLat()
    return [v.lng, v.lat]
  })
}
const palette = [
  '#006c5d',
  '#5c49b9',
  '#9a4800',
  '#1263aa',
  '#a63072',
  '#416118',
  '#87491e',
  '#067285'
]
const routeColor = (r) =>
  palette[
    Math.abs(
      [...(r.animals.map((a) => a.id).join('|') || r.id)].reduce(
        (v, c) => (v * 31 + c.charCodeAt(0)) | 0,
        0
      )
    ) % palette.length
  ]
function createMap(id, points, options = {}) {
  disposeMap(id)
  const el = $(id)
  if (!el) return
  if (!window.maplibregl) {
    el.innerHTML = empty('Map unavailable. See the records below.')
    return
  }

  const style = {
    version: 8,
    sources: {
      land: { type: 'geojson', data: embeddedData['overview/land.json'] }
    },
    layers: [
      {
        id: 'sea',
        type: 'background',
        paint: { 'background-color': '#c6e3f1' }
      },
      {
        id: 'shore',
        type: 'fill',
        source: 'land',
        paint: { 'fill-color': '#e4eddf', 'fill-outline-color': '#a6bdb1' }
      }
    ]
  }
  let map
  try {
    map = new maplibregl.Map({
      container: el,
      style,
      center: [-2, 54],
      zoom: 5,
      minZoom: 3.2,
      maxZoom: 17,
      attributionControl: false,
      canvasContextAttributes: { preserveDrawingBuffer: true },
      dragRotate: false,
      scrollZoom: false,
      renderWorldCopies: false
    })
  } catch {
    el.innerHTML = empty('Interactive map unavailable. See the records below.')
    return
  }
  map
    .getCanvas()
    .setAttribute(
      'aria-label',
      el.getAttribute('aria-label') + ' — use arrow keys to pan'
    )
  map.addControl(
    new maplibregl.NavigationControl({ showCompass: false }),
    'top-right'
  )
  let width = el.clientWidth
  const resize = new ResizeObserver(() => {
    map.resize()
    if (width !== el.clientWidth) {
      width = el.clientWidth
      obj.fit(obj.fitPoints || points)
    }
  })
  resize.observe(el)
  const obj = { map, resize, markers: [], points }
  mapInstances.set(id, obj)
  obj.fit = (pts) => {
    if (!pts.length) return
    obj.fitPoints = pts
    const bounds = new maplibregl.LngLatBounds()
    pts.forEach((p) => bounds.extend([p.lon, p.lat]))
    map.fitBounds(bounds, {
      padding: {
        top: 37,
        left: id === 'animalMap' ? (el.clientWidth < 410 ? 46 : 60) : 40,
        right: id === 'animalMap' ? (el.clientWidth < 410 ? 42 : 84) : 49,
        bottom: 35
      },
      duration: 0,
      maxZoom: 8
    })
  }
  obj.mark = (p, label, body, colour, selected = false) => {
    const b = document.createElement('button')
    b.className = 'pin' + (selected ? ' selected' : '')
    b.style.setProperty('--pin', colour)
    b.textContent = label
    b.setAttribute(
      'aria-label',
      label +
        (id === 'holding-map' ? ' animals, ' + relationship[p.type] : '') +
        ', ' +
        p.name +
        ', ' +
        p.id
    )
    b.setAttribute('aria-expanded', 'false')
    // Native buttons already send a click for Enter and Space. Prevent a second toggle by the marker.
    b.addEventListener('keypress', (e) => {
      if (e.key === 'Enter' || e.key === ' ') e.stopImmediatePropagation()
    })
    b.title = p.name + ' · ' + p.id
    b.addEventListener('focus', () => {
      const location = map.project([p.lon, p.lat])
      if (
        location.x < 45 ||
        location.y < 24 ||
        location.x > el.clientWidth - 45 ||
        location.y > el.clientHeight - 24
      ) {
        map.jumpTo({ center: [p.lon, p.lat] })
      }
    })
    const popup = new maplibregl.Popup({
      offset: 20,
      focusAfterOpen: false
    }).setHTML(
      '<strong>' + esc(p.name) + '</strong><br>' + esc(p.id) + '<br>' + body
    )
    const m = new maplibregl.Marker({ element: b })
      .setLngLat([p.lon, p.lat])
      .setPopup(popup)
      .addTo(map)
    popup.on('open', () => {
      const panel = popup.getElement()
      const text = panel.querySelector('.maplibregl-popup-content')
      text.id = id + '-description-' + points.indexOf(p)
      b.setAttribute('aria-expanded', 'true')
      b.setAttribute('aria-describedby', text.id)
      const close = panel.querySelector('button')
      close?.setAttribute('aria-label', 'Close ' + p.name + ' details')
      if (document.activeElement === b) {
        text.tabIndex = -1
        text.setAttribute('role', 'region')
        text.setAttribute('aria-label', p.name + ' details')
        text.focus({ preventScroll: true })
      }
    })
    popup.on('close', () => {
      b.setAttribute('aria-expanded', 'false')
      b.removeAttribute('aria-describedby')
      if (document.activeElement === document.body && b.isConnected) {
        b.focus({ preventScroll: true })
      }
    })
    obj.markers.push(m)
  }
  obj.fit(points)
  map.on('style.load', () => {
    map.addSource('routes', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] }
    })
    for (const [name, width, col, direction, dash] of [
      ['halo', 7, 'white'],
      ['line', 4, ['get', 'color'], 'On'],
      ['line-off', 4, ['get', 'color'], 'Off', [3, 2.5]],
      ['line-transfer', 4, ['get', 'color'], 'Transfer', [0.1, 2.1]],
      ['hit', 16, 'transparent']
    ]) {
      map.addLayer({
        id: name,
        type: 'line',
        source: 'routes',
        ...(direction
          ? { filter: ['==', ['get', 'direction'], direction] }
          : {}),
        paint: {
          'line-color': col,
          'line-width': width,
          'line-opacity': ['get', 'opacity'],
          ...(dash ? { 'line-dasharray': dash } : {})
        },
        layout: { 'line-cap': 'round' }
      })
    }
    map.on('click', 'hit', (e) => {
      const id = e.features[0].properties.id
      if (options.select) setTimeout(() => options.select(id), 0)
    })
    map.on(
      'mouseenter',
      'hit',
      () => (map.getCanvas().style.cursor = 'pointer')
    )
    map.on('mouseleave', 'hit', () => (map.getCanvas().style.cursor = ''))
    if (obj.pending) obj.pending()
  })
  return obj
}
function routes(id, rows, active, fit = true) {
  const obj = mapInstances.get(id)
  if (!obj) return
  const draw = () => {
    const { map, points } = obj
    obj.markers.forEach((m) => m.remove())
    obj.markers = []
    const selected = rows.find((r) => r.id === active)
    const shown = selected ? [selected] : rows
    const features = []
    const bounds = []
    for (const r of rows) {
      const a = points.find((p) => p.id === r.from)
      const b = points.find((p) => p.id === r.to)
      if (!a || !b) continue
      const parallel = rows.filter((m) => m.from === r.from && m.to === r.to)
      const coords = curve(a, b, 0.17 + parallel.indexOf(r) * 0.18)
      const color = routeColor(r)
      features.push({
        type: 'Feature',
        properties: {
          id: r.id,
          direction: r.direction,
          color,
          opacity: !selected || r === selected ? 1 : 0.1
        },
        geometry: { type: 'LineString', coordinates: coords }
      })
      if (!selected || selected === r) {
        bounds.push(...coords.map(([lon, lat]) => ({ lon, lat })))
        const arrow = document.createElement('div')
        arrow.style.cssText =
          'color:' +
          color +
          ';font-size:25px;font-weight:bold;text-shadow:0 0 3px white;pointer-events:none'
        arrow.textContent = '➤'
        arrow.setAttribute('aria-hidden', 'true')
        const m = new maplibregl.Marker({
          element: arrow,
          rotationAlignment: 'map',
          rotation:
            (Math.atan2(
              map.project(coords[21]).y - map.project(coords[19]).y,
              map.project(coords[21]).x - map.project(coords[19]).x
            ) *
              180) /
            Math.PI
        })
          .setLngLat(coords[20])
          .addTo(map)
        obj.markers.push(m)
      }
    }
    map.getSource('routes').setData({ type: 'FeatureCollection', features })
    for (const p of points) {
      const connected = shown.filter((r) => r.from === p.id || r.to === p.id)
      if (!connected.length && (selected || (!p.death && !p.birth))) continue
      const label =
        p.step && p.birth
          ? 'Birth'
          : p.step && p.death
            ? 'Slaughter'
            : p.step
              ? String(p.step)
              : selected
                ? p.id === selected.from
                  ? 'From'
                  : 'To'
                : p.death
                  ? 'Death'
                  : p.birth
                    ? 'Birth'
                    : p.type === 'selected'
                      ? 'CPH'
                      : String(connected.length)
      obj.mark(
        p,
        label,
        (p.step ? esc(p.arrived ? date(p.arrived) : '') + '<br>' : '') +
          connected
            .map(
              (r) =>
                esc(
                  r.direction + ' · ' + r.id + ' · ' + r.qty + ' ' + r.species
                ) +
                '<br>' +
                esc(r.animals.map((a) => tagName(a.id)).join(', '))
            )
            .join('<br>'),
        p.step && p.death
          ? pinColors.death
          : p.step && p.birth
            ? pinColors.birth
            : selected
              ? routeColor(selected)
              : p.death
                ? pinColors.death
                : p.birth
                  ? pinColors.birth
                  : p.type === 'selected'
                    ? pinColors.selected
                    : routeColor(connected[0]),
        p.type === 'selected'
      )
    }
    if (fit) obj.fit(bounds.length ? bounds : points)
  }
  obj.pending = draw
  if (obj.map.getSource('routes')) draw()
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-expand]')
  if (!b) return
  const shell = b.closest('.mapShell')
  if (shell.classList.contains('big')) {
    shell.classList.remove('big')
    syncFullscreen()
    return
  }
  if (document.fullscreenElement) {
    await document.exitFullscreen()
    return
  }
  try {
    await shell.requestFullscreen()
  } catch {
    shell.classList.add('big')
    syncFullscreen()
  }
})
function syncFullscreen() {
  document.querySelectorAll('[data-expand]').forEach((b) => {
    const shell = b.closest('.mapShell')
    const isFull =
      shell === document.fullscreenElement || shell.classList.contains('big')
    if (isFull === (b.getAttribute('aria-pressed') === 'true')) return
    b.setAttribute('aria-pressed', String(isFull))
    b.innerHTML = icon('expand') + (isFull ? 'Exit full screen' : 'Full screen')
    b.setAttribute(
      'aria-label',
      b.textContent + ' for ' + shell.querySelector('h3').textContent
    )
    const o = mapInstances.get(b.dataset.expand)
    if (o) {
      requestAnimationFrame(() => {
        o.map.resize()
        o.fit(o.fitPoints || o.points)
      })
    }
    b.focus({ preventScroll: true })
    if (!isFull) {
      requestAnimationFrame(() => {
        const rect = b.getBoundingClientRect()
        if (rect.top < 70 || rect.bottom > innerHeight) {
          b.scrollIntoView({ behavior: 'instant', block: 'center' })
        }
      })
    }
  })
}
document.addEventListener('fullscreenchange', syncFullscreen)
document.addEventListener('keydown', (e) => {
  if ($('detail')?.open) return
  if (e.key === 'Escape') {
    const mapEl = document.activeElement?.closest('.map')
    const open = mapInstances
      .get(mapEl?.id)
      ?.markers.find((m) => m.getPopup()?.isOpen())
    if (open) {
      e.preventDefault()
      open.togglePopup()
      open.getElement().focus({ preventScroll: true })
      return
    }
  }
  const shell = document.querySelector('.mapShell.big, .mapShell:fullscreen')
  if (shell && e.key === 'Tab') {
    const stops = [
      ...shell.querySelectorAll('button:not(:disabled),summary,[tabindex="0"]')
    ].filter((el) => el.getClientRects().length && el.tabIndex >= 0)
    if (stops.length) {
      const first = stops[0]
      const last = stops.at(-1)
      if (
        !shell.contains(document.activeElement) ||
        document.activeElement === (e.shiftKey ? first : last)
      ) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
      }
    }
  }
  if (shell && e.key === 'Escape') {
    if (document.fullscreenElement === shell) {
      document.exitFullscreen()
      return
    }
    shell.classList.remove('big')
    syncFullscreen()
  }
})
function stockMap(d, el) {
  model.map = d
  const list = table(
    'Linked holdings',
    ['Holding', 'CPH', 'Direction', 'Sheep', 'Bovine', 'Goats', 'Total'],
    d.points.map((p) => {
      const values = d.stockSnapshot[p.id]
      return [
        act('point', p.id, p.name),
        esc(p.id),
        esc(relationship[p.type]),
        values.Sheep,
        values.Cattle,
        values.Goats,
        d3.sum(Object.values(values))
      ]
    })
  )
  model.linked = list
  el.innerHTML = mapFrame(
    'holding-map',
    'Holdings and stock',
    ['Selected', 'On only', 'Off only', 'Both']
      .map((v, i) => dot(Object.values(pinColors)[i], v))
      .join(''),
    detail('Stock by holding · ' + fmt(d.unmappedCount) + ' unmapped', list)
  )
  const obj = createMap('holding-map', d.points)
  if (!obj) return
  d.points.forEach((p) => {
    const values = d.stockSnapshot[p.id]
    obj.mark(
      p,
      fmt(d3.sum(Object.values(values))),
      Object.entries(values)
        .map(([s, n]) => esc(s) + ' · ' + fmt(n))
        .join('<br>'),
      pinColors[p.type],
      p.type === 'selected'
    )
  })
}
widget('get_location_map', () => api(H + '/holding-map'), stockMap)
if (threeWidgetReport) {
  loadAnnualMovements(H)
} else {
  initReport()
}
