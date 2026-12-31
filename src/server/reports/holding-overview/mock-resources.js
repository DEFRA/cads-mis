import { readFile } from 'node:fs/promises'

const fixtureFile = new URL('./resources.json', import.meta.url)

let fixturesPromise

async function fixtures() {
  if (!fixturesPromise) {
    fixturesPromise = readFile(fixtureFile, 'utf8')
      .then((source) => JSON.parse(source))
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
  if (!resourceNames.includes(resource)) {
    throw new Error('Unknown resource')
  }
  return data[resource]
}

export function mockDelay() {
  return new Promise((resolve) =>
    setTimeout(resolve, 3000 + Math.floor(Math.random() * 5001))
  )
}
