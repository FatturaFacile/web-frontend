import { Component, input, output, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { BP_OK, actionsFor } from './bills-portfolio.util';
import { EffectDetailDrawerComponent } from './effect-detail-drawer.component';
import { EffectFormDrawerComponent } from './effect-form-drawer.component';
import { EndorseModalComponent } from './endorse-modal.component';
import { PortfolioComponent } from './portfolio.component';
import { PortfolioStore } from './portfolio.store';
import { RenewModalComponent } from './renew-modal.component';
import { SettleModalComponent } from './settle-modal.component';

@Component({ selector: 'app-bp-effect-detail-drawer', template: '' })
class DetailStubComponent {
  readonly effect = input<unknown>(null);
  readonly closed = output<void>();
  readonly act = output<string>();
}

@Component({ selector: 'app-bp-effect-form-drawer', template: '' })
class FormStubComponent {
  readonly visible = input(false);
  readonly closed = output<void>();
}

@Component({ selector: 'app-bp-endorse-modal', template: '' })
class EndorseStubComponent {
  readonly effect = input<unknown>();
  readonly visible = input(false);
  readonly closed = output<void>();
}

@Component({ selector: 'app-bp-renew-modal', template: '' })
class RenewStubComponent {
  readonly effect = input<unknown>();
  readonly visible = input(false);
  readonly closed = output<void>();
}

@Component({ selector: 'app-bp-settle-modal', template: '' })
class SettleStubComponent {
  readonly effect = input<unknown>();
  readonly visible = input(false);
  readonly closed = output<void>();
}

interface Internals {
  registerOpen: () => boolean;
  modal: () => { kind: string; effect: unknown } | null;
  cards: () => { key: string; count: number; amount: string }[];
  actionsOf: (effect: unknown) => string[];
  run: (effect: unknown, action: string) => Promise<void>;
  runDetail: (action: string) => void;
  closeModal: () => void;
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

describe('PortfolioComponent', () => {
  const store = {
    error: signal<string | null>(null),
    dashboard: signal<unknown>(null),
    filters: signal<Record<string, unknown>>({}),
    effects: signal<unknown[]>([]),
    loading: signal(false),
    total: signal(0),
    page: signal(1),
    pageSize: signal(20),
    detail: signal<unknown>(null),
    init: vi.fn(),
    setFilters: vi.fn(),
    setPage: vi.fn(),
    openDetail: vi.fn(),
    closeDetail: vi.fn(),
    clearError: vi.fn(),
    printForm: vi.fn(),
  };
  const message = { success: vi.fn(), error: vi.fn() };
  const i18n = { translate: vi.fn((key: string) => key), currentLanguage: signal('en') };
  const translate = { instant: vi.fn((key: string) => key) };
  const bucket = (count: number, amount: string) => ({ count, amount });
  const dashboard = {
    in_vault: bucket(3, '300.00'),
    endorsed: bucket(1, '50.00'),
    presented_discount_sbf: bucket(0, '0.00'),
    deposited_checks: bucket(0, '0.00'),
    maturing_30_days: bucket(2, '200.00'),
    dishonored_protested: bucket(1, '10.00'),
    payable_bills: bucket(4, '400.00'),
    castelletto: { available_amount: '900.00', utilization_percentage: 10, ceiling_amount: '1000.00', traffic_light: 'GREEN' },
    stamp_irregular: { count: 0 },
  };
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
    due_date: '2027-05-01',
    allowed_transitions: ['INCASSATO', 'RINNOVATO', 'GIRATO_A_FORNITORE', 'RICHIAMATO'],
    current_list_id: null,
  };

  const create = async (query: Record<string, string> = {}) => {
    TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } });
    const fixture = TestBed.createComponent(PortfolioComponent);
    fixture.detectChanges();
    await flush();
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance as unknown as Internals };
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    store.error.set(null);
    store.dashboard.set(null);
    store.effects.set([]);
    store.detail.set(null);
    store.init.mockResolvedValue(undefined);
    store.openDetail.mockResolvedValue(undefined);
    store.printForm.mockResolvedValue(BP_OK);
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        { provide: NzMessageService, useValue: message },
        { provide: I18nService, useValue: i18n },
        { provide: TranslateService, useValue: translate },
      ],
    })
      .overrideComponent(PortfolioComponent, {
        remove: { imports: [EffectDetailDrawerComponent, EffectFormDrawerComponent, EndorseModalComponent, RenewModalComponent, SettleModalComponent] },
        add: { imports: [DetailStubComponent, FormStubComponent, EndorseStubComponent, RenewStubComponent, SettleStubComponent] },
        set: { providers: [{ provide: PortfolioStore, useValue: store }] },
      })
      .compileComponents();
  });

  it('initialises the store when it opens', async () => {
    await create();

    expect(store.init).toHaveBeenCalledOnce();
    expect(store.openDetail).not.toHaveBeenCalled();
  });

  it('opens the effect and the registration drawer named in the query string', async () => {
    const { component } = await create({ effect: 'e9', register: '1' });

    expect(store.openDetail).toHaveBeenCalledWith('e9');
    expect(component.registerOpen()).toBe(true);
  });

  it('builds no KPI card until the dashboard arrives, then one per bucket', async () => {
    const { component } = await create();
    expect(component.cards()).toEqual([]);

    store.dashboard.set(dashboard);

    expect(component.cards().map((card) => card.key)).toEqual(['inVault', 'endorsed', 'presented', 'deposited', 'maturing', 'dishonored', 'payable']);
    expect(component.cards()[0]).toMatchObject({ count: 3, amount: '300.00' });
  });

  it('leaves the scans to the drawer in the contextual menu', async () => {
    const { component } = await create();

    const actions = component.actionsOf(effect);

    expect(actions).not.toContain('scans');
    expect(actions).toEqual(actionsFor(effect as never).filter((action) => action !== 'scans'));
  });

  it('opens the detail for the details action', async () => {
    const { component } = await create();

    await component.run(effect, 'details');

    expect(store.openDetail).toHaveBeenCalledWith('e1');
  });

  it('opens the wizard of the chosen operation and closes it again', async () => {
    const { component } = await create();

    for (const kind of ['endorse', 'renew', 'settle']) {
      await component.run(effect, kind);
      expect(component.modal()).toEqual({ kind, effect });
    }

    component.closeModal();
    expect(component.modal()).toBeNull();
  });

  it('sends a return to the protests page with the effect in the query', async () => {
    const { component } = await create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    await component.run(effect, 'return');

    expect(navigate).toHaveBeenCalledWith(['/bills-portfolio/protests'], { queryParams: { effect: 'e1' } });
  });

  it('prints the form and only reports a failure', async () => {
    const { component } = await create();

    await component.run(effect, 'print');
    expect(store.printForm).toHaveBeenCalledWith(effect, null);
    expect(message.error).not.toHaveBeenCalled();

    store.printForm.mockResolvedValue({ ok: false, errorKey: 'portfolio.error.not_printable', detail: null, errors: {}, context: {} });
    await component.run(effect, 'print');
    expect(message.error).toHaveBeenCalledWith('portfolio.error.not_printable');
  });

  it('ignores an action the page does not handle', async () => {
    const { component } = await create();

    await component.run(effect, 'scans');

    expect(component.modal()).toBeNull();
    expect(store.openDetail).not.toHaveBeenCalled();
  });

  it('runs an action chosen in the detail drawer on the open effect, and nothing without one', async () => {
    const { component } = await create();

    component.runDetail('renew');
    expect(component.modal()).toBeNull();

    store.detail.set(effect);
    component.runDetail('renew');
    await flush();

    expect(component.modal()).toEqual({ kind: 'renew', effect });
  });
});
