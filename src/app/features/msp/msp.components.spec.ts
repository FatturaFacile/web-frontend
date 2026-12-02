import { HttpErrorResponse } from '@angular/common/http';
import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CrmApiService,
  MspApiService,
  MspPortalApiService,
  MspTrendPoint,
  PermissionsService,
  TicketApiService,
  TranslateService,
} from '@core';
import { icons } from '../../icons-provider';
import { PortalMspHoursComponent } from '../portal/area/portal-msp-hours.component';
import { MspSeatChangeFormComponent } from './components/msp-seat-change-form.component';
import { MspTicketPanelComponent } from './components/msp-ticket-panel.component';
import { MspTrendChartComponent } from './components/msp-trend-chart.component';
import { MspContractDetailComponent } from './msp-contract-detail.component';
import { MspDashboardComponent } from './msp-dashboard.component';
import { MspReconciliationComponent } from './msp-reconciliation.component';
import {
  asset,
  contract,
  dashboard,
  deduction,
  invoice,
  matrix,
  pageMeta,
  preview,
  run,
  seatPreview,
  sla,
  subscription,
  ticketOverview,
  translateSpy,
  wrap,
} from './msp.testing';

/** The chart draws on a canvas: the specs only check what it is given. */
@Component({
  selector: 'app-msp-trend-chart',
  template: '<div data-test="trend-chart-stub"></div>',
})
class ChartStubComponent {
  readonly trend = input<readonly MspTrendPoint[]>([]);
  readonly label = input('');
  readonly mrrLabel = input('');
  readonly arrLabel = input('');
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const PREVIEW_WAIT_MS = 450;

describe('msp screens', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let portal: Record<string, ReturnType<typeof vi.fn>>;
  let permissions: { canRead: ReturnType<typeof vi.fn>; canWrite: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    localStorage.removeItem('ff_feature_flags');
    api = {
      getDashboard: vi.fn(() => of(wrap(dashboard()))),
      takeKpiSnapshot: vi.fn(() => of(wrap({}))),
      getContract: vi.fn(() => of(wrap(contract('c-1')))),
      listLedger: vi.fn(() =>
        of(wrap([deduction('d-1'), deduction('d-2', { is_reversed: true })], pageMeta)),
      ),
      getRenewalPreview: vi.fn(() =>
        of(
          wrap({
            pack_hours: 50,
            unit_price: 80,
            tax_rate: 22,
            net_amount: 4000,
            tax_amount: 880,
            gross_amount: 4880,
            currency: 'EUR',
            lines: [],
            balance_hours: 60,
            rollover_hours_if_renewed: 0,
          }),
        ),
      ),
      listRenewalProposals: vi.fn(() => of(wrap([]))),
      createRenewalProposal: vi.fn(() => of(wrap({ id: 'p-1', status: 'proposed' }))),
      previewContractDeduction: vi.fn(() => of(wrap(preview()))),
      listSlaMatrices: vi.fn(() => of(wrap([matrix('m-1')]))),
      listDistributorInvoices: vi.fn(() => of(wrap([invoice('i-1')]))),
      listReconciliationRuns: vi.fn(() => of(wrap([run()]))),
      getReconciliationRun: vi.fn(() => of(wrap(run()))),
      fixFinding: vi.fn(() => of(wrap({}))),
      getTicketOverview: vi.fn(() => of(wrap(ticketOverview()))),
      previewTicketDeduction: vi.fn(() => of(wrap(preview()))),
      setTicketAssets: vi.fn(() => of(wrap(ticketOverview()))),
      listAssets: vi.fn(() => of(wrap([asset('a-1'), asset('a-2')]))),
    };
    portal = {
      getOverview: vi.fn(() =>
        of(
          wrap({
            contracts: [contract('c-1')],
            subscriptions: [subscription('s-1')],
            assets_count: 1,
            open_tickets: 0,
            pending_seat_requests: [],
          }),
        ),
      ),
      listLedger: vi.fn(() => of(wrap([deduction('d-1', { ticket_number: 'TCK-77' })], pageMeta))),
    };
    permissions = { canRead: vi.fn(() => true), canWrite: vi.fn(() => true) };
    const params = convertToParamMap({ id: 'c-1' });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        { provide: MspApiService, useValue: api },
        { provide: MspPortalApiService, useValue: portal },
        {
          provide: CrmApiService,
          useValue: { getContacts: vi.fn(() => of({ data: [], meta: pageMeta })) },
        },
        {
          provide: TicketApiService,
          useValue: { getTickets: vi.fn(() => of({ data: [], meta: pageMeta })) },
        },
        { provide: PermissionsService, useValue: permissions },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: params, queryParamMap: convertToParamMap({}) } },
        },
        { provide: TranslateService, useValue: translateSpy() },
        provideNzIcons(icons),
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function render<T>(component: new () => T, inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(component);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    await fixture.whenStable();
    // The stores settle through promises the zoneless scheduler does not track: let them run.
    await wait(0);
    fixture.detectChanges();
    return fixture;
  }

  const root = (fixture: { nativeElement: unknown }) => fixture.nativeElement as HTMLElement;

  describe('executive dashboard', () => {
    function stubChart(): void {
      TestBed.overrideComponent(MspDashboardComponent, {
        remove: { imports: [MspTrendChartComponent] },
        add: { imports: [ChartStubComponent] },
      });
    }

    it('shows the KPI cards, the trend chart, the hour packs and the expiring warranties', async () => {
      stubChart();
      const element = root(await render(MspDashboardComponent));

      expect(element.querySelector('[data-test="kpi-mrr"]')?.textContent).toContain(
        'MSP.UI.kpi.mrr',
      );
      expect(element.querySelector('[data-test="kpi-arr"]')).not.toBeNull();
      expect(element.querySelector('[data-test="kpi-logo-churn"]')?.textContent).toContain('2.5%');
      expect(element.querySelector('[data-test="kpi-net-churn"]')?.textContent).toContain('1.2%');
      expect(element.querySelector('[data-test="kpi-sla"]')?.textContent).toContain('97.5%');
      expect(element.querySelector('[data-test="kpi-burn"]')?.textContent).toContain('42');
      expect(element.querySelector('[data-test="kpi-leakage"]')?.textContent).toContain(
        'MSP.UI.kpi.reviewLeakage',
      );
      expect(element.querySelector('[data-test="kpi-low-balance"]')?.textContent).toContain('2');
      expect(element.querySelector('[data-test="trend-chart-stub"]')).not.toBeNull();
      expect(element.querySelectorAll('[data-test="balance-row"]')).toHaveLength(2);
      expect(element.querySelectorAll('[data-test="expiring-asset-row"]')).toHaveLength(1);
      // The warranty state is written out, not only coloured.
      expect(element.textContent).toContain('MSP.V.warranty_state.expiring');
    });

    it('shows the empty state when there is no snapshot yet', async () => {
      stubChart();
      api['getDashboard'].mockReturnValue(of(wrap(dashboard({ trend: [] }))));

      const element = root(await render(MspDashboardComponent));

      expect(element.querySelector('[data-test="trend-empty"]')).not.toBeNull();
      expect(element.querySelector('[data-test="trend-chart-stub"]')).toBeNull();
    });

    it('takes a KPI snapshot and reads the dashboard again', async () => {
      stubChart();
      const fixture = await render(MspDashboardComponent);

      (root(fixture).querySelector('[data-test="take-snapshot"]') as HTMLButtonElement).click();
      await fixture.whenStable();
      await wait(0);
      fixture.detectChanges();

      expect(api['takeKpiSnapshot']).toHaveBeenCalledTimes(1);
      expect(api['getDashboard']).toHaveBeenCalledTimes(2);
      expect(root(fixture).querySelector('[data-test="feedback"]')?.textContent).toContain(
        'MSP.UI.dashboard.snapshotTaken',
      );
    });

    it('shows the translated refusal when the dashboard cannot be read', async () => {
      stubChart();
      api['getDashboard'].mockReturnValue(
        throwError(
          () => new HttpErrorResponse({ status: 403, error: { code: 'forbidden_resource' } }),
        ),
      );

      const element = root(await render(MspDashboardComponent));

      expect(element.querySelector('[data-test="load-error"]')?.textContent).toContain(
        'MSP.ERR.forbidden_resource',
      );
    });
  });

  describe('contract detail', () => {
    it('shows the consumption bar and the full ledger with the reversed row marked', async () => {
      const element = root(await render(MspContractDetailComponent));

      expect(element.querySelector('[data-test="hours-bar"]')).not.toBeNull();
      expect(element.querySelector('[data-test="hours-balance"]')?.textContent).toContain(
        'MSP.UI.hours.balance',
      );
      expect(element.querySelectorAll('[data-test="ledger-row"]')).toHaveLength(2);
      expect(element.querySelectorAll('tr.reversed')).toHaveLength(1);
      // Only the movement that is not reversed offers the reversal.
      expect(element.querySelectorAll('[data-test="reverse-entry"]')).toHaveLength(1);
      expect(element.querySelector('[data-test="open-renew"]')).not.toBeNull();
      expect(element.querySelector('[data-test="renewal-preview"]')).not.toBeNull();
    });

    it('turns the bar to the low balance warning below the threshold', async () => {
      api['getContract'].mockReturnValue(
        of(wrap(contract('c-1', { is_low_balance: true, balance_hours: 4, consumed_percent: 96 }))),
      );

      const element = root(await render(MspContractDetailComponent));

      expect(element.querySelector('[data-test="hours-bar"]')?.getAttribute('data-status')).toBe(
        'active',
      );
      expect(element.querySelector('[data-test="hours-low"]')).not.toBeNull();
    });

    it('simulates the deduction live and writes the chain', async () => {
      const fixture = await render(MspContractDetailComponent);
      await wait(PREVIEW_WAIT_MS);
      fixture.detectChanges();

      expect(api['previewContractDeduction']).toHaveBeenCalledWith(
        'c-1',
        expect.objectContaining({ minutes: 60, priority: 'P3' }),
      );
      const steps = Array.from(
        root(fixture).querySelectorAll('[data-test="deduction-chain"] li'),
      ).map((item) => item.getAttribute('data-step'));
      expect(steps).toEqual(['raw', 'rounded', 'multiplier', 'deducted', 'balance']);
    });

    it('states that no hours would be deducted when no contract covers the ticket', async () => {
      api['previewContractDeduction'].mockReturnValue(
        of(wrap(preview({ covered: false, contract_id: null }))),
      );
      const fixture = await render(MspContractDetailComponent);
      await wait(PREVIEW_WAIT_MS);
      fixture.detectChanges();

      expect(root(fixture).querySelector('[data-test="not-covered"]')).not.toBeNull();
      expect(root(fixture).querySelector('[data-test="deduction-chain"]')).toBeNull();
    });

    it('generates the renewal quote', async () => {
      const fixture = await render(MspContractDetailComponent);

      (root(fixture).querySelector('[data-test="generate-renewal"]') as HTMLButtonElement).click();
      await fixture.whenStable();
      await wait(0);

      expect(api['createRenewalProposal']).toHaveBeenCalledWith('c-1');
    });
  });

  describe('distributor reconciliation', () => {
    interface ReconciliationApi {
      tab: { set(index: number): void };
      openRun(id: string): void;
      fixFinding(finding: unknown, action: string): Promise<void>;
    }

    async function openFindings() {
      const fixture = await render(MspReconciliationComponent);
      const screen = fixture.componentInstance as unknown as ReconciliationApi;
      screen.tab.set(1);
      screen.openRun('r-1');
      await fixture.whenStable();
      await wait(0);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture;
    }

    it('highlights the lines that lose money and shows the total leakage', async () => {
      const element = root(await openFindings());

      expect(element.querySelectorAll('[data-test="finding-row"]')).toHaveLength(3);
      expect(element.querySelectorAll('[data-test="finding-row"].finding-leak')).toHaveLength(2);
      expect(
        element.querySelector('[data-test="finding-row"][data-flag="matched"]')?.className,
      ).not.toContain('finding-leak');
      expect(element.querySelector('[data-test="summary-leakage"]')?.className).toContain(
        'kpi-alert',
      );
      // The flag is written out, not only coloured.
      expect(element.textContent).toContain('MSP.V.finding_flag.unbilled_seats');
    });

    it('offers the quick fix the finding suggests and sends it', async () => {
      const fixture = await openFindings();
      const buttons = root(fixture).querySelectorAll('[data-test="fix-finding"]');

      expect(buttons).toHaveLength(2);
      // The findings are listed by leakage, so the buttons are found by the fix they offer, not by position.
      const labels = Array.from(buttons).map((button) => button.textContent ?? '');
      const addSeats = labels.findIndex((label) => label.includes('MSP.UI.reconciliation.fix.add_seats'));
      expect(addSeats).toBeGreaterThanOrEqual(0);
      expect(labels.some((label) => label.includes('MSP.UI.reconciliation.fix.create_subscription'))).toBe(true);

      (buttons[addSeats] as HTMLButtonElement).click();
      await fixture.whenStable();
      await wait(0);

      expect(api['fixFinding']).toHaveBeenCalledWith('f-2', {
        action: 'add_seats',
        unit_price: 12,
      });
    });

    it('imports pasted rows into the invoice form', async () => {
      const fixture = await render(MspReconciliationComponent);
      const element = root(fixture);
      const area = element.querySelector('[data-test="csv-input"]') as HTMLTextAreaElement;
      area.value = 'M365-BP;ACME;12;9,50\nBKP-1;ACME;3;4';
      area.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      (element.querySelector('[data-test="import-csv"]') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(element.querySelectorAll('[data-test="line-row"]')).toHaveLength(2);
      expect(element.querySelector('[data-test="lines-total"]')?.textContent).toContain(
        'MSP.UI.reconciliation.total',
      );
    });
  });

  describe('ticket panel', () => {
    it('shows a clear paused indicator while the ticket waits for the customer', async () => {
      api['getTicketOverview'].mockReturnValue(
        of(
          wrap(
            ticketOverview({
              sla: sla({
                phase: 'paused',
                paused_at: '2028-06-02T10:00:00Z',
                snapshot: { ...sla().snapshot, phase: 'paused' },
              }),
            }),
          ),
        ),
      );

      const element = root(await render(MspTicketPanelComponent, { ticketId: 't-1' }));

      expect(element.querySelector('[data-test="sla-paused"]')?.textContent).toContain(
        'MSP.UI.ticket.paused',
      );
      expect(element.textContent).toContain('MSP.V.sla_phase.paused');
    });

    it('shows no paused indicator while the clock runs and lists the targets and the assets', async () => {
      const element = root(await render(MspTicketPanelComponent, { ticketId: 't-1' }));

      expect(element.querySelector('[data-test="sla-paused"]')).toBeNull();
      expect(element.querySelectorAll('[data-test="sla-target"]')).toHaveLength(2);
      expect(element.querySelector('[data-test="hours-bar"]')).not.toBeNull();
      expect(element.querySelector('[data-test="ticket-assets"]')).not.toBeNull();
    });

    it('previews the deduction of the minutes entered', async () => {
      const fixture = await render(MspTicketPanelComponent, { ticketId: 't-1' });
      await wait(PREVIEW_WAIT_MS);
      fixture.detectChanges();

      expect(api['previewTicketDeduction']).toHaveBeenCalledWith('t-1', 60, 'P1');
      expect(root(fixture).querySelector('[data-test="deduction-chain"]')).not.toBeNull();
    });

    it('stays hidden when the module is refused or missing', async () => {
      for (const status of [403, 404]) {
        api['getTicketOverview'].mockReturnValue(
          throwError(() => new HttpErrorResponse({ status })),
        );

        const element = root(await render(MspTicketPanelComponent, { ticketId: 't-1' }));

        expect(element.querySelector('[data-test="msp-ticket-panel"]'), String(status)).toBeNull();
      }
    });

    it('asks nothing when the user cannot read the module or the feature flag is off', async () => {
      permissions.canRead.mockReturnValue(false);
      let element = root(await render(MspTicketPanelComponent, { ticketId: 't-1' }));

      expect(element.querySelector('[data-test="msp-ticket-panel"]')).toBeNull();
      expect(api['getTicketOverview']).not.toHaveBeenCalled();

      permissions.canRead.mockReturnValue(true);
      localStorage.setItem('ff_feature_flags', JSON.stringify({ msp: false }));
      element = root(await render(MspTicketPanelComponent, { ticketId: 't-2' }));

      expect(element.querySelector('[data-test="msp-ticket-panel"]')).toBeNull();
      expect(api['getTicketOverview']).not.toHaveBeenCalled();
    });

    it('replaces the linked assets with the picked ones', async () => {
      const fixture = await render(MspTicketPanelComponent, { ticketId: 't-1' });
      await (
        fixture.componentInstance as unknown as { saveAssets(ids: string[]): Promise<void> }
      ).saveAssets(['a-1', 'a-2']);

      expect(api['setTicketAssets']).toHaveBeenCalledWith('t-1', { asset_ids: ['a-1', 'a-2'] });
    });
  });

  describe('seat change form', () => {
    it('asks for the pro-rata preview on every change and shows the breakdown', async () => {
      const loadPreview = vi.fn(() => of(wrap(seatPreview())));
      const fixture = await render(MspSeatChangeFormComponent, {
        subscription: subscription('s-1'),
        loadPreview,
      });
      const component = fixture.componentInstance as unknown as {
        onChange(change: { quantity?: number | null; date?: string }): void;
      };

      expect(root(fixture).querySelector('[data-test="preview-hint"]')).not.toBeNull();
      component.onChange({ quantity: 15 });
      await wait(PREVIEW_WAIT_MS);
      fixture.detectChanges();

      expect(loadPreview).toHaveBeenCalledWith(
        's-1',
        expect.objectContaining({ new_quantity: 15 }),
      );
      const element = root(fixture);
      expect(element.querySelector('[data-test="prorata-days"]')?.textContent).toContain('20/30');
      expect(element.querySelector('[data-test="prorata-gross"]')).not.toBeNull();
      expect(element.querySelector('[data-test="prorata-next"]')).not.toBeNull();

      component.onChange({ date: '2028-06-20' });
      await wait(PREVIEW_WAIT_MS);
      expect(loadPreview).toHaveBeenLastCalledWith('s-1', {
        new_quantity: 15,
        effective_date: '2028-06-20',
      });
    });

    it('does not ask for a preview of an unchanged quantity and shows the refusal of a bad one', async () => {
      const loadPreview = vi.fn(() =>
        throwError(
          () =>
            new HttpErrorResponse({
              status: 422,
              error: { code: 'effective_date_outside_period' },
            }),
        ),
      );
      const fixture = await render(MspSeatChangeFormComponent, {
        subscription: subscription('s-1'),
        loadPreview,
      });
      const component = fixture.componentInstance as unknown as {
        onChange(change: { quantity?: number | null }): void;
      };

      component.onChange({ quantity: 10 });
      await wait(PREVIEW_WAIT_MS);
      expect(loadPreview).not.toHaveBeenCalled();

      component.onChange({ quantity: 12 });
      await wait(PREVIEW_WAIT_MS);
      fixture.detectChanges();

      expect(root(fixture).querySelector('[data-test="preview-error"]')?.textContent).toContain(
        'MSP.ERR.effective_date_outside_period',
      );
      expect(
        (root(fixture).querySelector('[data-test="seat-submit"]') as HTMLButtonElement).disabled,
      ).toBe(true);
    });
  });

  describe('customer portal hours', () => {
    it('shows the balance bar and the detailed consumption ledger', async () => {
      const element = root(await render(PortalMspHoursComponent));

      expect(element.querySelectorAll('[data-test="portal-contract"]')).toHaveLength(1);
      expect(element.querySelector('[data-test="hours-bar"]')).not.toBeNull();
      expect(element.querySelectorAll('[data-test="portal-ledger-row"]')).toHaveLength(1);
      expect(element.querySelector('[data-test="portal-ledger-row"]')?.textContent).toContain(
        'TCK-77',
      );
      expect(portal['listLedger']).toHaveBeenCalledWith('c-1', 1);
    });

    it('shows the translated refusal when the provider has no MSP module', async () => {
      portal['getOverview'].mockReturnValue(
        throwError(
          () => new HttpErrorResponse({ status: 403, error: { code: 'forbidden_resource' } }),
        ),
      );

      const element = root(await render(PortalMspHoursComponent));

      expect(element.querySelector('[data-test="portal-error"]')).not.toBeNull();
      expect(element.querySelector('[data-test="portal-contract"]')).toBeNull();
    });
  });
});
