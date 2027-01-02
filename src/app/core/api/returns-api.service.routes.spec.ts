import { apiCaseBuilders, describeApiCases } from '../../../testing/api-cases';
import { ReturnsApiService } from './returns-api.service';

const { get, post, put, remove } = apiCaseBuilders<ReturnsApiService>('/returns');

const body = {} as never;

describeApiCases('ReturnsApiService routes', ReturnsApiService, [
  get((s) => s.getSummary({ from: '2026-01-01' }), '/summary', { from: '2026-01-01' }),
  get((s) => s.getSettings(), '/settings'),
  put((s) => s.updateSettings(14), '/settings', { return_window_days: 14 }),
  get((s) => s.getReasonCodes(), '/reason-codes'),
  get((s) => s.getReasonCodes(true), '/reason-codes', { active: '1' }),
  post((s) => s.createReasonCode(body), '/reason-codes'),
  put((s) => s.updateReasonCode('r1', {}), '/reason-codes/r1', {}),
  remove((s) => s.deleteReasonCode('r1'), '/reason-codes/r1'),
  get((s) => s.getSources('c1'), '/sources', { contact_id: 'c1' }),
  get((s) => s.getRmas(), '/rmas'),
  get((s) => s.getRma('m1'), '/rmas/m1'),
  post((s) => s.createRma(body), '/rmas'),
  put((s) => s.updateRma('m1', {}), '/rmas/m1', {}),
  post((s) => s.approveRma('m1'), '/rmas/m1/approve', { warehouse_id: null }),
  post((s) => s.rejectRma('m1', 'why'), '/rmas/m1/reject', { reason: 'why' }),
  post((s) => s.receiveRma('m1', body), '/rmas/m1/receive'),
  post((s) => s.inspectRma('m1', []), '/rmas/m1/inspect', { lines: [] }),
  post((s) => s.resolveRma('m1', body), '/rmas/m1/resolve'),
  post((s) => s.closeRma('m1'), '/rmas/m1/close', {}),
  get((s) => s.getWarranty('w1'), '/warranties/w1'),
  get((s) => s.getClaim('k1'), '/claims/k1'),
  get((s) => s.getSupplierReturn('s1'), '/supplier-returns/s1'),
  get((s) => s.getWarranties(), '/warranties'),
  post((s) => s.createWarranty(body), '/warranties'),
  put((s) => s.updateWarranty('w1', {}), '/warranties/w1', {}),
  post((s) => s.voidWarranty('w1', 'why'), '/warranties/w1/void', { reason: 'why' }),
  get((s) => s.checkWarrantyValidity('w1', '2026-01-31'), '/warranties/w1/validity', {
    on: '2026-01-31',
  }),
  get((s) => s.getClaims(), '/claims'),
  post((s) => s.createClaim(body), '/claims'),
  post((s) => s.acceptClaim('k1'), '/claims/k1/accept', {}),
  post((s) => s.rejectClaim('k1', 'why'), '/claims/k1/reject', { reason: 'why' }),
  post((s) => s.resolveClaim('k1'), '/claims/k1/resolve', {}),
  get((s) => s.getSupplierReturns(), '/supplier-returns'),
  post((s) => s.createSupplierReturn(body), '/supplier-returns'),
  put((s) => s.updateSupplierReturn('s1', {}), '/supplier-returns/s1', {}),
  post((s) => s.shipSupplierReturn('s1'), '/supplier-returns/s1/ship', {}),
  post((s) => s.creditSupplierReturn('s1', 5), '/supplier-returns/s1/credit', {
    credit_received: 5,
  }),
  post((s) => s.closeSupplierReturn('s1'), '/supplier-returns/s1/close', {}),
  post((s) => s.cancelSupplierReturn('s1'), '/supplier-returns/s1/cancel', {}),
  get((s) => s.getReverseLogisticsConfig(), '/reverse-logistics/config'),
  post((s) => s.checkEligibility(body), '/eligibility-check'),
  get((s) => s.getCustomerReturns({ status: 'open' }), '/customer-returns', { status: 'open' }),
  post((s) => s.createCustomerReturn(body), '/customer-returns'),
  get((s) => s.getCustomerReturn('u1'), '/customer-returns/u1'),
  post((s) => s.approveCustomerReturn('u1', 'h1'), '/customer-returns/u1/approve', {
    warehouse_id: 'h1',
  }),
  post((s) => s.receiveCustomerReturn('u1'), '/customer-returns/u1/receive', {}),
  get((s) => s.getReturnLabel('u1'), '/customer-returns/u1/label'),
  get((s) => s.getAdvanceReplacements(), '/advance-replacements'),
  post((s) => s.createAdvanceReplacement(body), '/advance-replacements'),
  post((s) => s.receiveDefectiveReplacement('a1'), '/advance-replacements/a1/receive-defective', {
    notes: null,
  }),
  post((s) => s.billOverdueReplacement('a1'), '/advance-replacements/a1/bill-overdue', {
    force: false,
  }),
  post((s) => s.scanOverdueReplacements(), '/advance-replacements/scan-overdue', {}),
  get((s) => s.getGradingInspections(), '/grading-inspections'),
  post((s) => s.createGradingInspection(body), '/grading-inspections'),
  get((s) => s.getRefurbishedItems({ grade: 'a' }), '/refurbished-items', { grade: 'a' }),
  post(
    (s) => s.completeRefurbishedWorkOrder('f1', {}),
    '/refurbished-items/f1/complete-work-order',
    {},
  ),
  post((s) => s.checkCreditNoteFiscal('u1'), '/credit-note-check', {
    customer_return_id: 'u1',
    credit_note_date: null,
  }),
  post((s) => s.issueReturnCreditNote({ customer_return_id: 'u1' }), '/credit-notes', {
    customer_return_id: 'u1',
  }),
]);
