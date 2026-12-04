import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AttachmentsApiService } from '@core/api/attachments-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierMasterApiService } from '@data-access/procurement/supplier-master-api.service';
import {
  Certification,
  CertificationCatalog,
  CertificationsResult,
} from '@domain/procurement/supplier-master.models';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../icons-provider';
import { SupplierCertificationsTabComponent } from './supplier-certifications-tab.component';
import { SupplierDetailStore } from './supplier-detail.store';

interface CertificationsInternals {
  documentTypes: () => string[];
  certificates: () => Certification[];
  timeline: () => Certification[];
  dialogOpen: () => boolean;
  mode: () => string;
  form: {
    value: Record<string, unknown>;
    controls: { document_type: { disabled: boolean }; expires_at: { errors: Record<string, unknown> | null } };
    patchValue: (value: Record<string, unknown>) => void;
  };
  open: (mode: 'add' | 'edit' | 'renew', cert?: Certification | null) => void;
  submit: () => void;
  verify: (cert: Certification, status: 'verified' | 'rejected') => void;
  remove: (cert: Certification) => void;
  countdown: (daysLeft: number | null) => string;
  download: (cert: Certification) => void;
}

function cert(overrides: Partial<Certification>): Certification {
  return {
    id: 'cert-1',
    supplier_id: 'sup-1',
    document_type: 'suva_attestation',
    certificate_number: 'SUVA-77',
    issuing_authority: 'SUVA',
    country_code: 'CH',
    issued_at: '2026-01-10',
    expires_at: '2027-01-10',
    days_left: 120,
    is_mandatory: true,
    is_blocking: true,
    verification_status: 'pending',
    verified_at: null,
    attachment_id: null,
    notes: null,
    state: 'valid',
    ...overrides,
  };
}

const CATALOG: CertificationCatalog = {
  CH: { required: ['suva_attestation', 'rc_insurance', 'betreibungsauszug'], optional: ['avs_attestation'] },
  IT: { required: ['durc'], optional: ['visura_camerale'] },
  international: { required: [], optional: ['iso_9001'] },
} as CertificationCatalog;

const RESULT: CertificationsResult = {
  data: [
    cert({ id: 'cert-b', document_type: 'rc_insurance', expires_at: '2027-06-01' }),
    cert({ id: 'cert-a', document_type: 'suva_attestation', expires_at: '2027-01-10' }),
  ],
  matrix: [],
  blocking_issues: [],
  country_code: 'CH',
};

describe('SupplierCertificationsTabComponent', () => {
  let fixture: ComponentFixture<SupplierCertificationsTabComponent>;
  let tab: CertificationsInternals;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let attachments: Record<string, ReturnType<typeof vi.fn>>;
  let message: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    api = {
      certifications: vi.fn().mockReturnValue(of(RESULT)),
      certificationCatalog: vi.fn().mockReturnValue(of(CATALOG)),
      eligibility: vi.fn().mockReturnValue(of({})),
      addCertification: vi.fn().mockReturnValue(of(cert({ id: 'cert-new' }))),
      updateCertification: vi.fn().mockReturnValue(of(cert({}))),
      verifyCertification: vi.fn().mockReturnValue(of(cert({}))),
      deleteCertification: vi.fn().mockReturnValue(of(undefined)),
    };
    attachments = { upload: vi.fn(), download: vi.fn() };
    message = { success: vi.fn(), error: vi.fn() };

    TestBed.configureTestingModule({
      imports: [SupplierCertificationsTabComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        SupplierDetailStore,
        { provide: SupplierMasterApiService, useValue: api },
        { provide: AttachmentsApiService, useValue: attachments },
        { provide: NzMessageService, useValue: message },
        {
          provide: I18nService,
          useValue: {
            currentLanguage: signal<'en'>('en'),
            translate: vi.fn((key: string, params?: Record<string, unknown>) =>
              params ? `${key}:${JSON.stringify(params)}` : key,
            ),
            instant: vi.fn((key: string) => key),
          },
        },
      ],
    });

    TestBed.inject(SupplierDetailStore).select('sup-1');
    fixture = TestBed.createComponent(SupplierCertificationsTabComponent);
    fixture.detectChanges();
    tab = fixture.componentInstance as unknown as CertificationsInternals;
  });

  it('loads the certifications and the document catalog of the selected supplier', () => {
    expect(api['certifications']).toHaveBeenCalledWith('sup-1');
    expect(api['certificationCatalog']).toHaveBeenCalledTimes(1);
    expect(tab.certificates()).toHaveLength(2);
  });

  it('offers the document types of the supplier country plus the international ones', () => {
    expect(tab.documentTypes()).toEqual(
      expect.arrayContaining(['suva_attestation', 'rc_insurance', 'betreibungsauszug', 'avs_attestation', 'iso_9001']),
    );
    expect(tab.documentTypes()).not.toContain('durc');
  });

  it('orders the timeline by expiry date', () => {
    expect(tab.timeline().map((c) => c.id)).toEqual(['cert-a', 'cert-b']);
  });

  it('opens the dialog to add a certification with the first country type preselected', () => {
    tab.open('add');

    expect(tab.dialogOpen()).toBe(true);
    expect(tab.mode()).toBe('add');
    expect(tab.form.value['document_type']).toBe(tab.documentTypes()[0]);
    expect(tab.form.controls.document_type.disabled).toBe(false);
  });

  it('locks the document type when editing and clears the number when renewing', () => {
    tab.open('edit', cert({}));
    expect(tab.form.controls.document_type.disabled).toBe(true);

    tab.open('renew', cert({}));
    expect(tab.form.controls.document_type.disabled).toBe(false);
    expect(tab.form.value['certificate_number']).toBe('');
    expect(tab.form.value['expires_at']).toBeNull();
  });

  it('adds a certification, closes the dialog and reloads the lists', () => {
    tab.open('add');
    tab.form.patchValue({ document_type: 'betreibungsauszug', certificate_number: '  BA-2026  ', issuing_authority: '' });

    tab.submit();

    expect(api['addCertification']).toHaveBeenCalledWith(
      'sup-1',
      expect.objectContaining({
        document_type: 'betreibungsauszug',
        certificate_number: 'BA-2026',
        issuing_authority: null,
        country_code: 'CH',
      }),
    );
    expect(tab.dialogOpen()).toBe(false);
    expect(message.success).toHaveBeenCalledWith('supplier_master.cert.saved');
    expect(api['certifications']).toHaveBeenCalledTimes(2);
    expect(api['eligibility']).toHaveBeenCalled();
  });

  it('refuses an expiry date before the issue date', () => {
    tab.open('add');
    tab.form.patchValue({
      document_type: 'suva_attestation',
      issued_at: new Date(2026, 5, 1),
      expires_at: new Date(2026, 0, 1),
    });

    tab.submit();

    expect(api['addCertification']).not.toHaveBeenCalled();
    expect(tab.form.controls.expires_at.errors?.['serverError']).toBe('supplier_master.validation.expiryBeforeIssue');
  });

  it('does not submit without a document type', () => {
    tab.open('add');
    tab.form.patchValue({ document_type: '' });

    tab.submit();

    expect(api['addCertification']).not.toHaveBeenCalled();
  });

  it('verifies and removes a certification and refreshes eligibility afterwards', () => {
    tab.verify(cert({}), 'verified');
    expect(api['verifyCertification']).toHaveBeenCalledWith('cert-1', 'verified');
    expect(message.success).toHaveBeenCalledWith('supplier_master.cert.verified');

    tab.remove(cert({}));
    expect(api['deleteCertification']).toHaveBeenCalledWith('cert-1');
    expect(message.success).toHaveBeenCalledWith('supplier_master.cert.deleted');
    expect(api['eligibility']).toHaveBeenCalledTimes(2);
  });

  it('translates the expiry countdown with the days left or elapsed', () => {
    expect(tab.countdown(10)).toContain('supplier_master.cert.daysLeft');
    expect(tab.countdown(-4)).toContain('supplier_master.cert.expiredAgo');
    expect(tab.countdown(0)).toContain('supplier_master.cert.expiresToday');
    expect(tab.countdown(null)).toContain('supplier_master.cert.noExpiry');
  });

  it('only downloads evidence when the certification has an attachment', () => {
    tab.download(cert({ attachment_id: null }));

    expect(attachments['download']).not.toHaveBeenCalled();
  });
});
