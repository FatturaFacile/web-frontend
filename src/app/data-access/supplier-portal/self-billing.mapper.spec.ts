import { AgreementInput } from '@domain/supplier-portal/self-billing.models';
import { describe, expect, it } from 'vitest';
import { AgreementDto, RunDto } from './self-billing.dto';
import { mapAgreement, mapHistoryEvent, mapPreview, mapRun, mapSourceGroup, toAgreementBody, toRunBody } from './self-billing.mapper';

const agreementDto: AgreementDto = {
  id: 'ag-1',
  agreement_number: 'SBA-1A2B3C4D5E',
  supplier_id: 's-1',
  supplier_name: 'Fornitore Bianchi Srl',
  status: 'ACTIVE',
  fiscal_regime: 'IT',
  document_type: 'TD01',
  source_type: 'RECEIPTS',
  frequency: 'MONTHLY',
  effective_from: '2028-01-01',
  effective_to: null,
  series: { prefix: 'AF', next_number: 3, year: 2028, yearly_reset: true, padding: 4 },
  currency: 'EUR',
  document_language: null,
  supplier_fiscal_regime: null,
  default_vat_rate: '22.00',
  default_vat_nature: 'N2.2',
  vat_legal_reference: null,
  payment_terms_days: 30,
  payment_terms_code: null,
  acceptance: { is_accepted: true, source: 'MANUAL', signed_on: '2028-02-20', reference: 'PEC-1', has_document: true, accepted_at: null, accepted_ip: null },
  created_by: 'u-1',
  submitted_by: null,
  submitted_at: null,
  decided_by: null,
  decided_at: null,
  status_reason: null,
  last_period_to: null,
  next_run_on: '2028-04-01',
  last_run_at: null,
  notes: null,
};

const runDto: RunDto = {
  id: 'run-1',
  agreement_id: 'ag-1',
  agreement_number: 'SBA-1',
  supplier_id: 's-1',
  supplier_name: 'Bianchi',
  status: 'ISSUED',
  trigger: 'MANUAL',
  fiscal_regime: 'IT',
  document_type: 'TD01',
  source_type: 'RECEIPTS',
  period_from: '2028-03-01',
  period_to: '2028-03-31',
  currency: 'EUR',
  document_language: 'it',
  document_number: 'AF2028/0001',
  document_date: '2028-03-15',
  line_count: 1,
  total_net: '290.00',
  total_tax: '52.00',
  total_gross: '342.00',
  vat_breakdown: [{ rate: '22.00', nature: null, legal_reference: null, taxable: '225.00', tax: '49.50' }],
  payment_reference: null,
  payment_due_date: '2028-04-14',
  artifacts: { has_xml: true, has_pdf: true, xml_sha256: 'x', pdf_sha256: 'p', generation_count: 1 },
  sdi: { file_name: 'IT123_00001.xml', identifier: 'id-1', status: 'SENT', sent_at: '2028-03-15T10:00:00+00:00', outcome_at: null, error: null },
  generated_at: null,
  issued_at: null,
  cancelled_at: null,
  cancel_reason: null,
  created_at: null,
  lines: [{ line_number: 1, source_kind: 'RECEIPT_LINE', source_id: 'src-1', source_reference: 'GRN-1', description: 'Steel', quantity: '10.0000', uom: 'PCS', unit_price: '12.5000', net_amount: '125.00', vat_rate: '22.00', vat_nature: null, performance_date: '2028-03-10' }],
};

const input: AgreementInput = {
  supplierId: 's-1',
  agreementNumber: null,
  fiscalRegime: 'CH',
  documentType: 'TD01',
  sourceType: 'SAL',
  frequency: 'MANUAL',
  effectiveFrom: '2028-01-01',
  effectiveTo: '',
  seriesPrefix: ' AF ',
  seriesStartNumber: null,
  seriesYearlyReset: true,
  seriesPadding: 4,
  currency: 'chf',
  documentLanguage: 'de',
  supplierFiscalRegime: null,
  defaultVatRate: 8.1,
  defaultVatNature: null,
  vatLegalReference: null,
  paymentTermsDays: 30,
  paymentTermsCode: null,
  notes: null,
};

describe('self-billing mapper', () => {
  it('maps an agreement with its series, acceptance and decimal VAT rate', () => {
    const agreement = mapAgreement(agreementDto);

    expect(agreement).toMatchObject({ status: 'ACTIVE', fiscalRegime: 'IT', documentType: 'TD01', defaultVatRate: 22, nextRunOn: '2028-04-01' });
    expect(agreement.series).toEqual({ prefix: 'AF', nextNumber: 3, year: 2028, yearlyReset: true, padding: 4 });
    expect(agreement.acceptance).toMatchObject({ isAccepted: true, source: 'MANUAL', hasDocument: true });
  });

  it('maps a Swiss agreement without a document type and an unknown status as a draft', () => {
    const agreement = mapAgreement({ ...agreementDto, fiscal_regime: 'CH', document_type: null, status: 'FUTURE_STATUS' });

    expect(agreement.documentType).toBeNull();
    expect(agreement.status).toBe('DRAFT');
  });

  it('sends only what the regime allows: no document type for Switzerland, an upper case currency, trimmed prefix', () => {
    const body = toAgreementBody(input);

    expect(body).toMatchObject({ fiscal_regime: 'CH', currency: 'CHF', series_prefix: 'AF', default_vat_rate: 8.1, effective_to: null, document_language: 'de' });
    expect(body.document_type).toBeUndefined();
    expect(body.series_start_number).toBeUndefined();
    expect(body.agreement_number).toBeUndefined();
    expect(toAgreementBody({ ...input, fiscalRegime: 'IT' }).document_type).toBe('TD01');
  });

  it('keeps amounts as exact decimal strings and maps the VAT breakdown of a run', () => {
    const run = mapRun(runDto);

    expect(run).toMatchObject({ totalNet: '290.00', totalTax: '52.00', totalGross: '342.00', status: 'ISSUED', documentNumber: 'AF2028/0001' });
    expect(run.vatBreakdown).toEqual([{ rate: 22, nature: null, legalReference: null, taxable: '225.00', tax: '49.50' }]);
    expect(run.lines[0]).toMatchObject({ quantity: 10, unitPrice: '12.5000', netAmount: '125.00' });
    expect(run.sdi).toMatchObject({ status: 'SENT', fileName: 'IT123_00001.xml' });
    expect(run.artifacts).toMatchObject({ hasXml: true, hasPdf: true, generationCount: 1 });
  });

  it('has no SDI state for a Swiss run', () => {
    expect(mapRun({ ...runDto, fiscal_regime: 'CH', sdi: null }).sdi).toBeNull();
  });

  it('maps the dry run and the groups of sources', () => {
    const item = { kind: 'RECEIPT_LINE', source_id: 'src-1', header_id: 'h-1', reference: 'GRN-1', description: 'Steel', quantity: '10.0000', uom: 'PCS', unit_price: '12.5000', net_amount: '125.00', vat_rate: '22.00', vat_nature: null, performance_date: '2028-03-10', currency: 'EUR' };

    const preview = mapPreview({ agreement_id: 'ag-1', supplier_id: 's-1', period_from: '2028-03-01', period_to: '2028-03-31', currency: 'EUR', line_count: 1, items: [item], total_net: '125.00', total_tax: '27.50', total_gross: '152.50', vat_breakdown: [] });
    expect(preview).toMatchObject({ lineCount: 1, totalGross: '152.50' });
    expect(preview.items[0]).toMatchObject({ sourceId: 'src-1', vatRate: 22, netAmount: '125.00' });

    const group = mapSourceGroup({ agreement_id: 'ag-1', agreement_number: 'SBA-1', supplier_id: 's-1', source_type: 'SAL', currency: 'EUR', items: [item] });
    expect(group.sourceType).toBe('SAL');
    expect(group.items).toHaveLength(1);
  });

  it('builds the run body with the selected sources only when there are some', () => {
    expect(toRunBody({ agreementId: 'ag-1', periodFrom: '2028-03-01', periodTo: '2028-03-31', sourceIds: [] })).toEqual({ agreement_id: 'ag-1', period_from: '2028-03-01', period_to: '2028-03-31' });
    expect(toRunBody({ agreementId: 'ag-1', periodFrom: '2028-03-01', periodTo: '2028-03-31', sourceIds: ['a', 'b'], generate: true })).toEqual({
      agreement_id: 'ag-1',
      period_from: '2028-03-01',
      period_to: '2028-03-31',
      source_ids: ['a', 'b'],
      generate: true,
    });
  });

  it('maps a history event with its actor', () => {
    expect(mapHistoryEvent({ id: 'e-1', event: 'agreement_approved', from_status: 'PENDING_APPROVAL', to_status: 'ACTIVE', actor_id: 'u-1', actor_type: 'USER', payload: null, created_at: '2028-01-01T00:00:00+00:00' })).toMatchObject({
      event: 'agreement_approved',
      toStatus: 'ACTIVE',
      actorType: 'USER',
    });
  });
});
