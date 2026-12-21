import { reportListingController } from './controller.js'
import { authRequired } from '../../auth/auth-required.js'

export const reportListing = {
  plugin: {
    name: 'reportsListing',
    register(server) {
      server.route([
        {
          method: 'GET',
          path: '/reports/{groupKey}',
          options: {
            auth: {
              strategy: 'session',
              mode: 'try'
            },
            pre: [authRequired]
          },
          ...reportListingController
        }
      ])
    }
  }
}
