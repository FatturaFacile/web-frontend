import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { debounceTime, interval, Subject, Subscription, switchMap, takeWhile } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzQRCodeModule } from 'ng-zorro-antd/qr-code';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  FiscalPrintersApiService,
  FpDevice,
  FpReceipt,
  FpReceiptLine,
  FpReceiptPreview,
  FpReceiptRequest,
  FpTerminalTransaction,
  TranslateService,
} from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';
import {
  formatDelta,
  fromCents,
  isFinalTerminalStatus,
  isValidLotteryCode,
  isValidTaxId,
  normalizeLotteryCode,
  swissRounding,
  terminalStatusColor,
  toCents,
} from './fiscal-printers.util';
import { FpPayloadInspectorComponent, FpVatTableComponent } from './fp-shared.components';

/**
 * POS fiscal checkout: the fiscal receipt of a sale on an Italian RT (lottery code, customer tax id, cash / electronic split) or on a
 * Swiss till (5-Rappen rounding of the cash portion only, MWST breakdown), the payment on the EFT/POS terminal or by TWINT QR code
 * and the preview of the payload sent to the device. When the terminal approves the payment the fiscal receipt is emitted at once.
 */
@Component({
  selector: 'app-fiscal-checkout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    FpPayloadInspectorComponent,
    FpVatTableComponent,
    MoneyPipe,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzProgressModule,
    NzQRCodeModule,
    NzSelectModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    <nz-drawer
      [nzVisible]="visible()"
      [nzWidth]="760"
      [nzTitle]="'FISCAL_PRINTERS.CHECKOUT.title' | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (emitted(); as receipt) {
          <nz-alert
            nzType="success"
            nzShowIcon
            [nzMessage]="'FISCAL_PRINTERS.CHECKOUT.emitted' | translate"
            [nzDescription]="resultText()"
          />
          <app-fp-payload-inspector
            [request]="receipt.raw_request_payload ?? preview()?.payload ?? null"
            [response]="receipt.raw_device_response ?? null"
            [format]="preview()?.payload_format ?? null"
          />
          <div class="fc-actions">
            <button nz-button nzType="primary" type="button" (click)="closed.emit()">
              {{ 'FISCAL_PRINTERS.BTN.close' | translate }}
            </button>
          </div>
        } @else {
          @if (devices().length === 0) {
            <nz-alert
              nzType="warning"
              nzShowIcon
              [nzMessage]="'FISCAL_PRINTERS.CHECKOUT.no_device' | translate"
            />
          } @else {
            <div class="fc-section">
              <span class="fc-label">{{ 'FISCAL_PRINTERS.F.device' | translate }}</span>
              <nz-select
                class="fc-wide"
                [ngModel]="deviceId()"
                (ngModelChange)="selectDevice($event)"
              >
                @for (device of devices(); track device.id) {
                  <nz-option [nzValue]="device.id" [nzLabel]="device.name" />
                }
              </nz-select>
            </div>

            <div class="fc-total">
              <span>{{ 'FISCAL_PRINTERS.CHECKOUT.subtotal' | translate }}</span>
              <strong>{{ totalCents() / 100 | money: currency() }}</strong>
            </div>

            <div class="fc-section">
              <span class="fc-label">{{ 'FISCAL_PRINTERS.F.cash_amount' | translate }}</span>
              <nz-input-number
                [nzMin]="0"
                [nzMax]="totalCents() / 100"
                [nzPrecision]="2"
                [ngModel]="cash()"
                (ngModelChange)="setCash($event)"
              />
              <span class="fc-label">{{ 'FISCAL_PRINTERS.F.electronic_amount' | translate }}</span>
              <strong>{{ electronicCents() / 100 | money: currency() }}</strong>
            </div>
            <nz-progress
              [nzPercent]="cashPercent()"
              [nzShowInfo]="false"
              nzStrokeColor="#52c41a"
              nzTrailColor="#1677ff"
            />
            <div class="fc-split">
              <nz-tag nzColor="green">{{ 'FISCAL_PRINTERS.CHECKOUT.cash_tag' | translate }}</nz-tag>
              <nz-tag nzColor="blue">{{
                'FISCAL_PRINTERS.CHECKOUT.electronic_tag' | translate
              }}</nz-tag>
            </div>

            @if (italian()) {
              <div class="fc-section">
                <span class="fc-label">{{ 'FISCAL_PRINTERS.F.lottery_code' | translate }}</span>
                <input
                  nz-input
                  class="fc-code"
                  maxlength="8"
                  autocomplete="off"
                  [placeholder]="'FISCAL_PRINTERS.CHECKOUT.lottery_placeholder' | translate"
                  [ngModel]="lottery()"
                  (ngModelChange)="setLottery($event)"
                  (paste)="onPaste($event)"
                />
                @if (lottery() !== '' && !lotteryValid()) {
                  <small class="fc-error">{{
                    'FISCAL_PRINTERS.ERR.lottery_invalid' | translate
                  }}</small>
                } @else if (lottery() !== '' && electronicCents() === 0) {
                  <small class="fc-error">{{
                    'FISCAL_PRINTERS.ERR.lottery_needs_electronic' | translate
                  }}</small>
                } @else if (lotteryValid()) {
                  <small class="fc-ok">{{
                    'FISCAL_PRINTERS.CHECKOUT.lottery_ok' | translate
                  }}</small>
                }
              </div>
              <div class="fc-section">
                <span class="fc-label">{{ 'FISCAL_PRINTERS.F.customer_tax_id' | translate }}</span>
                <input
                  nz-input
                  class="fc-code"
                  [ngModel]="taxId()"
                  (ngModelChange)="setTaxId($event)"
                />
                @if (taxId() !== '' && !taxIdValid()) {
                  <small class="fc-error">{{
                    'FISCAL_PRINTERS.ERR.tax_id_invalid' | translate
                  }}</small>
                }
              </div>
            } @else {
              <div class="fc-rounding">
                <h4>{{ 'FISCAL_PRINTERS.CHECKOUT.rounding_title' | translate }}</h4>
                <div>
                  {{ 'FISCAL_PRINTERS.CHECKOUT.exact_cash' | translate }}:
                  {{ rounding().cashCents / 100 | money: 'CHF' }}
                </div>
                <div>
                  {{ 'FISCAL_PRINTERS.CHECKOUT.rounding_delta' | translate }}:
                  <strong>{{ formatDelta(rounding().deltaCents) }}</strong>
                </div>
                <div>
                  {{ 'FISCAL_PRINTERS.CHECKOUT.rounded_cash' | translate }}:
                  {{ rounding().roundedCashCents / 100 | money: 'CHF' }}
                </div>
                <div>
                  {{ 'FISCAL_PRINTERS.CHECKOUT.electronic_exact' | translate }}:
                  {{ rounding().electronicCents / 100 | money: 'CHF' }}
                </div>
              </div>
            }

            @if (canUseTerminal()) {
              <div class="fc-section fc-terminal">
                <h4>{{ 'FISCAL_PRINTERS.CHECKOUT.terminal_title' | translate }}</h4>
                @if (transaction(); as tx) {
                  <nz-tag [nzColor]="terminalColor(tx.status)">{{
                    'FISCAL_PRINTERS.V.' + tx.status | translate
                  }}</nz-tag>
                  <span
                    >{{ 'FISCAL_PRINTERS.V.' + tx.provider | translate }} ·
                    {{ tx.amount | money: tx.currency }}</span
                  >
                  @if (tx.qr_payload) {
                    <div class="fc-qr">
                      <nz-qrcode [nzValue]="tx.qr_payload" [nzSize]="180" />
                      <small>{{ 'FISCAL_PRINTERS.CHECKOUT.scan_twint' | translate }}</small>
                    </div>
                  }
                  @if (tx.status === 'Approved') {
                    <div>
                      {{ tx.card_brand ?? '' }} {{ tx.masked_pan ?? '' }}
                      {{ tx.authorization_code ?? '' }}
                    </div>
                  }
                  @if (!tx.is_final) {
                    <button nz-button type="button" (click)="cancelTransaction()">
                      {{ 'FISCAL_PRINTERS.BTN.cancel_payment' | translate }}
                    </button>
                  }
                }
                @if (
                  !transaction() ||
                  (transaction()!.is_final && transaction()!.status !== 'Approved')
                ) {
                  <button
                    nz-button
                    nzType="primary"
                    type="button"
                    [disabled]="electronicCents() <= 0"
                    [nzLoading]="sending()"
                    (click)="sendToTerminal()"
                  >
                    {{ 'FISCAL_PRINTERS.BTN.send_to_terminal' | translate }}
                  </button>
                }
              </div>
            }

            @for (warning of preview()?.warnings ?? []; track warning) {
              <nz-alert class="fc-warning" nzType="warning" nzShowIcon [nzMessage]="warning" />
            }

            @if (preview(); as current) {
              <h4>{{ 'FISCAL_PRINTERS.CHECKOUT.preview_title' | translate }}</h4>
              @if (current.uid_mwst) {
                <div>{{ 'FISCAL_PRINTERS.F.uid_mwst' | translate }}: {{ current.uid_mwst }}</div>
              }
              @if (current.lottery_barcode) {
                <div>
                  {{ 'FISCAL_PRINTERS.CHECKOUT.lottery_barcode' | translate }}:
                  {{ current.lottery_barcode }}
                </div>
              }
              <app-fp-vat-table [lines]="current.vat_breakdown" [currency]="currency()" />
              <app-fp-payload-inspector
                [request]="current.payload"
                [format]="current.payload_format"
              />
            }

            <div class="fc-actions">
              <button nz-button type="button" (click)="closed.emit()">
                {{ 'FISCAL_PRINTERS.BTN.cancel' | translate }}
              </button>
              <button
                nz-button
                nzType="primary"
                type="button"
                [disabled]="!canEmit()"
                [nzLoading]="emitting()"
                (click)="emit()"
              >
                {{ 'FISCAL_PRINTERS.BTN.emit_receipt' | translate }}
              </button>
            </div>
          }
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .fc-section {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
      margin-bottom: 12px;
    }
    .fc-wide {
      min-width: 280px;
    }
    .fc-total {
      display: flex;
      justify-content: space-between;
      font-size: 18px;
      margin: 12px 0;
    }
    .fc-split {
      display: flex;
      gap: 8px;
      margin: 8px 0 16px;
    }
    .fc-code {
      max-width: 220px;
      text-transform: uppercase;
      letter-spacing: 2px;
    }
    .fc-error {
      color: #cf1322;
    }
    .fc-ok {
      color: #389e0d;
    }
    .fc-rounding {
      background: rgba(0, 0, 0, 0.03);
      padding: 12px;
      margin: 12px 0;
    }
    .fc-terminal {
      flex-direction: column;
      align-items: flex-start;
    }
    .fc-qr {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    }
    .fc-warning {
      margin: 8px 0;
      display: block;
    }
    .fc-actions {
      display: flex;
      gap: 8px;
      justify-content: flex-end;
      margin-top: 16px;
    }
  `,
})
export class FiscalCheckoutComponent {
  private readonly api = inject(FiscalPrintersApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  /** The sale (PosSale id) the receipt is for; the API derives the lines from it unless `lines` are given. */
  readonly posOrderId = input<string | null>(null);
  readonly lines = input<FpReceiptLine[] | null>(null);
  readonly total = input<string | number>(0);
  readonly cashPaid = input<string | number>(0);
  readonly visible = input(false);
  readonly closed = output<void>();
  readonly emittedReceipt = output<FpReceipt>();

  readonly devices = signal<FpDevice[]>([]);
  readonly deviceId = signal('');
  readonly cash = signal(0);
  readonly lottery = signal('');
  readonly taxId = signal('');
  readonly preview = signal<FpReceiptPreview | null>(null);
  readonly transaction = signal<FpTerminalTransaction | null>(null);
  readonly emitted = signal<FpReceipt | null>(null);
  readonly sending = signal(false);
  readonly emitting = signal(false);

  readonly device = computed(
    () => this.devices().find((item) => item.id === this.deviceId()) ?? null,
  );
  readonly italian = computed(() => (this.device()?.country_code ?? 'IT') === 'IT');
  readonly currency = computed(() => (this.italian() ? 'EUR' : 'CHF'));
  readonly totalCents = computed(() => toCents(this.total()));
  readonly cashCents = computed(() => Math.min(toCents(this.cash()), this.totalCents()));
  readonly electronicCents = computed(() => this.totalCents() - this.cashCents());
  readonly cashPercent = computed(() =>
    this.totalCents() === 0 ? 0 : Math.round((this.cashCents() / this.totalCents()) * 100),
  );
  readonly rounding = computed(() => swissRounding(this.totalCents(), this.cashCents()));
  readonly lotteryValid = computed(() => isValidLotteryCode(this.lottery()));
  readonly taxIdValid = computed(() => isValidTaxId(this.taxId()));
  readonly canUseTerminal = computed(
    () => this.device()?.payment_terminal_config?.provider != null,
  );
  readonly approved = computed(() => this.transaction()?.status === 'Approved');

  readonly canEmit = computed(() => {
    if (this.device() === null || this.totalCents() <= 0 || this.emitting()) {
      return false;
    }
    if (this.electronicCents() > 0 && this.canUseTerminal() && !this.approved()) {
      return false;
    }
    if (this.italian()) {
      if (this.lottery() !== '' && (!this.lotteryValid() || this.electronicCents() === 0)) {
        return false;
      }
      if (this.taxId() !== '' && !this.taxIdValid()) {
        return false;
      }
    }

    return true;
  });

  readonly resultText = computed(() => {
    const receipt = this.emitted();

    return receipt === null
      ? ''
      : `${this.translate.instant('FISCAL_PRINTERS.F.z_closure_number')}: ${receipt.z_closure_number ?? '–'} · ${this.translate.instant('FISCAL_PRINTERS.F.receipt_progressive_number')}: ${receipt.receipt_progressive_number ?? '–'}`;
  });

  private readonly refresh$ = new Subject<void>();
  private polling: Subscription | null = null;

  constructor() {
    effect(() => {
      if (this.visible()) {
        untracked(() => {
          this.reset();
          this.loadDevices();
        });
      } else {
        this.stopPolling();
      }
    });

    this.refresh$
      .pipe(
        debounceTime(300),
        switchMap(() => this.api.previewReceipt(this.request())),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({ next: (response) => this.preview.set(response.data) });

    this.destroyRef.onDestroy(() => this.stopPolling());
  }

  formatDelta = formatDelta;

  terminalColor(status: FpTerminalTransaction['status']): string {
    return terminalStatusColor(status);
  }

  selectDevice(id: string): void {
    this.deviceId.set(id);
    this.transaction.set(null);
    this.refreshPreview();
  }

  setCash(value: number | null): void {
    this.cash.set(value ?? 0);
    this.refreshPreview();
  }

  setLottery(value: string): void {
    this.lottery.set(normalizeLotteryCode(value));
    this.refreshPreview();
  }

  setTaxId(value: string): void {
    this.taxId.set(value.toUpperCase().replace(/\s/g, ''));
    this.refreshPreview();
  }

  /** A scanner or the clipboard delivers the whole code at once: it is normalised before it reaches the field. */
  onPaste(event: ClipboardEvent): void {
    const text = event.clipboardData?.getData('text') ?? '';

    event.preventDefault();
    this.setLottery(text);
  }

  refreshPreview(): void {
    if (
      this.device() !== null &&
      this.totalCents() > 0 &&
      (this.lottery() === '' || this.lotteryValid())
    ) {
      this.refresh$.next();
    }
  }

  sendToTerminal(): void {
    const device = this.device();

    if (device === null || this.electronicCents() <= 0) {
      return;
    }

    this.sending.set(true);
    this.api
      .initiateTerminalTransaction({
        fiscal_device_id: device.id,
        pos_order_id: this.posOrderId(),
        amount: this.electronicCents() / 100,
        currency: this.currency(),
      })
      .subscribe({
        next: (response) => {
          this.sending.set(false);
          this.transaction.set(response.data);
          this.afterTransactionUpdate(response.data);
        },
        error: () => this.sending.set(false),
      });
  }

  cancelTransaction(): void {
    const tx = this.transaction();

    if (tx === null) {
      return;
    }

    this.api.cancelTerminalTransaction(tx.id).subscribe({
      next: (response) => {
        this.stopPolling();
        this.transaction.set(response.data);
      },
    });
  }

  emit(): void {
    if (!this.canEmit()) {
      return;
    }

    this.emitting.set(true);
    this.api.emitReceipt(this.request()).subscribe({
      next: (response) => {
        this.emitting.set(false);
        this.emitted.set(response.data);
        this.message.success(this.translate.instant('FISCAL_PRINTERS.MSG.receipt_emitted'));
        this.emittedReceipt.emit(response.data);
      },
      error: () => this.emitting.set(false),
    });
  }

  private request(): FpReceiptRequest {
    const lines = this.lines();
    const request: FpReceiptRequest = {
      fiscal_device_id: this.deviceId(),
      pos_order_id: this.posOrderId(),
      cash_amount: Number(fromCents(this.cashCents())),
      electronic_amount: Number(fromCents(this.electronicCents())),
      payment_terminal_transaction_id: this.approved() ? this.transaction()!.id : null,
    };

    if (lines !== null) {
      request.lines = lines;
    }
    if (this.italian()) {
      request.lottery_code = this.lottery() === '' ? null : this.lottery();
      request.customer_tax_id = this.taxId() === '' ? null : this.taxId();
    }

    return request;
  }

  /** Polls the terminal every two seconds until the transaction reaches a final status; an approval emits the fiscal receipt. */
  private afterTransactionUpdate(tx: FpTerminalTransaction): void {
    if (tx.status === 'Approved') {
      this.refreshPreview();
      this.emit();

      return;
    }

    if (!isFinalTerminalStatus(tx.status)) {
      this.startPolling(tx.id);
    }
  }

  private startPolling(id: string): void {
    this.stopPolling();
    this.polling = interval(2000)
      .pipe(
        switchMap(() => this.api.getTerminalTransaction(id)),
        takeWhile((response) => !response.data.is_final, true),
      )
      .subscribe({
        next: (response) => {
          this.transaction.set(response.data);

          if (response.data.is_final) {
            this.afterTransactionUpdate(response.data);
          }
        },
        error: () => this.stopPolling(),
      });
  }

  private stopPolling(): void {
    this.polling?.unsubscribe();
    this.polling = null;
  }

  private reset(): void {
    this.stopPolling();
    this.emitted.set(null);
    this.transaction.set(null);
    this.preview.set(null);
    this.lottery.set('');
    this.taxId.set('');
    this.cash.set(Number(fromCents(Math.min(toCents(this.cashPaid()), toCents(this.total())))));
  }

  private loadDevices(): void {
    this.api.listDevices({ per_page: 100 }).subscribe({
      next: (response) => {
        this.devices.set(response.data);
        this.deviceId.set(response.data[0]?.id ?? '');
        this.refreshPreview();
      },
    });
  }
}
