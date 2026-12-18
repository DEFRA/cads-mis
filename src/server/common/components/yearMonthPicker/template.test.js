import { renderComponent } from '../../../../../tests/helpers/component-helpers.js'

describe('#yearMonthPicker template', () => {
  test('Should render with data-module attribute', () => {
    const $ = renderComponent('yearMonthPicker', {
      startYear: 2023
    })

    const picker = $('[data-module="year-month-picker"]')
    expect(picker).toHaveLength(1)
    expect(picker.attr('data-start-year')).toBe('2023')
  })

  test('Should render year and month select elements', () => {
    const $ = renderComponent('yearMonthPicker', {
      startYear: 2023
    })

    expect($('select#year')).toHaveLength(1)
    expect($('select#month')).toHaveLength(1)
  })

  test('Should render with correct name attributes', () => {
    const $ = renderComponent('yearMonthPicker', {
      startYear: 2024
    })

    expect($('select[name="year"]')).toHaveLength(1)
    expect($('select[name="month"]')).toHaveLength(1)
  })

  test('renders only the year select in year-only mode', () => {
    const $ = renderComponent('yearMonthPicker', {
      startYear: 2024,
      yearOnly: true
    })

    expect($('select[name="year"]')).toHaveLength(1)
    expect($('select[name="month"]')).toHaveLength(0)
  })

  test.each([false, true])(
    'renders date-range controls with yearOnly=%s',
    (yearOnly) => {
      const $ = renderComponent('yearMonthPicker', {
        startYear: 2024,
        yearOnly,
        periodType: 'range',
        values: { 'startDate-day': '15', 'endDate-year': '2026' }
      })
      expect($('#period-range').attr('checked')).toBeDefined()
      expect($('#period-month').attr('data-aria-controls')).toBeDefined()
      expect($('#period-range').attr('data-aria-controls')).toBeDefined()
      for (const prefix of ['startDate', 'endDate']) {
        for (const part of ['day', 'month', 'year']) {
          expect($(`input[name="${prefix}-${part}"]`)).toHaveLength(1)
        }
      }
      expect($('#startDate-day').val()).toBe('15')
      expect($('#endDate-year').val()).toBe('2026')
      expect($.text()).toContain('not be more than 3 months')
    }
  )
})
