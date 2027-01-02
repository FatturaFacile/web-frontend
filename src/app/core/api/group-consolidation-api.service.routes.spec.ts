import { apiCaseBuilders, describeApiCases, describeBlobCases } from '../../../testing/api-cases';
import { GroupConsolidationApiService } from './group-consolidation-api.service';

const { get, post, put, remove } =
  apiCaseBuilders<GroupConsolidationApiService>('/group-consolidation');

const body = {} as never;

describeApiCases('GroupConsolidationApiService routes', GroupConsolidationApiService, [
  get((s) => s.dictionary(), '/dictionary'),
  get((s) => s.coaPresets(), '/coa-presets'),
  get((s) => s.listPerimeters({ page: 2 }), '/perimeters', { page: '2' }),
  get((s) => s.getPerimeter('p1'), '/perimeters/p1'),
  post((s) => s.createPerimeter(body), '/perimeters'),
  put((s) => s.updatePerimeter('p1', body), '/perimeters/p1'),
  remove((s) => s.deletePerimeter('p1'), '/perimeters/p1'),
  get((s) => s.listNodes('p1'), '/perimeters/p1/nodes'),
  get((s) => s.ownershipTree('p1'), '/perimeters/p1/ownership-tree'),
  post((s) => s.createNode('p1', body), '/perimeters/p1/nodes'),
  put((s) => s.updateNode('n1', body), '/nodes/n1'),
  remove((s) => s.deleteNode('n1'), '/nodes/n1'),
  get((s) => s.fxRates('p1'), '/perimeters/p1/fx-rates'),
  put((s) => s.saveFxRates('p1', []), '/perimeters/p1/fx-rates', { rates: [] }),
  get((s) => s.getPackage('n1'), '/nodes/n1/package'),
  post((s) => s.importPackage('n1', new File(['x'], 'p.xlsx')), '/nodes/n1/package/import'),
  post((s) => s.extractPackage('n1'), '/nodes/n1/package/extract', {}),
  remove((s) => s.deletePackage('n1'), '/nodes/n1/package'),
  get((s) => s.mappings('p1'), '/perimeters/p1/account-mappings'),
  put((s) => s.saveMappings('p1', []), '/perimeters/p1/account-mappings', { mappings: [] }),
  get((s) => s.validation('p1'), '/perimeters/p1/validation'),
  post((s) => s.execute('p1'), '/perimeters/p1/execute', { finalize: false }),
  post((s) => s.finalize('p1'), '/perimeters/p1/finalize', {}),
  post((s) => s.reopen('p1'), '/perimeters/p1/reopen', {}),
  get((s) => s.translation('p1', true), '/perimeters/p1/translation', { lines: '1' }),
  get((s) => s.journals('p1'), '/perimeters/p1/journals'),
  get((s) => s.journal('j1'), '/journals/j1'),
  post((s) => s.createJournal('p1', body), '/perimeters/p1/journals'),
  remove((s) => s.deleteJournal('j1'), '/journals/j1'),
  get((s) => s.reconciliation('p1'), '/perimeters/p1/reconciliation'),
  get((s) => s.lots('p1'), '/perimeters/p1/inventory-eliminations'),
  post((s) => s.createLot('p1', body), '/perimeters/p1/inventory-eliminations'),
  post((s) => s.importLots('p1'), '/perimeters/p1/inventory-eliminations/import-sources', {}),
  put((s) => s.updateLot('l1', body), '/inventory-eliminations/l1'),
  remove((s) => s.deleteLot('l1'), '/inventory-eliminations/l1'),
  post((s) => s.calculateLots('p1'), '/perimeters/p1/inventory-eliminations/calculate', {}),
  get((s) => s.goodwill('p1'), '/perimeters/p1/goodwill'),
  post(
    (s) => s.recordImpairment('p1', 'n1', { amount: '1', reason: 'r' }),
    '/perimeters/p1/goodwill/n1/impairments',
    { amount: '1', reason: 'r' },
  ),
  get((s) => s.matrix('p1'), '/perimeters/p1/matrix'),
  get((s) => s.matrixCell('p1', '100', 'total'), '/perimeters/p1/matrix/cell', {
    account_code: '100',
    column: 'total',
  }),
  get((s) => s.statements('p1'), '/perimeters/p1/statements'),
  get((s) => s.auditTrail('p1'), '/perimeters/p1/audit-trail'),
]);

describeBlobCases('GroupConsolidationApiService', GroupConsolidationApiService, [
  ['/group-consolidation/perimeters/p1/export/xlsx', (s) => s.exportFile('p1', 'xlsx' as never)],
]);
