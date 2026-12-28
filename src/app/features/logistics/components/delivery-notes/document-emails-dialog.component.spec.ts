import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core';
import { DocumentEmailsDialogComponent } from './document-emails-dialog.component';

describe('DocumentEmailsDialogComponent', () => {
  const message = { success: vi.fn(), warning: vi.fn(), error: vi.fn() };

  beforeEach(() => vi.clearAllMocks());

  function setup() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: NzMessageService, useValue: message },
        { provide: I18nService, useValue: { translate: (key: string) => key } },
      ],
    });
    const fixture = TestBed.createComponent(DocumentEmailsDialogComponent);
    fixture.componentRef.setInput('type', 'delivery_note');
    return { fixture, http: TestBed.inject(HttpTestingController) };
  }

  it('loads the sent e-mails of the document when opened', () => {
    const { fixture, http } = setup();
    fixture.componentRef.setInput('documentId', 'ddt-1');
    fixture.detectChanges();

    const request = http.expectOne((req) => req.url.endsWith('/documents/delivery_note/ddt-1/emails'));
    request.flush({ data: [{ id: 'e1', recipient: 'a@b.it', subject: null, status: 'sent', error: null, created_at: null }] });
    expect(fixture.componentInstance['emails']().length).toBe(1);
  });

  it.each([
    { status: 'sent', shown: 'success', key: 'LOGISTICS.DOCUMENT_EMAILS.SENT' },
    { status: 'simulated', shown: 'warning', key: 'LOGISTICS.DOCUMENT_EMAILS.SIMULATED' },
  ] as const)('sends the document, reports "$status" and reloads the history', ({ status, shown, key }) => {
    const { fixture, http } = setup();
    fixture.componentRef.setInput('documentId', 'ddt-1');
    fixture.detectChanges();
    http.expectOne((req) => req.method === 'GET').flush({ data: [] });

    fixture.componentInstance['to'].set('x@y.it');
    fixture.componentInstance['send']();
    const post = http.expectOne((req) => req.method === 'POST' && req.url.endsWith('/documents/delivery_note/ddt-1/email'));
    expect(post.request.body).toEqual({ to: 'x@y.it', message: null });
    post.flush({ data: { id: 'e1', recipient: 'x@y.it', subject: null, status, error: null, created_at: null } });
    expect(message[shown]).toHaveBeenCalledWith(key);
    http.expectOne((req) => req.method === 'GET').flush({ data: [] });
  });
});
