import { createHmac, timingSafeEqual } from 'node:crypto'
import { getConfig } from '../../config/config.js'

function signature(reportKey, jobId, startDate, endDate) {
  return createHmac('sha256', getConfig().get('session.cookie.password'))
    .update(JSON.stringify([reportKey, jobId, startDate, endDate]))
    .digest('base64url')
}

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

export function createJobPeriod(reportKey, jobId, dates) {
  const { startDate, endDate } = dates
  return {
    startDate,
    endDate,
    periodSig: signature(reportKey, jobId, startDate, endDate)
  }
}

export function readJobPeriod(reportKey, jobId, query) {
  const { startDate, endDate, periodSig } = query ?? {}
  const start = parseDate(startDate)
  const end = parseDate(endDate)
  if (!start || !end || end <= start || typeof periodSig !== 'string') {
    return null
  }
  const expected = signature(reportKey, jobId, startDate, endDate)
  const actualBytes = Buffer.from(periodSig)
  const expectedBytes = Buffer.from(expected)
  if (
    actualBytes.length !== expectedBytes.length ||
    !timingSafeEqual(actualBytes, expectedBytes)
  ) {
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
    periodSig,
    heading: `${formatter.format(start)} to ${formatter.format(end)}`
  }
}
