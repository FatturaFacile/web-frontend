import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DmsApiService, DmsDocumentResource, DmsDocumentVersionResource, DmsOcrJobResource } from '@core';
import { icons } from '../../../icons-provider';
import { DocumentPreviewDrawerComponent } from './document-preview-drawer.component';

const document: DmsDocumentResource = {
  id: 'd-1',
  title: 'Receipt',
  status: 'published',
  legal_hold: false,
  signature: { status: 'signed', envelope_id: 'e-1', level: 'FEQ', jurisdiction: 'ZertES' },
};

function version(overrides: Partial<DmsDocumentVersionResource>): DmsDocumentVersionResource {
  return {
    id: 'v-2',
    document_id: 'd-1',
    version_number: 2,
    original_name: 'receipt.png',
    mime_type: 'image/png',
    size: 2048,
    sha256: 'b'.repeat(64),
    source: 'mobile_camera',
    in_vault: true,
    ...overrides,
  };
}

function job(overrides: Partial<DmsOcrJobResource>): DmsOcrJobResource {
  return {
    id: 'j-1',
    document_id: 'd-1',
    document_version_id: 'v-2',
    status: 'completed',
    engine: 'tesseract',
    page_count: 1,
    confidence: '91.5',
    failure_reason: null,
    attempts: 1,
    started_at: null,
    finished_at: null,
    text_content: 'TOTAL 12.50 EUR',
    ...overrides,
  };
}

describe('DocumentPreviewDrawerComponent', () => {
  let fixture: ComponentFixture<DocumentPreviewDrawerComponent>;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let versions: DmsDocumentVersionResource[];

  async function render(versionId: string | null = null): Promise<void> {
    fixture = TestBed.createComponent(DocumentPreviewDrawerComponent);
    fixture.componentRef.setInput('document', document);
    fixture.componentRef.setInput('versionId', versionId);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }

  beforeEach(() => {
    versions = [version({}), version({ id: 'v-1', version_number: 1, mime_type: 'application/pdf', original_name: 'receipt.pdf' })];
    api = {
      getDocumentVersions: vi.fn(() => of({ success: true, message: '', data: versions })),
      previewVersion: vi.fn(() => of(new Blob(['img'], { type: 'image/png' }))),
      getOcrJobs: vi.fn(() => of({ success: true, message: '', data: [job({}), job({ id: 'j-0', document_version_id: 'v-1', text_content: 'older text' })] })),
      getDocumentAuditTrail: vi.fn(() => of({ success: true, message: '', data: [{ id: 'a-1', document_id: 'd-1', event_type: 'DOCUMENT_DOWNLOADED', actor_name: 'Ada', created_at: '2028-01-20T10:00:00Z' }] })),
    };
    (globalThis.URL as unknown as { createObjectURL: unknown }).createObjectURL = vi.fn(() => 'blob:preview');
    (globalThis.URL as unknown as { revokeObjectURL: unknown }).revokeObjectURL = vi.fn();
    TestBed.configureTestingModule({ providers: [provideNzIcons(icons), { provide: DmsApiService, useValue: api }] });
  });

  afterEach(() => vi.restoreAllMocks());

  it('previews the current version and asks the API for the file of that version', async () => {
    await render();

    expect(api['getDocumentVersions']).toHaveBeenCalledWith('d-1');
    expect(api['previewVersion']).toHaveBeenCalledWith('d-1', 'v-2');
    expect(globalThis.document.body.querySelector('[data-test="preview-image"]')).not.toBeNull();
  });

  it('previews the version it is asked for', async () => {
    await render('v-1');

    expect(api['previewVersion']).toHaveBeenCalledWith('d-1', 'v-1');
    expect(globalThis.document.body.querySelector('[data-test="preview-frame"]')).not.toBeNull();
  });

  it('shows the text the OCR read from that version and no other', async () => {
    await render();
    (globalThis.document.body.querySelectorAll('.ant-tabs-tab')[1] as HTMLElement)?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const text = globalThis.document.body.querySelector('[data-test="ocr-text"]')?.textContent;

    expect(api['getOcrJobs']).toHaveBeenCalledWith('d-1', true);
    expect(text).toBe('TOTAL 12.50 EUR');
  });

  it('does not try to render a format the browser cannot show', async () => {
    versions = [version({ mime_type: 'application/zip', original_name: 'bundle.zip' })];

    await render();

    expect(api['previewVersion']).not.toHaveBeenCalled();
  });

  it('shows the details of the version, its signature and the audit trail', async () => {
    await render();
    (globalThis.document.body.querySelectorAll('.ant-tabs-tab')[2] as HTMLElement)?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    // The audit trail has its own tab, rendered once it is opened.
    (globalThis.document.body.querySelectorAll('.ant-tabs-tab')[3] as HTMLElement)?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    const text = globalThis.document.body.textContent ?? '';

    expect(text).toContain('receipt.png');
    expect(text).toContain('b'.repeat(64));
    expect(text).toContain('dmsDossier.source.mobile_camera');
    expect(text).toContain('dmsDossier.field.vaultYes');
    expect(text).toContain('ZertES');
    expect(text).toContain('DOCUMENT_DOWNLOADED');
  });

  it('releases the preview when it closes', async () => {
    await render();

    fixture.componentRef.setInput('document', null);
    fixture.detectChanges();

    expect(globalThis.URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
  });

  it('stays closed and loads nothing without a document', () => {
    fixture = TestBed.createComponent(DocumentPreviewDrawerComponent);
    fixture.detectChanges();

    expect(api['getDocumentVersions']).not.toHaveBeenCalled();
  });
});
