import Boom from '@hapi/boom'
import { asyncReports } from '../report/async-reports.js'
import {
  createReportJob,
  getReportJob,
  getReportJobDownload
} from '../common/clients/requests/mibff/report-jobs.js'
import {
  isValidReportPeriod,
  isValidReportYear,
  reportDateRange,
  reportPeriodOptions
} from '../report/report-period.js'
import { statusCodes } from '../common/constants/status-codes.js'
import { getConfig } from '../../config/config.js'

const jobIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const maxReportBytes = 83886080 // 80 * 1024 * 1024
const decemberMonth = 12
const config = getConfig()
const isAllowedDownloadProtocol = (url) =>
  url.protocol === 'https:' ||
  (url.protocol === 'http:' && config.get('allowInsecureDownloadUrls'))

function getReportKey(request) {
  const { reportKey } = request.params
  if (!Object.hasOwn(asyncReports, reportKey)) {
    throw Boom.notFound('Report not found')
  }
  return reportKey
}

function jobPath(reportKey, jobId) {
  return `/report/${reportKey}/jobs/${jobId}`
}

function validateJobId(jobId) {
  if (!jobIdPattern.test(jobId)) {
    throw Boom.badRequest('Invalid report job ID')
  }
}

async function readStatus(request) {
  const reportKey = getReportKey(request)
  const { jobId } = request.params
  validateJobId(jobId)
  const result = await getReportJob(request, reportKey, jobId)
  if (
    result?.jobId !== jobId ||
    typeof result.isReady !== 'boolean' ||
    (result.status === 'complete' && !result.isReady) ||
    (result.status !== 'complete' && result.isReady)
  ) {
    throw Boom.badGateway('Invalid report job status')
  }
  return result.status
}

function noStore(response) {
  return response
    .header('Cache-Control', 'no-store')
    .header('Referrer-Policy', 'no-referrer')
}

function statusView(h, reportKey, jobId, status, extra = {}) {
  return noStore(
    h.view('download/report-job', {
      pageTitle: 'Report status',
      reportPath: `/report/${reportKey}`,
      jobPath: jobPath(reportKey, jobId),
      status,
      ...extra
    })
  )
}

async function reportUrl(request, reportKey, jobId, fileType) {
  let result
  try {
    result = await getReportJobDownload(request, reportKey, jobId, fileType)
  } catch (error) {
    const statusCode = error?.output?.statusCode
    throw reportDataError('report-link-request-failed', {
      ...(Number.isInteger(statusCode) && { statusCode })
    })
  }
  let url
  try {
    url = new URL(result?.downloadUrl)
  } catch {
    throw reportDataError('report-link-url-invalid')
  }
  if (!isAllowedDownloadProtocol(url) || url.username || url.password) {
    throw reportDataError('report-link-url-disallowed')
  }
  const expiresAt = new Date(result?.expiresAt)
  if (!Number.isFinite(expiresAt.getTime())) {
    throw reportDataError('report-link-expiry-invalid')
  }
  if (expiresAt <= new Date()) {
    throw reportDataError('report-link-expired')
  }
  return url
}

const timeoutMilliseconds = 30000

class ReportDataError extends Error {
  constructor(code, details = {}) {
    super(code)
    this.code = code
    this.details = details
  }
}

function reportDataError(code, details = {}) {
  return new ReportDataError(code, details)
}

async function fetchReport(url) {
  let response
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMilliseconds),
      redirect: 'error'
    })
  } catch (error) {
    throw reportDataError(
      error.name === 'TimeoutError' || error.name === 'AbortError'
        ? 'report-fetch-timeout'
        : 'report-fetch-failed',
      { errorName: safeErrorName(error) }
    )
  }

  if (!response.ok || !response.body) {
    throw reportDataError('report-fetch-http-error', {
      statusCode: response.status,
      hasBody: Boolean(response.body)
    })
  }

  const contentLength = Number(response.headers.get('content-length'))
  if (Number.isSafeInteger(contentLength) && contentLength > maxReportBytes) {
    throw reportDataError('report-data-too-large', {
      contentLength,
      maxReportBytes
    })
  }

  const chunks = []
  let size = 0
  try {
    for await (const chunk of response.body) {
      size += chunk.length
      if (size > maxReportBytes) {
        throw reportDataError('report-data-too-large', {
          bytesReceived: size,
          maxReportBytes
        })
      }
      chunks.push(chunk)
    }
  } catch (error) {
    if (error instanceof ReportDataError) {
      throw error
    }
    throw reportDataError('report-response-read-failed', {
      bytesReceived: size,
      errorName: safeErrorName(error)
    })
  }

  let data
  try {
    data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw reportDataError('report-json-invalid', { bytesReceived: size })
  }
  if (
    !Array.isArray(data) ||
    data.some(
      (row) =>
        !row ||
        typeof row !== 'object' ||
        Array.isArray(row) ||
        Object.values(row).some(
          (value) => value !== null && typeof value === 'object'
        )
    )
  ) {
    throw reportDataError('report-json-invalid-shape', { bytesReceived: size })
  }
  return data
}

function safeErrorName(error) {
  return ['AbortError', 'TimeoutError', 'TypeError'].includes(error?.name)
    ? error.name
    : 'Error'
}

function tableData(data) {
  const keys = [...new Set(data.flatMap((row) => Object.keys(row)))]
  return {
    head: keys.map((key) => ({
      text: key
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .replace(/[_-]+/g, ' ')
        .replace(/^./, (letter) => letter.toUpperCase())
    })),
    rows: data.map((row) =>
      keys.map((key) => ({
        text: Object.hasOwn(row, key) ? String(row[key] ?? '') : ''
      }))
    )
  }
}

function extractedDates(year, yearOnly, selectedMonth) {
  const endYear =
    Number(year) + (yearOnly || selectedMonth === decemberMonth ? 1 : 0)
  const endMonth =
    yearOnly || selectedMonth === decemberMonth ? 1 : selectedMonth + 1
  return { endYear, endMonth }
}

export const startReportJobController = {
  handler: async (request, h) => {
    const reportKey = getReportKey(request)
    const reportPath = `/report/${reportKey}`
    const payload = request.payload ?? {}
    const { year, month, periodType = 'month' } = payload
    const yearOnly = reportKey === 'gb_cattle_deaths'
    const dateRange = periodType === 'range' ? reportDateRange(payload) : null
    const validSelection =
      periodType === 'range'
        ? Boolean(dateRange)
        : periodType === 'month' &&
          (yearOnly
            ? isValidReportYear(year)
            : isValidReportPeriod(year, month))
    if (!validSelection) {
      const periodError =
        periodType === 'range'
          ? 'Enter valid dates in order with a date range of no more than 3 months'
          : periodType !== 'month'
            ? 'Select a reporting period'
            : yearOnly
              ? 'Select a valid year'
              : 'Select a valid year and month before the current month'
      return noStore(
        h
          .view(`report/views/${reportKey}`, {
            pageTitle: `Error: ${asyncReports[reportKey]}`,
            reportKey,
            periodOptions: reportPeriodOptions(year, month),
            periodType,
            periodValues: payload,
            periodError,
            periodErrorTarget:
              periodType === 'range'
                ? 'startDate-day'
                : periodType === 'month'
                  ? 'year'
                  : 'period-month'
          })
          .code(statusCodes.badRequest)
      )
    }

    let dates = dateRange
    if (periodType === 'month') {
      const selectedMonth = yearOnly ? 1 : Number(month)
      const { endYear, endMonth } = extractedDates(
        year,
        yearOnly,
        selectedMonth
      )
      dates = {
        startDate: `${year}-${String(selectedMonth).padStart(2, '0')}-01`,
        endDate: `${endYear}-${String(endMonth).padStart(2, '0')}-01`
      }
    }
    let result
    try {
      result = await createReportJob(request, reportKey, {
        ...dates,
        reportType: 'xlsx'
      })
      if (!result?.jobId || !jobIdPattern.test(result.jobId)) {
        throw new Error('Invalid report job ID returned by backend')
      }
    } catch (error) {
      request.log(['error', 'report-job-create'], error)
      return noStore(
        h
          .view('download/report-job', {
            pageTitle: 'There is a problem requesting your report',
            reportPath,
            status: 'start-unavailable'
          })
          .code(statusCodes.badGateway)
      )
    }
    return noStore(
      h.redirect(jobPath(reportKey, result.jobId)).code(statusCodes.seeOther)
    )
  }
}

export const reportJobStatusController = {
  handler: async (request, h) => {
    const status = await readStatus(request)
    return noStore(h.response({ status }))
  }
}

export const reportJobPageController = {
  handler: async (request, h) => {
    const reportKey = getReportKey(request)
    const { jobId } = request.params
    validateJobId(jobId)
    let status
    try {
      status = await readStatus(request)
    } catch (error) {
      request.log(['error', 'report-job-status'], error)
      return statusView(h, reportKey, jobId, 'unavailable').code(
        statusCodes.badGateway
      )
    }

    if (status !== 'complete') {
      return statusView(h, reportKey, jobId, status)
    }

    try {
      const url = await reportUrl(request, reportKey, jobId, 'json')
      const data = await fetchReport(url)
      return noStore(
        h.view('download/report-results', {
          pageTitle: asyncReports[reportKey],
          heading: asyncReports[reportKey],
          reportPath: `/report/${reportKey}`,
          downloadPath: `${jobPath(reportKey, jobId)}/download`,
          ...tableData(data)
        })
      )
    } catch (error) {
      const reason =
        error instanceof ReportDataError
          ? error.code
          : 'report-unexpected-error'
      const details = error instanceof ReportDataError ? error.details : {}
      request.logger.error(
        {
          event: 'report-job-data',
          reportKey,
          jobId,
          reason,
          ...details
        },
        `Unable to display report data: ${reason} ${JSON.stringify(details)}`
      )
      return statusView(h, reportKey, jobId, 'data-unavailable').code(
        statusCodes.badGateway
      )
    }
  }
}

export const reportJobDownloadController = {
  handler: async (request, h) => {
    const reportKey = getReportKey(request)
    const { jobId } = request.params
    validateJobId(jobId)
    try {
      const status = await readStatus(request)
      if (status !== 'complete') {
        return statusView(h, reportKey, jobId, status)
      }
      const url = await reportUrl(request, reportKey, jobId, 'xlsx')
      return noStore(h.redirect(url.href))
    } catch (error) {
      request.log(
        ['error', 'report-job-download'],
        'Unable to retrieve a valid report download link'
      )
      return statusView(h, reportKey, jobId, 'download-unavailable').code(
        statusCodes.badGateway
      )
    }
  }
}
