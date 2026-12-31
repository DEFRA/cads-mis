function canonicaliseArray(value, ancestors) {
  const result = []
  for (let index = 0; index < value.length; index++) {
    if (!Object.hasOwn(value, index)) {
      throw new TypeError('Resource parameters must not contain sparse arrays')
    }
    result.push(canonicaliseValue(value[index], ancestors))
  }
  return result
}

function canonicaliseObject(value, ancestors) {
  if (Object.getOwnPropertySymbols(value).length > 0) {
    throw new TypeError('Resource parameters must not contain symbol keys')
  }
  const keys = Object.keys(value).sort((left, right) =>
    left.localeCompare(right, 'en')
  )
  return Object.fromEntries(
    keys.map((key) => [key, canonicaliseValue(value[key], ancestors)])
  )
}

function isJsonPrimitive(value) {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  )
}

function canonicaliseValue(value, ancestors) {
  if (isJsonPrimitive(value)) {
    return value
  }
  return canonicaliseComposite(value, ancestors)
}

function canonicaliseComposite(value, ancestors) {
  if (typeof value !== 'object' || ancestors.has(value)) {
    throw new TypeError('Resource parameters must be acyclic JSON values')
  }
  if (
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    throw new TypeError('Resource parameters must be plain JSON objects')
  }

  ancestors.add(value)
  try {
    if (Array.isArray(value)) {
      return canonicaliseArray(value, ancestors)
    }
    return canonicaliseObject(value, ancestors)
  } finally {
    ancestors.delete(value)
  }
}

function descriptorFor(resource) {
  const descriptor =
    typeof resource === 'string' ? { name: resource } : resource
  if (
    !descriptor ||
    typeof descriptor !== 'object' ||
    Array.isArray(descriptor)
  ) {
    throw new TypeError('Invalid widget resource')
  }
  return descriptor
}

function validateDescriptor(descriptor) {
  if (typeof descriptor.name !== 'string' || !descriptor.name) {
    throw new TypeError('Widget resource name is required')
  }
  if (descriptor.name.includes('\0')) {
    throw new TypeError('Widget resource name cannot contain null characters')
  }
  if (descriptor.url !== undefined && typeof descriptor.url !== 'string') {
    throw new TypeError('Widget resource URL must be a string')
  }
  if (
    descriptor.slot !== undefined &&
    (typeof descriptor.slot !== 'string' || !descriptor.slot)
  ) {
    throw new TypeError('Widget resource slot must be a non-empty string')
  }
  const allowedKeys = new Set(['name', 'slot', 'url', 'params'])
  if (Object.keys(descriptor).some((key) => !allowedKeys.has(key))) {
    throw new TypeError('Widget resource contains an unknown property')
  }
}

function resourceKey(url, name, params, hasParams, defaultUrl) {
  if (!hasParams && url === defaultUrl) {
    return name
  }
  const parameterKey = hasParams ? ['value', params] : ['absent']
  return `\0${JSON.stringify([url, name, parameterKey])}`
}

export function normaliseResource(resource, defaultUrl) {
  const descriptor = descriptorFor(resource)
  validateDescriptor(descriptor)
  const name = descriptor.name
  const slot = descriptor.slot ?? name
  const url = descriptor.url ?? defaultUrl
  if (typeof url !== 'string' || !url) {
    throw new TypeError('Widget resource URL is required')
  }
  const hasParams = descriptor.params !== undefined
  const params = hasParams
    ? canonicaliseValue(descriptor.params, new Set())
    : undefined
  return {
    name,
    slot,
    url,
    params,
    key: resourceKey(url, name, params, hasParams, defaultUrl)
  }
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
