import { apiCaseBuilders, describeApiCases, describeBlobCases } from '../../../testing/api-cases';
import { BillsPortfolioApiService } from './bills-portfolio-api.service';

const { get, post, put, remove } = apiCaseBuilders<BillsPortfolioApiService>('/bills-portfolio');

const body = {} as never;

describeApiCases('BillsPortfolioApiService routes', BillsPortfolioApiService, [
  get((s) => s.getDictionary(), '/dictionary'),
  get((s) => s.getDashboard(), '/dashboard'),
  get((s) => s.listEffects(), '/effects'),
  get((s) => s.getEffect('e1'), '/effects/e1'),
  post((s) => s.registerEffect(body), '/effects'),
  put((s) => s.updateEffect('e1', body), '/effects/e1'),
  post((s) => s.calculateStampDuty(body), '/stamp-duty/calculate'),
  get((s) => s.getEligibleInstallments('c1'), '/eligible-installments', { customer_id: 'c1' }),
  get((s) => s.getSupplierOpenItems('s1'), '/supplier-open-items', { supplier_id: 's1' }),
  post((s) => s.uploadScan('e1', 'front' as never, new File(['x'], 'a.png')), '/effects/e1/scans'),
  post((s) => s.endorse('e1', body), '/effects/e1/endorse'),
  post((s) => s.settle('e1', body), '/effects/e1/settle'),
  post((s) => s.previewRenewal('e1', body), '/effects/e1/renewal-preview'),
  post((s) => s.renew('e1', body), '/effects/e1/renew'),
  get((s) => s.listLists(), '/lists'),
  get((s) => s.getList('l1'), '/lists/l1'),
  post((s) => s.quoteList(body), '/lists/quote'),
  post((s) => s.createList(body), '/lists'),
  post((s) => s.depositChecks(body), '/check-deposits'),
  remove((s) => s.deleteList('l1'), '/lists/l1'),
  post((s) => s.presentList('l1'), '/lists/l1/present', {}),
  post((s) => s.creditList('l1'), '/lists/l1/credit', { credited_at: null }),
  post((s) => s.settleList('l1', '2026-01-31', ['e1']), '/lists/l1/settle', {
    settled_at: '2026-01-31',
    effect_ids: ['e1'],
  }),
  get((s) => s.listDossiers(), '/dossiers'),
  post((s) => s.previewReturn('e1', body), '/effects/e1/return-preview'),
  post((s) => s.registerReturn('e1', body), '/effects/e1/return'),
  put((s) => s.updateDossier('d1', body), '/dossiers/d1'),
  post((s) => s.rechargeDossier('d1'), '/dossiers/d1/recharge', {}),
  get((s) => s.getCastelletto(), '/castelletto'),
  put((s) => s.setCeiling('a1', 100), '/castelletto/a1', { fido_castelletto_sbf_sconto: 100 }),
  get((s) => s.getStampRules(), '/stamp-rules'),
  post((s) => s.saveStampRule(null, body), '/stamp-rules'),
  put((s) => s.saveStampRule('r1', body), '/stamp-rules/r1'),
  get((s) => s.getAccountDefaults(), '/account-defaults'),
  put((s) => s.saveAccountDefault('effects', body), '/account-defaults/effects'),
]);

describeBlobCases('BillsPortfolioApiService', BillsPortfolioApiService, [
  ['/bills-portfolio/effects/e1/scans/s1', (s) => s.downloadScan('e1', 's1')],
  ['/bills-portfolio/effects/e1/form', (s) => s.downloadForm('e1', 'it')],
  ['/bills-portfolio/lists/l1/pdf', (s) => s.downloadListPdf('l1')],
  ['/bills-portfolio/lists/l1/export', (s) => s.downloadListCsv('l1')],
]);
