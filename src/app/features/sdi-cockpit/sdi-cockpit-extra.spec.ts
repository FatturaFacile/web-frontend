import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FpaDocument, FpaDocumentsApiService, FpaNotification, PermissionsService, SdiTransmissionsApiService } from '@core';
import { icons } from '../../icons-provider';
import { SdiCockpitComponent } from './sdi-cockpit.component';
import { SdiInboxComponent } from './sdi-inbox.component';
import { SdiNotificationMonitorComponent } from './sdi-notification-monitor.component';
import { SdiPreflightDrawerComponent } from './sdi-preflight-drawer.component';
import { SdiSettingsComponent } from './sdi-settings.component';
import { needsAttention, notificationMatrix, SDI_NOTIFICATION_TYPES } from './sdi-notification.util';

const doc = (id: string, over: Partial<FpaDocument> = {}): FpaDocument => ({
  id,
  invoice_id: `inv-${id}`,
  parent_fpa_document_id: null,
  direction: 'outbound',
  format_transmission: 'FPR12',
  document_type: 'TD01',
  document_number: id,
  document_date: '2026-03-15',
  sdi_identifier: null,
  file_name: null,
  transmission_progressive: null,
  status: 'transmitted',
  validation_errors: null,
  transmitted_at: null,
  rejected_at: null,
  resubmission_deadline_at: null,
  ...over,
});

const note = (id: string, type: FpaNotification['type'], receivedAt: string | null = null): FpaNotification => ({
  id,
  type,
  outcome_code: null,
  error_codes: null,
  received_at: receivedAt,
});

const kpi = { ready: 0, transmitted: 0, delivered: 0, undelivered: 0, rejected: 0, inbound_to_process: 0 };
const settingsData = {
  signature_mode: 'local_pkcs12',
  default_codice_destinatario: '0000000',
  transmitter_country_code: 'IT',
  progressivo_invio_counter: 12,
  has_certificate: true,
  has_credentials: false,
};
const failure = (status: number) => throwError(() => new HttpErrorResponse({ status }));

describe('SDI notification util', () => {
  it('lists the seven SDI notification types', () => {
    expect([...SDI_NOTIFICATION_TYPES]).toEqual(['NS', 'RC', 'MC', 'NE', 'DT', 'AT', 'MT']);
  });

  it('keeps the latest notification of each type', () => {
    const matrix = notificationMatrix([
      note('a', 'RC', '2026-03-01T10:00:00Z'),
      note('b', 'RC', '2026-03-02T10:00:00Z'),
      note('c', 'MT'),
    ]);

    expect(matrix.RC?.id).toBe('b');
    expect(matrix.MT?.id).toBe('c');
    expect(matrix.NS).toBeNull();
  });

  it('flags a discard (NS) or a failed delivery (MC) as needing attention', () => {
    expect(needsAttention(notificationMatrix([note('a', 'RC')]))).toBe(false);
    expect(needsAttention(notificationMatrix([note('a', 'NS')]))).toBe(true);
    expect(needsAttention(notificationMatrix([note('a', 'MC')]))).toBe(true);
  });
});

describe('SDI cockpit extras', () => {
  const api = {
    list: vi.fn(),
    show: vi.fn(),
    resubmit: vi.fn(),
    preflight: vi.fn(),
    send: vi.fn(),
    render: vi.fn(),
    settings: vi.fn(),
    saveSettings: vi.fn(),
    saveSettingsWithCertificate: vi.fn(),
  };
  const transmissions = { previewHtml: vi.fn() };
  const message = { success: vi.fn(), error: vi.fn() };

  function setup<T>(component: new () => T): ReturnType<typeof TestBed.createComponent<T>> {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideNzIcons(icons),
        { provide: FpaDocumentsApiService, useValue: api },
        { provide: SdiTransmissionsApiService, useValue: transmissions },
        { provide: PermissionsService, useValue: { canWrite: () => true, canRead: () => true } },
        { provide: NzMessageService, useValue: message },
      ],
    });
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    api.list.mockReturnValue(of({ data: [], meta: { total: 0, current_page: 1, last_page: 1, per_page: 25, kpi } }));
    api.show.mockReturnValue(of({ data: { ...doc('d1'), notifications: [] } }));
    api.settings.mockReturnValue(of({ data: settingsData }));
    api.render.mockReturnValue(of(new Blob(['<p/>'])));
    api.preflight.mockReturnValue(of({ data: { xml: '<xml/>', valid: true, errors: [], warnings: [] } }));
    transmissions.previewHtml.mockReturnValue(of(new Blob(['<p/>'])));
  });

  describe('notification monitor', () => {
    it('shows, for each outbound transmission, the notifications received', () => {
      api.show.mockImplementation((id: string) =>
        of({ data: { ...doc(id), notifications: id === 'd1' ? [note('n1', 'RC'), note('n2', 'AT')] : [note('n3', 'NS')] } }),
      );
      const fixture = TestBed.configureTestingModule({
        providers: [{ provide: FpaDocumentsApiService, useValue: api }],
      }).createComponent(SdiNotificationMonitorComponent);
      fixture.componentRef.setInput('documents', [doc('d1'), doc('d2'), doc('in1', { direction: 'inbound' })]);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;

      expect(api.show).toHaveBeenCalledTimes(2);
      expect(host.querySelector('[data-testid="monitor-row-in1"]')).toBeNull();
      const first = host.querySelector('[data-testid="monitor-row-d1"]') as HTMLElement;
      expect(first.querySelector('[data-testid="monitor-cell-RC"] nz-tag')).not.toBeNull();
      expect(first.querySelector('[data-testid="monitor-cell-AT"] nz-tag')).not.toBeNull();
      expect(first.querySelector('[data-testid="monitor-cell-NS"] nz-tag')).toBeNull();
      expect(first.querySelector('[data-testid="monitor-attention"]')).toBeNull();
      const second = host.querySelector('[data-testid="monitor-row-d2"]') as HTMLElement;
      expect(second.querySelector('[data-testid="monitor-attention"]')).not.toBeNull();
    });

    it('shows a row without notifications when the notifications cannot be loaded', () => {
      api.show.mockReturnValue(failure(500));
      const fixture = TestBed.configureTestingModule({
        providers: [{ provide: FpaDocumentsApiService, useValue: api }],
      }).createComponent(SdiNotificationMonitorComponent);
      fixture.componentRef.setInput('documents', [doc('d1')]);
      fixture.detectChanges();

      const row = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="monitor-row-d1"]');
      expect(row).not.toBeNull();
      expect(row?.querySelectorAll('nz-tag').length).toBe(0);
    });

    it('does not call the API when there is nothing to monitor', () => {
      const fixture = TestBed.configureTestingModule({
        providers: [{ provide: FpaDocumentsApiService, useValue: api }],
      }).createComponent(SdiNotificationMonitorComponent);
      fixture.componentRef.setInput('documents', []);
      fixture.detectChanges();

      expect(api.show).not.toHaveBeenCalled();
    });
  });

  describe('cockpit', () => {
    it('offers the documents and the notification monitor as tabs', () => {
      const fixture = setup(SdiCockpitComponent);
      const host = fixture.nativeElement as HTMLElement;

      expect(host.querySelector('nz-tabs')).not.toBeNull();
      expect(host.querySelectorAll('.ant-tabs-tab').length).toBe(2);
    });
  });

  describe('inbox', () => {
    it('opens an envelope and renders it in the chosen style', () => {
      const inbound = doc('in1', { direction: 'inbound', status: 'inbound_received' });
      api.list.mockReturnValue(of({ data: [inbound], meta: { total: 1, current_page: 1, last_page: 1, per_page: 50, kpi } }));
      const view = setup(SdiInboxComponent).componentInstance as unknown as {
        open(d: FpaDocument): void;
        setStyle(s: 'ministerial' | 'assosoftware'): void;
        rows(): FpaDocument[];
      };

      expect(view.rows().length).toBe(1);
      view.open(inbound);
      expect(api.render).toHaveBeenCalledWith('in1', 'ministerial');
      view.setStyle('assosoftware');
      expect(api.render).toHaveBeenLastCalledWith('in1', 'assosoftware');
    });

    it('does not render anything when the style changes before an envelope is open', () => {
      const view = setup(SdiInboxComponent).componentInstance as unknown as {
        setStyle(s: 'ministerial' | 'assosoftware'): void;
      };
      view.setStyle('assosoftware');

      expect(api.render).not.toHaveBeenCalled();
    });

    it('reports a failed load and stops loading', () => {
      api.list.mockReturnValue(failure(500));
      const view = setup(SdiInboxComponent).componentInstance as unknown as { loading(): boolean; rows(): FpaDocument[] };

      expect(message.error).toHaveBeenCalled();
      expect(view.loading()).toBe(false);
      expect(view.rows()).toEqual([]);
    });
  });

  describe('pre-flight drawer', () => {
    it('does nothing while no invoice is selected', () => {
      const fixture = setup(SdiPreflightDrawerComponent);
      (fixture.componentInstance as unknown as { send(): void }).send();

      expect(api.preflight).not.toHaveBeenCalled();
      expect(api.send).not.toHaveBeenCalled();
    });

    it('keeps the result when the HTML preview cannot be built', () => {
      transmissions.previewHtml.mockReturnValue(failure(500));
      const fixture = setup(SdiPreflightDrawerComponent);
      fixture.componentRef.setInput('invoiceId', 'inv-1');
      fixture.detectChanges();
      const view = fixture.componentInstance as unknown as {
        result(): { valid: boolean } | null;
        preview(): Blob | null;
      };

      expect(view.result()?.valid).toBe(true);
      expect(view.preview()).toBeNull();
    });

    it('reports a refused send and does not emit sent', () => {
      api.send.mockReturnValue(failure(422));
      const fixture = setup(SdiPreflightDrawerComponent);
      const sent = vi.fn();
      fixture.componentInstance.sent.subscribe(sent);
      fixture.componentRef.setInput('invoiceId', 'inv-1');
      fixture.detectChanges();
      (fixture.componentInstance as unknown as { send(): void }).send();

      expect(message.error).toHaveBeenCalled();
      expect(sent).not.toHaveBeenCalled();
    });

    it('reports a failed pre-flight', () => {
      api.preflight.mockReturnValue(failure(500));
      const fixture = setup(SdiPreflightDrawerComponent);
      fixture.componentRef.setInput('invoiceId', 'inv-1');
      fixture.detectChanges();

      expect(message.error).toHaveBeenCalled();
    });
  });

  describe('settings', () => {
    interface View {
      patch(key: string, value: unknown): void;
      save(): void;
      pickCertificate(event: Event): void;
      password: { set(v: string): void };
      counter(): number;
      hasCertificate(): boolean;
      saving(): boolean;
    }

    it('loads the progressive counter and whether a certificate is stored', () => {
      const view = setup(SdiSettingsComponent).componentInstance as unknown as View;

      expect(view.counter()).toBe(12);
      expect(view.hasCertificate()).toBe(true);
    });

    it('uploads the certificate with its password when the signature mode is local PKCS#12', () => {
      api.saveSettingsWithCertificate.mockReturnValue(of({ data: settingsData }));
      const view = setup(SdiSettingsComponent).componentInstance as unknown as View;
      const file = new File(['pfx'], 'cert.p12');
      view.pickCertificate({ target: { files: { item: () => file } } } as unknown as Event);
      view.password.set('secret');
      view.save();

      expect(api.saveSettingsWithCertificate).toHaveBeenCalledWith(expect.any(Object), file, 'secret');
      expect(api.saveSettings).not.toHaveBeenCalled();
    });

    it('does not upload the certificate when another signature mode is selected', () => {
      api.saveSettings.mockReturnValue(of({ data: { ...settingsData, signature_mode: 'none' } }));
      const view = setup(SdiSettingsComponent).componentInstance as unknown as View;
      view.pickCertificate({ target: { files: { item: () => new File(['pfx'], 'cert.p12') } } } as unknown as Event);
      view.patch('signature_mode', 'none');
      view.save();

      expect(api.saveSettingsWithCertificate).not.toHaveBeenCalled();
      expect(api.saveSettings).toHaveBeenCalled();
    });

    it('reports a refused save and stops saving', () => {
      api.saveSettings.mockReturnValue(failure(422));
      const view = setup(SdiSettingsComponent).componentInstance as unknown as View;
      view.patch('signature_mode', 'none');
      view.save();

      expect(message.error).toHaveBeenCalled();
      expect(view.saving()).toBe(false);
    });

    it('reports a failed load of the settings', () => {
      api.settings.mockReturnValue(failure(500));
      setup(SdiSettingsComponent);

      expect(message.error).toHaveBeenCalled();
    });
  });
});
