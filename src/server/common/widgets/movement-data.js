export function movementChart(data, type) {
  const rows = new Map()
  for (const observation of data.observations) {
    const group =
      observation.dimension === 'species'
        ? 'species'
        : observation.movementDirection
          ? 'year'
          : 'speciesYear'
    if (group !== type) {
      continue
    }
    const species = observation.specie === 'Goat' ? 'Goats' : observation.specie
    const category = group === 'species' ? species : observation.period
    const series = observation.movementDirection
      ? observation.movementDirection === 'ON'
        ? 'On'
        : 'Off'
      : species
    if (!rows.has(category)) {
      rows.set(category, {})
    }
    rows.get(category)[series] = observation.numberOfMovements
  }
  const series =
    type === 'speciesYear' ? ['Sheep', 'Cattle', 'Goats'] : ['On', 'Off']
  return {
    series,
    labels:
      type === 'speciesYear'
        ? ['Sheep', 'Bovine', 'Goats']
        : ['Moves on', 'Moves off'],
    rows: [...rows].map(([category, values]) => [
      category,
      ...series.map((key) => values[key] || 0)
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
