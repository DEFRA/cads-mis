export class WidgetOrchestrator {
  constructor({
    root,
    resourceUrl,
    widgets,
    fetchResource = (...args) => globalThis.fetch(...args)
  }) {
    this.root = root
    this.resourceUrl = resourceUrl
    this.widgets = widgets
    this.fetchResource = fetchResource
    this.data = new Map()
    this.requests = new Map()
    this.dependants = new Map()
  }

  init() {
    for (const widget of this.widgets) {
      widget.init()
      for (const resource of widget.resources) {
        if (!this.dependants.has(resource)) this.dependants.set(resource, [])
        this.dependants.get(resource).push(widget)
      }
    }
    this.root.addEventListener('click', (event) => {
      const button = event.target.closest('[data-retry]')
      if (button && this.root.contains(button)) {
        this.loadResource(button.dataset.retry)
      }
    })
    for (const resource of this.dependants.keys()) this.loadResource(resource)
  }

  setStatus(widget, resource, status) {
    const area = widget.element.querySelector(
      `[data-resource-status="${resource}"]`
    )
    area.hidden = status === 'ready'
    area.querySelector('[data-loading]').hidden = status !== 'loading'
    area.querySelector('[data-error]').hidden = status !== 'error'
    widget.pending ??= new Set()
    if (status === 'loading') widget.pending.add(resource)
    else widget.pending.delete(resource)
    widget.element.setAttribute('aria-busy', String(widget.pending.size > 0))
  }

  loadResource(resource) {
    if (!this.dependants.has(resource)) return
    if (this.data.has(resource)) {
      const data = this.data.get(resource)
      this.deliver(resource, data)
      return Promise.resolve(data)
    }
    if (this.requests.has(resource)) return this.requests.get(resource)

    const widgets = this.dependants.get(resource)
    widgets.forEach((widget) => this.setStatus(widget, resource, 'loading'))
    const request = this.fetchResource(this.resourceUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({ resource }),
      cache: 'no-store',
      signal: AbortSignal.timeout(20000)
    })
      .then(async (response) => {
        if (
          !response.ok ||
          response.redirected ||
          !response.headers.get('content-type')?.includes('application/json')
        ) {
          throw new Error('Unable to load resource')
        }
        const result = await response.json()
        if (result.resource !== resource || result.data == null) {
          throw new Error('Invalid resource response')
        }
        this.data.set(resource, result.data)
        this.deliver(resource, result.data)
        return result.data
      })
      .catch((error) => {
        console.error('Resource failed to load', resource, error)
        widgets.forEach((widget) => this.setStatus(widget, resource, 'error'))
      })
      .finally(() => this.requests.delete(resource))
    this.requests.set(resource, request)
    return request
  }

  deliver(resource, data) {
    for (const widget of this.dependants.get(resource)) {
      try {
        widget.load(resource, data)
        this.setStatus(widget, resource, 'ready')
      } catch (error) {
        console.error('Widget failed to render', error)
        this.setStatus(widget, resource, 'error')
      }
    }
  }
}
