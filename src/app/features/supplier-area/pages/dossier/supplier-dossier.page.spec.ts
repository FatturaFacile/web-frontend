import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierQualificationRepository } from '../../data-access/repositories/supplier-qualification.repository';
import { Dossier, DossierDocument, DossierRow } from '../../domain/qualification.model';
import { httpError, i18nStub, messageStub } from '../../testing/supplier-area-fixtures';
import { SupplierDossierPageComponent } from './supplier-dossier.page';

function documentOf(overrides: Partial<DossierDocument> = {}): DossierDocument {
  return {
    id: 'd1',
    verificationStatus: 'APPROVED',
    reference: null,
    issuedAt: null,
    expiresAt: '2030-01-01',
    daysToExpiry: 12,
    hasFile: true,
    originalName: 'durc.pdf',
    mimeType: 'application/pdf',
    fileSize: 100,
    submittedVia: 'portal',
    reviewedAt: null,
    rejectionReason: null,
    createdAt: null,
    ...overrides,
  };
}

function rowOf(code: string, status: DossierRow['status'], overrides: Partial<DossierRow> = {}): DossierRow {
  return {
    requirement: {
      id: `r-${code}`,
      code,
      name: code,
      nameKey: null,
      descriptionKey: null,
      criticality: 'BLOCKING',
      isMandatory: true,
      requiresExpiry: false,
      legalReference: null,
      issuingAuthority: null,
      alertSteps: [30, 7],
    },
    status,
    reason: null,
    isBlocking: status === 'MISSING',
    daysToExpiry: null,
    document: status === 'MISSING' ? null : documentOf(),
    pendingRenewal: null,
    ...overrides,
  };
}

function dossierOf(rows: DossierRow[], blocked = false): Dossier {
  return {
    supplier: { id: 's1', companyName: 'Acme', country: 'IT' },
    summary: { completenessPercent: 50, requiredCount: 2, approvedCount: 1, warningCount: 0 },
    blockedWarning: {
      isBlocked: blocked,
      hasActiveOverride: false,
      messageKey: null,
      documents: blocked ? [{ requirementId: 'r-SOA', code: 'SOA', reason: 'missing' }] : [],
    },
    rows,
  };
}

describe('SupplierDossierPageComponent', () => {
  let repository: {
    dossier: ReturnType<typeof vi.fn>;
    history: ReturnType<typeof vi.fn>;
    upload: ReturnType<typeof vi.fn>;
    file: ReturnType<typeof vi.fn>;
  };

  async function setup(): Promise<ComponentFixture<SupplierDossierPageComponent>> {
    TestBed.configureTestingModule({
      imports: [SupplierDossierPageComponent],
      providers: [
        { provide: SupplierQualificationRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
        { provide: NzMessageService, useValue: messageStub() },
      ],
    });
    const fixture = TestBed.createComponent(SupplierDossierPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function api(fixture: ComponentFixture<SupplierDossierPageComponent>) {
    return fixture.componentInstance as unknown as {
      onFileChosen(event: Event): void;
      submitUpload(): Promise<void>;
    };
  }

  function choose(fixture: ComponentFixture<SupplierDossierPageComponent>, file: File | null): void {
    api(fixture).onFileChosen({ target: { files: { item: () => file } } } as unknown as Event);
    fixture.detectChanges();
  }

  function openUpload(fixture: ComponentFixture<SupplierDossierPageComponent>, code: string): void {
    const row = fixture.nativeElement.querySelector(`tr[data-requirement="${code}"]`) as HTMLElement;
    (row.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();
  }

  async function submit(fixture: ComponentFixture<SupplierDossierPageComponent>): Promise<void> {
    await api(fixture).submitUpload();
    fixture.detectChanges();
  }

  beforeEach(() => {
    repository = {
      dossier: vi.fn().mockReturnValue(of(dossierOf([rowOf('DURC', 'APPROVED'), rowOf('SOA', 'MISSING')], true))),
      history: vi.fn().mockReturnValue(of([documentOf({ id: 'old', verificationStatus: 'SUPERSEDED' })])),
      upload: vi.fn().mockReturnValue(of(documentOf({ id: 'new', verificationStatus: 'PENDING_REVIEW' }))),
      file: vi.fn(),
    };
  });

  it('lists the checklist and warns that orders and payments are blocked', async () => {
    const fixture = await setup();
    expect(fixture.nativeElement.querySelectorAll('tr[data-requirement]')).toHaveLength(2);
    const alert = fixture.nativeElement.querySelector('nz-alert[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain('SUPPLIER_QUALIFICATION.PORTAL.BLOCKED_WARNING');
    expect(alert.textContent).toContain('SOA');
  });

  it('shows the countdown of an expiring document', async () => {
    const fixture = await setup();
    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_QUALIFICATION.DOSSIER.EXPIRES_IN_DAYS');
  });

  it('shows no blocking warning when the dossier is compliant', async () => {
    repository.dossier.mockReturnValue(of(dossierOf([rowOf('DURC', 'APPROVED')], false)));
    const fixture = await setup();
    expect(fixture.nativeElement.querySelector('nz-alert[role="alert"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_QUALIFICATION.DOSSIER.COMPLIANT');
  });

  it('shows the empty state of a dossier without requirements', async () => {
    repository.dossier.mockReturnValue(of(dossierOf([])));
    const fixture = await setup();
    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_QUALIFICATION.DOSSIER.EMPTY');
  });

  it('shows the error state when the dossier cannot be loaded', async () => {
    repository.dossier.mockReturnValue(throwError(() => httpError(500)));
    const fixture = await setup();
    expect(fixture.nativeElement.querySelectorAll('tr[data-requirement]')).toHaveLength(0);
    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_AREA.ERROR.GENERIC');
  });

  describe('upload validation', () => {
    it('asks for a file before anything is sent', async () => {
      const fixture = await setup();
      openUpload(fixture, 'SOA');
      await submit(fixture);
      expect(repository.upload).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain('SUPPLIER_AREA.VALIDATION.REQUIRED');
    });

    it('refuses a file type the server does not accept', async () => {
      const fixture = await setup();
      openUpload(fixture, 'SOA');
      choose(fixture, new File(['x'], 'macro.exe'));
      await submit(fixture);
      expect(repository.upload).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain('SUPPLIER_AREA.VALIDATION.FILE_TYPE');
    });

    it('refuses a file above 10 MB', async () => {
      const fixture = await setup();
      openUpload(fixture, 'SOA');
      const big = new File(['x'], 'scan.pdf');
      Object.defineProperty(big, 'size', { value: 10 * 1024 * 1024 + 1 });
      choose(fixture, big);
      await submit(fixture);
      expect(repository.upload).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain('SUPPLIER_AREA.VALIDATION.FILE_SIZE');
    });

    it('refuses an expiry before the issue date', async () => {
      const fixture = await setup();
      openUpload(fixture, 'SOA');
      choose(fixture, new File(['x'], 'soa.pdf'));
      const issued: HTMLInputElement = fixture.nativeElement.querySelector('#dossier-upload-issued');
      const expires: HTMLInputElement = fixture.nativeElement.querySelector('#dossier-upload-expires');
      issued.value = '2030-05-01';
      issued.dispatchEvent(new Event('input'));
      expires.value = '2030-04-01';
      expires.dispatchEvent(new Event('input'));
      await submit(fixture);
      expect(repository.upload).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain('SUPPLIER_AREA.VALIDATION.EXPIRY_BEFORE_ISSUE');
    });

    it('sends a valid file with its reference and dates, then closes the panel and reloads', async () => {
      const fixture = await setup();
      openUpload(fixture, 'SOA');
      const file = new File(['x'], 'soa.pdf');
      choose(fixture, file);
      const reference: HTMLInputElement = fixture.nativeElement.querySelector('#dossier-upload-reference');
      reference.value = 'SOA-2030/1';
      reference.dispatchEvent(new Event('input'));
      await submit(fixture);
      expect(repository.upload).toHaveBeenCalledWith(
        expect.objectContaining({ requirementId: 'r-SOA', file, reference: 'SOA-2030/1', issuedAt: null, expiresAt: null }),
      );
      expect(repository.dossier).toHaveBeenCalledTimes(2);
      expect(fixture.nativeElement.querySelector('#dossier-upload-file')).toBeNull();
    });

    it('keeps the panel open and shows the server refusal', async () => {
      repository.upload.mockReturnValue(throwError(() => httpError(422, { detail: 'Not a PDF' })));
      const fixture = await setup();
      openUpload(fixture, 'SOA');
      choose(fixture, new File(['x'], 'soa.pdf'));
      await submit(fixture);
      expect(fixture.nativeElement.querySelector('#dossier-upload-file')).not.toBeNull();
      expect(fixture.nativeElement.textContent).toContain('Not a PDF');
    });
  });

  it('shows the history of a document', async () => {
    const fixture = await setup();
    const row = fixture.nativeElement.querySelector('tr[data-requirement="DURC"]') as HTMLElement;
    (row.querySelectorAll('button')[1] as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(repository.history).toHaveBeenCalledWith('r-DURC');
    expect(fixture.nativeElement.querySelectorAll('ul.history li')).toHaveLength(1);
  });
});
