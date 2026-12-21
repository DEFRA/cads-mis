import Boom from '@hapi/boom'
import { reportPermissionTypes } from '../../../auth/constants/permissions.js'
import { hasPermission } from '../../../auth/permission-helper.js'
import { getUserReportPermissions } from '../../common/clients/requests/mibff/get-user-report-permissions.js'
import { reportPeriodOptions } from '../utils/report-period.js'
import { formatGroupKey } from '../utils/format-group-key.js'
import { asyncReports } from '../utils/async-reports.js'

export const reportDetailController = {
  handler: async (request, h) => {
    const groupKey = request.params.groupKey
    const reportKey = request.params.reportKey

    let reportPermissions
    try {
      /** @type {import('../../common/clients/types/mibff/report-permission.js').ReportPermissionItem} */
      reportPermissions = await getUserReportPermissions(request, reportKey)
    } catch (err) {
      request.log(['error', 'report-permissions'], err)
      throw Boom.badGateway('Unable to fetch report permissions')
    }

    if (
      !hasPermission(reportPermissions.permissions, reportPermissionTypes.view)
    ) {
      throw Boom.forbidden()
    }

    const canExport = true

    const viewPath = reportKey.startsWith('gb_')
      ? `reports/report/views/${reportKey}`
      : `reports/report/mocks/${reportKey}`

    return h.view(viewPath, {
      pageTitle: 'Report',
      heading: 'Report',
      permissions: reportPermissions.permissions,
      canExport,
      breadcrumbs: [
        {
          text: 'Dashboard',
          href: '/dashboard'
        },
        {
          text: formatGroupKey(groupKey),
          href: `/reports/${groupKey}`
        },
        {
          text: 'Report'
        }
      ],
      groupKey,
      reportKey,
      ...(Object.hasOwn(asyncReports, reportKey)
        ? { periodOptions: reportPeriodOptions() }
        : {})
    })
  }
}
