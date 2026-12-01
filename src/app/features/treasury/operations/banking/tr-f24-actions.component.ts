import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { TreasuryBankingApiService } from '@core/api/treasury-banking-api.service';
import { ApiResponse } from '@core/models/api.models';
import { F24Delegation } from '@core/models/treasury-banking.model';
import { TranslatePipe, downloadBlob } from '@shared';
import { apiErrorMessages, toIsoDate } from './treasury-banking.util';

type Dialog = 'submit' | 'quietanza' | 'reject' | null;

/**
 * Electronic filing steps of an F24 after validation: Entratel export, submission to the channel, quietanza (payment
 * receipt that closes the ledger) and rejection. The buttons shown depend on the status of the delegation; every
 * transition is decided and checked by the API.
 */
@Component({
  selector: 'app-tr-f24-actions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzDescriptionsModule,
    NzInputModule,
    NzModalModule,
    TranslatePipe,
  ],
  template: `
    @if (delegation(); as current) {
      @if (errors().length > 0) {
        <nz-alert
          class="gap"
          nzType="error"
          nzShowIcon
          [nzMessage]="'tf24.actions.failed' | translate"
          [nzDescription]="errorList"
          data-testid="f24-action-errors"
        />
        <ng-template #errorList>
          <ul>
            @for (message of errors(); track message) {
              <li>{{ message }}</li>
            }
          </ul>
        </ng-template>
      }

      <div class="actions">
        @if (current.status === 'validated') {
          <button
            nz-button
            nzType="primary"
            type="button"
            [nzLoading]="busy()"
            (click)="exportEntratel()"
            data-testid="export-entratel"
          >
            {{ 'tf24.actions.exportEntratel' | translate }}
          </button>
        }
        @if (hasFile()) {
          <button nz-button type="button" (click)="download()" data-testid="download-flow">
            {{ 'tf24.actions.downloadFlow' | translate }}
          </button>
        }
        @if (current.status === 'generated') {
          <button nz-button type="button" (click)="openDialog('submit')" data-testid="submit-f24">
            {{ 'tf24.actions.submit' | translate }}
          </button>
        }
        @if (current.status === 'generated' || current.status === 'submitted') {
          <button
            nz-button
            nzType="primary"
            type="button"
            (click)="openDialog('quietanza')"
            data-testid="quietanza-f24"
          >
            {{ 'tf24.actions.quietanza' | translate }}
          </button>
          <button nz-button nzDanger type="button" (click)="openDialog('reject')">
            {{ 'tf24.actions.reject' | translate }}
          </button>
        }
        @if (current.status === 'rejected') {
          <button nz-button type="button" [nzLoading]="busy()" (click)="reopen()">
            {{ 'tf24.actions.reopen' | translate }}
          </button>
        }
        @if (current.status === 'settled' && current.quietanza_file_name) {
          <button nz-button type="button" (click)="downloadReceipt()">
            {{ 'tf24.actions.downloadReceipt' | translate }}
          </button>
        }
      </div>

      @if (current.status === 'rejected' && current.rejection_reason) {
        <nz-alert
          class="gap"
          nzType="warning"
          nzShowIcon
          [nzMessage]="'tf24.rejected.title' | translate"
          [nzDescription]="current.rejection_reason"
        />
      }

      @if (current.status === 'settled') {
        <nz-descriptions
          class="gap"
          nzBordered
          nzSize="small"
          [nzColumn]="2"
          data-testid="settlement"
        >
          <nz-descriptions-item [nzTitle]="'tf24.quietanza.date' | translate">{{
            current.quietanza_date
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'tf24.quietanza.protocol' | translate">{{
            current.quietanza_protocol
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'tf24.quietanza.bankReference' | translate">{{
            current.quietanza_bank_reference
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'tf24.quietanza.settledAt' | translate">{{
            current.settled_at
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'tf24.quietanza.journal' | translate">{{
            current.settlement_journal_id ?? '—'
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'tf24.quietanza.compensationJournal' | translate">{{
            current.compensation_journal_id ?? '—'
          }}</nz-descriptions-item>
        </nz-descriptions>
      }

      <nz-modal
        [nzVisible]="dialog() === 'submit'"
        [nzTitle]="'tf24.submit.title' | translate"
        [nzOkLoading]="busy()"
        [nzOkText]="'tf24.actions.submit' | translate"
        [nzCancelText]="'tbk.common.cancel' | translate"
        (nzOnCancel)="closeDialog()"
        (nzOnOk)="submit()"
      >
        <ng-container *nzModalContent>
          <label class="field" for="f24-submission"
            ><span>{{ 'tf24.submit.reference' | translate }}</span>
            <input nz-input id="f24-submission" maxlength="60" [(ngModel)]="reference"
          /></label>
        </ng-container>
      </nz-modal>

      <nz-modal
        [nzVisible]="dialog() === 'quietanza'"
        [nzTitle]="'tf24.quietanza.title' | translate"
        [nzOkLoading]="busy()"
        [nzOkDisabled]="!quietanzaReady()"
        [nzOkText]="'tf24.quietanza.confirm' | translate"
        [nzCancelText]="'tbk.common.cancel' | translate"
        (nzOnCancel)="closeDialog()"
        (nzOnOk)="registerQuietanza()"
      >
        <ng-container *nzModalContent>
          <nz-alert
            class="gap"
            nzType="info"
            nzShowIcon
            [nzMessage]="'tf24.quietanza.hint' | translate"
          />
          <label class="field" for="f24-q-date"
            ><span>{{ 'tf24.quietanza.date' | translate }}</span>
            <nz-date-picker
              id="f24-q-date"
              [ngModel]="quietanzaDate()"
              (ngModelChange)="quietanzaDate.set($event)"
              data-testid="quietanza-date"
          /></label>
          <label class="field" for="f24-q-protocol"
            ><span>{{ 'tf24.quietanza.protocol' | translate }}</span>
            <input
              nz-input
              id="f24-q-protocol"
              maxlength="40"
              [ngModel]="protocol()"
              (ngModelChange)="protocol.set($event)"
              data-testid="quietanza-protocol"
          /></label>
          <label class="field" for="f24-q-bank"
            ><span>{{ 'tf24.quietanza.bankReference' | translate }}</span>
            <input
              nz-input
              id="f24-q-bank"
              maxlength="60"
              [ngModel]="bankReference()"
              (ngModelChange)="bankReference.set($event)"
          /></label>
          <label class="field" for="f24-q-file"
            ><span>{{ 'tf24.quietanza.receipt' | translate }}</span>
            <input
              id="f24-q-file"
              type="file"
              accept=".pdf,.xml,application/pdf,text/xml"
              (change)="pickReceipt($event)"
          /></label>
        </ng-container>
      </nz-modal>

      <nz-modal
        [nzVisible]="dialog() === 'reject'"
        [nzTitle]="'tf24.reject.title' | translate"
        [nzOkLoading]="busy()"
        [nzOkDisabled]="reason().trim() === ''"
        [nzOkText]="'tf24.actions.reject' | translate"
        [nzCancelText]="'tbk.common.cancel' | translate"
        nzOkDanger
        (nzOnCancel)="closeDialog()"
        (nzOnOk)="reject()"
      >
        <ng-container *nzModalContent>
          <label class="field" for="f24-reject-reason"
            ><span>{{ 'tf24.reject.reason' | translate }}</span>
            <textarea
              nz-input
              id="f24-reject-reason"
              rows="3"
              maxlength="500"
              [ngModel]="reason()"
              (ngModelChange)="reason.set($event)"
            ></textarea>
          </label>
        </ng-container>
      </nz-modal>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-top: 16px;
    }
    .gap {
      display: block;
      margin-top: 16px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 12px;
    }
  `,
})
export class TrF24ActionsComponent {
  private readonly api = inject(TreasuryBankingApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly delegation = input<F24Delegation | null>(null);
  readonly changed = output<F24Delegation>();

  protected readonly dialog = signal<Dialog>(null);
  protected readonly busy = signal(false);
  protected readonly errors = signal<string[]>([]);
  protected reference = '';
  protected readonly quietanzaDate = signal<Date | null>(null);
  protected readonly protocol = signal('');
  protected readonly bankReference = signal('');
  protected readonly receipt = signal<File | null>(null);
  protected readonly reason = signal('');

  protected readonly hasFile = computed(() => {
    const current = this.delegation();

    return (
      current !== null &&
      ['generated', 'submitted', 'settled', 'paid'].includes(current.status) &&
      (current.export_format === 'entratel' ? !!current.entratel_file_name : !!current.file_name)
    );
  });

  protected readonly quietanzaReady = computed(
    () => this.quietanzaDate() !== null && this.protocol().trim() !== '',
  );

  protected openDialog(dialog: Exclude<Dialog, null>): void {
    this.errors.set([]);
    this.dialog.set(dialog);
  }

  protected closeDialog(): void {
    this.dialog.set(null);
  }

  protected exportEntratel(): void {
    this.act((id) => this.api.exportF24Entratel(id));
  }

  protected submit(): void {
    this.act(
      (id) => this.api.submitF24(id, this.reference),
      () => this.closeDialog(),
    );
  }

  protected registerQuietanza(): void {
    const date = this.quietanzaDate();

    if (!date) {
      return;
    }

    this.act(
      (id) =>
        this.api.registerF24Quietanza(id, {
          quietanza_date: toIsoDate(date),
          quietanza_protocol: this.protocol().trim(),
          quietanza_bank_reference: this.bankReference().trim() || null,
          receipt: this.receipt(),
        }),
      () => this.closeDialog(),
    );
  }

  protected reject(): void {
    this.act(
      (id) => this.api.rejectF24(id, this.reason().trim()),
      () => this.closeDialog(),
    );
  }

  protected reopen(): void {
    this.act((id) => this.api.reopenF24(id));
  }

  protected pickReceipt(event: Event): void {
    const input = event.target as HTMLInputElement;

    this.receipt.set(input.files?.item(0) ?? null);
  }

  protected download(): void {
    const current = this.delegation();

    if (!current) {
      return;
    }

    const entratel = current.export_format === 'entratel';

    this.api
      .downloadF24File(current.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((blob) =>
        downloadBlob(
          blob,
          (entratel ? current.entratel_file_name : current.file_name) ??
            `F24_${current.taxpayer_fiscal_code}.txt`,
        ),
      );
  }

  protected downloadReceipt(): void {
    const current = this.delegation();

    if (!current) {
      return;
    }

    this.api
      .downloadF24Quietanza(current.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((blob) => downloadBlob(blob, current.quietanza_file_name ?? 'quietanza'));
  }

  private act(
    call: (id: string) => Observable<ApiResponse<F24Delegation>>,
    done?: () => void,
  ): void {
    const current = this.delegation();

    if (!current) {
      return;
    }

    this.busy.set(true);
    this.errors.set([]);
    call(current.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.busy.set(false);
          done?.();
          this.changed.emit(res.data);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errors.set(apiErrorMessages(error));
        },
      });
  }
}
