import { createJobPeriod, readJobPeriod } from './report-job-period.js'

test('formats backend-exclusive dates as an inclusive range', () => {
  const period = createJobPeriod({
    startDate: '2024-02-01',
    endDate: '2024-03-01'
  })
  expect(readJobPeriod(period)).toEqual({
    ...period,
    heading: '1 February 2024 to 29 February 2024'
  })
  expect(readJobPeriod({ ...period, endDate: '2024-04-01' })).toEqual({
    startDate: '2024-02-01',
    endDate: '2024-04-01',
    heading: '1 February 2024 to 31 March 2024'
  })
})

test('ignores missing, malformed and reversed period details', () => {
  expect(readJobPeriod(undefined)).toBeNull()
  expect(
    readJobPeriod({
      startDate: '<script>',
      endDate: '2024-01-01'
    })
  ).toBeNull()
  const reversed = createJobPeriod({
    startDate: '2024-02-01',
    endDate: '2024-01-01'
  })
  expect(readJobPeriod(reversed)).toBeNull()
})
