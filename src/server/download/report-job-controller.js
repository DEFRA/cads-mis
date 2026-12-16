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
  reportPeriodOptions
} from '../report/report-period.js'
import { statusCodes } from '../common/constants/status-codes.js'
import { getConfig } from '../../config/config.js'

const jobIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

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

export const startReportJobController = {
  handler: async (request, h) => {
    const reportKey = getReportKey(request)
    const reportPath = `/report/${reportKey}`
    const { year, month } = request.payload ?? {}
    const yearOnly = reportKey === 'gb_cattle_deaths'
    if (
      yearOnly ? !isValidReportYear(year) : !isValidReportPeriod(year, month)
    ) {
      return noStore(
        h
          .view(`report/views/${reportKey}`, {
            pageTitle: `Error: ${asyncReports[reportKey]}`,
            reportKey,
            periodOptions: reportPeriodOptions(year, month),
            periodError: yearOnly
              ? 'Select a valid year'
              : 'Select a valid year and month before the current month'
          })
          .code(statusCodes.badRequest)
      )
    }

    let result
    try {
      result = await createReportJob(request, reportKey, {
        year: String(year),
        ...(!yearOnly && { month: String(month).padStart(2, '0') }),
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
      h
        .redirect(`${jobPath(reportKey, result.jobId)}?download=1`)
        .code(statusCodes.seeOther)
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
      const result = await getReportJobDownload(request, reportKey, jobId)
      const url = new URL(result.downloadUrl)
      const expiresAt = new Date(result.expiresAt)
      if (
        !isAllowedDownloadProtocol(url) ||
        url.username ||
        url.password ||
        !Number.isFinite(expiresAt.getTime()) ||
        expiresAt <= new Date()
      ) {
        throw new Error('Invalid report download URL or expiry')
      }
      return statusView(h, reportKey, jobId, status, {
        downloadUrl: url.href,
        autoDownload: request.query.download === '1'
      })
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
