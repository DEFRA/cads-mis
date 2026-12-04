// @vitest-environment jsdom

import {
  reportJobSubmit,
  reportJobStatus,
  reportJobDownload
} from './report-job.js'

describe('report job client', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  test('prevents a repeated submission and restores the button on back navigation', () => {
    document.body.innerHTML =
      '<form><button type="submit">Request report</button></form>'
    const form = document.querySelector('form')
    const button = form.querySelector('button')
    reportJobSubmit(form)
    form.dispatchEvent(new Event('submit', { cancelable: true }))
    expect(button.disabled).toBe(true)
    const duplicate = new Event('submit', { cancelable: true })
    form.dispatchEvent(duplicate)
    expect(duplicate.defaultPrevented).toBe(true)
    window.dispatchEvent(new Event('pageshow'))
    expect(button.disabled).toBe(false)
  })

  test('polls sequentially every 5 seconds and shows automatic checking', async () => {
    vi.useFakeTimers()
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      redirected: false,
      json: async () => ({ status: 'processing' })
    })
    vi.stubGlobal('fetch', fetch)
    document.body.innerHTML =
      '<div data-status-url="/status" data-ready-url="/ready"><p data-status-message></p></div>'
    reportJobStatus(document.querySelector('div'))
    expect(document.querySelector('p').textContent).toContain(
      'automatically every 5 seconds'
    )
    expect(fetch).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(5000)
    expect(fetch).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(5000)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  test('stops polling and offers manual checking on errors', async () => {
    vi.useFakeTimers()
    const fetch = vi.fn().mockRejectedValue(new Error('Network error'))
    vi.stubGlobal('fetch', fetch)
    document.body.innerHTML =
      '<div data-status-url="/status" data-ready-url="/ready"><p data-status-message></p></div>'
    reportJobStatus(document.querySelector('div'))
    await vi.advanceTimersByTimeAsync(15000)
    expect(fetch).toHaveBeenCalledOnce()
    expect(document.querySelector('p').textContent).toContain(
      'Use Check status'
    )
  })

  test.each(['complete', 'failed', 'expired'])(
    'stops polling and navigates to the %s status page',
    async (status) => {
      vi.useFakeTimers()
      const fetch = vi.fn().mockResolvedValue({
        ok: true,
        redirected: false,
        json: async () => ({ status })
      })
      vi.stubGlobal('fetch', fetch)
      const navigate = vi.fn()
      document.body.innerHTML =
        '<div data-status-url="/status" data-ready-url="/ready"><span data-status-spinner hidden></span><p data-status-message></p></div>'
      reportJobStatus(document.querySelector('div'), navigate)
      expect(document.querySelector('span').hidden).toBe(false)
      await vi.advanceTimersByTimeAsync(15000)
      expect(fetch).toHaveBeenCalledOnce()
      expect(navigate).toHaveBeenCalledOnce()
      expect(navigate).toHaveBeenCalledWith('/ready')
    }
  )

  test('times out a stalled check and allows a manual retry', async () => {
    vi.useFakeTimers()
    const fetch = vi.fn((_url, { signal }) => {
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('Aborted')))
      })
    })
    vi.stubGlobal('fetch', fetch)
    document.body.innerHTML =
      '<div data-status-url="/status" data-ready-url="/ready"><span data-status-spinner hidden></span><p data-status-message></p></div>'
    reportJobStatus(document.querySelector('div'))
    await vi.advanceTimersByTimeAsync(25000)
    expect(fetch).toHaveBeenCalledOnce()
    expect(document.querySelector('span').hidden).toBe(true)
    expect(document.querySelector('p').textContent).toContain(
      'Use Check status'
    )
  })

  test('starts the download once and removes the auto-download flag', () => {
    window.history.replaceState({}, '', '/job?download=1')
    document.body.innerHTML =
      '<a href="https://example.com/report.xlsx">Download</a>'
    const link = document.querySelector('a')
    const click = vi.spyOn(link, 'click').mockImplementation(() => {})
    reportJobDownload(link)
    expect(click).toHaveBeenCalledOnce()
    expect(window.location.search).toBe('')
  })
})
