import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { i18nStub } from '../testing/supplier-area-fixtures';
import { SupplierLabels } from './supplier-labels';

describe('SupplierLabels', () => {
  let labels: SupplierLabels;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: I18nService,
          useValue: i18nStub({
            'SUPPLIER_QUALIFICATION.DOC.DURC.NAME': 'DURC certificate',
            'SUPPLIER_QUALIFICATION.DOC.DURC.DESCRIPTION': 'Proof of contribution regularity',
            'CUSTOM.NAME': 'Custom name',
            'VENDOR_RATING.HINT.low_otif': 'Improve {kpi}: {reason} for {document}',
            'VENDOR_RATING.KPI.DELIVERY.NAME': 'Delivery',
            'VENDOR_RATING.REASON.EXPIRED': 'expired',
            'SUPPLIER_QUALIFICATION.STATUS.APPROVED': 'Approved',
          }),
        },
      ],
    });
    labels = TestBed.inject(SupplierLabels);
  });

  it('names a document by its own key, then the key of its code, then the name the buyer typed, then the code', () => {
    expect(labels.documentNameOf('DURC', 'typed', 'CUSTOM.NAME')).toBe('Custom name');
    expect(labels.documentNameOf('DURC', 'typed')).toBe('DURC certificate');
    expect(labels.documentNameOf('UNKNOWN', 'Typed name')).toBe('Typed name');
    expect(labels.documentNameOf('UNKNOWN')).toBe('UNKNOWN');
  });

  it('describes a document only when the dictionary has a text', () => {
    expect(labels.documentDescription({ code: 'DURC', descriptionKey: null })).toBe('Proof of contribution regularity');
    expect(labels.documentDescription({ code: 'OTHER', descriptionKey: null })).toBeNull();
  });

  it('writes a hint with its parameters in the language of the page', () => {
    expect(
      labels.hintText({
        code: 'low_otif',
        kpi: 'delivery',
        severity: 'medium',
        params: { reason: 'expired', document: 'DURC' },
        message: 'server sentence',
      }),
    ).toBe('Improve Delivery: expired for DURC certificate');
  });

  it('falls back to the sentence of the server for a hint the dictionary does not know', () => {
    expect(
      labels.hintText({ code: 'new_hint', kpi: null, severity: 'info', params: {}, message: 'server sentence' }),
    ).toBe('server sentence');
  });

  it('writes the text of a status, or the code itself', () => {
    expect(labels.status('SUPPLIER_QUALIFICATION.STATUS', 'APPROVED')).toBe('Approved');
    expect(labels.status('SUPPLIER_QUALIFICATION.STATUS', 'MYSTERY')).toBe('MYSTERY');
    expect(labels.status('SUPPLIER_QUALIFICATION.STATUS', null)).toBe('');
  });
});
