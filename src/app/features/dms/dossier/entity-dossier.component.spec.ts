import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DmsApiService,
  DmsDocumentResource,
  DmsDossierSummary,
  DmsSearchResponse,
  PermissionsService,
  SignatureRequestService,
} from '@core';
import { icons } from '../../../icons-provider';
import { EntityDossierComponent } from './entity-dossier.component';

interface DossierInternals {
  query: string;
  category: string | null;
  signature: string | null;
  applyFilters(): void;
  changePage(page: number): void;
}

const summary: DmsDossierSummary = {
  record: { type: 'contact', id: 'c-1' },
  document_count: 2,
  total_bytes: 4096,
  confidential_count: 1,
  signed_count: 1,
  pending_signature_count: 0,
  by_type: { contract: 1, invoice: 1 },
  last_activity_at: null,
};

const documents: DmsDocumentResource[] = [
  {
    id: 'd-1',
    title: 'Master agreement',
    document_type: 'contract',
    status: 'published',
    legal_hold: false,
    current_version: 2,
    is_confidential: true,
    source: 'web',
    signature: { status: 'signed', envelope_id: 'e-1', level: 'FEQ', jurisdiction: 'ZertES' },
    snippet: { source: 'ocr', text: 'payment within thirty days', ranges: [{ start: 0, length: 7 }] },
    latest_version: {
      id: 'v-2',
      document_id: 'd-1',
      version_number: 2,
      original_name: 'agreement.pdf',
      size: 2048,
      sha256: 'abc',
      ocr_status: 'completed',
    },
    updated_at: '2028-01-20T10:00:00Z',
  },
  {
    id: 'd-2',
    title: 'Scan of a receipt',
    document_type: 'receipt',
    status: 'published',
    legal_hold: false,
    current_version: 1,
    source: 'mobile_camera',
    signature: { status: 'none', envelope_id: null, level: null, jurisdiction: null },
    latest_version: { id: 'v-3', document_id: 'd-2', version_number: 1, original_name: 'r.jpg', size: 2048, sha256: 'def' },
    updated_at: '2028-01-21T10:00:00Z',
  },
];

function page(data: DmsDocumentResource[], total = data.length): DmsSearchResponse {
  return { success: true, message: '', data, meta: { current_page: 1, last_page: 1, per_page: 10, total, from: 1, to: data.length, terms: [] } };
}

describe('EntityDossierComponent', () => {
  let fixture: ComponentFixture<EntityDossierComponent>;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let canWrite: boolean;
  let created = signal(0);

  function render(entityId: string | null = 'c-1'): void {
    fixture = TestBed.createComponent(EntityDossierComponent);
    fixture.componentRef.setInput('entityType', 'contact');
    fixture.componentRef.setInput('entityId', entityId);
    fixture.detectChanges();
  }

  function internals(): DossierInternals {
    return fixture.componentInstance as unknown as DossierInternals;
  }

  beforeEach(() => {
    canWrite = true;
    created = signal(0);
    api = {
      getDossierDocuments: vi.fn(() => of(page(documents))),
      getDossierSummary: vi.fn(() => of({ success: true, message: '', data: summary })),
      getTags: vi.fn(() => of({ success: true, message: '', data: [{ id: 't1', name: 'urgent' }] })),
      getStorageUsage: vi.fn(() =>
        of({ success: true, message: '', data: { quota_bytes: 1000, physical_bytes: 100, saved_bytes: 0, is_full: false, is_near_limit: false } }),
      ),
      getDocumentVersions: vi.fn(() => of({ success: true, message: '', data: [] })),
      getDocumentAuditTrail: vi.fn(() => of({ success: true, message: '', data: [] })),
      getOcrJobs: vi.fn(() => of({ success: true, message: '', data: [] })),
      downloadVersion: vi.fn(() => of(new Blob(['x']))),
    };

    TestBed.configureTestingModule({
      providers: [
        provideNzIcons(icons),
        { provide: DmsApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => canWrite } },
        { provide: SignatureRequestService, useValue: { open: vi.fn(), created } },
      ],
    });
  });

  it('lists the documents linked to the record with their summary', () => {
    render();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(api['getDossierDocuments']).toHaveBeenCalledWith('contact', 'c-1', expect.objectContaining({ page: 1, per_page: 10 }));
    expect(api['getDossierSummary']).toHaveBeenCalledWith('contact', 'c-1');
    expect(text).toContain('Master agreement');
    expect(text).toContain('Scan of a receipt');
    expect(fixture.nativeElement.querySelector('[data-test="dossier-summary"]')).not.toBeNull();
  });

  it('shows the signature badge with its level, the confidential mark and the excerpt of a match', () => {
    render();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('[data-test="signature-badge"]')).toHaveLength(1);
    expect(root.querySelector('[data-test="signature-badge"]')?.textContent).toContain('FEQ');
    expect(root.querySelectorAll('[data-test="confidential-badge"]')).toHaveLength(1);
    expect(root.querySelector('[data-test="snippet"] mark')?.textContent).toBe('payment');
  });

  it('searches with the keyword and the filters from the first page', () => {
    render();
    api['getDossierDocuments'].mockClear();

    internals().query = '  scadenza ';
    internals().category = 'contract';
    internals().signature = 'signed';
    internals().applyFilters();

    expect(api['getDossierDocuments']).toHaveBeenCalledWith(
      'contact',
      'c-1',
      expect.objectContaining({ q: 'scadenza', document_type: 'contract', signature_status: 'signed', page: 1 }),
    );
  });

  it('asks for another page without losing the filters', () => {
    render();
    internals().query = 'invoice';
    api['getDossierDocuments'].mockClear();

    internals().changePage(3);

    expect(api['getDossierDocuments']).toHaveBeenCalledWith('contact', 'c-1', expect.objectContaining({ q: 'invoice', page: 3 }));
  });

  it('offers the upload zone to those who can write and hides it from the others', () => {
    render();
    expect(fixture.nativeElement.querySelector('app-dossier-upload-zone')).not.toBeNull();

    TestBed.resetTestingModule();
    canWrite = false;
    TestBed.configureTestingModule({
      providers: [
        provideNzIcons(icons),
        { provide: DmsApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => canWrite } },
        { provide: SignatureRequestService, useValue: { open: vi.fn(), created } },
      ],
    });
    render();

    expect(fixture.nativeElement.querySelector('app-dossier-upload-zone')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-test="dossier-filters"]')).not.toBeNull();
  });

  it('waits for the record to be saved before loading anything', () => {
    render(null);

    expect(api['getDossierDocuments']).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[data-test="dossier-filters"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-dossier-upload-zone')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('dmsDossier.saveFirst');
  });

  it('reloads when the record changes', () => {
    render();
    api['getDossierDocuments'].mockClear();

    fixture.componentRef.setInput('entityId', 'c-2');
    fixture.detectChanges();

    expect(api['getDossierDocuments']).toHaveBeenCalledWith('contact', 'c-2', expect.any(Object));
  });

  it('opens the version history of a document', () => {
    render();

    (fixture.nativeElement.querySelector('[data-document="d-1"] [data-test="open-versions"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(api['getDocumentVersions']).toHaveBeenCalledWith('d-1');
  });

  it('puts the electronic signature wizard on every document', () => {
    render();

    expect(fixture.nativeElement.querySelectorAll('app-send-for-signature-button')).toHaveLength(2);
  });

  it('reads the list again after a signature request is sent from the wizard', () => {
    render();
    api['getDossierDocuments'].mockClear();

    created.set(1);
    fixture.detectChanges();

    expect(api['getDossierDocuments']).toHaveBeenCalledTimes(1);
  });

  it('shows an empty state when the dossier has no document', () => {
    api['getDossierDocuments'].mockReturnValue(of(page([])));
    render();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('dmsDossier.empty');
  });
});
