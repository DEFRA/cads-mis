import { getMockResource, mockDelay, resourceNames } from './mock-resources.js'

export const resourceController = {
  async handler(request, h) {
    if (!request.auth?.credentials) {
      return h.response({ error: 'Sign in to load this report.' }).code(401)
    }

    const payload = request.payload
    if (
      !payload ||
      typeof payload !== 'object' ||
      Array.isArray(payload) ||
      Object.keys(payload).length !== 1 ||
      !resourceNames.includes(payload.resource)
    ) {
      return h.response({ error: 'Unknown resource.' }).code(400)
    }

    const [data] = await Promise.all([
      getMockResource(payload.resource),
      mockDelay()
    ])
    return h
      .response({ resource: payload.resource, data })
      .header('Cache-Control', 'no-store')
  }
}
