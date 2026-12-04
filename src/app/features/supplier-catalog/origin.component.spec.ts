import { describe, expect, it } from 'vitest';
import { SupOriginDocument, SupOriginStatus } from '@core';
import { draftOfMapping, isMappingValid, mappingPayload } from './etim-mapping.component';
import {
  documentPayload,
  draftOfDocument,
  draftOfStatus,
  isDocumentValid,
  isStatusValid,
  statusPayload,
  validityColor,
} from './origin.component';

const STATUS: SupOriginStatus = {
  id: 's1',
  supplier_id: 'sup1',
  item_id: null,
  origin_country: 'ch',
  preferential_status: 'certified',
  agreement_code: 'EU-CH',
  hs_code: '85444290',
  duty_rate_percent: 3.7,
  preferential_duty_rate_percent: 0,
  valid_from: null,
  valid_until: null,
  notes: null,
};

const DOCUMENT: SupOriginDocument = {
  id: 'd1',
  supplier_id: 'sup1',
  document_type: 'eur1',
  number: 'A 123456',
  issue_date: '2028-01-10',
  valid_until: '2028-05-10',
  issuing_authority: 'Zollamt Basel',
  agreement_code: null,
  status: 'active',
  validity: 'valid',
  days_left: 120,
  has_file: false,
  file_name: null,
  notes: null,
  item_ids: ['i1'],
};

describe('ETIM mapping draft', () => {
  it('needs a class code and a category', () => {
    expect(isMappingValid(draftOfMapping(null))).toBe(false);
    expect(isMappingValid({ ...draftOfMapping(null), etim_class_code: 'ec000001', product_category_id: 'c1' })).toBe(true);
  });

  it('sends the class code in capitals and a blank version as null', () => {
    const payload = mappingPayload({ ...draftOfMapping(null), etim_class_code: ' ec000001 ', etim_version: ' ', product_category_id: 'c1' });

    expect(payload).toEqual({ etim_class_code: 'EC000001', etim_version: null, product_category_id: 'c1', is_active: true });
  });
});

describe('origin data draft', () => {
  it('needs a two letter country and a preferential duty once a preference is claimed', () => {
    expect(isStatusValid(draftOfStatus(null))).toBe(false);
    expect(isStatusValid({ ...draftOfStatus(null), origin_country: 'CH' })).toBe(true);
    expect(isStatusValid({ ...draftOfStatus(null), origin_country: 'CH', preferential_status: 'claimed' })).toBe(false);
    expect(isStatusValid({ ...draftOfStatus(null), origin_country: 'CH', preferential_status: 'claimed', preferential_duty_rate_percent: 0 })).toBe(true);
  });

  it('refuses a validity that ends before it starts', () => {
    expect(isStatusValid({ ...draftOfStatus(STATUS), valid_from: '2028-02-01', valid_until: '2028-01-01' })).toBe(false);
  });

  it('builds the payload with the supplier only on creation and the country in capitals', () => {
    expect(statusPayload(draftOfStatus(null), 'sup1')).toMatchObject({ supplier_id: 'sup1', item_id: null, origin_country: '' });
    const edited = statusPayload(draftOfStatus(STATUS), 'sup1');

    expect(edited.origin_country).toBe('CH');
    expect(edited.supplier_id).toBeUndefined();
    expect(edited.preferential_duty_rate_percent).toBe(0);
  });
});

describe('proof of origin draft', () => {
  it('needs a number and an issue date, and a validity that does not end before the issue', () => {
    expect(isDocumentValid(draftOfDocument(null))).toBe(false);
    expect(isDocumentValid(draftOfDocument(DOCUMENT))).toBe(true);
    expect(isDocumentValid({ ...draftOfDocument(DOCUMENT), valid_until: '2027-01-01' })).toBe(false);
  });

  it('keeps the covered articles and the scan in the payload', () => {
    const file = new File(['x'], 'eur1.pdf', { type: 'application/pdf' });
    const payload = documentPayload({ ...draftOfDocument(DOCUMENT), file }, 'sup1');

    expect(payload.item_ids).toEqual(['i1']);
    expect(payload.file).toBe(file);
    expect(payload.supplier_id).toBeUndefined();
    expect(documentPayload(draftOfDocument(null), 'sup1').supplier_id).toBe('sup1');
  });

  it('colours the validity of a proof', () => {
    expect(validityColor('valid')).toBe('green');
    expect(validityColor('expiring')).toBe('orange');
    expect(validityColor('expired')).toBe('red');
    expect(validityColor('revoked')).toBe('default');
  });
});
