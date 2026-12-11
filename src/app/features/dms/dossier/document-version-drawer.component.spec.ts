import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzModalService } from 'ng-zorro-antd/modal';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DmsApiService, DmsDocumentResource, DmsDocumentVersionResource } from '@core';
import { icons } from '../../../icons-provider';
import { DocumentVersionDrawerComponent } from './document-version-drawer.component';

interface DrawerInternals {
  pending: { set(file: File | null): void };
  comment: string;
  uploadRevision(): void;
  confirmRestore(version: DmsDocumentVersionResource): void;
  compare(version: DmsDocumentVersionResource): void;
  comparison(): unknown;
}

const document: DmsDocumentResource = { id: 'd-1', title: 'Policy', status: 'published', legal_hold: false, current_version: 3 };

const versions: DmsDocumentVersionResource[] = [
  { id: 'v-3', document_id: 'd-1', version_number: 3, original_name: 'policy.pdf', size: 3000, sha256: 'c', is_locked: true, source: 'signature', ocr_status: 'completed', comment: 'Signed copy' },
  { id: 'v-2', document_id: 'd-1', version_number: 2, original_name: 'policy.pdf', size: 2000, sha256: 'b', source: 'mobile_camera', ocr_status: 'failed' },
  { id: 'v-1', document_id: 'd-1', version_number: 1, original_name: 'policy.pdf', size: 1000, sha256: 'a', restored_from_version: null },
];

describe('DocumentVersionDrawerComponent', () => {
  let fixture: ComponentFixture<DocumentVersionDrawerComponent>;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let confirm: ReturnType<typeof vi.fn>;
  let changed: ReturnType<typeof vi.fn<() => void>>;

  function internals(): DrawerInternals {
    return fixture.componentInstance as unknown as DrawerInternals;
  }

  async function render(): Promise<void> {
    fixture = TestBed.createComponent(DocumentVersionDrawerComponent);
    changed = vi.fn<() => void>();
    fixture.componentInstance.changed.subscribe(() => changed());
    fixture.componentRef.setInput('document', document);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  /** The drawer content lives in the overlay container, not in the fixture. */
  function overlay(): HTMLElement {
    return globalThis.document.body;
  }

  beforeEach(() => {
    confirm = vi.fn();
    api = {
      getDocumentVersions: vi.fn(() => of({ success: true, message: '', data: versions })),
      createDocumentVersion: vi.fn(() => of({ success: true, message: '', data: versions[0] })),
      restoreVersion: vi.fn(() => of({ success: true, message: '', data: versions[0] })),
      compareVersions: vi.fn(() => of({ success: true, message: '', data: { from: {}, to: {}, changes: { size: { from: 1000, to: 3000 } }, identical_content: false, size_delta: 2000 } })),
      downloadVersion: vi.fn(() => of(new Blob(['x']))),
    };

    TestBed.configureTestingModule({
      providers: [provideNzIcons(icons), { provide: DmsApiService, useValue: api }, { provide: NzModalService, useValue: { confirm } }],
    });
    TestBed.overrideComponent(DocumentVersionDrawerComponent, {
      add: { providers: [{ provide: NzModalService, useValue: { confirm } }] },
    });
  });

  it('loads the history of the document, newest first', async () => {
    await render();

    expect(api['getDocumentVersions']).toHaveBeenCalledWith('d-1');
    const labels = Array.from(overlay().querySelectorAll('[data-version]')).map((node) => node.getAttribute('data-version'));
    expect(labels).toEqual(['3', '2', '1']);
  });

  it('badges the signed version as locked and shows the OCR state of each', async () => {
    await render();
    const text = overlay().textContent ?? '';

    expect(overlay().querySelectorAll('[data-test="locked-badge"]')).toHaveLength(1);
    expect(text).toContain('dmsDossier.ocr.completed');
    expect(text).toContain('dmsDossier.ocr.failed');
    expect(text).toContain('Signed copy');
  });

  it('offers rollback only on the versions that are not current', async () => {
    await render();

    expect(overlay().querySelectorAll('[data-test="restore"]')).toHaveLength(2);
  });

  it('asks for confirmation before restoring and restores on confirm', async () => {
    await render();

    internals().confirmRestore(versions[2]);
    const options = confirm.mock.calls[0][0] as { nzOnOk: () => void; nzTitle: string };

    expect(confirm).toHaveBeenCalledTimes(1);
    expect(api['restoreVersion']).not.toHaveBeenCalled();

    options.nzOnOk();

    expect(api['restoreVersion']).toHaveBeenCalledWith('d-1', 'v-1');
    expect(changed).toHaveBeenCalledTimes(1);
    expect(api['getDocumentVersions']).toHaveBeenCalledTimes(2);
  });

  it('keeps the history and does not report a change when the restore fails', async () => {
    api['restoreVersion'].mockReturnValue(throwError(() => ({ status: 409, error: { message: 'legal hold' } })));
    await render();

    internals().confirmRestore(versions[1]);
    (confirm.mock.calls[0][0] as { nzOnOk: () => void }).nzOnOk();

    expect(changed).not.toHaveBeenCalled();
  });

  it('uploads a new revision with the change note and refreshes the history', async () => {
    await render();
    internals().pending.set(new File(['new'], 'policy-v4.pdf', { type: 'application/pdf' }));
    internals().comment = 'Fixed clause 4';

    internals().uploadRevision();

    expect(api['createDocumentVersion']).toHaveBeenCalledWith('d-1', { file: expect.any(File), comment: 'Fixed clause 4' });
    expect(changed).toHaveBeenCalledTimes(1);
    expect(api['getDocumentVersions']).toHaveBeenCalledTimes(2);
  });

  it('does nothing without a chosen file', async () => {
    await render();

    internals().uploadRevision();

    expect(api['createDocumentVersion']).not.toHaveBeenCalled();
  });

  it('compares an old version with the current one', async () => {
    await render();

    internals().compare(versions[2]);

    expect(api['compareVersions']).toHaveBeenCalledWith('d-1', 1, 3);
    expect(internals().comparison()).not.toBeNull();
  });

  it('stays closed and loads nothing without a document', async () => {
    fixture = TestBed.createComponent(DocumentVersionDrawerComponent);
    fixture.detectChanges();

    expect(api['getDocumentVersions']).not.toHaveBeenCalled();
  });
});
