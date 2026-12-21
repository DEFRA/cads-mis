import { formatGroupKey } from './format-group-key.js'

describe('formatGroupKey', () => {
  test.each([
    ['gb_statistical_reports', 'GB Statistical Reports'],
    ['demo_reports', 'DEMO Reports'],
    ['cads_gb_reports', 'CADS GB Reports'],
    ['some-other_group', 'Some Other Group'],
    ['single', 'Single']
  ])('formats %s as %s', (key, expected) => {
    expect(formatGroupKey(key)).toBe(expected)
  })

  test('returns an empty string for non-string or empty values', () => {
    expect(formatGroupKey(undefined)).toBe('')
    expect(formatGroupKey(null)).toBe('')
    expect(formatGroupKey('')).toBe('')
  })
})
