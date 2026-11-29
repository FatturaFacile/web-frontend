import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ElectronicsRepairApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import {
  board,
  buyback,
  claim,
  dealer,
  labels,
  loaner,
  lookup,
  order,
  part,
  publicQuote,
  publicTicket,
  reference,
  stats,
  ticket,
  translateSpy,
  unclaimed,
  variant,
  wrap,
} from './electronics-repair.testing';
import { fillChecklist } from './electronics-repair.util';
import { RepairBoardComponent } from './repair-board.component';
import { RepairIntakeComponent } from './repair-intake.component';
import { RepairNetworkComponent } from './repair-network.component';
import { RepairPartsComponent } from './repair-parts.component';
import { RepairPublicTrackingComponent } from './repair-public-tracking.component';

describe('electronics repair screens', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    const overdue = ticket('1', {
      promised_minutes: 30,
      estimated_completion_at: '2020-01-01T00:00:00+00:00',
      esd_tray_number: '7',
      loaner_label: 'Loaner A',
    });
    const express = ticket('2', {
      promised_minutes: 45,
      estimated_completion_at: new Date(Date.now() + 40 * 60_000).toISOString(),
    });
    api = {
      getReference: vi.fn(() => of(wrap(reference()))),
      listLoaners: vi.fn(() => of(wrap([loaner('l-1'), loaner('l-2', { available: false })]))),
      listDealers: vi.fn(() => of(wrap([dealer('d-1')]))),
      lookup: vi.fn(() => of(wrap(lookup()))),
      createTicket: vi.fn(() => of(wrap({ ticket: ticket('1'), labels: labels() }))),
      getBoard: vi.fn(() => of(wrap(board({ in_progress: [overdue, express], ready_for_pickup: [ticket('3', { status: 'ready_for_pickup' })] })))),
      getStats: vi.fn(() => of(wrap(stats()))),
      getTicket: vi.fn((id: string) => of(wrap(ticket(id, { parts: [part('p-1')] })))),
      getWipeLogs: vi.fn(() => of(wrap([]))),
      moveTicket: vi.fn(() => of(wrap(ticket('1')))),
      fitPart: vi.fn(() => of(wrap(part('p-2')))),
      flagDefective: vi.fn(() => of(wrap(claim('1')))),
      completeTicket: vi.fn(() => of(wrap({ ticket: ticket('1', { status: 'ready_for_pickup' }), notified: true, failed_points: [] }))),
      deliverTicket: vi.fn(() => of(wrap({ ticket: ticket('3', { status: 'delivered', credentials_held: false }), wipe: null }))),
      listVariants: vi.fn(() => of(wrap([variant('v-1'), variant('v-2', { sku: 'LOW', low_stock: true, stock_quantity: 1 })]))),
      listClaims: vi.fn(() => of(wrap([claim('1')]))),
      saveVariant: vi.fn(() => of(wrap(variant('v-3')))),
      adjustStock: vi.fn(() => of(wrap(variant('v-1')))),
      updateClaim: vi.fn(() => of(wrap(claim('1', { status: 'SHIPPED' })))),
      listDealerOrders: vi.fn(() => of(wrap([order('1'), order('2', { status: 'BILLED' })]))),
      listUnclaimed: vi.fn(() => of(wrap([unclaimed('9')]))),
      listBuybacks: vi.fn(() => of(wrap([buyback('1')]))),
      getBilling: vi.fn(() => of(wrap({ month: '2028-02', dealers: [] }))),
      saveDealer: vi.fn(() => of(wrap(dealer('d-2')))),
      setDealerOrderStatus: vi.fn(() => of(wrap(order('1', { status: 'COMPLETED' })))),
      submitDealerOrder: vi.fn(() => of(wrap(order('3')))),
      getPublicTicket: vi.fn(() => of(wrap(publicTicket()))),
      getPublicQuote: vi.fn(() => of(wrap(publicQuote()))),
      answerPublicQuote: vi.fn(() => of(wrap(publicQuote({ status: 'approved' })))),
      publicQuotePhotoUrl: vi.fn((token: string) => `/photo/${token}`),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ElectronicsRepairApiService, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ token: 'track-1' }),
              queryParamMap: convertToParamMap({ quote: 'quote-token' }),
            },
          },
        },
        { provide: TranslateService, useValue: translateSpy() },
        provideNzIcons(icons),
      ],
    });
  });

  async function render<T>(component: new () => T) {
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  const q = (root: HTMLElement, selector: string) => root.querySelector(selector) as HTMLElement | null;
  const text = (root: HTMLElement) => root.textContent ?? '';

  describe('express intake', () => {
    it('checks the IMEI on the spot and fills brand and model from the TAC lookup', async () => {
      const fixture = await render(RepairIntakeComponent);
      const root = fixture.nativeElement as HTMLElement;

      fixture.componentInstance.imeiRaw.set('490154203237519');
      fixture.detectChanges();
      expect(q(root, '[data-test="imei-bad"]')).not.toBeNull();
      expect(api['lookup']).not.toHaveBeenCalled();

      fixture.componentInstance.imeiRaw.set('490154203237518');
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(q(root, '[data-test="imei-ok"]')).not.toBeNull();
      expect(api['lookup']).toHaveBeenCalledWith('490154203237518');
      expect(fixture.componentInstance.brand()).toBe('Apple');
      expect(fixture.componentInstance.model()).toBe('iPhone 13');
      expect(q(root, '[data-test="tac"]')?.textContent).toContain('49015420');
    });

    it('shows the quality tiers side by side with the live stock and prices the quote from the pick', async () => {
      const fixture = await render(RepairIntakeComponent);
      const root = fixture.nativeElement as HTMLElement;
      fixture.componentInstance.imeiRaw.set('490154203237518');
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(q(root, '[data-test="tier-OEM_ServicePack"]')).not.toBeNull();
      expect(q(root, '[data-test="tier-SoftOLED"]')).not.toBeNull();
      expect(q(root, '[data-test="tier-InCell_Aftermarket"]')?.hasAttribute('disabled')).toBe(true);

      q(root, '[data-test="tier-SoftOLED"]')?.click();
      fixture.detectChanges();

      expect(fixture.componentInstance.quoted()).toBe(89);
      expect(q(root, '[data-test="tier-SoftOLED"]')?.classList.contains('selected')).toBe(true);
    });

    it('warns about an active iCloud lock and shows the auto-wipe badge', async () => {
      const fixture = await render(RepairIntakeComponent);
      const root = fixture.nativeElement as HTMLElement;

      fixture.componentInstance.fmi.set('ON');
      fixture.detectChanges();

      expect(q(root, '[data-test="fmi-warning"]')).not.toBeNull();
      expect(q(root, '[data-test="gdpr-badge"]')).not.toBeNull();
    });

    it('blocks the submit until the identifier, the customer, the checklist and the signature are there', async () => {
      const fixture = await render(RepairIntakeComponent);
      const component = fixture.componentInstance;

      expect(component.blocker()).toBe('erepair.blocker.imei');
      component.imeiRaw.set('490154203237518');
      expect(component.blocker()).toBe('erepair.blocker.customer');
      component.customerName.set('Marta Rossi');
      expect(component.blocker()).toBe('erepair.blocker.checklist');
      component.checklist.set(fillChecklist('ok'));
      expect(component.blocker()).toBe('erepair.blocker.signature');
      component.signature.set('data:image/png;base64,AA');

      expect(component.canSubmit()).toBe(true);
    });

    it('needs the no-warranty waiver for a liquid damage and takes an untestable device without checklist', async () => {
      const fixture = await render(RepairIntakeComponent);
      const component = fixture.componentInstance;
      component.imeiRaw.set('490154203237518');
      component.customerName.set('Marta Rossi');
      component.signature.set('data:image/png;base64,AA');

      component.untestable.set(true);
      expect(component.canSubmit()).toBe(true);

      component.damage.set('LIQUID');
      expect(component.blocker()).toBe('erepair.blocker.liquid');
      component.liquid.set(true);
      expect(component.canSubmit()).toBe(true);
    });

    it('refuses a pattern that is too short', async () => {
      const fixture = await render(RepairIntakeComponent);
      const component = fixture.componentInstance;
      component.imeiRaw.set('490154203237518');
      component.customerName.set('Marta Rossi');
      component.checklist.set(fillChecklist('ok'));
      component.signature.set('data:image/png;base64,AA');
      component.pattern.set([0, 1, 2]);

      expect(component.blocker()).toBe('erepair.blocker.pattern');
    });

    it('sends the pattern only in pattern mode and the PIN only in PIN mode, then shows the labels', async () => {
      const fixture = await render(RepairIntakeComponent);
      const component = fixture.componentInstance;
      component.imeiRaw.set('490154203237518');
      component.customerName.set('Marta Rossi');
      component.checklist.set(fillChecklist('ok'));
      component.signature.set('data:image/png;base64,AA');
      component.pattern.set([0, 1, 2, 5]);
      component.passcode.set('1234');
      component.express.set(true);
      component.promised.set(30);

      expect(component.buildPayload()).toMatchObject({ pattern: [0, 1, 2, 5], passcode: null, promised_minutes: 30, auto_wipe_on_pickup: true });
      component.credentialMode.set('pin');
      expect(component.buildPayload()).toMatchObject({ pattern: null, passcode: '1234' });

      fixture.detectChanges();
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-test="submit"]')?.click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(api['createTicket']).toHaveBeenCalledTimes(1);
      const root = fixture.nativeElement as HTMLElement;
      expect(q(root, '[data-test="intake-result"]')).not.toBeNull();
      expect(q(root, '[data-test="label-esd"]')?.textContent).toContain('7');
      expect(q(root, '[data-test="label-receipt"]')).not.toBeNull();
    });

    it('shows the translated refusal of the API', async () => {
      api['createTicket'].mockReturnValueOnce(
        throwError(() => ({ status: 422, error: { code: 'invalid_imei' } })),
      );
      const fixture = await render(RepairIntakeComponent);
      const component = fixture.componentInstance;
      component.imeiRaw.set('490154203237518');
      component.customerName.set('Marta Rossi');
      component.checklist.set(fillChecklist('ok'));
      component.signature.set('data:image/png;base64,AA');

      fixture.detectChanges();
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-test="submit"]')?.click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(q(fixture.nativeElement, '[data-test="intake-result"]')).toBeNull();
      expect(component.feedback()?.type).toBe('error');
    });
  });

  describe('technician board', () => {
    it('shows the columns with the tickets, the ESD tray, the loaner and the figures', async () => {
      const root = (await render(RepairBoardComponent)).nativeElement as HTMLElement;

      expect(root.querySelectorAll('.er-column')).toHaveLength(6);
      expect(q(root, '[data-test="column-in_progress"]')?.querySelectorAll('.er-card')).toHaveLength(2);
      expect(q(root, '[data-test="ticket-RP-2028-000001"] [data-test="tray"]')?.textContent).toContain('7');
      expect(q(root, '[data-test="ticket-RP-2028-000001"] [data-test="loaner-tag"]')?.textContent).toContain('Loaner A');
      expect(q(root, '[data-test="stats"]')).not.toBeNull();
    });

    it('marks an overdue express repair and counts down the others', async () => {
      const root = (await render(RepairBoardComponent)).nativeElement as HTMLElement;

      expect(q(root, '[data-test="ticket-RP-2028-000001"] [data-test="overdue"]')).not.toBeNull();
      expect(q(root, '[data-test="ticket-RP-2028-000002"] [data-test="countdown"]')).not.toBeNull();
    });

    it('opens the ticket in the drawer with its parts and the wipe audit trail', async () => {
      const fixture = await render(RepairBoardComponent);
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-test="open-RP-2028-000001"]')?.click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(api['getTicket']).toHaveBeenCalledWith('1');
      expect(api['getWipeLogs']).toHaveBeenCalledWith('1');
      const body = document.body;
      expect(q(body, '[data-test="detail-status"]')?.textContent).toContain('erepair.status.in_progress');
      expect(q(body, '[data-test="credentials-held"]')).not.toBeNull();
      expect(q(body, '[data-test="parts-table"]')?.textContent).toContain('Display iPhone 13');
    });

    it('fits the scanned part on the open ticket', async () => {
      const fixture = await render(RepairBoardComponent);
      const component = fixture.componentInstance as unknown as {
        open(t: unknown): Promise<void>;
        fit(t: unknown): Promise<void>;
        scanCode: { set(v: string): void };
        scanQty: { set(v: number): void };
      };
      await component.open(ticket('1'));
      component.scanCode.set('8001234567890');
      component.scanQty.set(2);

      await component.fit(ticket('1'));

      expect(api['fitPart']).toHaveBeenCalledWith('1', { barcode: '8001234567890', quantity: 2, serial_or_batch: null });
    });

    it('completes the repair with the checklist and hands the device over with the wipe confirmation', async () => {
      const fixture = await render(RepairBoardComponent);
      const component = fixture.componentInstance as unknown as {
        complete(t: unknown): Promise<void>;
        deliver(t: unknown): Promise<void>;
        qcResults: { set(v: unknown): void };
        canComplete(): boolean;
        feedback(): { type: string; key: string } | null;
      };

      expect(component.canComplete()).toBe(false);
      component.qcResults.set(fillChecklist('ok'));
      expect(component.canComplete()).toBe(true);

      await component.complete(ticket('1'));
      expect(api['completeTicket']).toHaveBeenCalledWith('1', expect.objectContaining({ results: fillChecklist('ok') }));
      expect(component.feedback()?.key).toBe('erepair.message.ticketReady');

      await component.deliver(ticket('3', { status: 'ready_for_pickup' }));
      expect(api['deliverTicket']).toHaveBeenCalledWith('3');
      expect(component.feedback()?.key).toBe('erepair.message.ticketDelivered');
    });

    it('moves a card to another column', async () => {
      const fixture = await render(RepairBoardComponent);
      const component = fixture.componentInstance as unknown as { move(t: unknown, s: string | null): Promise<void> };

      await component.move(ticket('1'), 'waiting_parts');
      await component.move(ticket('1'), null);

      expect(api['moveTicket']).toHaveBeenCalledTimes(1);
      expect(api['moveTicket']).toHaveBeenCalledWith('1', 'waiting_parts');
    });
  });

  describe('parts', () => {
    it('lists the part variants with the stock colour and the RMA claims', async () => {
      const root = (await render(RepairPartsComponent)).nativeElement as HTMLElement;

      expect(q(root, '[data-test="variants"]')?.textContent).toContain('erepair.tier.SoftOLED');
      expect(q(root, '[data-test="variant-LOW"]')).not.toBeNull();
    });

    it('creates a variant and receives stock', async () => {
      const fixture = await render(RepairPartsComponent);
      const component = fixture.componentInstance as unknown as {
        edit(v: unknown): void;
        patch(v: unknown): void;
        save(): Promise<void>;
        receive(v: unknown): void;
        delta: { set(v: number): void };
        confirmReceive(): Promise<void>;
        advance(c: unknown, s: string): Promise<void>;
      };

      component.edit(null);
      component.patch({ sku: 'NEW-1', part_name: 'Battery', device_model: 'iPhone 13' });
      await component.save();
      expect(api['saveVariant']).toHaveBeenCalledWith(expect.objectContaining({ sku: 'NEW-1', quality_tier: 'OEM_ServicePack' }), undefined);

      component.receive(variant('v-1'));
      component.delta.set(5);
      await component.confirmReceive();
      expect(api['adjustStock']).toHaveBeenCalledWith('v-1', 5);

      await component.advance(claim('1'), 'SHIPPED');
      expect(api['updateClaim']).toHaveBeenCalledWith('1', { status: 'SHIPPED' });
    });
  });

  describe('network', () => {
    it('lists the partner shops and their orders', async () => {
      const root = (await render(RepairNetworkComponent)).nativeElement as HTMLElement;

      expect(q(root, '[data-test="dealer-Shop d-1"]')?.textContent).toContain('erepair.priceTier.SILVER');
      expect(q(root, '[data-test="dealer-orders"]')?.textContent).toContain('DO-2028-000001');
    });

    it('submits a level 3 order for a partner shop and moves it forward', async () => {
      const fixture = await render(RepairNetworkComponent);
      const component = fixture.componentInstance as unknown as {
        startOrder(d: unknown): void;
        patchOrder(c: unknown): void;
        submitOrder(): Promise<void>;
        setStatus(id: string, s: string): Promise<void>;
      };

      component.startOrder(dealer('d-1'));
      component.patchOrder({ device_label: 'iPhone 11 board', service_type: 'CPU_REBALLING' });
      await component.submitOrder();
      await component.setStatus('1', 'COMPLETED');

      expect(api['submitDealerOrder']).toHaveBeenCalledWith('d-1', expect.objectContaining({ service_type: 'CPU_REBALLING', device_label: 'iPhone 11 board' }));
      expect(api['setDealerOrderStatus']).toHaveBeenCalledWith('1', 'COMPLETED');
    });

    it('lets the shop dispose of an unclaimed device and records a buyback only with a valid IMEI', async () => {
      api['moveTicket'] = vi.fn(() => of(wrap(ticket('9'))));
      api['recordBuyback'] = vi.fn(() => of(wrap(buyback('2'))));
      const fixture = await render(RepairNetworkComponent);
      const component = fixture.componentInstance as unknown as {
        abandon(i: unknown): Promise<void>;
        newBuyback(): void;
        patchBuyback(c: unknown): void;
        buybackValid(): boolean;
        saveBuyback(): Promise<void>;
      };

      await component.abandon(unclaimed('9'));
      expect(api['moveTicket']).toHaveBeenCalledWith('9', 'abandoned');

      component.newBuyback();
      component.patchBuyback({ seller_name: 'Anna', imei_or_serial: '490154203237519', purchase_price: 90 });
      expect(component.buybackValid()).toBe(false);
      component.patchBuyback({ imei_or_serial: '490154203237518' });
      expect(component.buybackValid()).toBe(true);
      await component.saveBuyback();
      expect(api['recordBuyback']).toHaveBeenCalledWith(expect.objectContaining({ imei_or_serial: '490154203237518', purchase_price: 90 }));
    });
  });

  describe('public tracking page', () => {
    it('shows the progress, the express countdown and the wipe notice from the token of the QR code', async () => {
      const root = (await render(RepairPublicTrackingComponent)).nativeElement as HTMLElement;

      expect(api['getPublicTicket']).toHaveBeenCalledWith('track-1');
      expect(q(root, '[data-test="ticket-number"]')?.textContent).toContain('RP-2028-000001');
      expect(q(root, '[data-test="status"]')?.textContent).toContain('erepair.status.in_progress');
      expect(q(root, '[data-test="remaining"]')).not.toBeNull();
      expect(q(root, '[data-test="wipe-notice"]')).not.toBeNull();
    });

    it('shows the microscope finding with its photo and answers with one click', async () => {
      const fixture = await render(RepairPublicTrackingComponent);
      const root = fixture.nativeElement as HTMLElement;

      expect(api['getPublicQuote']).toHaveBeenCalledWith('quote-token');
      expect(q(root, '[data-test="quote"]')?.textContent).toContain('Torn display flex cable');
      expect(q(root, '[data-test="quote-photo"]')?.getAttribute('src')).toBe('/photo/quote-token');

      q(root, '[data-test="approve"]')?.click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(api['answerPublicQuote']).toHaveBeenCalledWith('quote-token', true);
      expect(q(root, '[data-test="quote-answered"]')?.textContent).toContain('erepair.quoteStatus.approved');
      expect(q(root, '[data-test="approve"]')).toBeNull();
    });

    it('offers no answer for an expired link', async () => {
      api['getPublicQuote'].mockReturnValueOnce(of(wrap(publicQuote({ expired: true }))));
      const root = (await render(RepairPublicTrackingComponent)).nativeElement as HTMLElement;

      expect(q(root, '[data-test="quote-expired"]')).not.toBeNull();
      expect(q(root, '[data-test="approve"]')).toBeNull();
    });

    it('confirms the wipe and the pickup details once the device is ready', async () => {
      api['getPublicTicket'].mockReturnValueOnce(
        of(wrap(publicTicket({ status: 'ready_for_pickup', ready_at: '2028-02-02T10:00:00+00:00', balance_due: '120.00', seconds_remaining: null, credentials_wiped: true }))),
      );
      api['getPublicQuote'] = vi.fn(() => of(wrap(publicQuote({ status: 'approved' }))));
      const root = (await render(RepairPublicTrackingComponent)).nativeElement as HTMLElement;

      expect(q(root, '[data-test="ready"]')).not.toBeNull();
      expect(q(root, '[data-test="wiped"]')).not.toBeNull();
      expect(q(root, '[data-test="remaining"]')).toBeNull();
    });

    it('says the page does not exist for an unknown token', async () => {
      api['getPublicTicket'].mockReturnValueOnce(throwError(() => ({ status: 404, error: { code: 'ticket_not_found' } })));
      const root = (await render(RepairPublicTrackingComponent)).nativeElement as HTMLElement;

      expect(q(root, '[data-test="not-found"]')).not.toBeNull();
      expect(text(root)).not.toContain('RP-2028');
    });
  });
});
