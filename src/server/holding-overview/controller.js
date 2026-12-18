import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getConfig } from '../../config/config.js'
import { context } from '../../config/nunjucks/context/context.js'

const dirname = path.dirname(fileURLToPath(import.meta.url))
const mockPath = path.join(dirname, 'mocks', 'holding_overview.html')

// TEMPORARY: serves the static mock until the real view is built.
export const holdingOverviewController = {
  handler: async (request, h) => {
    const html = (await readFile(mockPath, 'utf8'))
      .replace(
        '/public/stylesheets/application.css',
        context(request).getAssetPath('stylesheets/application.scss')
      )
      .replaceAll(
        '"/public/assets/',
        `"${getConfig().get('assetPath')}/assets/`
      )
    return h.response(html).type('text/html')
  }
}
