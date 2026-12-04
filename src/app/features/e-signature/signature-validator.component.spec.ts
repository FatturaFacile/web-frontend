import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ElectronicSignatureApiService,
  EsigTrustListStatus,
  EsigValidationReport,
  PermissionsService,
} from '@core';
import { I18nService } from '@core/i18n/i18n.service';
import { SignatureValidatorComponent } from './signature-validator.component';
import { SignatureValidatorStore } from './signature-validator.store';

const SIGNER = {
  subject_dn: 'CN=Anna Rossi',
  serial_number: '0A1B',
  issuer_dn: 'CN=Intermediate CA',
  valid_from: '2020-01-01T00:00:00Z',
  valid_to: '2099-01-01T00:00:00Z',
  key_usage: ['nonRepudiation'],
  qualified: true,
  qc_statements: ['QcCompliance'],
  trust_anchor_match: 'eu_lotl' as const,
  signing_time: '2026-11-30T10:00:00Z',
  chain: [
    { subject_dn: 'CN=Anna Rossi', issuer_dn: 'CN=Intermediate CA', serial_number: '0A1B' },
    { subject_dn: 'CN=Intermediate CA', issuer_dn: 'CN=Root CA', serial_number: '02' },
    { subject_dn: 'CN=Root CA', issuer_dn: 'CN=Root CA', serial_number: '01' },
  ],
};

const REPORT: EsigValidationReport = {
  file_name: 'contract.pdf',
  file_sha256: 'b'.repeat(64),
  is_valid: true,
  signature_format: 'PAdES',
  signature_level_detected: 'FEQ',
  integrity_intact: true,
  timestamp_valid: null,
  jurisdiction_compliance: { eidas: true, zertes: false },
  signers: [SIGNER],
  warnings: ['no_timestamp'],
};

const TRUST: EsigTrustListStatus[] = [
  { source: 'eu_lotl', anchors_count: 150, synced_at: '2026-12-01T08:00:00Z' },
  { source: 'zertes_tsl', anchors_count: 6, synced_at: null },
];

describe('SignatureValidatorComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  async function render(canConfigure: boolean) {
    TestBed.configureTestingModule({
      providers: [
        { provide: ElectronicSignatureApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => canConfigure } },
        {
          provide: I18nService,
          useValue: { translate: (key: string) => key, instant: (key: string) => key },
        },
      ],
    });
    const fixture = TestBed.createComponent(SignatureValidatorComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    api = {
      getTrustLists: vi.fn(() => of({ data: TRUST })),
      syncTrustLists: vi.fn(() => of({ data: TRUST })),
      validateFile: vi.fn(() => of({ data: REPORT })),
    };
  });

  it('shows the status of both trust lists on load', async () => {
    const fixture = await render(false);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(api['getTrustLists']).toHaveBeenCalledOnce();
    expect(text).toContain('signatures.validator.source.eu_lotl');
    expect(text).toContain('signatures.validator.source.zertes_tsl');
    expect(text).toContain('signatures.validator.trustNever');
  });

  it('offers the sync button to administrators only', async () => {
    const plain = await render(false);
    expect(plain.nativeElement.querySelector('[data-testid="trust-sync"]')).toBeNull();

    TestBed.resetTestingModule();
    const admin = await render(true);
    const button = admin.nativeElement.querySelector(
      '[data-testid="trust-sync"]',
    ) as HTMLButtonElement;
    expect(button).not.toBeNull();

    button.click();
    await admin.whenStable();

    expect(api['syncTrustLists']).toHaveBeenCalledOnce();
  });

  it('shows the verdict, the warnings with their translated code and the signer chain', async () => {
    const fixture = await render(false);
    const store = fixture.debugElement.injector.get(SignatureValidatorStore);

    await store.validate(new File(['%PDF'], 'contract.pdf'));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(api['validateFile']).toHaveBeenCalledOnce();
    expect(root.querySelector('[data-testid="validator-verdict"]')?.textContent).toContain(
      'signatures.validator.verdict.warnings',
    );
    expect(root.querySelector('[data-testid="validator-warnings"]')?.textContent).toContain(
      'signatures.validator.warning.no_timestamp',
    );
    expect(root.textContent).toContain('signatures.validator.format.PAdES');
    expect(root.textContent).toContain('signatures.validator.timestampNone');
    expect(root.querySelectorAll('.chain li')).toHaveLength(3);
    expect(root.textContent).toContain('signatures.validator.source.eu_lotl');
  });

  it('shows an invalid verdict when the signature does not hold', async () => {
    api['validateFile'].mockReturnValue(
      of({
        data: {
          ...REPORT,
          is_valid: false,
          integrity_intact: false,
          warnings: ['integrity_broken'],
        },
      }),
    );
    const fixture = await render(false);
    const store = fixture.debugElement.injector.get(SignatureValidatorStore);

    await store.validate(new File(['%PDF'], 'contract.pdf'));
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="validator-verdict"]')?.textContent,
    ).toContain('signatures.validator.verdict.invalid');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'signatures.validator.integrityBroken',
    );
  });
});
