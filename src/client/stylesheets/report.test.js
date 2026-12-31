import path from 'node:path'
import { compile, NodePackageImporter } from 'sass-embedded'

const root = process.cwd()
const options = {
  loadPaths: [
    path.join(root, 'node_modules'),
    path.join(root, 'src/client/stylesheets'),
    path.join(root, 'src/server/common/components'),
    path.join(root, 'src/server/common/templates/partials')
  ],
  importers: [new NodePackageImporter(root)],
  quietDeps: true
}

describe('report stylesheet', () => {
  test('includes reusable report and widget styles without holding-specific assets', () => {
    const result = compile('src/client/stylesheets/report.scss', options)
    const paths = result.loadedUrls.map((url) => url.pathname)

    for (const partial of [
      '/application.scss',
      '/_report-layout.scss',
      '/_report-widgets.scss',
      '/components/_chart.scss',
      '/components/_widgets.scss'
    ]) {
      expect(paths.some((loaded) => loaded.endsWith(partial))).toBe(true)
    }
    expect(result.css).toContain('.app-report .duo')
    expect(result.css).toContain('.app-chart__svg')
    expect(result.css).toContain(':where(body) [data-widget] {')
    expect(result.css).toContain(':where(body) [data-widget] .loading')
    expect(result.css.includes('holding-overview-hero.svg')).toBe(false)
    expect(result.css).toContain('@media print')
    expect(result.css).toContain('prefers-reduced-motion')
  })

  test('composes the holding overview bundle from shared and local styles', () => {
    const result = compile(
      'src/client/stylesheets/holding-overview.scss',
      options
    )
    const paths = result.loadedUrls.map((url) => url.pathname)

    for (const partial of [
      '/report.scss',
      '/holding-keeper/_holding-keeper.scss',
      '/movement-trends/_movement-trends.scss'
    ]) {
      expect(paths.some((loaded) => loaded.endsWith(partial))).toBe(true)
    }
    expect(result.css).toContain('holding-overview-hero.svg')
  })

  test('does not add report styles to the application stylesheet', () => {
    const result = compile('src/client/stylesheets/application.scss', options)

    expect(result.css.includes('.app-report {')).toBe(false)
    expect(result.css.includes('holding-overview-hero.svg')).toBe(false)
  })
})
