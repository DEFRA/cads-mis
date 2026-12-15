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
          path: '/report/{reportKey}/jobs',
          options: {
            auth: { strategy: 'session', mode: 'try' },
            pre: [authRequired]
          },
          ...startReportJobController
        },
        {
          method: 'GET',
          path: '/report/{reportKey}/jobs/{jobId}',
          options: {
            auth: { strategy: 'session', mode: 'try' },
            pre: [authRequired]
          },
          ...reportJobPageController
        },
        {
          method: 'GET',
          path: '/report/{reportKey}/jobs/{jobId}/status',
          options: {
            auth: { strategy: 'session', mode: 'try' },
            pre: [authRequired]
          },
          ...reportJobStatusController
        },
        {
          method: 'GET',
          path: '/report/{reportKey}/jobs/{jobId}/download',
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
