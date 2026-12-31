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

  test('loads the holding and movement-trend responses from JSON data', async () => {
    const holding = await getMockResource('holding')
    const trends = await getMockResource('movement-trends')

    expect(holding.cph).toBe('1X/1XX/0XXX')
    expect(holding.cads.keeper.name).toBe('Sample keeper 001')
    expect(trends.observations).toHaveLength(31)
    expect(trends.observations[0]).toMatchObject({
      dimension: 'year',
      period: '2019',
      movementDirection: 'ON'
    })
  })
})
