import { createApiClient } from '../../api-client.js'
import {
  createReportJob,
  getReportJob,
  getReportJobDownload
} from './report-jobs.js'

vi.mock('../../api-client.js', () => ({ createApiClient: vi.fn() }))

test.each(['gb_cattle_deaths', 'gb_cattle_imports', 'gb_cattle_registrations'])(
  'calls the three backend job endpoints for %s with their exact paths',
  async (reportKey) => {
    const api = { post: vi.fn(), get: vi.fn() }
    createApiClient.mockReturnValue(api)
    const request = {}
    const params = {
      startDate: '2020-03-01',
      endDate: '2020-04-01',
      reportType: 'xlsx'
    }
    createReportJob(request, reportKey, params)
    getReportJob(request, reportKey, 'job-id')
    getReportJobDownload(request, reportKey, 'job-id', 'json')
    getReportJobDownload(request, reportKey, 'job-id', 'xlsx')
    expect(api.post).toHaveBeenCalledWith(
      `/api/v1/bff/mi/reports/${reportKey}/jobs`,
      params
    )
    expect(api.get).toHaveBeenNthCalledWith(
      1,
      `/api/v1/bff/mi/reports/${reportKey}/jobs/job-id`
    )
    expect(api.get).toHaveBeenNthCalledWith(
      2,
      `/api/v1/bff/mi/reports/${reportKey}/job/job-id?fileType=json`
    )
    expect(api.get).toHaveBeenNthCalledWith(
      3,
      `/api/v1/bff/mi/reports/${reportKey}/job/job-id?fileType=xlsx`
    )
  }
)
