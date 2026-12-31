const SPECIES_SERIES = ['Sheep', 'Cattle', 'Goats']
const SPECIES_LABELS = ['Sheep', 'Bovine', 'Goats']
const DIRECTION_SERIES = ['On', 'Off']
const DIRECTION_LABELS = ['Moves on', 'Moves off']

function observationGroup(observation) {
  if (observation.dimension === 'species') {
    return 'species'
  }
  if (observation.movementDirection) {
    return 'year'
  }
  return 'speciesYear'
}

function speciesName(species) {
  return species === 'Goat' ? 'Goats' : species
}

function observationSeries(observation, species) {
  if (!observation.movementDirection) {
    return species
  }
  return observation.movementDirection === 'ON' ? 'On' : 'Off'
}

function movementSeries(type) {
  if (type === 'speciesYear') {
    return { series: SPECIES_SERIES, labels: SPECIES_LABELS }
  }
  return { series: DIRECTION_SERIES, labels: DIRECTION_LABELS }
}

export function movementChart(data, type) {
  const rows = new Map()
  for (const observation of data.observations) {
    const group = observationGroup(observation)
    if (group !== type) {
      continue
    }
    const species = speciesName(observation.specie)
    const category = group === 'species' ? species : observation.period
    const seriesName = observationSeries(observation, species)
    if (!rows.has(category)) {
      rows.set(category, {})
    }
    rows.get(category)[seriesName] = observation.numberOfMovements
  }
  const { series, labels } = movementSeries(type)
  return {
    series,
    labels,
    rows: [...rows].map(([category, values]) => [
      category,
      ...series.map((key) => values[key] ?? 0)
    ])
  }
}

export function eventsChart(data) {
  return {
    series: ['Bovine', 'Sheep', 'Goats'],
    labels: ['Bovine', 'Sheep', 'Goats'],
    rows: data.events
  }
}
