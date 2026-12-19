import { renderComponent } from '../../../../../tests/helpers/component-helpers.js'

describe('Report Group Item Component', () => {
  let $item

  const reportGroup = {
    groupId: 'ABC123',
    groupKey: 'gb_statistical_reports',
    title: 'GB Statistical Reports',
    displayOrder: 1
  }

  beforeEach(() => {
    $item = renderComponent('report-group-item', reportGroup)
  })

  test('Should render report group item component', () => {
    expect($item('[data-testid="report-group-item"]')).toHaveLength(1)
  })

  test('Should render the correct title', () => {
    expect($item('[data-testid="report-group-item-title"]').text().trim()).toBe(
      'GB Statistical Reports'
    )
  })

  test('Should link to the correct reports URL', () => {
    const href = $item('a.portal-card-link').attr('href')
    expect(href).toBe('../reports/gb_statistical_reports')
  })
})
