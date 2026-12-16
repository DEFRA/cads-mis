const monthNames = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
]

const startYear = 2016
const january = 1
const december = 12

export function reportPeriodOptions(year, month, now = new Date()) {
  const latest = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const selectedYear = Number(year) || latest.getFullYear()
  const selectedMonth = Number(month) || latest.getMonth() + 1

  return {
    years: Array.from(
      { length: Math.max(0, latest.getFullYear() - startYear + 1) },
      (_, index) => {
        const value = latest.getFullYear() - index
        return { value, text: String(value), selected: value === selectedYear }
      }
    ),
    months: monthNames
      .map((text, index) => ({
        value: index + 1,
        text,
        selected: index + 1 === selectedMonth
      }))
      .reverse()
  }
}

export function isValidReportYear(year, now = new Date()) {
  if (!/^\d{4}$/.test(String(year))) {
    return false
  }
  const latest = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  return Number(year) >= startYear && Number(year) <= latest.getFullYear()
}

export function isValidReportPeriod(year, month, now = new Date()) {
  if (!isValidReportYear(year, now) || !/^\d{1,2}$/.test(String(month))) {
    return false
  }
  const numericYear = Number(year)
  const numericMonth = Number(month)
  const latest = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  return (
    numericMonth >= january &&
    numericMonth <= december &&
    (numericYear < latest.getFullYear() ||
      (numericYear === latest.getFullYear() &&
        numericMonth <= latest.getMonth() + 1))
  )
}

export function validateReportPeriod(payload, yearOnly, now = new Date()) {
  const { periodType = 'month', year, month } = payload
  let isValid = false
  let validationError = 'Select a reporting period'
  let errorTarget = 'period-month'
  let dateRange = null

  if (periodType === 'range') {
    dateRange = reportDateRange(payload)
    isValid = Boolean(dateRange)
    validationError =
      'Enter valid dates in order with a date range of no more than 3 months'
    errorTarget = 'startDate-day'
  } else if (periodType === 'month') {
    errorTarget = 'year'
    if (yearOnly) {
      isValid = isValidReportYear(year, now)
      validationError = 'Select a valid year'
    } else {
      isValid = isValidReportPeriod(year, month, now)
      validationError = 'Select a valid year and month before the current month'
    }
  } else {
    isValid = false
    validationError = 'Select a reporting period'
    errorTarget = 'period-month'
  }

  return {
    isValid,
    validationError: isValid ? null : validationError,
    errorTarget,
    dateRange
  }
}

function validateDateParts(day, month, year) {
  return (
    typeof day === 'string' &&
    typeof month === 'string' &&
    typeof year === 'string' &&
    /^\d{1,2}$/.test(day) &&
    /^\d{1,2}$/.test(month) &&
    /^\d{4}$/.test(year) &&
    Number(year) > 0
  )
}

function parseDate(payload, prefix) {
  const day = payload[`${prefix}-day`]
  const month = payload[`${prefix}-month`]
  const year = payload[`${prefix}-year`]
  if (!validateDateParts(day, month, year)) {
    return null
  }
  const date = new Date(0)
  date.setUTCHours(0, 0, 0, 0)
  date.setUTCFullYear(Number(year), Number(month) - 1, Number(day))
  return date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day)
    ? date
    : null
}

export function reportDateRange(payload) {
  const start = parseDate(payload, 'startDate')
  const end = parseDate(payload, 'endDate')
  if (
    !start ||
    !end ||
    end < start ||
    (end.getUTCFullYear() === 9999 &&
      end.getUTCMonth() === 11 &&
      end.getUTCDate() === 31)
  ) {
    return null
  }

  const exclusiveEnd = new Date(end)
  exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1)
  const limit = new Date(start)
  const startDay = limit.getUTCDate()
  limit.setUTCDate(1)
  limit.setUTCMonth(limit.getUTCMonth() + 4, 0)
  limit.setUTCDate(Math.min(startDay, limit.getUTCDate()))
  if (exclusiveEnd > limit) {
    return null
  }
  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: exclusiveEnd.toISOString().slice(0, 10)
  }
}
