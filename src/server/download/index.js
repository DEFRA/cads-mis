import { authRequired } from '../../auth/auth-required.js'
import {
  startReportJobController,
  reportJobPageController,
  reportJobStatusController,
  reportJobDownloadController
} from './report-job-controller.js'

export const download = {
  plugin: {
    name: 'download',
    register(server) {
      server.route([
        {
          method: 'POST',
          path: '/reports/{groupKey}/{reportKey}/jobs',
          options: {
            auth: { strategy: 'session', mode: 'try' },
            pre: [authRequired]
          },
          ...startReportJobController
        },
        {
          method: 'GET',
          path: '/reports/{groupKey}/{reportKey}/jobs/{jobId}',
          options: {
            auth: { strategy: 'session', mode: 'try' },
            pre: [authRequired]
          },
          ...reportJobPageController
        },
        {
          method: 'GET',
          path: '/reports/{groupKey}/{reportKey}/jobs/{jobId}/status',
          options: {
            auth: { strategy: 'session', mode: 'try' },
            pre: [authRequired]
          },
          ...reportJobStatusController
        },
        {
          method: 'GET',
          path: '/reports/{groupKey}/{reportKey}/jobs/{jobId}/download',
          options: {
            auth: { strategy: 'session', mode: 'try' },
            pre: [authRequired]
          },
          ...reportJobDownloadController
        }
      ])
    }
  }
}
