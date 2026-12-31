import { JSDOM } from 'jsdom'
import { createServer } from '../../server.js'
import { authRequired } from '../../../auth/auth-required.js'
import { getMockResource, mockDelay } from './mock-resources.js'
import { WidgetOrchestrator } from '../../common/widgets/widget-orchestrator.js'
import { HoldingKeeperWidget } from '../../common/widgets/holding-keeper/widget.js'
import { MovementTrendsWidget } from '../../common/widgets/movement-trends/widget.js'
import { AnnualMovementsWidget } from '../../common/widgets/annual-movements/widget.js'

vi.mock('govuk-frontend', () => ({
  createAll: vi.fn(),
  Button: {},
  Checkboxes: {},
  ErrorSummary: {},
  Header: {},
  Radios: {},
  SkipLink: {}
}))

vi.mock('../../../auth/auth-required.js', () => ({
  authRequired: vi.fn((_request, h) => h.continue)
}))

vi.mock('./mock-resources.js', async (importOriginal) => ({
  ...(await importOriginal()),
  mockDelay: vi.fn()
}))

describe('holding overview report', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    mockDelay.mockResolvedValue()
  })

  test('renders the report layout around the holding overview content', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/reports/cads-gb-reports/holding-overview/123'
    })
    const dom = new JSDOM(response.result)
    const { document } = dom.window

    expect(document.title).toBe('Holding overview – CADS PORTAL')
    expect(
      document.querySelector(
        'link[rel="stylesheet"][href*="holding-overview."]'
      )
    ).not.toBeNull()
    expect(
      document.querySelector('link[rel="stylesheet"][href*="application"]')
    ).toBeNull()
    expect(response.result).not.toContain('holding_overview.css')
    expect(document.querySelectorAll('link[rel="stylesheet"]')).toHaveLength(1)
    expect(
      document.querySelector('a.govuk-skip-link').getAttribute('href')
    ).toBe('#overview')
    expect(document.querySelector('header #print')).not.toBeNull()
    expect(document.querySelector('main#overview h1').textContent).toBe(
      'Holding overview'
    )
    expect(
      document.querySelector('main#overview [data-module="widget-report"]')
    ).not.toBeNull()
    expect(document.querySelector('footer a').getAttribute('href')).toBe(
      '#overview'
    )
    expect(document.querySelectorAll('script')).toHaveLength(1)
    dom.window.close()
  })

  test('renders three widget templates without the demo scripts', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/reports/cads-gb-reports/holding-overview/12%2F345%2F6789'
    })

    expect(response.statusCode).toBe(200)
    expect(authRequired).toHaveBeenCalled()
    expect(response.result).toContain('Requested CPH: 12/345/6789')
    expect(response.result).toContain(
      'demo data, not data for the requested CPH'
    )
    expect(response.result.match(/<article\b/g)).toHaveLength(3)
    expect(response.result).toContain('id="get_location_keeper"')
    expect(response.result).toContain('data-widget="movement-trends"')
    expect(response.result).toContain('id="get_movement_trends"')
    expect(response.result).not.toContain('/assets/js/holding_overview_data.js')
    expect(response.result).not.toContain('/assets/js/holding_overview.js')
    expect(response.result).not.toContain('holding_overview_widgets.css')
    expect(response.result).toMatch(
      /<script type="module" src="[^"]*application(?:\.[^"]*)?\.js"><\/script>/
    )
    expect(response.result).not.toMatch(
      /javascripts\/holding-overview[^"/]*\.js/
    )
    expect(response.result).toContain('/12%2F345%2F6789/resources')
    expect(response.headers['content-security-policy']).toContain(
      "script-src 'self'"
    )
    expect(response.headers['content-security-policy']).not.toContain(
      'cdn.jsdelivr.net'
    )
  })

  test('initializes the report and print button from the application bundle', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/reports/cads-gb-reports/holding-overview/123'
    })
    const dom = new JSDOM(response.result)
    const fetchResource = vi.fn(() => new Promise(() => {}))
    const print = vi.fn()

    vi.stubGlobal('document', dom.window.document)
    vi.stubGlobal('window', dom.window)
    vi.stubGlobal('fetch', fetchResource)
    dom.window.print = print

    try {
      vi.resetModules()
      await import('../../../client/javascripts/application.js')

      expect(fetchResource).toHaveBeenCalledTimes(3)
      expect(
        fetchResource.mock.calls
          .map(([, options]) => JSON.parse(options.body).resource)
          .sort()
      ).toEqual(['holding', 'livestock', 'movement-trends'])
      dom.window.document.getElementById('print').click()
      expect(print).toHaveBeenCalledOnce()

      dom.window.document.getElementById('print').remove()
      vi.resetModules()
      await expect(
        import('../../../client/javascripts/application.js')
      ).resolves.toBeDefined()
    } finally {
      vi.unstubAllGlobals()
      dom.window.close()
    }
  })

  test('escapes the CPH identifier', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/reports/cads-gb-reports/holding-overview/%3Cscript%3E'
    })

    expect(response.statusCode).toBe(200)
    expect(response.result).toContain('Requested CPH: &lt;script&gt;')
    expect(response.result).not.toContain('Requested CPH: <script>')
  })

  test('serves only recognised resources to authenticated users', async () => {
    const url =
      '/reports/cads-gb-reports/holding-overview/12%2F345%2F6789/resources'
    const auth = { strategy: 'session', credentials: { id: 'test-user' } }
    const unauthenticated = await server.inject({
      method: 'POST',
      url,
      payload: { resource: 'holding' }
    })
    expect(unauthenticated.statusCode).toBe(401)
    const invalid = await server.inject({
      method: 'POST',
      url,
      auth,
      payload: { resource: 'unknown' }
    })
    expect(invalid.statusCode).toBe(400)
    expect(mockDelay).not.toHaveBeenCalled()
    for (const resource of ['holding', 'movement-trends', 'livestock']) {
      const response = await server.inject({
        method: 'POST',
        url,
        auth,
        payload: { resource }
      })
      expect(response.statusCode).toBe(200)
      expect(response.result.resource).toBe(resource)
      expect(response.result.data).toEqual(await getMockResource(resource))
      expect(response.headers['cache-control']).toBe('no-store')
    }
    expect(mockDelay).toHaveBeenCalledTimes(3)
  })

  test('loads widgets independently, shares resources and filters locally', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/reports/cads-gb-reports/holding-overview/123'
    })
    const dom = new JSDOM(response.result, {
      url: 'http://localhost/reports/cads-gb-reports/holding-overview/123',
      runScripts: 'outside-only'
    })
    const { window } = dom
    const root = window.document.querySelector('[data-module="widget-report"]')
    const widgets = [
      new HoldingKeeperWidget(
        root.querySelector('[data-widget="holding-keeper"]')
      ),
      new MovementTrendsWidget(
        root.querySelector('[data-widget="movement-trends"]')
      ),
      new AnnualMovementsWidget(
        root.querySelector('[data-widget="annual-movements"]')
      )
    ]
    const pending = new Map()
    const fetchResource = vi.fn((_url, options) => {
      const { resource } = JSON.parse(options.body)
      return new Promise((resolve) => pending.set(resource, resolve))
    })
    const orchestrator = new WidgetOrchestrator({
      root,
      resourceUrl: root.dataset.resourceUrl,
      widgets,
      fetchResource
    })
    orchestrator.init()
    expect(fetchResource).toHaveBeenCalledTimes(3)
    expect([...pending.keys()].sort()).toEqual([
      'holding',
      'livestock',
      'movement-trends'
    ])

    async function resolveResource(resource) {
      const data = await getMockResource(resource)
      pending.get(resource)({
        ok: true,
        redirected: false,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ resource, data })
      })
      await orchestrator.requests.get(resource)
    }

    await resolveResource('movement-trends')
    expect(
      widgets[1].element.querySelectorAll('tbody tr').length
    ).toBeGreaterThan(0)
    expect(
      widgets[2].element.querySelectorAll('tbody tr').length
    ).toBeGreaterThan(0)
    expect(
      widgets[0].element.querySelector('[data-content="holding"]').hidden
    ).toBe(true)
    expect(widgets[1].element.querySelector('polyline')).not.toBeNull()

    const trend = widgets[1].element.querySelector('[data-filter]')
    trend.value = 'events'
    trend.dispatchEvent(new window.Event('change'))
    expect(
      widgets[1].element.querySelector('[data-chart-content]').hidden
    ).toBe(true)
    await resolveResource('livestock')
    expect(widgets[1].element.querySelector('tbody').textContent).toContain(
      'Birth'
    )
    expect(
      widgets[0].element.querySelector('[data-health="restriction"]')
        .textContent
    ).toBe('No restriction')
    await resolveResource('holding')
    expect(
      widgets[0].element.querySelector('[data-field="keeper"]').textContent
    ).toBe('Sample keeper 001')
    expect(
      widgets.every(
        (widget) => widget.element.getAttribute('aria-busy') === 'false'
      )
    ).toBe(true)
    widgets[2].element.querySelector('[data-mode]').click()
    expect(widgets[2].element.querySelector('rect')).not.toBeNull()
    expect(fetchResource).toHaveBeenCalledTimes(3)
    window.close()
  })

  test('retries a failed shared resource once for both dependent widgets', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/reports/cads-gb-reports/holding-overview/123'
    })
    const dom = new JSDOM(response.result)
    const root = dom.window.document.querySelector(
      '[data-module="widget-report"]'
    )
    const widgets = [
      new MovementTrendsWidget(
        root.querySelector('[data-widget="movement-trends"]')
      ),
      new AnnualMovementsWidget(
        root.querySelector('[data-widget="annual-movements"]')
      )
    ]
    const data = await getMockResource('movement-trends')
    const fetchResource = vi.fn(async (_url, options) => {
      const { resource } = JSON.parse(options.body)
      if (resource === 'livestock') {
        return {
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            resource,
            data: await getMockResource(resource)
          })
        }
      }
      if (
        fetchResource.mock.calls.filter(
          ([, request]) => JSON.parse(request.body).resource === resource
        ).length === 1
      ) {
        throw new Error('Simulated failure')
      }
      return {
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ resource, data })
      }
    })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const orchestrator = new WidgetOrchestrator({
      root,
      resourceUrl: '/resources',
      widgets,
      fetchResource
    })
    orchestrator.init()
    await Promise.all([...orchestrator.requests.values()])
    for (const widget of widgets) {
      expect(
        widget.element.querySelector(
          '[data-resource-status="movement-trends"] [data-error]'
        ).hidden
      ).toBe(false)
    }
    widgets[0].element.querySelector('[data-retry="movement-trends"]').click()
    await orchestrator.requests.get('movement-trends')
    expect(
      widgets.every((widget) => widget.element.querySelector('tbody tr'))
    ).toBe(true)
    expect(fetchResource).toHaveBeenCalledTimes(3)
    log.mockRestore()
    dom.window.close()
  })
})
