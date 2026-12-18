import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getConfig } from '../../config/config.js'

const dirname = path.dirname(fileURLToPath(import.meta.url))
const mockPath = path.join(dirname, 'mocks', 'holding_overview.html')

// TEMPORARY: serves the static mock as-is until the real view is built.
export const holdingOverviewController = {
  handler: async (_, h) => {
    const html = (await readFile(mockPath, 'utf8')).replaceAll(
      '"/public/assets/',
      `"${getConfig().get('assetPath')}/assets/`
    )
    return h.response(html).type('text/html')
  }
}
