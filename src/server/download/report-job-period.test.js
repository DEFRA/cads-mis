import { createJobPeriod, readJobPeriod } from './report-job-period.js'

const reportKey = 'gb_cattle_deaths'
const jobId = '692e1109-5ef5-4cc0-8dd2-3b372693cf73'

test('formats signed backend-exclusive dates as an inclusive range', () => {
  const period = createJobPeriod(reportKey, jobId, {
    startDate: '2024-02-01',
    endDate: '2024-03-01'
  })
  expect(readJobPeriod(reportKey, jobId, period)).toEqual({
    ...period,
    heading: '1 February 2024 to 29 February 2024'
  })
  expect(readJobPeriod('gb_cattle_imports', jobId, period)).toBeNull()
  expect(readJobPeriod(reportKey, 'different-job', period)).toBeNull()
  expect(
    readJobPeriod(reportKey, jobId, { ...period, endDate: '2024-04-01' })
  ).toBeNull()
})

test('ignores missing, malformed and reversed period details', () => {
  expect(readJobPeriod(reportKey, jobId, undefined)).toBeNull()
  expect(
    readJobPeriod(reportKey, jobId, {
      startDate: '<script>',
      endDate: '2024-01-01',
      periodSig: 'x'
    })
  ).toBeNull()
  const reversed = createJobPeriod(reportKey, jobId, {
    startDate: '2024-02-01',
    endDate: '2024-01-01'
  })
  expect(readJobPeriod(reportKey, jobId, reversed)).toBeNull()
})
