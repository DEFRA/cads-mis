import { getUserReportGroups } from '../common/clients/requests/mibff/get-user-report-groups.js'

export const dashboardController = {
  async handler(request, h) {
    const reportGroups = await getUserReportGroups(request)

    return h.view('dashboard/index', {
      pageTitle: 'Dashboard',
      heading: 'Dashboard',
      breadcrumbs: [],
      viewModel: {
        reportGroups
      }
    })
  }
}
