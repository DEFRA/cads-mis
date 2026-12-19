import { createServer } from '../server.js'
import { statusCodes } from '../common/constants/status-codes.js'
import { JSDOM } from 'jsdom'

vi.mock('../../auth/auth-required.js', () => ({
  authRequired: vi.fn((_req, h) => h.continue)
}))

vi.mock(
  import('../common/clients/requests/mibff/get-user-report-groups.js'),
  () => ({
    getUserReportGroups: vi.fn()
  })
)

const { getUserReportGroups } = await import(
  '../common/clients/requests/mibff/get-user-report-groups.js'
)

describe('#dashboardController', () => {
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

  describe('GET report groups page displays groups', async () => {
    const mockResponse = [
      {
        groupId: 'some-id',
        groupKey: 'group-key',
        title: 'Test Group Reports',
        displayOrder: 1
      }
    ]
    let response = null

    beforeAll(async () => {
      getUserReportGroups.mockResolvedValue(mockResponse)
      response = await server.inject({
        method: 'GET',
        url: '/dashboard'
      })
    })

    test('Should show dashboard page', async () => {
      expect(response.result).toEqual(expect.stringContaining('Dashboard |'))
      expect(response.statusCode).toBe(statusCodes.ok)
    })

    test('Should show link to report group', async () => {
      const dom = new JSDOM(response.result)
      const { body } = dom.window.document
      const link = body.querySelector('a.portal-card-link')

      expect(link).not.toBeNull()
      expect(link?.getAttribute('href')).toEqual(
        expect.stringContaining('reports/group-key')
      )
      expect(
        link?.querySelector('.govuk-summary-card__title').innerHTML
      ).toEqual(expect.stringContaining('Test Group Reports'))
      expect(link?.querySelector('.govuk-body-s').innerHTML).toEqual(
        expect.stringContaining('View all Test Group Reports')
      )
    })
  })

  describe('GET report groups page with no groups', async () => {
    const emptyMockResponse = []
    let response = null

    beforeAll(async () => {
      getUserReportGroups.mockResolvedValue(emptyMockResponse)
      response = await server.inject({
        method: 'GET',
        url: '/dashboard'
      })
    })

    test('Should show dashboard page', async () => {
      expect(response.result).toEqual(expect.stringContaining('Dashboard |'))
      expect(response.statusCode).toBe(statusCodes.ok)
    })

    test('Should show holding message for no report groups', async () => {
      expect(response.result).toEqual(
        expect.stringContaining('No report groups found.')
      )
    })
  })
})
