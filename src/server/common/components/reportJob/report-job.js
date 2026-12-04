export function reportJobSubmit(form) {
  const button = form.querySelector('button[type="submit"], button:not([type])')
  if (!button) {
    return
  }

  form.addEventListener('submit', (event) => {
    if (button.disabled) {
      event.preventDefault()
      return
    }
    button.disabled = true
  })

  window.addEventListener('pageshow', () => {
    button.disabled = false
  })
}

export function reportJobStatus(
  module,
  navigate = (url) => window.location.assign(url)
) {
  const pollingTimeout = 5000
  const message = module.querySelector('[data-status-message]')
  const spinner = module.querySelector('[data-status-spinner]')
  const { statusUrl, readyUrl } = module.dataset
  if (!message || !statusUrl || !readyUrl) {
    return
  }

  message.textContent = 'Checking automatically every 5 seconds.'
  if (spinner) {
    spinner.hidden = false
  }

  async function checkStatus() {
    const controller = new AbortController()
    const readyTimeout = 15000
    const timeout = window.setTimeout(() => controller.abort(), readyTimeout)
    try {
      const response = await fetch(statusUrl, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: controller.signal
      })
      if (!response.ok || response.redirected) {
        throw new Error('Unable to check report status')
      }
      const { status } = await response.json()
      if (
        status === 'complete' ||
        status === 'failed' ||
        status === 'expired'
      ) {
        navigate(readyUrl)
        return
      }
      if (status !== 'pending' && status !== 'processing') {
        throw new Error('Invalid report status')
      }
      window.setTimeout(checkStatus, pollingTimeout)
    } catch {
      if (spinner) {
        spinner.hidden = true
      }
      message.textContent =
        'We could not check the report status automatically. Use Check status to try again.'
    } finally {
      window.clearTimeout(timeout)
    }
  }

  window.setTimeout(checkStatus, pollingTimeout)
}

export function reportJobDownload(link) {
  const url = new URL(window.location.href)
  url.searchParams.delete('download')
  window.history.replaceState(window.history.state, '', url.href)
  link.click()
}
