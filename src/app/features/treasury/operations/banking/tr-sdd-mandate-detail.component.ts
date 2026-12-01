import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { JsonPipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TreasurySddApiService } from '@core/api/treasury-sdd-api.service';
import { ApiResponse } from '@core/models/api.models';
import {
  SddMandate,
  SddMandateAmendment,
  SedaMessage,
  SedaMessageType,
} from '@core/models/treasury-sdd.model';
import { TranslatePipe, downloadBlob } from '@shared';
import { apiErrorMessages } from './treasury-banking.util';

type Dialog = 'suspend' | 'revoke' | 'amend' | null;

/**
 * One SDD mandate: its data, the immutable consent log (signature, amendments, suspensions, revocation, first collection,
 * returns), the signed document and the SEDA alignment with the debtor bank.
 */
@Component({
  selector: 'app-tr-sdd-mandate-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    JsonPipe,
    NzAlertModule,
    NzButtonModule,
    NzDescriptionsModule,
    NzInputModule,
    NzModalModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    @if (errors().length > 0) {
      <nz-alert
        class="gap"
        nzType="error"
        nzShowIcon
        [nzMessage]="errors().join(' ')"
        data-testid="mandate-detail-errors"
      />
    }

    @if (mandate(); as m) {
      <nz-descriptions nzBordered nzSize="small" [nzColumn]="2">
        <nz-descriptions-item [nzTitle]="'tsdd.mandate.reference' | translate">{{
          m.mandate_reference
        }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'tsdd.mandate.scheme' | translate">{{
          m.scheme
        }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'tsdd.mandate.debtor' | translate">{{
          m.debtor_name
        }}</nz-descriptions-item>
        <nz-descriptions-item label="IBAN">{{ m.debtor_iban }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'tsdd.mandate.signatureDate' | translate">{{
          m.signature_date
        }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'tsdd.mandate.validUntil' | translate">{{
          m.valid_until ?? '—'
        }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'tsdd.mandate.nextSequence' | translate">{{
          m.next_sequence_type
        }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'tsdd.mandate.collections' | translate">{{
          m.collections_count
        }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'tsdd.mandate.noticeDays' | translate">{{
          m.notice_days
        }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'tsdd.mandate.sedaStatus' | translate">{{
          'tsdd.seda.status.' + m.seda_status | translate
        }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'tbk.common.status' | translate">
          <nz-tag>{{ 'tsdd.status.' + m.status | translate }}</nz-tag>
        </nz-descriptions-item>
        @if (m.previous_mandate_reference || m.previous_debtor_iban) {
          <nz-descriptions-item [nzTitle]="'tsdd.mandate.previous' | translate">
            {{ m.previous_mandate_reference }} {{ m.previous_debtor_iban }}
          </nz-descriptions-item>
        }
        @if (m.revocation_reason) {
          <nz-descriptions-item [nzTitle]="'tsdd.mandate.revocationReason' | translate">{{
            m.revocation_reason
          }}</nz-descriptions-item>
        }
      </nz-descriptions>

      <div class="actions">
        @if (m.status === 'active' || m.status === 'suspended') {
          <button nz-button type="button" (click)="openDialog('amend')" data-testid="amend-mandate">
            {{ 'tsdd.actions.amend' | translate }}
          </button>
        }
        @if (m.status === 'active') {
          <button nz-button type="button" (click)="openDialog('suspend')">
            {{ 'tsdd.actions.suspend' | translate }}
          </button>
        }
        @if (m.status === 'suspended') {
          <button nz-button type="button" [nzLoading]="busy()" (click)="reactivate()">
            {{ 'tsdd.actions.reactivate' | translate }}
          </button>
        }
        @if (m.status === 'active' || m.status === 'suspended') {
          <button
            nz-button
            nzDanger
            type="button"
            (click)="openDialog('revoke')"
            data-testid="revoke-mandate"
          >
            {{ 'tsdd.actions.revoke' | translate }}
          </button>
        }
        <label class="file">
          <span class="ant-btn ant-btn-default">{{
            'tsdd.actions.attachDocument' | translate
          }}</span>
          <input type="file" accept=".pdf,.png,.jpg,.jpeg" hidden (change)="attach($event)" />
        </label>
        @if (m.has_document) {
          <button nz-button type="button" (click)="downloadDocument()">
            {{ 'tsdd.actions.downloadDocument' | translate }}
          </button>
        }
      </div>

      <h4 class="gap">{{ 'tsdd.seda.title' | translate }}</h4>
      <div class="actions">
        <button nz-button type="button" [nzLoading]="busy()" (click)="requestSeda('activation')">
          {{ 'tsdd.seda.request.activation' | translate }}
        </button>
        <button nz-button type="button" [nzLoading]="busy()" (click)="requestSeda('modification')">
          {{ 'tsdd.seda.request.modification' | translate }}
        </button>
        <button nz-button type="button" [nzLoading]="busy()" (click)="requestSeda('cancellation')">
          {{ 'tsdd.seda.request.cancellation' | translate }}
        </button>
        <label class="file">
          <span class="ant-btn ant-btn-default">{{ 'tsdd.seda.import' | translate }}</span>
          <input type="file" accept=".xml" hidden (change)="importSeda($event)" />
        </label>
      </div>
      <nz-table
        #seda
        [nzData]="sedaMessages()"
        nzSize="small"
        [nzShowPagination]="false"
        class="gap"
      >
        <thead>
          <tr>
            <th>{{ 'tsdd.seda.reference' | translate }}</th>
            <th>{{ 'tsdd.seda.typeLabel' | translate }}</th>
            <th>{{ 'tsdd.seda.directionLabel' | translate }}</th>
            <th>{{ 'tbk.common.status' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (message of seda.data; track message.id) {
            <tr>
              <td>{{ message.reference }}</td>
              <td>{{ 'tsdd.seda.type.' + message.message_type | translate }}</td>
              <td>{{ 'tsdd.seda.direction.' + message.direction | translate }}</td>
              <td>{{ 'tsdd.seda.messageStatus.' + message.status | translate }}</td>
              <td>
                @if (message.direction === 'outbound') {
                  <button nz-button nzType="link" type="button" (click)="downloadSeda(message)">
                    {{ 'tsdd.seda.download' | translate }}
                  </button>
                }
                @if (message.direction === 'outbound' && message.status === 'pending') {
                  <button nz-button nzType="link" type="button" (click)="answerSeda(message, true)">
                    {{ 'tsdd.seda.accept' | translate }}
                  </button>
                  <button
                    nz-button
                    nzType="link"
                    nzDanger
                    type="button"
                    (click)="answerSeda(message, false)"
                  >
                    {{ 'tsdd.seda.reject' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      <h4 class="gap">{{ 'tsdd.log.title' | translate }}</h4>
      <nz-table
        #log
        [nzData]="m.events ?? []"
        nzSize="small"
        [nzShowPagination]="false"
        data-testid="consent-log"
      >
        <thead>
          <tr>
            <th>{{ 'tsdd.log.when' | translate }}</th>
            <th>{{ 'tsdd.log.event' | translate }}</th>
            <th>{{ 'tsdd.log.detail' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (event of log.data; track event.id) {
            <tr>
              <td>{{ event.occurred_at }}</td>
              <td>{{ 'tsdd.log.events.' + event.event | translate }}</td>
              <td>
                <code>{{ event.payload | json }}</code>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      <nz-modal
        [nzVisible]="dialog() === 'suspend' || dialog() === 'revoke'"
        [nzTitle]="
          (dialog() === 'revoke' ? 'tsdd.actions.revoke' : 'tsdd.actions.suspend') | translate
        "
        [nzOkLoading]="busy()"
        [nzOkDisabled]="reason().trim() === ''"
        [nzOkDanger]="dialog() === 'revoke'"
        [nzCancelText]="'tbk.common.cancel' | translate"
        (nzOnCancel)="closeDialog()"
        (nzOnOk)="confirmReason()"
      >
        <ng-container *nzModalContent>
          <label class="field" for="sdd-reason"
            ><span>{{ 'tsdd.actions.reason' | translate }}</span>
            <input
              nz-input
              id="sdd-reason"
              maxlength="255"
              [ngModel]="reason()"
              (ngModelChange)="reason.set($event)"
              data-testid="mandate-reason"
          /></label>
        </ng-container>
      </nz-modal>

      <nz-modal
        [nzVisible]="dialog() === 'amend'"
        [nzTitle]="'tsdd.actions.amend' | translate"
        [nzOkLoading]="busy()"
        [nzCancelText]="'tbk.common.cancel' | translate"
        (nzOnCancel)="closeDialog()"
        (nzOnOk)="amend()"
      >
        <ng-container *nzModalContent>
          <nz-alert
            class="gap"
            nzType="info"
            nzShowIcon
            [nzMessage]="'tsdd.actions.amendHint' | translate"
          />
          <label class="field" for="sdd-amend-ref"
            ><span>{{ 'tsdd.mandate.reference' | translate }}</span>
            <input
              nz-input
              id="sdd-amend-ref"
              maxlength="35"
              [(ngModel)]="amendment.mandate_reference"
          /></label>
          <label class="field" for="sdd-amend-name"
            ><span>{{ 'tsdd.mandate.debtor' | translate }}</span>
            <input nz-input id="sdd-amend-name" maxlength="70" [(ngModel)]="amendment.debtor_name"
          /></label>
          <label class="field" for="sdd-amend-iban"
            ><span>IBAN</span>
            <input nz-input id="sdd-amend-iban" maxlength="42" [(ngModel)]="amendment.debtor_iban"
          /></label>
          <label class="field" for="sdd-amend-bic"
            ><span>BIC</span>
            <input nz-input id="sdd-amend-bic" maxlength="11" [(ngModel)]="amendment.debtor_bic"
          /></label>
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
    .file {
      cursor: pointer;
    }
  `,
})
export class TrSddMandateDetailComponent {
  private readonly api = inject(TreasurySddApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly mandateId = input.required<string>();
  readonly changed = output<void>();

  protected readonly mandate = signal<SddMandate | null>(null);
  protected readonly sedaMessages = signal<SedaMessage[]>([]);
  protected readonly dialog = signal<Dialog>(null);
  protected readonly reason = signal('');
  protected readonly busy = signal(false);
  protected readonly errors = signal<string[]>([]);
  protected amendment: SddMandateAmendment = {};

  constructor() {
    effect(() => {
      this.mandateId();
      this.refresh();
    });
  }

  protected openDialog(dialog: Exclude<Dialog, null>): void {
    this.errors.set([]);
    this.reason.set('');
    this.amendment = {};
    this.dialog.set(dialog);
  }

  protected closeDialog(): void {
    this.dialog.set(null);
  }

  protected confirmReason(): void {
    const id = this.mandateId();
    const reason = this.reason().trim();

    this.act(
      this.dialog() === 'revoke'
        ? this.api.revokeMandate(id, reason)
        : this.api.suspendMandate(id, reason),
    );
  }

  protected reactivate(): void {
    this.act(this.api.reactivateMandate(this.mandateId()));
  }

  protected amend(): void {
    const changes = Object.fromEntries(
      Object.entries(this.amendment).filter(([, value]) => value !== undefined && value !== ''),
    ) as SddMandateAmendment;

    this.act(this.api.amendMandate(this.mandateId(), changes));
  }

  protected attach(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.item(0);

    if (file) {
      this.act(this.api.attachMandateDocument(this.mandateId(), file));
    }
  }

  protected downloadDocument(): void {
    const mandate = this.mandate();

    this.api
      .downloadMandateDocument(this.mandateId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((blob) => downloadBlob(blob, mandate?.document_name ?? 'mandate'));
  }

  protected requestSeda(type: Exclude<SedaMessageType, 'response'>): void {
    this.act(this.api.requestSeda(this.mandateId(), type));
  }

  protected importSeda(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.item(0);

    if (!file) {
      return;
    }

    this.busy.set(true);
    this.errors.set([]);
    this.api
      .importSedaResponses(file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.refresh();
          this.changed.emit();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errors.set(apiErrorMessages(error));
        },
      });
  }

  protected downloadSeda(message: SedaMessage): void {
    this.api
      .downloadSedaMessage(message.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((blob) => downloadBlob(blob, `${message.reference}.xml`));
  }

  protected answerSeda(message: SedaMessage, accepted: boolean): void {
    this.act(this.api.answerSeda(message.id, accepted));
  }

  private refresh(): void {
    const id = this.mandateId();

    this.api
      .getMandate(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => this.mandate.set(res.data));
    this.api
      .getSedaMessages(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => this.sedaMessages.set(res.data));
  }

  private act(call: Observable<ApiResponse<unknown>>): void {
    this.busy.set(true);
    this.errors.set([]);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.closeDialog();
        this.refresh();
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.errors.set(apiErrorMessages(error));
      },
    });
  }
}
