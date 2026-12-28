import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core';
import { icons } from '../../icons-provider';
import { actionsFor } from './bills-portfolio.util';
import { BP_OK } from './bills-portfolio.util';
import { EffectDetailDrawerComponent } from './effect-detail-drawer.component';
import { PortfolioStore } from './portfolio.store';

interface Internals {
  title: () => string;
  actions: () => string[];
  beforeFront: (effect: unknown) => (file: unknown) => boolean;
  beforeBack: (effect: unknown) => (file: unknown) => boolean;
  preview: (effect: unknown, scan: unknown) => Promise<void>;
  editing: { (): unknown; set: (effect: unknown) => void };
  saveDetails: (body: Record<string, unknown>) => unknown;
  onDetailsSaved: () => void;
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

describe('EffectDetailDrawerComponent', () => {
  const store = { uploadScan: vi.fn(), previewScan: vi.fn(), updateDetails: vi.fn() };
  const message = { success: vi.fn(), error: vi.fn() };
  const i18n = { translate: vi.fn((key: string) => key), instant: vi.fn((key: string) => key), currentLanguage: signal('en') };
  const effect = {
    id: 'e1',
    protocol_number: 'P-1',
    effect_number: 'E-1',
    effect_type: 'RIBA',
    direction: 'ATTIVO',
    status: 'IN_PORTAFOGLIO',
    stamp_duty_status: 'NON_DOVUTO',
    amount: '100.00',
    currency: 'EUR',
    allowed_transitions: ['INCASSATO', 'RINNOVATO'],
    current_list_id: null,
  };

  const create = (value: unknown = effect) => {
    const fixture = TestBed.createComponent(EffectDetailDrawerComponent);
    fixture.componentRef.setInput('effect', value);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance as unknown as Internals };
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    store.uploadScan.mockResolvedValue(BP_OK);
    store.previewScan.mockResolvedValue(BP_OK);
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        { provide: PortfolioStore, useValue: store },
        { provide: NzMessageService, useValue: message },
        { provide: I18nService, useValue: i18n },
      ],
    }).compileComponents();
  });

  it('titles the drawer with the protocol number and offers the moves the state machine allows', () => {
    const { component } = create();

    expect(component.title()).toBe('P-1');
    expect(component.actions()).toEqual(actionsFor(effect as never));
    expect(component.actions()).toContain('renew');
    expect(component.actions()).toContain('settle');
  });

  it('has no title and no actions without an effect', () => {
    const { component } = create(null);

    expect(component.title()).toBe('');
    expect(component.actions()).toEqual([]);
  });

  it('uploads a dropped front scan, cancels the automatic upload and reports it', async () => {
    const { component } = create();
    const file = new File(['x'], 'front.pdf', { type: 'application/pdf' });

    const proceed = component.beforeFront(effect)({ originFileObj: file });
    await flush();

    expect(proceed).toBe(false);
    expect(store.uploadScan).toHaveBeenCalledWith('e1', 'FRONT', file);
    expect(message.success).toHaveBeenCalledWith('portfolio.message.scanSaved');
  });

  it('uploads the back scan, also when the file object is the file itself', async () => {
    const { component } = create();
    const file = new File(['x'], 'back.png', { type: 'image/png' });

    component.beforeBack(effect)(file);
    await flush();

    expect(store.uploadScan).toHaveBeenCalledWith('e1', 'BACK', file);
  });

  it('ignores an upload that carries no file', () => {
    const { component } = create();

    const proceed = component.beforeFront(effect)({ name: 'not-a-file' });

    expect(proceed).toBe(false);
    expect(store.uploadScan).not.toHaveBeenCalled();
  });

  it('shows the refusal when the scan is not saved', async () => {
    store.uploadScan.mockResolvedValue({ ok: false, errorKey: 'portfolio.error.scan_too_large', detail: null, errors: {}, context: {} });
    const { component } = create();

    component.beforeFront(effect)({ originFileObj: new File(['x'], 'big.pdf') });
    await flush();

    expect(message.error).toHaveBeenCalledWith('portfolio.error.scan_too_large');
  });

  it('opens a scan preview and only reports a failure', async () => {
    const { component } = create();

    await component.preview(effect, { id: 's1' });
    expect(store.previewScan).toHaveBeenCalledWith('e1', { id: 's1' });
    expect(message.error).not.toHaveBeenCalled();

    store.previewScan.mockResolvedValue({ ok: false, errorKey: 'portfolio.error.scan_missing', detail: null, errors: {}, context: {} });
    await component.preview(effect, { id: 's1' });
    expect(message.error).toHaveBeenCalledWith('portfolio.error.scan_missing');
  });

  it('saves the changed details of the open effect, then closes the form', () => {
    const { component } = create();
    component.editing.set(effect);

    component.saveDetails({ payment_place: 'Lugano' });
    expect(store.updateDetails).toHaveBeenCalledWith('e1', { payment_place: 'Lugano' });

    component.onDetailsSaved();
    expect(component.editing()).toBeNull();
    expect(message.success).toHaveBeenCalledWith('RES.MSG.DONE');
  });

  it('emits closed and the chosen action', () => {
    const { fixture } = create();
    const closed = vi.fn();
    const act = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fixture.componentInstance.act.subscribe(act);

    fixture.componentInstance.closed.emit();
    fixture.componentInstance.act.emit('renew');

    expect(closed).toHaveBeenCalledOnce();
    expect(act).toHaveBeenCalledWith('renew');
  });
});
