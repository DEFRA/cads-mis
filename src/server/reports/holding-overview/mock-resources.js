import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'

const fixtureFile = new URL(
  '../../../../public/assets/js/holding_overview_data.js',
  import.meta.url
)
const builtFixtureFile = new URL(
  '../../../../.public/assets/js/holding_overview_data.js',
  import.meta.url
)

let fixturesPromise

async function fixtures() {
  if (!fixturesPromise) {
    fixturesPromise = readFile(fixtureFile, 'utf8')
      .catch((error) => {
        if (error.code !== 'ENOENT') {
          throw error
        }
        return readFile(builtFixtureFile, 'utf8')
      })
      // This is a trusted, repository-owned JavaScript fixture, not user input.
      .then((source) =>
        runInNewContext(`${source}\nembeddedData`, {}, { timeout: 1000 })
      )
      .catch((error) => {
        fixturesPromise = undefined
        throw error
      })
  }
  return fixturesPromise
}

export const resourceNames = ['holding', 'movement-trends', 'livestock']

export async function getMockResource(resource) {
  const data = await fixtures()
  const routes = data['api/routes.json']
  switch (resource) {
    case 'holding':
      return data[routes['/holdings/H-001']].results[0]
    case 'movement-trends':
      return data[routes['/holdings/H-001/movement-trends']].results[0].cads
    case 'livestock': {
      const { health, events } = data['overview/data/livestock.json']
      return { health, events }
    }
    default:
      throw new Error('Unknown resource')
  }
}

export function mockDelay() {
  return new Promise((resolve) =>
    setTimeout(resolve, 3000 + Math.floor(Math.random() * 5001))
  )
}
