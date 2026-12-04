import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { FiscalPrintersApiService, FpDevice, FpReceipt, TranslateService } from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';
import { originalReferenceOf } from './fiscal-printers.util';

export type FpReversalKind = 'void' | 'return';

/**
 * Void (annullo) or return (reso) of a fiscal receipt. The reference of the original receipt (matricola RT, emission date, Z closure
 * number and receipt number) is pre-filled from the receipt and sent by the API on the Italian RT document.
 */
@Component({
  selector: 'app-fp-reversal-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MoneyPipe,
    NzDescriptionsModule,
    NzInputModule,
    NzModalModule,
    TranslatePipe,
  ],
  template: `
    <nz-modal
      [nzVisible]="receipt() !== null"
      [nzTitle]="
        (kind() === 'void'
          ? 'FISCAL_PRINTERS.REVERSAL.void_title'
          : 'FISCAL_PRINTERS.REVERSAL.return_title'
        ) | translate
      "
      [nzOkText]="
        (kind() === 'void' ? 'FISCAL_PRINTERS.BTN.void' : 'FISCAL_PRINTERS.BTN.return') | translate
      "
      [nzCancelText]="'FISCAL_PRINTERS.BTN.cancel' | translate"
      [nzOkLoading]="saving()"
      [nzOkDanger]="true"
      (nzOnOk)="submit()"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        @if (reference(); as ref) {
          <p>{{ 'FISCAL_PRINTERS.REVERSAL.reference_hint' | translate }}</p>
          <nz-descriptions nzBordered nzSize="small" [nzColumn]="1">
            <nz-descriptions-item
              [nzTitle]="'FISCAL_PRINTERS.F.original_matricola_rt' | translate"
              >{{ ref.matricola || '–' }}</nz-descriptions-item
            >
            <nz-descriptions-item
              [nzTitle]="'FISCAL_PRINTERS.F.original_emission_date' | translate"
              >{{ ref.date || '–' }}</nz-descriptions-item
            >
            <nz-descriptions-item
              [nzTitle]="'FISCAL_PRINTERS.F.original_z_closure_number' | translate"
              >{{ ref.zNumber || '–' }}</nz-descriptions-item
            >
            <nz-descriptions-item
              [nzTitle]="'FISCAL_PRINTERS.F.original_receipt_number' | translate"
              >{{ ref.receiptNumber || '–' }}</nz-descriptions-item
            >
            <nz-descriptions-item [nzTitle]="'FISCAL_PRINTERS.F.total_amount' | translate">
              {{ receipt()?.total_amount | money: currency() }}
            </nz-descriptions-item>
          </nz-descriptions>
        }
        <label class="fp-reason">
          {{ 'FISCAL_PRINTERS.F.reason' | translate }}
          <input nz-input name="reason" [ngModel]="reason()" (ngModelChange)="reason.set($event)" />
        </label>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .fp-reason {
      display: block;
      margin-top: 12px;
    }
  `,
})
export class FpReversalModalComponent {
  private readonly api = inject(FiscalPrintersApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly receipt = input<FpReceipt | null>(null);
  readonly device = input<FpDevice | null>(null);
  readonly kind = input<FpReversalKind>('void');
  readonly closed = output<void>();
  readonly done = output<FpReceipt>();

  readonly reason = signal('');
  readonly saving = signal(false);

  readonly reference = computed(() => {
    const receipt = this.receipt();

    return receipt === null ? null : originalReferenceOf(receipt, this.device());
  });
  readonly currency = computed(() => (this.device()?.country_code === 'CH' ? 'CHF' : 'EUR'));

  submit(): void {
    const receipt = this.receipt();

    if (receipt === null) {
      return;
    }

    const payload = { reason: this.reason().trim() === '' ? null : this.reason().trim() };
    const request =
      this.kind() === 'void'
        ? this.api.voidReceipt(receipt.id, payload)
        : this.api.returnReceipt(receipt.id, payload);

    this.saving.set(true);
    request.subscribe({
      next: (response) => {
        this.saving.set(false);
        this.reason.set('');
        this.message.success(
          this.translate.instant(
            this.kind() === 'void'
              ? 'FISCAL_PRINTERS.MSG.receipt_voided'
              : 'FISCAL_PRINTERS.MSG.receipt_returned',
          ),
        );
        this.done.emit(response.data);
      },
      error: () => this.saving.set(false),
    });
  }
}
