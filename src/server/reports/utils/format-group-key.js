const ACRONYMS = new Set(['cads', 'gb', 'demo', 'uk', 'mi'])

/**
 * Turn a report group key into a display title without an API round trip,
 * e.g. 'gb_statistical_reports' -> 'GB Statistical Reports'.
 * Words listed in ACRONYMS are upper-cased; everything else is capitalised.
 * Add to ACRONYMS when a new group key contains an acronym.
 *
 * @param {string} groupKey
 * @returns {string}
 */
export function formatGroupKey(groupKey) {
  if (typeof groupKey !== 'string') {
    return ''
  }

  return groupKey
    .split(/[_\-\s]+/)
    .filter(Boolean)
    .map((word) => {
      const lower = word.toLowerCase()
      return ACRONYMS.has(lower)
        ? lower.toUpperCase()
        : lower.charAt(0).toUpperCase() + lower.slice(1)
    })
    .join(' ')
}
