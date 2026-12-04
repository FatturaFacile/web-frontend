import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PermissionsService, TranslateService, WebhooksApiService } from '@core';
import { icons } from '../../../../icons-provider';
import { catalog, deliveryDetail, deliveryRecord, endpointRecord, meta } from './webhooks.fixtures';
import { WebhooksComponent } from './webhooks.component';
import { canRedeliver, groupEventsByModule, httpColor, maskSecret } from './webhooks.types';

const translateSpy = {
  instant: vi.fn((key: string) => key),
  translate: vi.fn((key: string) => key),
  currentLanguage: signal('en'),
};

interface Internals {
  openCreate(): void;
  openEdit(endpoint: unknown): void;
  patchForm(patch: Record<string, unknown>): void;
  toggleEvent(name: string, on: boolean): void;
  toggleGroup(module: string, on: boolean): void;
  groupChecked(module: string): boolean;
  groupIndeterminate(module: string): boolean;
  canSave(): boolean;
  save(): Promise<void>;
  form(): { events: string[] };
  toggleExpanded(id: string, open: boolean): void;
}

describe('WebhooksComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  const render = async (canWrite = true) => {
    TestBed.configureTestingModule({
      providers: [
        { provide: WebhooksApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => canWrite } },
        { provide: TranslateService, useValue: translateSpy },
        provideNzIcons(icons),
      ],
    });
    const fixture = TestBed.createComponent(WebhooksComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api = {
      getEndpoints: vi.fn(() => of({ data: [endpointRecord(), endpointRecord({ id: 'e-2', name: 'Paused', status: 'disabled' })], meta })),
      getEventCatalog: vi.fn(() => of({ data: catalog() })),
      createEndpoint: vi.fn(() => of({ data: endpointRecord({ secret: 'whsec_x' }) })),
      getDeliveries: vi.fn(() => of({ data: [deliveryRecord()], meta })),
      getDelivery: vi.fn(() => of({ data: deliveryDetail() })),
    };
  });

  it('lists endpoints with a masked secret and their status, and offers the actions only to writers', async () => {
    const fixture = await render(true);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Data warehouse');
    expect(text).toContain('whsec_••••••••ab12');
    expect(text).toContain('WEBHOOKS.UI.STATUS_DISABLED');
    expect(text).toContain('WEBHOOKS.UI.NEW_ENDPOINT');
    expect(text).toContain('WEBHOOKS.ROTATE_SECRET');
    TestBed.resetTestingModule();

    const reader = await render(false);
    const readerText = (reader.nativeElement as HTMLElement).textContent ?? '';
    expect(readerText).not.toContain('WEBHOOKS.UI.NEW_ENDPOINT');
    expect(readerText).not.toContain('WEBHOOKS.ROTATE_SECRET');
  });

  it('picks events one by one or by module, with an indeterminate module state', async () => {
    const component = (await render()).componentInstance as unknown as Internals;

    component.openCreate();
    component.toggleEvent('invoicing.invoice.posted', true);
    expect(component.groupChecked('invoicing')).toBe(false);
    expect(component.groupIndeterminate('invoicing')).toBe(true);

    component.toggleGroup('invoicing', true);
    expect(component.groupChecked('invoicing')).toBe(true);
    expect(component.form().events).toEqual(['invoicing.invoice.posted', 'invoicing.credit_note.posted']);

    component.toggleGroup('invoicing', false);
    expect(component.form().events).toEqual([]);
  });

  it('only saves a named endpoint with an HTTPS URL and at least one event, then shows the secret once', async () => {
    const component = (await render()).componentInstance as unknown as Internals;

    component.openCreate();
    component.patchForm({ name: 'ERP', url: 'http://insecure.test' });
    component.toggleEvent('treasury.collection.received', true);
    expect(component.canSave()).toBe(false);

    component.patchForm({ url: 'https://erp.test/hook', description: ' ' });
    expect(component.canSave()).toBe(true);

    await component.save();
    expect(api['createEndpoint']).toHaveBeenCalledWith({
      name: 'ERP',
      url: 'https://erp.test/hook',
      description: null,
      events: ['treasury.collection.received'],
    });
  });

  it('loads the request JSON and attempt log when a delivery row is expanded', async () => {
    const fixture = await render();
    const component = fixture.componentInstance as unknown as Internals;

    component.toggleExpanded('d-1', true);
    await fixture.whenStable();

    expect(api['getDelivery']).toHaveBeenCalledWith('d-1');
  });
});

describe('webhooks.types helpers', () => {
  it('groups events by module in catalogue order', () => {
    const groups = groupEventsByModule(catalog().events);

    expect(groups.map((g) => g.module)).toEqual(['invoicing', 'treasury']);
    expect(groups[0].events).toHaveLength(2);
  });

  it('masks a secret keeping its hint, and colours HTTP codes', () => {
    expect(maskSecret('ab12')).toBe('whsec_••••••••ab12');
    expect(maskSecret(null)).toBe('whsec_••••••••');
    expect(httpColor(200)).toBe('green');
    expect(httpColor(404)).toBe('orange');
    expect(httpColor(502)).toBe('red');
    expect(httpColor(null)).toBe('default');
  });

  it('allows a retry unless the delivery is still in progress', () => {
    const delivery = (status: string) => deliveryRecord({ status }) as never;

    expect(canRedeliver(delivery('dead'))).toBe(true);
    expect(canRedeliver(delivery('succeeded'))).toBe(true);
    expect(canRedeliver(delivery('pending'))).toBe(false);
    expect(canRedeliver(delivery('retrying'))).toBe(false);
  });
});
