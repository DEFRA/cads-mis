import path from 'node:path'
import nunjucks from 'nunjucks'
import { JSDOM } from 'jsdom'

test('widget macros render independent IDs and escaped configurable headings', () => {
  const env = new nunjucks.Environment(
    new nunjucks.FileSystemLoader([
      path.resolve('src/server/common/widgets'),
      path.resolve('src/server/common/components')
    ]),
    { autoescape: true }
  )
  const html = env.renderString(`
    {% from "holding-keeper/template.njk" import holdingKeeper %}
    {% from "movement-trends/template.njk" import movementTrends %}
    {% from "annual-movements/template.njk" import annualMovements %}
    {{ holdingKeeper('holding-1', '<Holding>') }}
    {{ holdingKeeper('holding-2') }}
    {{ movementTrends('trends-1') }}
    {{ movementTrends('trends-2') }}
    {{ annualMovements('annual-1') }}
    {{ annualMovements('annual-2') }}
  `)
  const dom = new JSDOM(html)
  const articles = [...dom.window.document.querySelectorAll('article')]
  expect(articles).toHaveLength(6)
  expect(new Set(articles.map((article) => article.id)).size).toBe(6)
  expect(articles[0].querySelector('h2').textContent).toBe('<Holding>')
  expect(articles[0].querySelector('h2').children).toHaveLength(0)
  expect(
    articles.every((article) => article.querySelector('[data-widget-error]'))
  ).toBe(true)
  dom.window.close()
})
