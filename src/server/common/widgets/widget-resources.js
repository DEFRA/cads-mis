function canonicalise(value, ancestors = new Set()) {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean'
  ) {
    return value
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }
  if (
    typeof value !== 'object' ||
    ancestors.has(value) ||
    (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype)
  ) {
    throw new TypeError('Resource parameters must be JSON values')
  }
  ancestors.add(value)
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index++) {
      if (!Object.hasOwn(value, index)) {
        throw new TypeError(
          'Resource parameters must not contain sparse arrays'
        )
      }
    }
  }
  const result = Array.isArray(value)
    ? value.map((item) => canonicalise(item, ancestors))
    : Object.fromEntries(
        Object.keys(value)
          .sort()
          .map((key) => [key, canonicalise(value[key], ancestors)])
      )
  ancestors.delete(value)
  return result
}

export function normaliseResource(resource, defaultUrl) {
  const descriptor =
    typeof resource === 'string' ? { name: resource } : resource
  if (
    !descriptor ||
    typeof descriptor.name !== 'string' ||
    !descriptor.name ||
    descriptor.name.includes('\0') ||
    (descriptor.url !== undefined && typeof descriptor.url !== 'string') ||
    (descriptor.slot !== undefined &&
      (typeof descriptor.slot !== 'string' || !descriptor.slot))
  ) {
    throw new TypeError('Invalid widget resource')
  }
  const { name, params } = descriptor
  const slot = descriptor.slot ?? name
  const url = descriptor.url ?? defaultUrl
  if (typeof url !== 'string' || !url) {
    throw new TypeError('Widget resource URL is required')
  }
  const normalisedParams =
    params === undefined ? undefined : canonicalise(params)
  const key =
    normalisedParams === undefined && url === defaultUrl
      ? name
      : `\0${JSON.stringify([url, name, normalisedParams === undefined ? ['absent'] : ['value', normalisedParams]])}`
  return { name, slot, url, params: normalisedParams, key }
}

export function requestMockResource(resource, fetchResource) {
  if (resource.params !== undefined) {
    throw new Error('Parameterized resources require a custom transport')
  }
  return fetchResource(resource.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify({ resource: resource.name }),
    cache: 'no-store',
    signal: AbortSignal.timeout(20000)
  })
}
