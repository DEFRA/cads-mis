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
