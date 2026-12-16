import {
  isValidReportPeriod,
  isValidReportYear,
  reportDateRange,
  reportPeriodOptions,
  validateReportPeriod
} from './report-period.js'

describe('report periods', () => {
  test.each([
    [{ year: '2020' }, true, true, null, 'year'],
    [{ year: 'invalid' }, true, false, 'Select a valid year', 'year'],
    [
      { periodType: 'month', year: '2020', month: '3' },
      false,
      true,
      null,
      'year'
    ],
    [
      { year: '2026', month: '4' },
      false,
      false,
      'Select a valid year and month before the current month',
      'year'
    ],
    [
      { periodType: 'range' },
      false,
      false,
      'Enter valid dates in order with a date range of no more than 3 months',
      'startDate-day'
    ],
    [
      { periodType: 'unknown' },
      false,
      false,
      'Select a reporting period',
      'period-month'
    ]
  ])(
    'validates selection %o with yearOnly=%s',
    (payload, yearOnly, isValid, validationError, errorTarget) => {
      expect(
        validateReportPeriod(payload, yearOnly, new Date(2026, 3, 15))
      ).toEqual({
        isValid,
        validationError,
        errorTarget,
        dateRange: null
      })
    }
  )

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

describe('specific report date ranges', () => {
  function range(start, end) {
    const [startYear, startMonth, startDay] = start.split('-')
    const [endYear, endMonth, endDay] = end.split('-')
    return {
      'startDate-day': startDay,
      'startDate-month': startMonth,
      'startDate-year': startYear,
      'endDate-day': endDay,
      'endDate-month': endMonth,
      'endDate-year': endYear
    }
  }

  test.each([
    ['2026-01-01', '2026-03-31', '2026-04-01'],
    ['2023-12-01', '2024-02-29', '2024-03-01'],
    ['2024-01-31', '2024-04-29', '2024-04-30'],
    ['2024-02-29', '2024-02-29', '2024-03-01'],
    ['0001-01-01', '0001-01-01', '0001-01-02']
  ])('converts %s to %s to an exclusive end', (start, end, exclusiveEnd) => {
    expect(reportDateRange(range(start, end))).toEqual({
      startDate: start,
      endDate: exclusiveEnd
    })
  })

  test.each([
    ['2026-01-01', '2026-04-01'],
    ['2024-01-31', '2024-04-30'],
    ['2026-04-02', '2026-04-01'],
    ['2023-02-29', '2023-03-01'],
    ['2024-04-31', '2024-05-01'],
    ['0000-01-01', '0000-01-02'],
    ['9999-12-31', '9999-12-31']
  ])('rejects invalid or oversized range %s to %s', (start, end) => {
    expect(reportDateRange(range(start, end))).toBeNull()
  })

  test('rejects missing and malformed components', () => {
    expect(reportDateRange({})).toBeNull()
    expect(
      reportDateRange({
        ...range('2024-01-01', '2024-01-02'),
        'startDate-day': ['1']
      })
    ).toBeNull()
  })

  test('returns the parsed range with no validation error', () => {
    expect(
      validateReportPeriod(
        { periodType: 'range', ...range('2024-01-01', '2024-03-31') },
        true
      )
    ).toEqual({
      isValid: true,
      validationError: null,
      errorTarget: 'startDate-day',
      dateRange: { startDate: '2024-01-01', endDate: '2024-04-01' }
    })
  })
})
