import { createApiClient } from '../../api-client.js'

export function createReportJob(request, reportKey, params) {
  return createApiClient(request).post(
    `/api/v1/bff/mi/reports/${reportKey}/jobs`,
    params
  )
}

export function getReportJob(request, reportKey, jobId) {
  return createApiClient(request).get(
    `/api/v1/bff/mi/reports/${reportKey}/jobs/${jobId}`
  )
}

export function getReportJobDownload(request, reportKey, jobId, fileType) {
  const query = new URLSearchParams({ fileType })
  return createApiClient(request).get(
    `/api/v1/bff/mi/reports/${reportKey}/job/${jobId}?${query}`
  )
}
