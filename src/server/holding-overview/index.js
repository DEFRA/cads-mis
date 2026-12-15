import { holdingOverviewController } from './controller.js'
import { authRequired } from '../../auth/auth-required.js'

export const holdingOverview = {
  plugin: {
    name: 'holding-overview',
    register(server) {
      server.route([
        {
          method: 'GET',
          path: '/holding-overview',
          options: {
            auth: {
              strategy: 'session',
              mode: 'try'
            },
            pre: [authRequired],
            plugins: {
              blankie: false
            }
          },
          ...holdingOverviewController
        }
      ])
    }
  }
}
