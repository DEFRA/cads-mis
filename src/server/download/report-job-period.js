function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null
  }
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
    ? date
    : null
}

export function createJobPeriod(dates) {
  const { startDate, endDate } = dates
  return { startDate, endDate }
}

export function readJobPeriod(query) {
  const { startDate, endDate } = query ?? {}
  const start = parseDate(startDate)
  const end = parseDate(endDate)
  if (!start || !end || end <= start) {
    return null
  }
  end.setUTCDate(end.getUTCDate() - 1)
  const formatter = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  })
  return {
    startDate,
    endDate,
    heading: `${formatter.format(start)} to ${formatter.format(end)}`
  }
}
