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
      if (this !== globalThis) throw new TypeError('Illegal invocation')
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
})
