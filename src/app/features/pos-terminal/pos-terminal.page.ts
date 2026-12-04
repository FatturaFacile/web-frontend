import { Location } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  OnInit,
  signal,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { Router } from '@angular/router';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { I18nService } from '@core/i18n';
import { TranslatePipe } from '@shared';
import { PosBarcodeScannerService } from './pos-barcode-scanner';
import { PosCartPanelComponent } from './pos-cart-panel.component';
import { PosCartStore } from './pos-cart.store';
import { PosCashDrawerModalComponent } from './pos-cash-drawer-modal.component';
import { PosClosingWizardComponent } from './pos-closing-wizard.component';
import { PosCustomerModalComponent } from './pos-customer-modal.component';
import {
  buildCartMessage,
  POS_CUSTOMER_DISPLAY_ROUTE,
  PosCustomerDisplayChannel,
} from './pos-customer-display.channel';
import { centsToDecimal } from './pos-money';
import { PosLotChoice, PosLotPickerComponent } from './pos-lot-picker.component';
import { PosParkDetails, PosParkDialogComponent } from './pos-park-dialog.component';
import { PosParkedDrawerComponent } from './pos-parked-drawer.component';
import { exactCashCents, summarizePayments } from './pos-payment';
import { PosPaymentModalComponent } from './pos-payment-modal.component';
import { PosProductGridComponent, PosProductPick } from './pos-product-grid.component';
import { PosReceiptModalComponent } from './pos-receipt-modal.component';
import { PosSessionGateComponent } from './pos-session-gate.component';
import { PosSyncIndicatorComponent } from './pos-sync-indicator.component';
import { errorMessageOf, PosCheckoutResult, PosTerminalFacade } from './pos-terminal.facade';
import { PosCustomer, PosProduct } from './pos-terminal.models';
import { PosOfflineDbService } from './pos-offline-db.service';
import { PosXReportModalComponent } from './pos-x-report-modal.component';
import { documentIssues, matchShortcut } from './pos-util';

/**
 * `/pos`: the full-screen, touch and keyboard driven omnichannel terminal. It has no ERP chrome (the route is a public
 * page for the shell) and keeps working offline: the catalog, the shift and the sales come from IndexedDB.
 */
@Component({
  selector: 'app-pos-terminal-page',
  encapsulation: ViewEncapsulation.None,
  providers: [PosCartStore, PosTerminalFacade],
  host: { '(document:keydown)': 'onKeydown($event)' },
  imports: [
    NzBadgeModule,
    NzButtonModule,
    NzPopconfirmModule,
    NzSpinModule,
    NzTagModule,
    PosCartPanelComponent,
    PosCashDrawerModalComponent,
    PosClosingWizardComponent,
    PosCustomerModalComponent,
    PosLotPickerComponent,
    PosParkDialogComponent,
    PosParkedDrawerComponent,
    PosPaymentModalComponent,
    PosProductGridComponent,
    PosReceiptModalComponent,
    PosSessionGateComponent,
    PosSyncIndicatorComponent,
    PosXReportModalComponent,
    TranslatePipe,
  ],
  template: `
    <div class="pos-shell" data-testid="pos-shell">
      <header class="pos-header">
        <div class="brand">
          <i class="fa-solid fa-cash-register" aria-hidden="true"></i>
          @if (facade.terminal(); as terminal) {
            <strong data-testid="terminal-name">{{ terminal.name }}</strong>
            <nz-tag>{{ terminal.terminal_code }}</nz-tag>
            <nz-tag>{{ terminal.jurisdiction }}</nz-tag>
          } @else {
            <strong>{{ 'POSTERMINAL.UI.header.title' | translate }}</strong>
          }
        </div>

        <div class="tools">
          @if (facade.terminal() && facade.session()) {
            <button
              nz-button
              type="button"
              data-testid="open-display"
              (click)="openCustomerDisplay()"
            >
              <i class="fa-solid fa-display" aria-hidden="true"></i>
              {{ 'POSTERMINAL.UI.header.customerDisplay' | translate }}
            </button>
            <button
              nz-button
              type="button"
              data-testid="open-drawer"
              (click)="drawerOpen.set(true)"
            >
              <i class="fa-solid fa-vault" aria-hidden="true"></i>
              {{ 'POSTERMINAL.UI.header.drawer' | translate }}
            </button>
            <button
              nz-button
              type="button"
              data-testid="open-xreport"
              (click)="xReportOpen.set(true)"
            >
              <i class="fa-solid fa-receipt" aria-hidden="true"></i>
              {{ 'POSTERMINAL.UI.header.xReport' | translate }}
            </button>
            <button
              nz-button
              type="button"
              data-testid="open-parked"
              (click)="parkedOpen.set(true)"
            >
              <i class="fa-solid fa-pause" aria-hidden="true"></i>
              {{ 'POSTERMINAL.UI.header.parked' | translate }}
              <nz-badge
                [nzCount]="facade.parked().length"
                [nzShowZero]="false"
                class="badge"
                data-testid="parked-count"
              />
            </button>
            <button
              nz-button
              nzDanger
              type="button"
              data-testid="open-closing"
              (click)="closingOpen.set(true)"
            >
              <i class="fa-solid fa-lock" aria-hidden="true"></i>
              {{ 'POSTERMINAL.UI.header.closeShift' | translate }}
            </button>
          }
          <app-pos-sync-indicator />
          <button
            nz-button
            type="button"
            data-testid="exit-pos"
            [attr.aria-label]="'POSTERMINAL.UI.header.exit' | translate"
            (click)="exit()"
          >
            <i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i>
          </button>
        </div>
      </header>

      <main class="pos-body" id="main-content">
        <nz-spin [nzSpinning]="facade.loading()" class="spin">
          @if (facade.terminal() && facade.session(); as _session) {
            <div class="sales">
              <section class="catalog">
                <app-pos-product-grid
                  #grid
                  (picked)="onPicked($event)"
                  (notFound)="onNotFound($event)"
                />
              </section>
              <aside class="cart">
                <app-pos-cart-panel
                  (customerRequested)="customerOpen.set(true)"
                  (labelRequested)="parkDialogOpen.set(true)"
                  (parkRequested)="park()"
                  (clearRequested)="clearCart()"
                  (checkoutRequested)="openPayment()"
                  (quickCashRequested)="quickCash()"
                />
              </aside>
            </div>
          } @else {
            <app-pos-session-gate />
          }
        </nz-spin>
      </main>
    </div>

    <app-pos-customer-modal
      [open]="customerOpen()"
      (selected)="onCustomerSelected($event)"
      (closed)="customerOpen.set(false)"
    />
    <app-pos-payment-modal
      [open]="paymentOpen()"
      (completed)="onCompleted($event)"
      (closed)="closePayment()"
    />
    <app-pos-receipt-modal [result]="receipt()" (closed)="closeReceipt()" />
    <app-pos-park-dialog
      [open]="parkDialogOpen()"
      [initial]="{ note: cart.note(), tableLabel: cart.tableLabel() }"
      (confirmed)="saveLabel($event)"
      (cancelled)="parkDialogOpen.set(false)"
    />
    <app-pos-parked-drawer
      [open]="parkedOpen()"
      (closed)="parkedOpen.set(false)"
      (resumed)="parkedOpen.set(false)"
    />
    <app-pos-cash-drawer-modal [open]="drawerOpen()" (closed)="drawerOpen.set(false)" />
    <app-pos-x-report-modal [open]="xReportOpen()" (closed)="xReportOpen.set(false)" />
    <app-pos-closing-wizard [open]="closingOpen()" (closed)="closingOpen.set(false)" />
    <app-pos-lot-picker
      [product]="lotProduct()"
      (chosen)="onLotChosen($event)"
      (cancelled)="lotProduct.set(null)"
    />
  `,
  styles: `
    app-pos-terminal-page {
      display: block;
    }
    .pos-shell {
      position: fixed;
      inset: 0;
      display: flex;
      flex-direction: column;
      background: var(--ant-color-bg-layout, #f5f5f5);
      color: var(--ant-color-text, rgba(0, 0, 0, 0.88));
      overflow: hidden;
    }
    .pos-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 8px 16px;
      background: var(--ant-color-bg-container, #fff);
      border-bottom: 1px solid var(--ant-color-border-secondary, #f0f0f0);
    }
    .pos-header .brand,
    .pos-header .tools {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .pos-header button {
      min-height: 40px;
    }
    .pos-body {
      flex: 1;
      min-height: 0;
    }
    .pos-body .spin,
    .pos-body .spin .ant-spin-container {
      height: 100%;
    }
    .pos-body .sales {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 440px;
      gap: 12px;
      height: 100%;
      padding: 12px;
    }
    .pos-body .catalog,
    .pos-body .cart {
      min-height: 0;
      padding: 12px;
      background: var(--ant-color-bg-container, #fff);
      border-radius: 8px;
    }
    .pos-body .cart {
      overflow-y: auto;
    }
    @media (max-width: 900px) {
      .pos-body .sales {
        grid-template-columns: 1fr;
        grid-template-rows: 1fr 1fr;
      }
    }
    @media print {
      .pos-shell,
      .ant-modal-mask,
      .ant-drawer,
      .ant-message {
        display: none !important;
      }
      .ant-modal-wrap:not(.pos-print-wrap):not(.pos-receipt-wrap) {
        display: none !important;
      }
      .pos-print-wrap,
      .pos-receipt-wrap {
        position: static !important;
        overflow: visible !important;
      }
      .pos-print-wrap .ant-modal,
      .pos-receipt-wrap .ant-modal {
        position: static !important;
        width: 100% !important;
        max-width: none !important;
        box-shadow: none !important;
        top: 0 !important;
      }
    }
  `,
})
export class PosTerminalPageComponent implements OnInit {
  protected readonly facade = inject(PosTerminalFacade);
  protected readonly cart = inject(PosCartStore);
  private readonly db = inject(PosOfflineDbService);
  private readonly display = inject(PosCustomerDisplayChannel);
  private readonly scanner = inject(PosBarcodeScannerService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly destroyRef = inject(DestroyRef);

  private readonly grid = viewChild<PosProductGridComponent>('grid');

  protected readonly customerOpen = signal(false);
  protected readonly paymentOpen = signal(false);
  protected readonly receipt = signal<PosCheckoutResult | null>(null);
  protected readonly parkDialogOpen = signal(false);
  protected readonly parkedOpen = signal(false);
  protected readonly drawerOpen = signal(false);
  protected readonly xReportOpen = signal(false);
  protected readonly closingOpen = signal(false);
  protected readonly lotProduct = signal<PosProduct | null>(null);
  private pendingBarcode: string | null = null;
  private busy = false;

  private readonly overlayOpen = computed(
    () =>
      this.customerOpen() ||
      this.paymentOpen() ||
      this.receipt() !== null ||
      this.parkDialogOpen() ||
      this.parkedOpen() ||
      this.drawerOpen() ||
      this.xReportOpen() ||
      this.closingOpen() ||
      this.lotProduct() !== null,
  );

  /** The customer screen follows the cart, except while a payment prompt or the thank-you screen is shown. */
  private readonly publishCart = effect(() => {
    const locked = this.paymentOpen() || this.receipt() !== null;
    const lines = this.cart.lines();
    const totals = this.cart.totals();
    const customer = this.cart.customer();
    const selected = this.cart.selectedKey();
    if (locked || !this.facade.session()) {
      return;
    }
    this.display.publish(
      lines.length === 0
        ? { type: 'idle' }
        : buildCartMessage(
            lines,
            totals,
            this.facade.currency(),
            customer?.display_name ?? null,
            selected,
          ),
    );
  });

  /** Keeps the cart in progress in IndexedDB so a reload while offline loses nothing. */
  private readonly persistDraft = effect(() => {
    this.cart.lines();
    this.cart.customer();
    this.cart.documentType();
    this.cart.note();
    this.cart.tableLabel();
    if (this.facade.terminal()) {
      void this.facade.persistDraft();
    }
  });

  /** A shift left in closing control (for example after a reload) goes straight back to the counting. */
  private readonly resumeClosing = effect(() => {
    if (this.facade.session()?.status === 'closing_control') {
      this.closingOpen.set(true);
    }
  });

  ngOnInit(): void {
    this.display.connect(true);
    void this.facade.init();

    const stop = this.scanner.listen((code) => {
      if (this.facade.session()?.status === 'open' && !this.overlayOpen()) {
        this.addByBarcode(code);
      }
    });
    this.destroyRef.onDestroy(() => {
      stop();
      this.display.disconnect();
    });
  }

  // --- Keyboard ---

  protected onKeydown(event: KeyboardEvent): void {
    if (this.facade.session()?.status !== 'open') {
      return;
    }
    const action = matchShortcut(this.facade.shortcuts(), event);
    if (action === null) {
      return;
    }

    if (action === 'cancel') {
      if (!this.closeOverlays()) {
        this.cart.select(null);
      }
      return;
    }

    event.preventDefault();
    if (this.overlayOpen()) {
      return;
    }

    switch (action) {
      case 'search':
        this.grid()?.focus();
        break;
      case 'customer':
        this.customerOpen.set(true);
        break;
      case 'park':
        void this.park();
        break;
      case 'split_payment':
        this.openPayment();
        break;
      case 'quick_cash':
        void this.quickCash();
        break;
    }
  }

  /** Closes the topmost overlay; false when none was open. */
  private closeOverlays(): boolean {
    if (this.lotProduct() !== null) {
      this.lotProduct.set(null);
    } else if (this.receipt() !== null) {
      this.closeReceipt();
    } else if (this.paymentOpen()) {
      this.closePayment();
    } else if (this.customerOpen()) {
      this.customerOpen.set(false);
    } else if (this.parkDialogOpen()) {
      this.parkDialogOpen.set(false);
    } else if (this.parkedOpen()) {
      this.parkedOpen.set(false);
    } else if (this.drawerOpen()) {
      this.drawerOpen.set(false);
    } else if (this.xReportOpen()) {
      this.xReportOpen.set(false);
    } else {
      return false;
    }
    return true;
  }

  // --- Products ---

  protected onPicked(pick: PosProductPick): void {
    this.addProduct(pick.product, pick.barcode);
  }

  protected onNotFound(_code: string): void {
    this.message.warning(this.i18n.translate('POSTERMINAL.UI.grid.notFound'));
  }

  /** Instant barcode lookup in the in-memory index (hardware scanner and the bar share this path). */
  private addByBarcode(code: string): void {
    const product = this.db.findByBarcode(code);
    if (!product) {
      this.message.warning(this.i18n.translate('POSTERMINAL.UI.grid.notFound'));
      return;
    }
    this.addProduct(product, code);
  }

  private addProduct(product: PosProduct, barcode: string | null): void {
    if (product.tracking_type !== 'none') {
      this.pendingBarcode = barcode;
      this.lotProduct.set(product);
      return;
    }
    this.cart.addProduct(product, { barcode });
  }

  protected onLotChosen(choice: PosLotChoice): void {
    const product = this.lotProduct();
    this.lotProduct.set(null);
    if (product) {
      this.cart.addProduct(product, {
        barcode: this.pendingBarcode,
        lot: choice.lot,
        serial: choice.serial,
      });
    }
    this.pendingBarcode = null;
  }

  protected onCustomerSelected(customer: PosCustomer): void {
    this.cart.setCustomer(customer);
    this.customerOpen.set(false);
  }

  // --- Cart actions ---

  protected clearCart(): void {
    this.cart.clear();
  }

  protected saveLabel(details: PosParkDetails): void {
    this.cart.setNote(details.note);
    this.cart.setTableLabel(details.tableLabel);
    this.parkDialogOpen.set(false);
  }

  /** One tap: the cart goes to the parked list (with its table / note, if any) and the cart is empty again. */
  protected async park(): Promise<void> {
    if (this.cart.isEmpty() || this.busy) {
      return;
    }
    this.busy = true;
    try {
      await this.facade.park(this.cart.note(), this.cart.tableLabel());
      this.message.success(this.i18n.translate('POSTERMINAL.UI.park.done'));
    } finally {
      this.busy = false;
    }
  }

  // --- Checkout ---

  private issues(): string[] {
    return documentIssues(this.cart.documentType(), this.cart.customer());
  }

  protected openPayment(): void {
    if (this.cart.isEmpty()) {
      return;
    }
    if (this.issues().length > 0) {
      this.message.warning(this.i18n.translate('POSTERMINAL.UI.issue.' + this.issues()[0]));
      return;
    }
    this.paymentOpen.set(true);
  }

  protected closePayment(): void {
    this.paymentOpen.set(false);
  }

  /** F12: the whole amount in exact cash, no modal. */
  protected async quickCash(): Promise<void> {
    if (this.cart.isEmpty() || this.busy) {
      return;
    }
    if (this.issues().length > 0) {
      this.message.warning(this.i18n.translate('POSTERMINAL.UI.issue.' + this.issues()[0]));
      return;
    }

    this.busy = true;
    try {
      const gross = this.cart.totals().total_gross_cents;
      const rounding = this.facade.cashRounding();
      const entries = [
        {
          id: 'quick-cash',
          tender_type: 'cash' as const,
          amount_cents: exactCashCents(gross, rounding),
        },
      ];
      const result = await this.facade.checkout(
        entries,
        summarizePayments(gross, entries, rounding),
      );
      this.onCompleted(result);
    } catch (error) {
      this.message.error(errorMessageOf(error) ?? this.i18n.translate('POSTERMINAL.UI.pay.failed'));
    } finally {
      this.busy = false;
    }
  }

  protected onCompleted(result: PosCheckoutResult): void {
    this.paymentOpen.set(false);
    this.receipt.set(result);
    this.display.publish({
      type: 'thanks',
      currency: result.currency,
      total: centsToDecimal(result.summary.payable_cents),
      change: centsToDecimal(result.summary.change_cents),
      qr_bill_url: result.qrBillUrl,
    });
  }

  protected closeReceipt(): void {
    this.receipt.set(null);
    this.grid()?.focus();
  }

  // --- Header ---

  protected openCustomerDisplay(): void {
    const url = this.location.prepareExternalUrl(POS_CUSTOMER_DISPLAY_ROUTE);
    window.open(url, 'ff-pos-customer-display', 'popup=yes,width=1024,height=768');
  }

  protected exit(): void {
    void this.router.navigateByUrl('/dashboard');
  }
}
