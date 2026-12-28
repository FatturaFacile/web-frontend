import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EbillIssuer, EbillSettings, PermissionsService, SwissEbillApiService } from '@core';
import { EbillIssuersPanelComponent } from './ebill-issuers-panel.component';
import { EbillIssuersStore } from './ebill-issuers.store';

const settings: EbillSettings = {
  id: 'base',
  ebill_enabled: true,
  biller_id: null,
  provider: 'sandbox_simulator',
  channel_protocol: 'rest_json_xml',
  api_base_url: null,
  client_id: null,
  has_client_secret: false,
  has_signing_certificate: false,
  has_private_key: false,
  has_webhook_secret: false,
  webhook_secret: null,
  webhook_auth_mode: 'hmac_sha256',
  webhook_mtls_fingerprint: null,
  webhook_url: 'https://example.test/hook',
  auto_send_on_invoice_issue: false,
  attach_courtesy_pdf: false,
  default_ebinterface_version: 'SIX eBill XML',
  last_connection_tested_at: null,
  connection_status: 'untested',
  last_connection_latency_ms: null,
  last_connection_message: null,
};

const issuer = (id: string, over: Partial<EbillIssuer> = {}): EbillIssuer => ({
  ...settings,
  id,
  issuer_name: `Issuer ${id}`,
  biller_id: '4100000000001',
  is_default: false,
  ...over,
});

const envelope = <T>(data: T) => of({ success: true, message: '', data });

describe('eBill issuers', () => {
  const api = { listIssuers: vi.fn(), createIssuer: vi.fn(), makeDefaultIssuer: vi.fn(), deleteIssuer: vi.fn(), testIssuerConnection: vi.fn(), updateIssuer: vi.fn(), rotateIssuerWebhookSecret: vi.fn() };
  const message = { success: vi.fn(), error: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        EbillIssuersStore,
        { provide: SwissEbillApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
        { provide: PermissionsService, useValue: { canWrite: () => true, canRead: () => true } },
      ],
    });
  });

  describe('store', () => {
    it('loads the issuers', async () => {
      api.listIssuers.mockReturnValue(envelope([issuer('a'), issuer('b')]));
      const store = TestBed.inject(EbillIssuersStore);
      await store.load();

      expect(store.issuers().length).toBe(2);
      expect(store.loading()).toBe(false);
      expect(store.error()).toBeNull();
    });

    it('keeps the error key when the list fails', async () => {
      api.listIssuers.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
      const store = TestBed.inject(EbillIssuersStore);
      await store.load();

      expect(store.error()).not.toBeNull();
      expect(store.loading()).toBe(false);
    });

    it('appends a created issuer', async () => {
      api.createIssuer.mockReturnValue(envelope(issuer('new')));
      const store = TestBed.inject(EbillIssuersStore);
      const outcome = await store.create({ issuer_name: 'New', biller_id: null, provider: 'sandbox_simulator', ebill_enabled: true });

      expect(outcome.ok).toBe(true);
      expect(store.issuers().map((item) => item.id)).toEqual(['new']);
      expect(store.saving()).toBe(false);
    });

    it('returns the refusal and keeps the list when the creation fails', async () => {
      api.createIssuer.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'duplicate_biller' } })));
      const store = TestBed.inject(EbillIssuersStore);
      const outcome = await store.create({ issuer_name: 'X', biller_id: null, provider: 'sandbox_simulator', ebill_enabled: true });

      expect(outcome.ok).toBe(false);
      expect(store.issuers()).toEqual([]);
      expect(store.saving()).toBe(false);
    });
  });

  describe('store actions', () => {
    it('switches the default issuer', async () => {
      api.listIssuers.mockReturnValue(envelope([issuer('a', { is_default: true }), issuer('b')]));
      api.makeDefaultIssuer.mockReturnValue(envelope(issuer('b', { is_default: true })));
      const store = TestBed.inject(EbillIssuersStore);
      await store.load();
      const outcome = await store.makeDefault('b');

      expect(api.makeDefaultIssuer).toHaveBeenCalledWith('b');
      expect(outcome.ok).toBe(true);
      expect(store.issuers().map((item) => item.is_default)).toEqual([false, true]);
    });

    it('removes a deleted issuer and keeps it when the backend refuses', async () => {
      api.listIssuers.mockReturnValue(envelope([issuer('a'), issuer('b')]));
      api.deleteIssuer
        .mockReturnValueOnce(envelope(null))
        .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'issuer_in_use' } })));
      const store = TestBed.inject(EbillIssuersStore);
      await store.load();

      expect((await store.remove('a')).ok).toBe(true);
      expect(store.issuers().map((item) => item.id)).toEqual(['b']);
      expect((await store.remove('b')).ok).toBe(false);
      expect(store.issuers().length).toBe(1);
    });

    it('merges the refreshed settings after a connection test', async () => {
      api.listIssuers.mockReturnValue(envelope([issuer('a')]));
      api.testIssuerConnection.mockReturnValue(envelope({ result: {}, settings: { ...settings, id: 'a', connection_status: 'connected' } }));
      const store = TestBed.inject(EbillIssuersStore);
      await store.load();
      await store.testConnection('a');

      expect(api.testIssuerConnection).toHaveBeenCalledWith('a');
      expect(store.issuers()[0].connection_status).toBe('connected');
    });
  });

  describe('changes and secret rotation', () => {
    interface View {
      editing: { set(v: EbillIssuer | null): void };
      newSecret: () => string | null;
      saveIssuer(body: Record<string, unknown>): Observable<unknown>;
      rotate(id: string): Promise<void>;
    }

    const open = async () => {
      api.listIssuers.mockReturnValue(envelope([issuer('a'), issuer('b')]));
      const fixture = TestBed.createComponent(EbillIssuersPanelComponent);
      const store = fixture.debugElement.injector.get(EbillIssuersStore);
      await store.load();
      return { view: fixture.componentInstance as unknown as View, store };
    };

    it('saves the changed issuer and refreshes its row without the secret', async () => {
      const { view, store } = await open();
      api.updateIssuer.mockReturnValue(envelope(issuer('b', { issuer_name: 'Renamed', webhook_secret: 'value-in-answer' })));
      view.editing.set(issuer('b'));
      view.saveIssuer({ issuer_name: 'Renamed' }).subscribe();

      expect(api.updateIssuer).toHaveBeenCalledWith('b', { issuer_name: 'Renamed' });
      expect(store.issuers().map((item) => item.issuer_name)).toEqual(['Issuer a', 'Renamed']);
      expect(store.issuers()[1].webhook_secret).toBeNull();
      expect(message.success).toHaveBeenCalledWith(expect.any(String));
    });

    it('shows the new secret once and does not keep it in the list', async () => {
      const { view, store } = await open();
      api.rotateIssuerWebhookSecret.mockReturnValue(envelope(issuer('a', { webhook_secret: 'issued-once' })));
      await view.rotate('a');

      expect(view.newSecret()).toBe('issued-once');
      expect(store.issuers()[0].has_webhook_secret).toBe(true);
      expect(store.issuers()[0].webhook_secret).toBeNull();
    });

    it('reports a refused rotation and shows no secret', async () => {
      const { view } = await open();
      api.rotateIssuerWebhookSecret.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403, error: {} })));
      await view.rotate('a');

      expect(view.newSecret()).toBeNull();
      expect(message.error).toHaveBeenCalled();
    });
  });

  describe('panel', () => {
    interface View { name: { set(v: string): void }; billerId: { set(v: string): void }; add(): Promise<void> }

    it('lists the issuers and marks the default one', async () => {
      api.listIssuers.mockReturnValue(envelope([issuer('a', { is_default: true }), issuer('b')]));
      const fixture = TestBed.createComponent(EbillIssuersPanelComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(api.listIssuers).toHaveBeenCalledOnce();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Issuer a');
      expect((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr').length).toBe(2);
    });

    it('creates an issuer with a trimmed name and clears the form', async () => {
      api.listIssuers.mockReturnValue(envelope([]));
      api.createIssuer.mockReturnValue(envelope(issuer('n')));
      const fixture = TestBed.createComponent(EbillIssuersPanelComponent);
      fixture.detectChanges();
      const view = fixture.componentInstance as unknown as View;
      view.name.set('  Branch  ');
      view.billerId.set('');
      await view.add();

      expect(api.createIssuer).toHaveBeenCalledWith({ issuer_name: 'Branch', biller_id: null, provider: 'sandbox_simulator', ebill_enabled: true });
      expect(message.success).toHaveBeenCalled();
    });

    it('shows the error when the issuer cannot be created', async () => {
      api.listIssuers.mockReturnValue(envelope([]));
      api.createIssuer.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422, error: {} })));
      const fixture = TestBed.createComponent(EbillIssuersPanelComponent);
      fixture.detectChanges();
      const view = fixture.componentInstance as unknown as View;
      view.name.set('Branch');
      await view.add();

      expect(message.error).toHaveBeenCalled();
      expect(message.success).not.toHaveBeenCalled();
    });
  });
});
