import { createServer } from '../server.js'
import { statusCodes } from '../common/constants/status-codes.js'
import { JSDOM } from 'jsdom'

vi.mock('../../auth/auth-required.js', () => ({
  authRequired: vi.fn((_req, h) => h.continue)
}))

vi.mock(import('../common/clients/requests/mibff/get-user-reports.js'), () => ({
  getUserReports: vi.fn()
}))

const { getUserReports } = await import(
  '../common/clients/requests/mibff/get-user-reports.js'
)

describe('#reportListingController', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('GET reports page with reports', async () => {
    const mockResponse = [
      {
        reportId: 'abc123',
        title: 'Test Report A',
        description: 'Report A Details',
        reportKey: 'test_report_key',
        isActive: true
      }
    ]
    let response = null

    beforeAll(async () => {
      getUserReports.mockResolvedValue(mockResponse)
      response = await server.inject({
        method: 'GET',
        url: '/reports/test_group_key'
      })
    })

    test('Should show group report listing page', async () => {
      expect(response.result).toEqual(expect.stringContaining('Reports |'))
      expect(response.statusCode).toBe(statusCodes.ok)
    })

    test('Should show link to report', async () => {
      const dom = new JSDOM(response.result)
      const { body } = dom.window.document
      const link = body.querySelector('a.portal-card-link')

      expect(link).not.toBeNull()
      expect(link?.getAttribute('href')).toEqual(
        expect.stringContaining('reports/test_group_key/test_report_key')
      )
      expect(
        link?.querySelector('.govuk-summary-card__title').innerHTML
      ).toEqual(expect.stringContaining('Test Report A'))
      expect(link?.querySelector('.govuk-body-s').innerHTML).toEqual(
        expect.stringContaining('Report A Details')
      )
    })
  })

  describe('GET group report listing page with no records', async () => {
    const emptyMockResponse = []
    let response = null

    beforeAll(async () => {
      getUserReports.mockResolvedValue(emptyMockResponse)
      response = await server.inject({
        method: 'GET',
        url: '/reports/test_group_key'
      })
    })

    test('Should show dashboard page', async () => {
      expect(response.result).toEqual(expect.stringContaining('Reports |'))
      expect(response.statusCode).toBe(statusCodes.ok)
    })

    test('Should show holding message for no reports', async () => {
      expect(response.result).toEqual(
        expect.stringContaining('No reports found.')
      )
    })
  })
})
