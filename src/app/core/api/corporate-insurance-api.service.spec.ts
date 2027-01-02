import { apiCaseBuilders, describeApiCases, describeBlobCases } from '../../../testing/api-cases';
import { CorporateInsuranceApiService } from './corporate-insurance-api.service';

const { get, post, put, remove } =
  apiCaseBuilders<CorporateInsuranceApiService>('/corporate-insurance');

const file = new File(['x'], 'report.pdf');

describeApiCases('CorporateInsuranceApiService', CorporateInsuranceApiService, [
  get((s) => s.getDictionaries(), '/dictionaries'),
  get((s) => s.getDashboard(), '/dashboard'),
  get((s) => s.listPolicies(), '/policies'),
  get((s) => s.getPolicy('p1'), '/policies/p1'),
  post((s) => s.createPolicy({} as never), '/policies'),
  put((s) => s.updatePolicy('p1', {}), '/policies/p1', {}),
  remove((s) => s.deletePolicy('p1'), '/policies/p1'),
  get((s) => s.getExpiringAlerts(), '/policies/expiring-alerts'),
  get((s) => s.getUncoveredAssets(), '/policies/uncovered-assets-gap'),
  get((s) => s.getUncoveredAssets(true), '/policies/uncovered-assets-gap', { include_sites: '1' }),
  get((s) => s.listPolicyAssets('p1'), '/policies/p1/assets'),
  post((s) => s.attachAssets('p1', {} as never), '/policies/p1/assets'),
  remove((s) => s.detachAsset('p1', 'l1'), '/policies/p1/assets/l1'),
  get((s) => s.listDeferrals('p1'), '/policies/p1/deferrals'),
  post((s) => s.generateDeferrals('p1', {} as never), '/policies/p1/generate-deferral-schedule'),
  post((s) => s.postDeferrals({} as never), '/deferrals/post-accounting-entries'),
  post((s) => s.extractCertifiedData({} as never), '/premium-adjustments/extract-certified-data'),
  get((s) => s.listAdjustments(), '/premium-adjustments'),
  get((s) => s.getAdjustment('a1'), '/premium-adjustments/a1'),
  post((s) => s.createAdjustment({} as never), '/premium-adjustments'),
  put((s) => s.updateAdjustment('a1', {} as never), '/premium-adjustments/a1'),
  remove((s) => s.deleteAdjustment('a1'), '/premium-adjustments/a1'),
  post((s) => s.certifyAdjustment('a1'), '/premium-adjustments/a1/certify', {}),
  post((s) => s.submitAdjustment('a1'), '/premium-adjustments/a1/submit', {}),
  post((s) => s.settleAdjustment('a1', {} as never), '/premium-adjustments/a1/settle'),
  post((s) => s.postAdjustmentAccrual('a1', {} as never), '/premium-adjustments/a1/post-accrual'),
  get((s) => s.listClaims(), '/claims'),
  get((s) => s.getClaim('c1'), '/claims/c1'),
  post((s) => s.createClaim({} as never), '/claims'),
  put((s) => s.updateClaim('c1', {} as never), '/claims/c1'),
  remove((s) => s.deleteClaim('c1'), '/claims/c1'),
  post((s) => s.appraiseClaim('c1', {} as never), '/claims/c1/appraisal'),
  get((s) => s.getSettlementBreakdown('c1'), '/claims/c1/settlement-breakdown'),
  post((s) => s.approveClaim('c1', {} as never), '/claims/c1/approve'),
  post((s) => s.rejectClaim('c1', {} as never), '/claims/c1/reject'),
  post((s) => s.settleIndemnity('c1', {} as never), '/claims/c1/settle-indemnity'),
  get((s) => s.listClaimCosts('c1'), '/claims/c1/costs'),
  post((s) => s.addClaimCost('c1', {} as never), '/claims/c1/costs'),
  remove((s) => s.removeClaimCost('c1', 'k1'), '/claims/c1/costs/k1'),
  post((s) => s.uploadClaimAttachment('c1', file, 'photo' as never), '/claims/c1/attachments'),
  remove((s) => s.removeClaimAttachment('c1', 'f1'), '/claims/c1/attachments/f1'),
]);

describeBlobCases('CorporateInsuranceApiService', CorporateInsuranceApiService, [
  ['/corporate-insurance/claims/c1/attachments/f1', (s) => s.downloadClaimAttachment('c1', 'f1')],
]);
