import { showWidgetError } from './widget-error.js'
import { normaliseResource, requestMockResource } from './widget-resources.js'

export class WidgetOrchestrator {
  constructor({
    root,
    resourceUrl,
    widgets,
    fetchResource = (...args) => globalThis.fetch(...args),
    requestResource = requestMockResource
  }) {
    this.root = root
    this.resourceUrl = resourceUrl
    this.widgets = widgets
    this.fetchResource = fetchResource
    this.requestResource = requestResource
    this.data = new Map()
    this.requests = new Map()
    this.dependants = new Map()
    this.resources = new Map()
    this.widgetResources = new Map()
  }

  init() {
    for (const widget of this.widgets) {
      try {
        const resources = widget.resources.map((resource) =>
          normaliseResource(resource, this.resourceUrl)
        )
        const names = new Map()
        for (const resource of resources) {
          if (names.has(resource.slot)) {
            throw new Error(`Duplicate widget resource slot: ${resource.slot}`)
          }
          const area = this.statusArea(widget, resource.slot)
          if (
            !area?.querySelector('[data-loading]') ||
            !area.querySelector('[data-error]')
          ) {
            throw new Error(`Missing status for resource: ${resource.slot}`)
          }
          names.set(resource.slot, resource.key)
        }
        widget.init()
        this.widgetResources.set(widget.element, names)
        for (const resource of resources) {
          if (!this.resources.has(resource.key)) {
            this.resources.set(resource.key, resource)
          }
          if (!this.dependants.has(resource.key)) {
            this.dependants.set(resource.key, [])
          }
          this.dependants.get(resource.key).push({ widget, resource })
        }
      } catch (error) {
        showWidgetError(widget.element, error)
      }
    }
    this.root.addEventListener('click', (event) => {
      const button = event.target.closest('[data-retry]')
      if (button && this.root.contains(button)) {
        const widget = button.closest('[data-widget]')
        const key = this.widgetResources.get(widget)?.get(button.dataset.retry)
        if (key !== undefined) {
          this.loadResource(key)
        }
      }
    })
    for (const resource of this.dependants.keys()) {
      this.loadResource(resource)
    }
  }

  statusArea(widget, name) {
    return [...widget.element.querySelectorAll('[data-resource-status]')].find(
      (area) => area.dataset.resourceStatus === name
    )
  }

  setStatus(widget, resource, status) {
    const area = this.statusArea(widget, resource.slot)
    const loading = area?.querySelector('[data-loading]')
    const error = area?.querySelector('[data-error]')
    if (!area || !loading || !error) {
      showWidgetError(
        widget.element,
        new Error(`Missing status for resource: ${resource.slot}`)
      )
      return
    }
    area.hidden = status === 'ready'
    loading.hidden = status !== 'loading'
    error.hidden = status !== 'error'
    widget.pending ??= new Set()
    if (status === 'loading') {
      widget.pending.add(resource.slot)
    } else {
      widget.pending.delete(resource.slot)
    }
    widget.element.setAttribute('aria-busy', String(widget.pending.size > 0))
  }

  loadResource(key) {
    if (!this.dependants.has(key)) {
      return
    }
    const resource = this.resources.get(key)
    if (this.data.has(key)) {
      const data = this.data.get(key)
      this.deliver(key, data)
      return Promise.resolve(data)
    }
    if (this.requests.has(key)) {
      return this.requests.get(key)
    }

    const dependants = this.dependants.get(key)
    dependants.forEach(({ widget, resource }) =>
      this.setStatus(widget, resource, 'loading')
    )
    let response
    try {
      response = this.requestResource(resource, this.fetchResource)
    } catch (error) {
      response = Promise.reject(error)
    }
    const request = Promise.resolve(response)
      .then(async (response) => {
        if (
          !response.ok ||
          response.redirected ||
          !response.headers.get('content-type')?.includes('application/json')
        ) {
          throw new Error('Unable to load resource')
        }
        const result = await response.json()
        if (result.resource !== resource.name || result.data == null) {
          throw new Error('Invalid resource response')
        }
        this.data.set(key, result.data)
        this.deliver(key, result.data)
        return result.data
      })
      .catch((error) => {
        console.error('Resource failed to load', resource.name, error)
        dependants.forEach(({ widget, resource }) =>
          this.setStatus(widget, resource, 'error')
        )
      })
      .finally(() => this.requests.delete(key))
    this.requests.set(key, request)
    return request
  }

  deliver(key, data) {
    for (const { widget, resource } of this.dependants.get(key)) {
      try {
        if (
          resource.slot === resource.name &&
          resource.params === undefined &&
          resource.url === this.resourceUrl
        ) {
          widget.load(resource.name, data)
        } else {
          widget.load(resource.slot, data, resource)
        }
        this.setStatus(widget, resource, 'ready')
      } catch (error) {
        console.error('Widget failed to render', error)
        this.setStatus(widget, resource, 'error')
      }
    }
  }
}
