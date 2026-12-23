import { getMockResource, mockDelay } from './mock-resources.js'

describe('mock holding overview resources', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  test.each([
    [0, 3000],
    [0.999999, 8000]
  ])('uses random value %f to delay %i ms', async (random, expected) => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(random)
    const callback = vi.fn()
    const promise = mockDelay().then(callback)
    await vi.advanceTimersByTimeAsync(expected - 1)
    expect(callback).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    await promise
    expect(callback).toHaveBeenCalledOnce()
  })

  test('only exposes the livestock fixture fields needed by these widgets', async () => {
    const livestock = await getMockResource('livestock')
    expect(Object.keys(livestock).sort()).toEqual(['events', 'health'])
    expect(livestock.events.length).toBeGreaterThan(0)
    expect(livestock.health).toHaveProperty('restriction')
    await expect(getMockResource('invalid')).rejects.toThrow('Unknown resource')
  })
})
