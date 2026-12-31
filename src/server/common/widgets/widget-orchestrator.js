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
      this.registerWidget(widget)
    }
    this.bindRetry()
    for (const resource of this.dependants.keys()) {
      this.loadResource(resource)
    }
  }

  registerWidget(widget) {
    let resources
    try {
      resources = widget.resources.map((resource) =>
        normaliseResource(resource, this.resourceUrl)
      )
    } catch (error) {
      showWidgetError(widget.element, error)
      return
    }

    const invalidReason = this.invalidResourceReason(widget, resources)
    if (invalidReason) {
      showWidgetError(widget.element, new Error(invalidReason))
      return
    }

    try {
      this.initialiseWidget(widget)
    } catch (error) {
      showWidgetError(widget.element, error)
      return
    }
    this.registerDependencies(widget, resources)
  }

  initialiseWidget(widget) {
    if (typeof widget.init === 'function') {
      widget.init()
    }
  }

  invalidResourceReason(widget, resources) {
    const slots = new Set()
    for (const descriptor of resources) {
      if (slots.has(descriptor.slot)) {
        return `Duplicate widget resource slot: ${descriptor.slot}`
      }
      slots.add(descriptor.slot)
      const area = this.statusArea(widget, descriptor.slot)
      if (
        !area?.querySelector('[data-loading]') ||
        !area.querySelector('[data-error]')
      ) {
        return `Missing status for resource: ${descriptor.slot}`
      }
    }
    return null
  }

  registerDependencies(widget, resources) {
    const slots = new Map()
    for (const descriptor of resources) {
      slots.set(descriptor.slot, descriptor.key)
      if (!this.resources.has(descriptor.key)) {
        this.resources.set(descriptor.key, descriptor)
      }
      if (!this.dependants.has(descriptor.key)) {
        this.dependants.set(descriptor.key, [])
      }
      this.dependants.get(descriptor.key).push({ widget, descriptor })
    }
    this.widgetResources.set(widget.element, slots)
  }

  bindRetry() {
    this.root.addEventListener('click', (event) => {
      const button = event.target?.closest?.('[data-retry]')
      if (!button || !this.root.contains(button)) {
        return
      }
      const widget = button.closest('[data-widget]')
      const key = this.widgetResources.get(widget)?.get(button.dataset.retry)
      if (key !== undefined) {
        this.loadResource(key)
      }
    })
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
      return Promise.resolve(undefined)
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

    const resourceDependants = this.dependants.get(key)
    this.setDependantsStatus(resourceDependants, 'loading')
    let responsePromise
    try {
      responsePromise = this.requestResource(resource, this.fetchResource)
    } catch (error) {
      responsePromise = Promise.reject(error)
    }
    const request = Promise.resolve(responsePromise)
      .then((apiResponse) => this.readResourceData(apiResponse, resource.name))
      .then((data) => {
        this.data.set(key, data)
        this.deliver(key, data)
        return data
      })
      .catch((error) => {
        console.error('Resource failed to load', resource.name, error)
        this.setDependantsStatus(resourceDependants, 'error')
      })
      .finally(() => this.requests.delete(key))
    this.requests.set(key, request)
    return request
  }

  async readResourceData(apiResponse, resourceName) {
    const contentType = apiResponse.headers.get('content-type')
    if (
      !apiResponse.ok ||
      apiResponse.redirected ||
      !contentType?.includes('application/json')
    ) {
      throw new Error('Unable to load resource')
    }
    const result = await apiResponse.json()
    if (result.resource !== resourceName || result.data == null) {
      throw new Error('Invalid resource response')
    }
    return result.data
  }

  setDependantsStatus(resourceDependants, status) {
    for (const { widget, descriptor } of resourceDependants) {
      this.setStatus(widget, descriptor, status)
    }
  }

  deliver(key, data) {
    for (const { widget, descriptor } of this.dependants.get(key)) {
      try {
        this.loadIntoWidget(widget, descriptor, data)
        this.setStatus(widget, descriptor, 'ready')
      } catch (error) {
        console.error('Widget failed to render', error)
        this.setStatus(widget, descriptor, 'error')
      }
    }
  }

  loadIntoWidget(widget, descriptor, data) {
    const usesLegacyContract =
      descriptor.slot === descriptor.name &&
      descriptor.params === undefined &&
      descriptor.url === this.resourceUrl
    if (usesLegacyContract) {
      widget.load(descriptor.name, data)
      return
    }
    widget.load(descriptor.slot, data, descriptor)
  }
}
