import { createApiClient } from '../../api-client.js'
/** @typedef {import('../../types/mibff/report-group.js').ReportGroupListItem} ReportGroupListItem */

/**
 * Fetch all reports for the authenticated user.
 *
 * @param {import('@hapi/hapi').Request} request
 * @returns {Promise<ReportGroupListItem[]>}
 */
export function getUserReportGroups(request) {
  const api = createApiClient(request)
  return api.get('/api/v1/bff/mi/reports/groups')
}
