export const holdingOverviewReportController = {
  handler(request, h) {
    return h.view('reports/holding-overview/index', {
      pageTitle: 'Holding overview',
      cphId: request.params.cphId,
      resourceUrl: `/reports/cads-gb-reports/holding-overview/${encodeURIComponent(request.params.cphId)}/resources`
    })
  }
}
