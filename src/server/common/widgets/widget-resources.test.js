import { normaliseResource, requestMockResource } from './widget-resources.js'

describe('widget resource identities', () => {
  test('include endpoint and canonical parameters, but not the local slot', () => {
    const first = normaliseResource(
      { name: 'holding', slot: 'one', params: { b: 2, a: 1 } },
      '/resources'
    )
    const same = normaliseResource(
      { name: 'holding', slot: 'two', params: { a: 1, b: 2 } },
      '/resources'
    )
    const otherUrl = normaliseResource(
      { name: 'holding', url: '/other', params: { a: 1, b: 2 } },
      '/resources'
    )
    expect(first.key).toBe(same.key)
    expect(first.key).not.toBe(otherUrl.key)
    expect(normaliseResource('holding', '/resources').key).toBe('holding')
    expect(
      normaliseResource({ name: 'holding', params: null }, '/resources').key
    ).not.toBe('holding')
  })

  test('rejects unsupported, sparse or cyclic parameters', () => {
    const cyclic = {}
    cyclic.self = cyclic
    const sparse = [1, 2, 3]
    delete sparse[1]
    const symbolKeyed = { [Symbol('key')]: 'value' }
    for (const params of [NaN, sparse, cyclic, symbolKeyed]) {
      expect(() =>
        normaliseResource({ name: 'holding', params }, '/resources')
      ).toThrow(TypeError)
    }
  })

  test('keeps the existing payload and refuses unsupported parameters', () => {
    const fetchResource = vi.fn()
    requestMockResource(
      normaliseResource('holding', '/resources'),
      fetchResource
    )
    expect(fetchResource).toHaveBeenCalledWith(
      '/resources',
      expect.objectContaining({ body: JSON.stringify({ resource: 'holding' }) })
    )
    expect(() =>
      requestMockResource(
        normaliseResource(
          { name: 'holding', params: { cph: '123' } },
          '/resources'
        ),
        fetchResource
      )
    ).toThrow('Parameterized resources require a custom transport')
  })
})
