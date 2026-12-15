import { createServer } from '../server.js'
import { asyncReports } from '../report/async-reports.js'
import { getUserReportPermissions } from '../common/clients/requests/mibff/get-user-report-permissions.js'
import {
  createReportJob,
  getReportJob,
  getReportJobDownload
} from '../common/clients/requests/mibff/report-jobs.js'
import { getConfig } from '../../config/config.js'

vi.mock('../../auth/auth-required.js', () => ({
  authRequired: vi.fn((_request, h) => h.continue)
}))
vi.mock(
  '../common/clients/requests/mibff/get-user-report-permissions.js',
  () => ({
    getUserReportPermissions: vi.fn()
  })
)
vi.mock('../common/clients/requests/mibff/report-jobs.js', () => ({
  createReportJob: vi.fn(),
  getReportJob: vi.fn(),
  getReportJobDownload: vi.fn()
}))

const jobId = '692e1109-5ef5-4cc0-8dd2-3b372693cf73'
describe.each(Object.keys(asyncReports))(
  '%s report job journey',
  (reportKey) => {
    const reportPath = `/report/${reportKey}`
    const jobPath = `${reportPath}/jobs/${jobId}`
    const yearOnly = reportKey === 'gb_cattle_deaths'
    let server

    beforeAll(async () => {
      server = await createServer()
      await server.initialize()
      getConfig().set('allowInsecureDownloadUrls', true)
    })

    afterAll(async () => {
      await server.stop({ timeout: 0 })
    })

    beforeEach(() => {
      vi.resetAllMocks()
      getUserReportPermissions.mockResolvedValue({
        permissions: ['REPORT_VIEW']
      })
      createReportJob.mockResolvedValue({ jobId })
      getReportJob.mockResolvedValue({
        jobId,
        status: 'pending',
        isReady: false
      })
      getReportJobDownload.mockResolvedValue({
        downloadUrl: 'https://example.com/report.xlsx?signature=example',
        expiresAt: new Date(Date.now() + 900000).toISOString()
      })
    })

    test('renders usable options and a POST form without JavaScript', async () => {
      const response = await server.inject(reportPath)
      expect(response.statusCode).toBe(200)
      expect(response.payload).toContain('method="post"')
      expect(response.payload).toContain(`action="${reportPath}/jobs"`)
      expect(response.payload).toContain(asyncReports[reportKey])
      expect(response.payload).toContain('value="2016"')
      if (yearOnly) {
        expect(response.payload).not.toContain('name="month"')
      } else {
        expect(response.payload).toContain('name="month"')
        expect(response.payload).toContain('January')
        expect(response.payload).toContain('December')
      }
    })

    test('creates one job with the existing parameter format and redirects', async () => {
      const response = await server.inject({
        method: 'POST',
        url: `${reportPath}/jobs`,
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        payload: yearOnly ? 'year=2020' : 'year=2020&month=3'
      })
      expect(response.statusCode).toBe(303)
      expect(response.headers.location).toBe(`${jobPath}?download=1`)
      expect(response.headers['cache-control']).toContain('no-store')
      expect(createReportJob).toHaveBeenCalledOnce()
      expect(createReportJob).toHaveBeenCalledWith(
        expect.anything(),
        reportKey,
        yearOnly
          ? { year: '2020', reportType: 'xlsx' }
          : { year: '2020', month: '03', reportType: 'xlsx' }
      )
    })

    test('does not automatically retry a job creation whose result is unknown', async () => {
      createReportJob.mockRejectedValue(new Error('Connection lost'))
      const response = await server.inject({
        method: 'POST',
        url: `${reportPath}/jobs`,
        payload: { year: '2020', month: '3' }
      })
      expect(response.statusCode).toBe(502)
      expect(response.payload).toContain(
        'could not confirm your report request'
      )
      expect(response.payload).toContain(
        'Do not submit another request immediately'
      )
      expect(createReportJob).toHaveBeenCalledOnce()
    })

    test.each(
      yearOnly
        ? [{ year: '2015' }, { year: '9999' }, { year: '' }, {}]
        : [
            { year: '2015', month: '1' },
            { year: '9999', month: '1' },
            { year: '2020', month: '13' },
            { year: '2020', month: 'invalid' },
            { year: '2020' },
            { year: '', month: '' }
          ]
    )('rejects invalid period %o without creating a job', async (payload) => {
      const response = await server.inject({
        method: 'POST',
        url: `${reportPath}/jobs`,
        payload
      })
      expect(response.statusCode).toBe(400)
      expect(response.payload).toContain(
        yearOnly ? 'Select a valid year' : 'Select a valid year and month'
      )
      expect(response.payload).toContain(asyncReports[reportKey])
      expect(response.payload).toContain(`action="${reportPath}/jobs"`)
      expect(response.payload).toContain('id="year-error"')
      expect(response.payload).toContain('aria-describedby="year-error"')
      if (yearOnly) {
        expect(response.payload).not.toContain('name="month"')
      }
      expect(createReportJob).not.toHaveBeenCalled()
    })

    if (yearOnly) {
      test('does not forward a supplied month', async () => {
        const response = await server.inject({
          method: 'POST',
          url: `${reportPath}/jobs`,
          payload: { year: '2020', month: '3' }
        })

        expect(response.statusCode).toBe(303)
        expect(createReportJob).toHaveBeenCalledWith(
          expect.anything(),
          reportKey,
          { year: '2020', reportType: 'xlsx' }
        )
      })
    }

    test.each(['pending', 'processing'])(
      'renders manual check and polling for %s',
      async (status) => {
        getReportJob.mockResolvedValue({ jobId, status, isReady: false })
        const page = await server.inject(jobPath)
        expect(page.statusCode).toBe(200)
        expect(page.payload).toContain('Your report is being prepared')
        expect(page.payload).toContain('Check status')
        expect(page.payload).toContain(`${jobPath}/status`)
        const response = await server.inject(`${jobPath}/status`)
        expect(response.result).toEqual({ status })
        expect(getReportJob).toHaveBeenCalledWith(
          expect.anything(),
          reportKey,
          jobId
        )
        expect(getReportJobDownload).not.toHaveBeenCalled()
        expect(createReportJob).not.toHaveBeenCalled()
      }
    )

    test('renders ready link without proxying the report and enables automatic download', async () => {
      getReportJob.mockResolvedValue({
        jobId,
        status: 'complete',
        isReady: true
      })
      const page = await server.inject(`${jobPath}?download=1`)
      expect(page.statusCode).toBe(200)
      expect(page.payload).toContain('Your report is ready')
      expect(page.payload).toContain(
        'https://example.com/report.xlsx?signature=example'
      )
      expect(page.payload).toContain('data-module="report-job-download"')
      expect(page.headers['cache-control']).toContain('no-store')
      expect(page.headers['referrer-policy']).toBe('no-referrer')
      expect(getReportJobDownload).toHaveBeenCalledWith(
        expect.anything(),
        reportKey,
        jobId
      )
      expect(createReportJob).not.toHaveBeenCalled()

      const manualPage = await server.inject(jobPath)
      expect(manualPage.payload).not.toContain(
        'data-module="report-job-download"'
      )
    })

    test.each([
      ['failed', 'Your report could not be prepared'],
      ['expired', 'Your report has expired']
    ])('renders %s without fetching a download', async (status, heading) => {
      getReportJob.mockResolvedValue({ jobId, status, isReady: false })
      const page = await server.inject(jobPath)
      expect(page.payload).toContain(heading)
      expect(page.payload).toContain('Return to the report form')
      expect(page.payload).toContain(`href="${reportPath}"`)
      expect(getReportJobDownload).not.toHaveBeenCalled()
    })

    test('offers a manual retry when status is unavailable', async () => {
      getReportJob.mockRejectedValue(new Error('Backend unavailable'))
      const page = await server.inject(jobPath)
      expect(page.statusCode).toBe(502)
      expect(page.payload).toContain('Check status')
      expect(createReportJob).not.toHaveBeenCalled()
    })

    test.each([
      { downloadUrl: 'javascript:alert(1)', expiresAt: '2099-01-01' },
      { downloadUrl: 'https://example.com/report', expiresAt: '2000-01-01' },
      { downloadUrl: 'https://example.com/report', expiresAt: 'invalid' }
    ])('does not expose invalid download data', async (download) => {
      getReportJob.mockResolvedValue({
        jobId,
        status: 'complete',
        isReady: true
      })
      getReportJobDownload.mockResolvedValue(download)
      const page = await server.inject(jobPath)
      expect(page.statusCode).toBe(502)
      expect(page.payload).toContain('get a download link')
      expect(page.payload).not.toContain(download.downloadUrl)
    })

    test('rejects invalid job IDs and inconsistent backend statuses', async () => {
      expect(
        (await server.inject(`${reportPath}/jobs/invalid`)).statusCode
      ).toBe(400)
      getReportJob.mockResolvedValue({
        jobId,
        status: 'complete',
        isReady: false
      })
      expect((await server.inject(`${jobPath}/status`)).statusCode).toBe(502)
      expect(getReportJobDownload).not.toHaveBeenCalled()
    })

    test('allows the journey without a frontend export-permission check', async () => {
      const form = await server.inject(reportPath)
      expect(form.statusCode).toBe(200)
      expect(form.payload).toContain(`action="${reportPath}/jobs"`)

      getUserReportPermissions.mockClear()
      const created = await server.inject({
        method: 'POST',
        url: `${reportPath}/jobs`,
        payload: { year: '2020', month: '3' }
      })
      expect(created.statusCode).toBe(303)
      expect((await server.inject(jobPath)).statusCode).toBe(200)
      expect((await server.inject(`${jobPath}/status`)).statusCode).toBe(200)
      expect(getUserReportPermissions).not.toHaveBeenCalled()
      expect(createReportJob).toHaveBeenCalledOnce()
      expect(getReportJob).toHaveBeenCalledTimes(2)
    })

    test('the deprecated synchronous route is unavailable', async () => {
      const response = await server.inject({
        method: 'POST',
        url: `/download/${reportKey}`,
        payload: { year: '2020', month: '3' }
      })
      expect(response.statusCode).toBe(404)
      expect(createReportJob).not.toHaveBeenCalled()
    })

    test('unsupported reports cannot use the job routes', async () => {
      for (const route of [
        {
          method: 'POST',
          url: '/report/unsupported/jobs',
          payload: { year: '2020', month: '3' }
        },
        { method: 'GET', url: `/report/unsupported/jobs/${jobId}` },
        { method: 'GET', url: `/report/unsupported/jobs/${jobId}/status` }
      ]) {
        expect((await server.inject(route)).statusCode).toBe(404)
      }
      expect(createReportJob).not.toHaveBeenCalled()
      expect(getReportJob).not.toHaveBeenCalled()
      expect(getReportJobDownload).not.toHaveBeenCalled()
    })
  }
)
