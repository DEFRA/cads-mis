import {
  isValidReportPeriod,
  isValidReportYear,
  reportPeriodOptions
} from './report-period.js'

describe('report periods', () => {
  test('limits January to the end of the previous year', () => {
    const now = new Date(2026, 0, 15)
    const options = reportPeriodOptions(undefined, undefined, now)
    expect(options.years[0]).toEqual({
      value: 2025,
      text: '2025',
      selected: true
    })
    expect(options.months[0]).toEqual({
      value: 12,
      text: 'December',
      selected: true
    })
    expect(isValidReportPeriod('2026', '1', now)).toBe(false)
    expect(isValidReportPeriod('2025', '12', now)).toBe(true)
  })

  test('accepts previous years and rejects the current or future month', () => {
    const now = new Date(2026, 3, 15)
    expect(isValidReportPeriod('2026', '3', now)).toBe(true)
    expect(isValidReportPeriod('2026', '4', now)).toBe(false)
    expect(isValidReportPeriod('2025', '12', now)).toBe(true)
    expect(isValidReportPeriod('2015', '12', now)).toBe(false)
  })

  test('validates year-only submissions against available years', () => {
    const april = new Date(2026, 3, 15)
    const january = new Date(2026, 0, 15)

    expect(isValidReportYear('2016', april)).toBe(true)
    expect(isValidReportYear('2026', april)).toBe(true)
    expect(isValidReportYear('2026', january)).toBe(false)
    expect(isValidReportYear('2025', january)).toBe(true)
    expect(isValidReportYear('2015', april)).toBe(false)
    expect(isValidReportYear('2027', april)).toBe(false)
    expect(isValidReportYear('2026x', april)).toBe(false)
    expect(isValidReportYear(undefined, april)).toBe(false)
  })
})
