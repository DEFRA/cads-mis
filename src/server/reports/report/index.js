import { reportDetailController } from './controller.js'
import { authRequired } from '../../../auth/auth-required.js'

export const reportDetail = {
  plugin: {
    name: 'reportDetail',
    register(server) {
      server.route([
        {
          method: 'GET',
          path: '/reports/{groupKey}/{reportKey}',
          options: {
            auth: {
              strategy: 'session',
              mode: 'try'
            },
            pre: [authRequired]
          },
          ...reportDetailController
        }
      ])
    }
  }
}
