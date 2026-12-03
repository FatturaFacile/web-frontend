import { HttpEventType, HttpResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DmsApiService, DmsDossierUploadResult } from '@core';
import { icons } from '../../../icons-provider';
import { DossierUploadZoneComponent } from './dossier-upload-zone.component';

interface ZoneInternals {
  beforeUpload: (file: unknown) => boolean;
  items(): { file: File; status: string; progress: number; message: string | null; existingDocumentId: string | null }[];
  category: string | null;
  tagIds: string[];
  confidential: boolean;
  uploadAnyway(item: unknown): void;
  clearFinished(): void;
}

function respond(result: DmsDossierUploadResult): Observable<unknown> {
  return of(
    { type: HttpEventType.UploadProgress, loaded: 50, total: 100 },
    new HttpResponse({ body: { success: true, message: '', data: [result] } }),
  );
}

describe('DossierUploadZoneComponent', () => {
  let fixture: ComponentFixture<DossierUploadZoneComponent>;
  let api: { uploadToDossier: ReturnType<typeof vi.fn> };
  let message: { error: ReturnType<typeof vi.fn> };
  let uploaded: ReturnType<typeof vi.fn<() => void>>;

  function zone(): ZoneInternals {
    return fixture.componentInstance as unknown as ZoneInternals;
  }

  function drop(name: string, size = 10): File {
    const file = new File([new Uint8Array(size)], name);
    zone().beforeUpload(file);
    return file;
  }

  beforeEach(() => {
    message = { error: vi.fn() };
    api = { uploadToDossier: vi.fn(() => respond({ file_name: 'a.pdf', status: 'created', document_id: 'd-1', existing_document_id: null, message: null })) };
    TestBed.configureTestingModule({
      providers: [provideNzIcons(icons), { provide: DmsApiService, useValue: api }, { provide: NzMessageService, useValue: message }],
    });
    fixture = TestBed.createComponent(DossierUploadZoneComponent);
    fixture.componentRef.setInput('entityType', 'contact');
    fixture.componentRef.setInput('entityId', 'c-1');
    fixture.componentRef.setInput('tags', [{ id: 't1', name: 'urgent' }]);
    uploaded = vi.fn<() => void>();
    fixture.componentInstance.uploaded.subscribe(() => uploaded());
    fixture.detectChanges();
  });

  it('uploads a dropped file with the chosen category, tags and confidentiality and tells when it is stored', () => {
    zone().category = 'contract';
    zone().tagIds = ['t1'];
    zone().confidential = true;

    const file = drop('agreement.pdf');

    expect(api.uploadToDossier).toHaveBeenCalledWith('contact', 'c-1', file, {
      document_type: 'contract',
      tag_ids: ['t1'],
      is_confidential: true,
    });
    expect(zone().items()[0].status).toBe('created');
    expect(zone().items()[0].progress).toBe(100);
    expect(uploaded).toHaveBeenCalledTimes(1);
  });

  it('keeps the browser from uploading by itself', () => {
    expect(zone().beforeUpload(new File(['x'], 'a.pdf'))).toBe(false);
  });

  it('uploads several files one request each', () => {
    drop('a.pdf');
    drop('b.png');
    drop('c.xlsx');

    expect(api.uploadToDossier).toHaveBeenCalledTimes(3);
    expect(zone().items().map((item) => item.file.name)).toEqual(['a.pdf', 'b.png', 'c.xlsx']);
  });

  it('refuses a format or a size the API would refuse, without calling it', () => {
    drop('virus.exe');
    drop('huge.pdf', 26 * 1024 * 1024);

    expect(api.uploadToDossier).not.toHaveBeenCalled();
    expect(message.error).toHaveBeenCalledTimes(2);
    expect(zone().items()).toHaveLength(0);
  });

  it('reports a duplicate with the document that already holds the file and offers to upload it anyway', () => {
    api.uploadToDossier.mockReturnValueOnce(respond({ file_name: 'a.pdf', status: 'duplicate', document_id: null, existing_document_id: 'd-9', message: 'Already stored' }));

    drop('a.pdf');
    const item = zone().items()[0];

    expect(item.status).toBe('duplicate');
    expect(item.existingDocumentId).toBe('d-9');
    expect(item.message).toBe('Already stored');
    expect(uploaded).not.toHaveBeenCalled();

    fixture.detectChanges();
    (fixture.nativeElement.querySelector('[data-test="upload-anyway"]') as HTMLButtonElement).click();

    expect(api.uploadToDossier).toHaveBeenLastCalledWith('contact', 'c-1', item.file, expect.objectContaining({ allow_duplicate: true }));
    expect(zone().items()[0].status).toBe('created');
    expect(uploaded).toHaveBeenCalledTimes(1);
  });

  it('reports a full vault', () => {
    api.uploadToDossier.mockReturnValueOnce(throwError(() => ({ status: 413, error: { message: 'Vault full' } })));

    drop('a.pdf');

    expect(zone().items()[0].status).toBe('quota_exceeded');
    expect(zone().items()[0].message).toBe('Vault full');
  });

  it('reports any other failure without losing the file', () => {
    api.uploadToDossier.mockReturnValueOnce(throwError(() => ({ status: 403, error: { message: 'Forbidden' } })));

    drop('a.pdf');

    expect(zone().items()[0].status).toBe('failed');
    expect(zone().items()[0].message).toBe('Forbidden');
  });

  it('clears the finished uploads and keeps the ones in progress', () => {
    drop('a.pdf');
    api.uploadToDossier.mockReturnValueOnce(new Observable<never>(() => undefined));
    drop('b.pdf');

    zone().clearFinished();

    expect(zone().items().map((item) => item.file.name)).toEqual(['b.pdf']);
  });
});
