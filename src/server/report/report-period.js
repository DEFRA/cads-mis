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

export function reportPeriodOptions(year, month, now = new Date()) {
  const latest = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const selectedYear = Number(year) || latest.getFullYear()
  const selectedMonth = Number(month) || latest.getMonth() + 1

  return {
    years: Array.from(
      { length: Math.max(0, latest.getFullYear() - 2016 + 1) },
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

export function isValidReportPeriod(year, month, now = new Date()) {
  if (!/^\d{4}$/.test(String(year)) || !/^\d{1,2}$/.test(String(month))) {
    return false
  }
  const numericYear = Number(year)
  const numericMonth = Number(month)
  const latest = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  return (
    numericYear >= 2016 &&
    numericMonth >= 1 &&
    numericMonth <= 12 &&
    (numericYear < latest.getFullYear() ||
      (numericYear === latest.getFullYear() &&
        numericMonth <= latest.getMonth() + 1))
  )
}
