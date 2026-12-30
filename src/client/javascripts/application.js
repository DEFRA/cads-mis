/* istanbul ignore file */

import {
  createAll,
  Button,
  Checkboxes,
  ErrorSummary,
  Header,
  Radios,
  SkipLink
} from 'govuk-frontend'

import { yearMonthPicker } from '../../server/common/components/yearMonthPicker/year-month-picker.js'
import {
  reportJobSubmit,
  reportJobStatus,
  reportJobDownload
} from '../../server/common/components/reportJob/report-job.js'
import { initModule } from '../../server/common/helpers/init.js'
import { widgetOrchestrator } from '../../server/common/widgets/widget-module.js'

createAll(Button)
createAll(Checkboxes)
createAll(ErrorSummary)
createAll(Header)
createAll(Radios)
createAll(SkipLink)

initModule('year-month-picker', yearMonthPicker)
initModule('report-job-submit', reportJobSubmit)
initModule('report-job-status', reportJobStatus)
initModule('report-job-download', reportJobDownload)
initModule('widget-report', widgetOrchestrator)

document
  .getElementById('print')
  ?.addEventListener('click', () => window.print())
