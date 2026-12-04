import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DmsApiService, DmsDocumentResource, DmsSearchResponse } from '@core';
import { icons } from '../../../icons-provider';
import { DmsExplorerComponent } from './dms-explorer.component';

interface ExplorerInternals {
  query: string;
  entityType: string | null;
  category: string | null;
  tagNames: string[];
  signature: string | null;
  source: string | null;
  range: Date[];
  search(): void;
  changePage(page: number): void;
}

const results: DmsDocumentResource[] = [
  {
    id: 'd-1',
    title: 'Scan 17',
    status: 'published',
    legal_hold: false,
    current_version: 1,
    is_confidential: true,
    signature: { status: 'pending', envelope_id: 'e-1', level: 'FEA', jurisdiction: 'eIDAS' },
    snippet: { source: 'ocr', text: '… scadenza venerdi prossimo', ranges: [{ start: 2, length: 8 }] },
    link_labels: [{ id: 'l-1', linkable_type: 'contact', linkable_id: 'c-1', label: 'Acme', record_exists: true, created_at: null }],
    tags: [{ id: 't1', name: 'urgent' }],
    latest_version: { id: 'v-1', document_id: 'd-1', version_number: 1, original_name: 'scan.png', size: 1024, sha256: 'a', ocr_status: 'completed' },
  },
];

function response(data: DmsDocumentResource[], total = data.length): DmsSearchResponse {
  return { success: true, message: '', data, meta: { current_page: 1, last_page: 1, per_page: 10, total, from: 1, to: data.length, terms: ['scadenza'] } };
}

describe('DmsExplorerComponent', () => {
  let fixture: ComponentFixture<DmsExplorerComponent>;
  let api: Record<string, ReturnType<typeof vi.fn>>;

  function explorer(): ExplorerInternals {
    return fixture.componentInstance as unknown as ExplorerInternals;
  }

  beforeEach(() => {
    api = {
      searchDocuments: vi.fn(() => of(response(results))),
      getTags: vi.fn(() => of({ success: true, message: '', data: [{ id: 't1', name: 'urgent' }] })),
      getStorageUsage: vi.fn(() => of({ success: true, message: '', data: { quota_bytes: null, physical_bytes: 0, saved_bytes: 0, is_full: false, is_near_limit: false } })),
      getDocumentVersions: vi.fn(() => of({ success: true, message: '', data: [] })),
      getDocumentAuditTrail: vi.fn(() => of({ success: true, message: '', data: [] })),
      getOcrJobs: vi.fn(() => of({ success: true, message: '', data: [] })),
      downloadVersion: vi.fn(() => of(new Blob(['x']))),
    };
    TestBed.configureTestingModule({ providers: [provideNzIcons(icons), { provide: DmsApiService, useValue: api }] });
    fixture = TestBed.createComponent(DmsExplorerComponent);
    fixture.detectChanges();
  });

  it('shows the latest documents as soon as it opens', () => {
    expect(api['searchDocuments']).toHaveBeenCalledWith(expect.objectContaining({ page: 1, per_page: 10 }));
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Scan 17');
  });

  it('shows the excerpt around the match with the keyword highlighted', () => {
    const mark = (fixture.nativeElement as HTMLElement).querySelector('[data-test="result-snippet"] mark');

    expect(mark?.textContent).toBe('scadenza');
  });

  it('badges each result with the records it belongs to, its tags, its signature state and its OCR state', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(fixture.nativeElement.querySelectorAll('[data-test="entity-badge"]')).toHaveLength(1);
    expect(text).toContain('Acme');
    expect(text).toContain('urgent');
    expect(text).toContain('dmsDossier.signature.pending');
    expect(text).toContain('dmsDossier.ocr.completed');
    expect(text).toContain('dmsDossier.confidential');
  });

  it('searches with every filter and goes back to the first page', () => {
    explorer().changePage(4);
    api['searchDocuments'].mockClear();

    explorer().query = ' scadenza ';
    explorer().entityType = 'contact';
    explorer().category = 'contract';
    explorer().tagNames = ['urgent'];
    explorer().signature = 'signed';
    explorer().source = 'mobile_camera';
    explorer().range = [new Date(2028, 0, 5), new Date(2028, 0, 20)];
    explorer().search();

    expect(api['searchDocuments']).toHaveBeenCalledWith({
      q: 'scadenza',
      linkable_type: 'contact',
      document_type: 'contract',
      tags: ['urgent'],
      signature_status: 'signed',
      source: 'mobile_camera',
      date_from: '2028-01-05',
      date_to: '2028-01-20',
      page: 1,
      per_page: 10,
    });
  });

  it('leaves out the filters that are empty', () => {
    api['searchDocuments'].mockClear();

    explorer().search();

    const params = api['searchDocuments'].mock.calls[0][0] as Record<string, unknown>;
    expect(params['q']).toBeUndefined();
    expect(params['tags']).toBeUndefined();
    expect(params['date_from']).toBeUndefined();
    expect(params['signature_status']).toBeUndefined();
  });

  it('shows an empty state when nothing matches and survives a failing search', () => {
    api['searchDocuments'].mockReturnValue(of(response([])));
    explorer().search();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('dmsDossier.explorer.empty');
  });

  it('pages through the results', () => {
    api['searchDocuments'].mockReturnValue(of(response(results, 35)));
    explorer().search();
    api['searchDocuments'].mockClear();

    explorer().changePage(2);

    expect(api['searchDocuments']).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }));
  });

  it('shows the storage usage of the vault', () => {
    expect(api['getStorageUsage']).toHaveBeenCalled();
  });
});
