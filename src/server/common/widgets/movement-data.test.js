import { eventsChart, movementChart } from './movement-data.js'

const data = {
  observations: [
    {
      dimension: 'year',
      period: '2024',
      movementDirection: 'ON',
      specie: null,
      numberOfMovements: 4
    },
    {
      dimension: 'year',
      period: '2024',
      movementDirection: 'OFF',
      specie: null,
      numberOfMovements: 2
    },
    {
      dimension: 'species',
      period: null,
      movementDirection: 'ON',
      specie: 'Goat',
      numberOfMovements: 0
    },
    {
      dimension: 'species',
      period: null,
      movementDirection: 'OFF',
      specie: 'Goat',
      numberOfMovements: 3
    },
    {
      dimension: 'year',
      period: '2024',
      movementDirection: null,
      specie: 'Cattle',
      numberOfMovements: 7
    }
  ]
}

describe('movement chart transformations', () => {
  test('groups directional observations by year', () => {
    expect(movementChart(data, 'year')).toEqual({
      series: ['On', 'Off'],
      labels: ['Moves on', 'Moves off'],
      rows: [['2024', 4, 2]]
    })
  })

  test('normalizes species names and retains zero values', () => {
    expect(movementChart(data, 'species')).toEqual({
      series: ['On', 'Off'],
      labels: ['Moves on', 'Moves off'],
      rows: [['Goats', 0, 3]]
    })
  })

  test('groups species-year observations by period and provides events', () => {
    expect(movementChart(data, 'speciesYear')).toEqual({
      series: ['Sheep', 'Cattle', 'Goats'],
      labels: ['Sheep', 'Bovine', 'Goats'],
      rows: [['2024', 0, 7, 0]]
    })
    expect(eventsChart({ events: [['Birth', 1]] })).toEqual({
      series: ['Bovine', 'Sheep', 'Goats'],
      labels: ['Bovine', 'Sheep', 'Goats'],
      rows: [['Birth', 1]]
    })
  })
})
