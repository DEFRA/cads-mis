import { readFile } from 'node:fs/promises'
import { Script, runInNewContext } from 'node:vm'
import { describe, expect, test, vi } from 'vitest'
import { getConfig } from '../../../../src/config/config.js'
import { holdingOverviewController } from '../../../../src/server/holding-overview/controller.js'

vi.mock('../../../../src/config/config.js', () => ({ getConfig: vi.fn() }))

describe('holding overview mock', () => {
  test.each(['/public', '/custom-assets'])(
    'links to the local assets using asset path %s',
    async (assetPath) => {
      getConfig.mockReturnValue({ get: () => assetPath })
      const type = vi.fn()
      const h = { response: vi.fn(() => ({ type })) }

      await holdingOverviewController.handler({}, h)

      const html = h.response.mock.calls[0][0]
      const head = html.split('</head>')[0]
      expect(head).toContain(
        `href="${assetPath}/assets/css/holding_overview.css"`
      )
      expect(head).not.toMatch(/<style\b/i)
      const scripts = [
        ...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)
      ]
      expect(scripts).toHaveLength(4)
      expect(scripts.map((script) => script[2].trim())).toEqual([
        '',
        '',
        '',
        ''
      ])
      expect(scripts[0][1]).toContain(
        `src="${assetPath}/assets/js/holding_overview_data.js"`
      )
      expect(scripts[1][1]).toContain('d3@7.9.2/dist/d3.min.js')
      expect(scripts[2][1]).toContain('maplibre-gl@5.7.1/dist/maplibre-gl.js')
      expect(scripts[1][1]).toContain('integrity="sha384-')
      expect(scripts[2][1]).toContain('integrity="sha384-')
      expect(scripts[3][1]).toContain(
        `src="${assetPath}/assets/js/holding_overview.js"`
      )
      expect(type).toHaveBeenCalledWith('text/html')
    }
  )

  test('provides valid fixture data and report JavaScript', async () => {
    const data = await readFile(
      'public/assets/js/holding_overview_data.js',
      'utf8'
    )
    const report = await readFile(
      'public/assets/js/holding_overview.js',
      'utf8'
    )
    const fixtures = runInNewContext(`${data}\nembeddedData`)

    expect(fixtures['api/routes.json']['/holdings/H-001']).toBe(
      '/api/v1/holdings/1X%2F1XX%2F0XXX'
    )
    expect(fixtures['overview/land.json']).toBeDefined()
    expect(() => new Script(report)).not.toThrow()
  })
})
