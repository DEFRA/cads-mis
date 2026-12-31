export function showWidgetError(element, error) {
  console.error('Widget failed to start', error)
  element.setAttribute('aria-busy', 'false')
  element.querySelectorAll('[data-resource-status]').forEach((area) => {
    area.hidden = true
  })
  let message = element.querySelector('[data-widget-error]')
  if (!message) {
    message = element.ownerDocument.createElement('div')
    message.className = 'notice'
    message.dataset.widgetError = ''
    message.setAttribute('role', 'alert')
    message.textContent = 'This widget could not be started.'
    element.append(message)
  }
  message.hidden = false
}
