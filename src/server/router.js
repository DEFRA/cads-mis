import inert from '@hapi/inert'

import { home } from './home/index.js'
import { health } from './health/index.js'
import { dashboard } from './dashboard/index.js'
import { reportListing } from './reports/index.js'
import { reportDetail } from './reports/report/index.js'
import { holdingOverviewReport } from './reports/holding-overview/index.js'
import { download } from './download/index.js'
import { holdingOverview } from './holding-overview/index.js'

import { getStaticFilesToServe } from './common/helpers/serve-static-files.js'

export const router = {
  plugin: {
    name: 'router',
    async register(server) {
      await server.register([inert])

      // Health-check route. Used by platform to check if service is running, do not remove!
      await server.register([health])

      // Application specific routes, add your own routes here
      await server.register([
        home,
        dashboard,
        reportListing,
        reportDetail,
        holdingOverviewReport,
        download,
        holdingOverview
      ])

      // Static assets
      await server.register([getStaticFilesToServe()])
    }
  }
}
