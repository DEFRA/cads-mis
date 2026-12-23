const date = (value) =>
  value
    ? new Date(value.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC'
      })
    : '—'

export class HoldingKeeperWidget {
  constructor(element) {
    this.element = element
    this.resources = ['holding', 'livestock']
    this.data = {}
  }

  init() {}

  load(resource, data) {
    this.data[resource] = data
    this.update()
  }

  update() {
    const holding = this.data.holding
    if (holding) {
      const details = holding.cads
      const keeper = details.keeper || {}
      const fields = {
        cph: holding.cph,
        ...details,
        effectiveFrom: date(details.effectiveFrom),
        effectiveTo: date(details.effectiveTo),
        lastModified: date(holding.lastModified),
        coordinates:
          details.eastings != null && details.northings != null
            ? `${details.eastings} / ${details.northings}`
            : null,
        keeper: keeper.name,
        address: keeper.address,
        telephone: keeper.telephone,
        email: keeper.email,
        alternativeIdentifiers: details.alternativeIdentifiers?.join(', ')
      }
      this.element.querySelectorAll('[data-field]').forEach((node) => {
        node.textContent = fields[node.dataset.field] ?? 'Not recorded'
      })
      this.element.querySelector('[data-content="holding"]').hidden = false
    }
    if (this.data.livestock) {
      const health = this.data.livestock.health || {}
      this.element.querySelectorAll('[data-health]').forEach((node) => {
        const key = node.dataset.health
        node.textContent = ['enforced', 'restricted', 'updated'].includes(key)
          ? date(health[key])
          : (health[key] ?? 'Not recorded')
      })
      this.element.querySelector('[data-content="livestock"]').hidden = false
    }
  }
}
