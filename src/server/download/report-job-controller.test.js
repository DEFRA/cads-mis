import { createServer } from '../server.js'
import { asyncReports } from '../reports/utils/async-reports.js'
import { getUserReportPermissions } from '../common/clients/requests/mibff/get-user-report-permissions.js'
import {
  createReportJob,
  getReportJob,
  getReportJobDownload
} from '../common/clients/requests/mibff/report-jobs.js'
import { getConfig } from '../../config/config.js'
import { reportJobPageController } from './report-job-controller.js'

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

const groupKey = 'gb_statistical_reports'
const jobId = '692e1109-5ef5-4cc0-8dd2-3b372693cf73'
describe.each(Object.keys(asyncReports))(
  '%s report job journey',
  (reportKey) => {
    const reportPath = `/reports/${groupKey}/${reportKey}`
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
      vi.spyOn(globalThis, 'fetch')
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
      fetch.mockResolvedValue(
        new Response(JSON.stringify([{ deathYear: 2026, breed: '<script>' }]))
      )
    })

    afterEach(() => {
      vi.restoreAllMocks()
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

    test('creates one job with date boundaries and redirects', async () => {
      const response = await server.inject({
        method: 'POST',
        url: `${reportPath}/jobs`,
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        payload: yearOnly ? 'year=2020' : 'year=2020&month=3'
      })
      expect(response.statusCode).toBe(303)
      const location = new URL(response.headers.location, 'http://localhost')
      expect(location.pathname).toBe(jobPath)
      expect(location.searchParams.get('startDate')).toBe(
        yearOnly ? '2020-01-01' : '2020-03-01'
      )
      expect(location.searchParams.get('endDate')).toBe(
        yearOnly ? '2021-01-01' : '2020-04-01'
      )
      expect(location.searchParams.has('periodSig')).toBe(false)
      expect(response.headers['cache-control']).toContain('no-store')
      expect(createReportJob).toHaveBeenCalledOnce()
      expect(createReportJob).toHaveBeenCalledWith(
        expect.anything(),
        reportKey,
        yearOnly
          ? {
              startDate: '2020-01-01',
              endDate: '2021-01-01',
              reportType: 'xlsx'
            }
          : {
              startDate: '2020-03-01',
              endDate: '2020-04-01',
              reportType: 'xlsx'
            }
      )

      const pending = await server.inject(response.headers.location)
      expect(pending.payload).toContain('name="startDate"')
      expect(pending.payload).toContain('data-ready-url=')
      expect(pending.payload).toContain('startDate=')
      getReportJob.mockResolvedValue({
        jobId,
        status: 'complete',
        isReady: true
      })
      const results = await server.inject(response.headers.location)
      expect(results.statusCode).toBe(200)
      expect(results.payload).toContain(
        yearOnly
          ? '1 January 2020 to 31 December 2020'
          : '1 March 2020 to 31 March 2020'
      )
      expect(results.payload).toContain('app-report-results-container')
      location.searchParams.set('startDate', '2019-01-01')
      fetch.mockResolvedValue(new Response('[{"deathYear":2020}]'))
      const tampered = await server.inject(location.pathname + location.search)
      expect(tampered.payload).toContain(
        yearOnly
          ? '1 January 2019 to 31 December 2020'
          : '1 January 2019 to 31 March 2020'
      )
    })

    test('requests the selected inclusive date range using an exclusive end date', async () => {
      const response = await server.inject({
        method: 'POST',
        url: `${reportPath}/jobs`,
        payload: {
          periodType: 'range',
          year: 'invalid',
          month: 'invalid',
          'startDate-day': '1',
          'startDate-month': '1',
          'startDate-year': '2024',
          'endDate-day': '31',
          'endDate-month': '3',
          'endDate-year': '2024'
        }
      })
      expect(response.statusCode).toBe(303)
      expect(createReportJob).toHaveBeenCalledWith(
        expect.anything(),
        reportKey,
        {
          startDate: '2024-01-01',
          endDate: '2024-04-01',
          reportType: 'xlsx'
        }
      )
      getReportJob.mockResolvedValue({
        jobId,
        status: 'complete',
        isReady: true
      })
      const results = await server.inject(response.headers.location)
      expect(results.payload).toContain('1 January 2024 to 31 March 2024')
    })

    test('retains the range and displays an accessible error when it exceeds three months', async () => {
      const response = await server.inject({
        method: 'POST',
        url: `${reportPath}/jobs`,
        payload: {
          periodType: 'range',
          'startDate-day': '1',
          'startDate-month': '1',
          'startDate-year': '2024',
          'endDate-day': '1',
          'endDate-month': '4',
          'endDate-year': '2024'
        }
      })
      expect(response.statusCode).toBe(400)
      expect(response.payload).toContain('no more than 3 months')
      expect(response.payload).toContain('href="#startDate-day"')
      expect(response.payload).toContain('id="startDate-error"')
      expect(response.payload).toMatch(/id="period-range"[^>]*checked/)
      expect(response.payload).toMatch(/id="startDate-day"[^>]*value="1"/)
      expect(createReportJob).not.toHaveBeenCalled()
    })

    test('rejects unknown period types instead of creating a job', async () => {
      const response = await server.inject({
        method: 'POST',
        url: `${reportPath}/jobs`,
        payload: { periodType: 'other', year: '2020', month: '3' }
      })
      expect(response.statusCode).toBe(400)
      expect(response.payload).toContain('Select a reporting period')
      expect(createReportJob).not.toHaveBeenCalled()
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
          {
            startDate: '2020-01-01',
            endDate: '2021-01-01',
            reportType: 'xlsx'
          }
        )
      })
    } else {
      test.each([
        ['1', '2020-01-01', '2020-02-01'],
        ['02', '2020-02-01', '2020-03-01'],
        ['11', '2020-11-01', '2020-12-01'],
        ['12', '2020-12-01', '2021-01-01']
      ])(
        'uses the correct date boundaries for month %s',
        async (month, startDate, endDate) => {
          const response = await server.inject({
            method: 'POST',
            url: `${reportPath}/jobs`,
            payload: { year: '2020', month }
          })
          expect(response.statusCode).toBe(303)
          expect(createReportJob).toHaveBeenCalledWith(
            expect.anything(),
            reportKey,
            { startDate, endDate, reportType: 'xlsx' }
          )
        }
      )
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
        expect(page.payload).toContain(`data-ready-url="${jobPath}"`)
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

    test('renders JSON results and downloads XLSX on demand', async () => {
      getReportJob.mockResolvedValue({
        jobId,
        status: 'complete',
        isReady: true
      })
      const page = await server.inject(jobPath)
      expect(page.statusCode).toBe(200)
      expect(page.payload).toContain('Death Year')
      expect(page.payload).toContain('2026')
      expect(page.payload).toContain('&lt;script&gt;')
      expect(page.payload).not.toContain('<script></script>')
      expect(page.payload).toContain(`href="${jobPath}/download"`)
      expect(page.payload).not.toContain('signature=example')
      expect(page.headers['cache-control']).toContain('no-store')
      expect(page.headers['referrer-policy']).toBe('no-referrer')
      expect(getReportJobDownload).toHaveBeenCalledWith(
        expect.anything(),
        reportKey,
        jobId,
        'json'
      )
      expect(createReportJob).not.toHaveBeenCalled()
      expect(fetch).toHaveBeenCalledWith(
        expect.any(URL),
        expect.objectContaining({ redirect: 'error' })
      )
      const download = await server.inject(`${jobPath}/download`)
      expect(download.statusCode).toBe(302)
      expect(download.headers.location).toBe(
        'https://example.com/report.xlsx?signature=example'
      )
      expect(download.headers['cache-control']).toContain('no-store')
      expect(getReportJobDownload).toHaveBeenLastCalledWith(
        expect.anything(),
        reportKey,
        jobId,
        'xlsx'
      )
    })

    test('shows an empty result without a table', async () => {
      getReportJob.mockResolvedValue({
        jobId,
        status: 'complete',
        isReady: true
      })
      fetch.mockResolvedValue(new Response('[]'))
      const page = await server.inject(jobPath)
      expect(page.statusCode).toBe(200)
      expect(page.payload).toContain('No data was found')
      expect(page.payload).toContain(`href="${jobPath}/download"`)
    })

    test.each([
      ['invalid JSON', () => new Response('not json')],
      ['invalid shape', () => new Response('{"data":[]}')],
      ['HTTP error', () => new Response('', { status: 500 })],
      [
        'oversized Content-Length',
        () =>
          new Response('[]', {
            headers: { 'content-length': String(80 * 1024 * 1024 + 1) }
          })
      ],
      ['oversized body', () => new Response('x'.repeat(80 * 1024 * 1024 + 1))]
    ])('offers a download if report data has %s', async (_label, response) => {
      getReportJob.mockResolvedValue({
        jobId,
        status: 'complete',
        isReady: true
      })
      fetch.mockResolvedValue(response())
      const page = await server.inject(jobPath)
      expect(page.statusCode).toBe(502)
      expect(page.payload).toContain('problem displaying your report')
      expect(page.payload).toContain(`href="${jobPath}/download"`)
    })

    test('does not request a download for an incomplete job', async () => {
      const response = await server.inject(`${jobPath}/download`)
      expect(response.statusCode).toBe(200)
      expect(response.payload).toContain('Your report is being prepared')
      expect(getReportJobDownload).not.toHaveBeenCalled()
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
      expect(page.payload).toContain('problem displaying your report')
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
          url: `/reports/${groupKey}/unsupported/jobs`,
          payload: { year: '2020', month: '3' }
        },
        {
          method: 'GET',
          url: `/reports/${groupKey}/unsupported/jobs/${jobId}`
        },
        {
          method: 'GET',
          url: `/reports/${groupKey}/unsupported/jobs/${jobId}/status`
        },
        {
          method: 'GET',
          url: `/reports/${groupKey}/unsupported/jobs/${jobId}/download`
        }
      ]) {
        expect((await server.inject(route)).statusCode).toBe(404)
      }
      expect(createReportJob).not.toHaveBeenCalled()
      expect(getReportJob).not.toHaveBeenCalled()
      expect(getReportJobDownload).not.toHaveBeenCalled()
    })
  }
)

describe('report data failure diagnostics', () => {
  const reportKey = 'gb_cattle_deaths'
  let request
  let h

  beforeEach(() => {
    vi.resetAllMocks()
    vi.spyOn(globalThis, 'fetch')
    request = {
      params: { reportKey, jobId },
      logger: { error: vi.fn() }
    }
    const response = {
      header: vi.fn().mockReturnThis(),
      code: vi.fn().mockReturnThis()
    }
    h = { view: vi.fn().mockReturnValue(response) }
    getReportJob.mockResolvedValue({ jobId, status: 'complete', isReady: true })
    getReportJobDownload.mockResolvedValue({
      downloadUrl: 'https://example.com/report?signature=secret',
      expiresAt: '2099-01-01'
    })
  })

  afterEach(() => vi.restoreAllMocks())

  test.each([
    [
      'oversized response',
      () =>
        fetch.mockResolvedValue(
          new Response('[]', {
            headers: { 'content-length': String(80 * 1024 * 1024 + 1) }
          })
        ),
      'report-data-too-large',
      {
        contentLength: 80 * 1024 * 1024 + 1,
        maxReportBytes: 80 * 1024 * 1024
      }
    ],
    [
      'invalid JSON',
      () => fetch.mockResolvedValue(new Response('secret content')),
      'report-json-invalid',
      { bytesReceived: 14 }
    ],
    [
      'HTTP failure',
      () => fetch.mockResolvedValue(new Response('', { status: 403 })),
      'report-fetch-http-error',
      { statusCode: 403, hasBody: true }
    ],
    [
      'backend failure',
      () =>
        getReportJobDownload.mockRejectedValue({
          output: { statusCode: 503 },
          message: 'secret content'
        }),
      'report-link-request-failed',
      { statusCode: 503 }
    ],
    [
      'invalid URL',
      () =>
        getReportJobDownload.mockResolvedValue({
          downloadUrl: 'not a URL secret content'
        }),
      'report-link-url-invalid',
      {}
    ]
  ])(
    'logs safe, visible details for %s',
    async (_label, setup, reason, details) => {
      setup()
      await reportJobPageController.handler(request, h)
      expect(request.logger.error).toHaveBeenCalledWith(
        { event: 'report-job-data', reportKey, jobId, reason, ...details },
        `Unable to display report data: ${reason} ${JSON.stringify(details)}`
      )
      expect(JSON.stringify(request.logger.error.mock.calls)).not.toContain(
        'secret'
      )
    }
  )
})
