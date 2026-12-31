import { authRequired } from '../../../auth/auth-required.js'
import { holdingOverviewReportController } from './controller.js'
import { resourceController } from './resource-controller.js'

export const holdingOverviewReport = {
  plugin: {
    name: 'holding-overview-report',
    register(server) {
      server.route({
        method: 'GET',
        path: '/reports/cads-gb-reports/holding-overview/{cphId}',
        options: {
          auth: { strategy: 'session', mode: 'try' },
          pre: [authRequired],
          plugins: {
            blankie: {
              defaultSrc: ['self'],
              scriptSrc: ['self'],
              // The demo charts set inline styles on their SVG elements.
              styleSrc: ['self', 'unsafe-inline'],
              imgSrc: ['self', 'data:'],
              fontSrc: ['self', 'data:'],
              connectSrc: ['self'],
              objectSrc: ['none'],
              frameAncestors: ['none'],
              formAction: ['self'],
              generateNonces: false
            }
          }
        },
        ...holdingOverviewReportController
      })
      server.route({
        method: 'POST',
        path: '/reports/cads-gb-reports/holding-overview/{cphId}/resources',
        options: {
          auth: { strategy: 'session', mode: 'try' },
          payload: { allow: 'application/json', maxBytes: 1024 }
        },
        ...resourceController
      })
    }
  }
}
