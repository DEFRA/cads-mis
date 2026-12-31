import { JSDOM } from 'jsdom'
import { widgetOrchestrator } from './widget-module.js'
import { getRegisteredWidgets } from './widget-registry.js'

vi.mock('./widget-registry.js', () => ({ getRegisteredWidgets: vi.fn() }))

describe('widget module', () => {
  test('continues past unknown, broken constructor and broken init widgets', () => {
    const dom = new JSDOM(`
      <main>
        <article data-widget="unknown"><div data-resource-status="x"></div></article>
        <article data-widget="constructor"></article>
        <article data-widget="init"></article>
        <article data-widget="good"></article>
      </main>
    `)
    const root = dom.window.document.querySelector('main')
    const healthyInit = vi.fn()
    class BrokenConstructor {
      constructor() {
        throw new Error('Constructor failure')
      }
    }
    class BrokenInit {
      constructor(element) {
        this.element = element
        this.resources = []
      }

      init() {
        throw new Error('Init failure')
      }
    }
    class GoodWidget {
      constructor(element) {
        this.element = element
        this.resources = []
      }

      init() {
        healthyInit()
      }
    }
    getRegisteredWidgets.mockReturnValue({
      constructor: BrokenConstructor,
      init: BrokenInit,
      good: GoodWidget
    })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      expect(() => widgetOrchestrator(root)).not.toThrow()
      expect(healthyInit).toHaveBeenCalledOnce()
      for (const element of [...root.querySelectorAll('article')].slice(0, 3)) {
        expect(element.getAttribute('aria-busy')).toBe('false')
        expect(element.querySelector('[data-widget-error]').hidden).toBe(false)
        expect(element.querySelector('[role="alert"]')).not.toBeNull()
      }
      expect(root.querySelector('[data-resource-status]').hidden).toBe(true)
    } finally {
      log.mockRestore()
      dom.window.close()
    }
  })

  test('passes a custom resource transport to the orchestrator', async () => {
    const dom = new JSDOM(`
      <main data-resource-url="/resources">
        <article data-widget="good">
          <div data-resource-status="holding"><div data-loading></div><div data-error hidden></div></div>
        </article>
      </main>
    `)
    const load = vi.fn()
    class Widget {
      constructor(element) {
        this.element = element
        this.resources = [{ name: 'holding', params: { cph: '123' } }]
      }

      init() {}
      load(...args) {
        load(...args)
      }
    }
    getRegisteredWidgets.mockReturnValue({ good: Widget })
    const requestResource = vi.fn(async () => ({
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ resource: 'holding', data: 'loaded' })
    }))
    try {
      widgetOrchestrator(dom.window.document.querySelector('main'), {
        requestResource
      })
      await vi.waitFor(() => expect(load).toHaveBeenCalledOnce())
      expect(requestResource).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'holding', params: { cph: '123' } }),
        expect.any(Function)
      )
    } finally {
      dom.window.close()
    }
  })
})
