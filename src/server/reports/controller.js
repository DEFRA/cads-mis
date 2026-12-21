import { getUserReports } from '../common/clients/requests/mibff/get-user-reports.js'
import { formatGroupKey } from './utils/format-group-key.js'

export const reportListingController = {
  async handler(request, h) {
    const groupKey = request.params.groupKey
    const reports = await getUserReports(request, groupKey)

    return h.view('reports/index', {
      pageTitle: 'Reports',
      heading: 'Reports',
      breadcrumbs: [
        {
          text: 'Dashboard',
          href: '/dashboard'
        },
        {
          text: formatGroupKey(groupKey)
        }
      ],
      viewModel: {
        groupKey,
        reports
      }
    })
  }
}
