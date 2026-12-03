import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { EmployeeDocumentResource } from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentVersionsDrawerComponent } from './document-versions-drawer.component';
import { answerRequests, envelope, provideKeyTranslations } from './employee-360.testing';

const API = environment.apiBaseUrl;

const v1 = { id: 'd1', title: 'Contract', original_name: 'contract-v1.pdf', version: 1, is_current: false, issue_date: '2025-01-01', expiry_date: null, created_at: '2025-01-01T10:00:00+00:00', document_type: 'contract' } as unknown as EmployeeDocumentResource;
const v2 = { id: 'd2', title: 'Contract', original_name: 'contract-v2.pdf', version: 2, is_current: true, issue_date: '2026-01-01', expiry_date: '2027-01-01', created_at: '2026-01-01T10:00:00+00:00', document_type: 'contract' } as unknown as EmployeeDocumentResource;

describe('DocumentVersionsDrawerComponent', () => {
  let http: HttpTestingController;
  let message: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  beforeEach(() => {
    message = { success: vi.fn(), error: vi.fn() };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), ...provideKeyTranslations(), { provide: NzMessageService, useValue: message }],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    document.body.querySelectorAll('.cdk-overlay-container').forEach((node) => (node.innerHTML = ''));
  });

  let previous: ComponentFixture<DocumentVersionsDrawerComponent> | null = null;

  async function render(selected: EmployeeDocumentResource | null, canWrite = true, versions: unknown = envelope([v1, v2])): Promise<ComponentFixture<DocumentVersionsDrawerComponent>> {
    // A drawer lives in the overlay: the one of the previous render must go before the next one is looked at.
    previous?.destroy();
    document.body.querySelectorAll('.cdk-overlay-container').forEach((node) => (node.innerHTML = ''));

    const fixture = TestBed.createComponent(DocumentVersionsDrawerComponent);

    previous = fixture;
    fixture.componentRef.setInput('document', selected);
    fixture.componentRef.setInput('canWrite', canWrite);
    fixture.detectChanges();
    await settle();
    answerRequests(http, { '/versions': versions });
    await settle();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    return fixture;
  }

  const body = (id: string): HTMLElement | null => document.body.querySelector(`[data-testid="${id}"]`);

  it('stays closed and loads nothing without a document', async () => {
    await render(null);

    expect(document.body.querySelector('.ant-drawer-open')).toBeNull();
    expect(document.body.querySelectorAll('[data-testid="version-row"]')).toHaveLength(0);
  });

  it('opens when it is given a document', async () => {
    await render(v2);

    expect(document.body.querySelector('.ant-drawer-open')).not.toBeNull();
  });

  it('lists every version, oldest first, and marks the current one', async () => {
    await render(v2);
    const rows = [...document.body.querySelectorAll('[data-testid="version-row"]')];

    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('HCM_MD.VERSION_N|n=1');
    expect(rows[0].textContent).not.toContain('HCM360.VERSION_CURRENT');
    expect(rows[1].textContent).toContain('HCM_MD.VERSION_N|n=2');
    expect(rows[1].textContent).toContain('HCM360.VERSION_CURRENT');
    expect(document.body.textContent).toContain('HCM360.VERSIONS_IMMUTABLE');
  });

  it('downloads the chosen version, not the current one', async () => {
    Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:v1'), configurable: true, writable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true, writable: true });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    await render(v2);
    (document.body.querySelector('[data-testid="version-row"] [data-testid="download-version"]') as HTMLButtonElement).click();

    const request = http.expectOne((r) => r.url === `${API}/hr/employee-documents/d1/download`);

    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['%PDF']));
    expect(URL.createObjectURL).toHaveBeenCalled();
  });

  it('shows the error when the history cannot be read', async () => {
    await render(v2, true, { status: 500 });

    expect(body('versions-error')?.textContent).toContain('HCM360.LOAD_ERROR');
  });

  it('shows the upload form of a new version to a writer on the latest version only', async () => {
    await render(v2, true);
    expect(body('version-form')).not.toBeNull();

    await render(v1, true);
    expect(body('version-form')).toBeNull();

    await render(v2, false);
    expect(body('version-form')).toBeNull();
  });

  it('keeps the upload disabled until a file is chosen', async () => {
    const fixture = await render(v2);
    const button = body('upload-version') as HTMLButtonElement;

    expect(button.disabled).toBe(true);

    (fixture.componentInstance as unknown as { file: { set(file: File): void } }).file.set(new File(['x'], 'v3.pdf'));
    fixture.detectChanges();

    expect(button.disabled).toBe(false);
  });

  it('uploads the new version against the latest one, reports it and emits the new document', async () => {
    const fixture = await render(v2);
    const uploaded = vi.fn();
    const internals = fixture.componentInstance as unknown as {
      file: { set(file: File): void };
      form: { patchValue(value: Record<string, unknown>): void };
      upload(): void;
    };

    fixture.componentInstance.uploaded.subscribe(uploaded);
    internals.file.set(new File(['%PDF'], 'contract-v3.pdf', { type: 'application/pdf' }));
    internals.form.patchValue({ title: 'Contract v3', expiry_date: '2028-01-01' });
    internals.upload();

    const request = http.expectOne({ method: 'POST', url: `${API}/hr/employee-documents/d2/versions` });
    const form = request.request.body as FormData;

    expect(form.get('title')).toBe('Contract v3');
    expect(form.get('expiry_date')).toBe('2028-01-01');
    request.flush(envelope({ ...v2, id: 'd3', version: 3 }));

    expect(message.success).toHaveBeenCalledWith('HCM360.VERSION_UPLOADED');
    expect(uploaded).toHaveBeenCalledTimes(1);
  });

  it('does not upload without a file', async () => {
    const fixture = await render(v2);

    (fixture.componentInstance as unknown as { upload(): void }).upload();

    http.expectNone({ method: 'POST', url: `${API}/hr/employee-documents/d2/versions` });
    expect((fixture.componentInstance as unknown as { fileMissing(): boolean }).fileMissing()).toBe(true);
  });

  it('reports a refusal of the server (a type that is not versioned) with its message', async () => {
    const fixture = await render(v2);
    const internals = fixture.componentInstance as unknown as { file: { set(file: File): void }; upload(): void };

    internals.file.set(new File(['x'], 'v3.pdf'));
    internals.upload();
    http.expectOne({ method: 'POST', url: `${API}/hr/employee-documents/d2/versions` }).flush({ message: 'Not the latest version.', errors: { file: ['Not the latest version.'] } }, { status: 422, statusText: 'Unprocessable' });

    expect(message.error).toHaveBeenCalledWith('Not the latest version.');
  });
});
