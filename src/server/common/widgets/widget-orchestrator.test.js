import { JSDOM } from 'jsdom'
import { WidgetOrchestrator } from './widget-orchestrator.js'

describe('WidgetOrchestrator', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('calls the default fetch with the global object as its receiver', async () => {
    const dom = new JSDOM(`
      <main>
        <article>
          <div data-resource-status="holding">
            <div data-loading></div>
            <div data-error hidden></div>
          </div>
        </article>
      </main>
    `)
    const root = dom.window.document.querySelector('main')
    const widget = {
      element: root.querySelector('article'),
      resources: ['holding'],
      init: vi.fn(),
      load: vi.fn()
    }
    const browserFetch = vi.fn(function () {
      if (this !== globalThis) {
        throw new TypeError('Illegal invocation')
      }
      return Promise.resolve({
        ok: true,
        redirected: false,
        headers: new Headers({ 'Content-Type': 'application/json' }),
        json: async () => ({ resource: 'holding', data: { name: 'Sample' } })
      })
    })
    vi.stubGlobal('fetch', browserFetch)

    const orchestrator = new WidgetOrchestrator({
      root,
      resourceUrl: '/resources',
      widgets: [widget]
    })
    orchestrator.init()
    await orchestrator.requests.get('holding')

    expect(browserFetch).toHaveBeenCalledOnce()
    expect(widget.load).toHaveBeenCalledWith('holding', { name: 'Sample' })
    expect(widget.element.getAttribute('aria-busy')).toBe('false')
    dom.window.close()
  })

  test('deduplicates equivalent parameters and retries only the affected identity', async () => {
    const dom = new JSDOM(`
      <main>${Array.from(
        { length: 3 },
        () => `
        <article data-widget="example">
          <div data-resource-status="holding">
            <div data-loading></div>
            <div data-error hidden><button data-retry="holding">Retry</button></div>
          </div>
        </article>`
      ).join('')}</main>
    `)
    const root = dom.window.document.querySelector('main')
    const params = [
      { cph: 'one', filter: { a: 1, b: 2 } },
      { filter: { b: 2, a: 1 }, cph: 'one' },
      { cph: 'two' }
    ]
    const widgets = [...root.querySelectorAll('article')].map(
      (element, index) => ({
        element,
        resources: [{ name: 'holding', params: params[index] }],
        init: vi.fn(),
        load: vi.fn()
      })
    )
    let failed = false
    const requestResource = vi.fn(async (resource) => {
      if (resource.params.cph === 'two' && !failed) {
        failed = true
        throw new Error('Temporary failure')
      }
      return {
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          resource: resource.name,
          data: resource.params.cph
        })
      }
    })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const orchestrator = new WidgetOrchestrator({
      root,
      resourceUrl: '/resources',
      widgets,
      requestResource
    })
    try {
      orchestrator.init()
      await Promise.all([...orchestrator.requests.values()])
      expect(requestResource).toHaveBeenCalledTimes(2)
      expect(widgets[0].load).toHaveBeenCalledOnce()
      expect(widgets[1].load).toHaveBeenCalledOnce()
      expect(widgets[2].load).not.toHaveBeenCalled()
      expect(widgets[2].element.querySelector('[data-error]').hidden).toBe(
        false
      )

      widgets[2].element.querySelector('[data-retry]').click()
      await Promise.all([...orchestrator.requests.values()])
      expect(requestResource).toHaveBeenCalledTimes(3)
      expect(widgets[0].load).toHaveBeenCalledOnce()
      expect(widgets[1].load).toHaveBeenCalledOnce()
      expect(widgets[2].load).toHaveBeenCalledWith(
        'holding',
        'two',
        expect.objectContaining({ name: 'holding', params: { cph: 'two' } })
      )
    } finally {
      log.mockRestore()
      dom.window.close()
    }
  })

  test('supports multiple slots for a resource within one widget', async () => {
    const dom = new JSDOM(`
      <main><article data-widget="example">
        <div data-resource-status="first"><div data-loading></div><div data-error hidden></div></div>
        <div data-resource-status="second"><div data-loading></div><div data-error hidden></div></div>
      </article></main>
    `)
    const root = dom.window.document.querySelector('main')
    const widget = {
      element: root.querySelector('article'),
      resources: [
        { name: 'holding', slot: 'first', params: { cph: '123' } },
        { name: 'holding', slot: 'second', params: { cph: '123' } }
      ],
      init: vi.fn(),
      load: vi.fn()
    }
    const requestResource = vi.fn(async () => ({
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ resource: 'holding', data: 'example' })
    }))
    const orchestrator = new WidgetOrchestrator({
      root,
      resourceUrl: '/resources',
      widgets: [widget],
      requestResource
    })
    orchestrator.init()
    await Promise.all([...orchestrator.requests.values()])
    expect(requestResource).toHaveBeenCalledOnce()
    expect(widget.load).toHaveBeenCalledTimes(2)
    expect(widget.load.mock.calls.map(([slot]) => slot)).toEqual([
      'first',
      'second'
    ])
    expect(widget.element.getAttribute('aria-busy')).toBe('false')
    expect(
      [...widget.element.querySelectorAll('[data-resource-status]')].every(
        (area) => area.hidden
      )
    ).toBe(true)
    dom.window.close()
  })
})
