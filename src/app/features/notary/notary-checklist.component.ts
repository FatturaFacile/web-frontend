import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NtChecklistItem, NtChecklistItemType } from '@core';
import { TranslatePipe } from '@shared';
import { NotaryDossierStore, NotaryLookupStore } from './notary.stores';
import { blankToNull, feedbackOf, NtFeedback, toNumber } from './notary.util';

export function blankChecklistItem(type: NtChecklistItemType = 'visura_storica'): NtChecklistItem {
  return {
    item_type: type,
    status: 'pending',
    reference: null,
    document_date: null,
    instrument_kind: null,
    serial_number: null,
    bank_name: null,
    amount: null,
    notes: null,
  };
}

/** Required documents of the dossier that are not in the list yet. */
export function missingRequired(
  items: readonly NtChecklistItem[],
  required: readonly NtChecklistItemType[],
): NtChecklistItemType[] {
  return required.filter((type) => !items.some((item) => item.item_type === type));
}

/** Items still to be verified (verified or not applicable items are done). */
export function openItems(items: readonly NtChecklistItem[]): number {
  return items.filter((item) => item.status !== 'verified' && item.status !== 'not_applicable')
    .length;
}

/** Cleaned copy of the checklist for the API: the payment fields belong to the payment traceability items only. */
export function checklistPayload(items: NtChecklistItem[]): NtChecklistItem[] {
  return items.map((item) => {
    const payment = item.item_type === 'payment_trace';

    return {
      item_type: item.item_type,
      status: item.status,
      reference: blankToNull(item.reference),
      document_date: blankToNull(item.document_date),
      instrument_kind: payment ? item.instrument_kind : null,
      serial_number: payment ? blankToNull(item.serial_number) : null,
      bank_name: payment ? blankToNull(item.bank_name) : null,
      amount: payment && toNumber(item.amount) > 0 ? `${toNumber(item.amount)}` : null,
      notes: blankToNull(item.notes),
    };
  });
}

/** Instructional checklist: historical survey, 20-year mortgage inspection, APE, CDU and the traced payments (cheques and transfers with serial, bank and amount). */
@Component({
  selector: 'app-notary-checklist',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './notary.scss',
  template: `
    <nz-card [nzTitle]="'NOTARY.UI.checklist.title' | translate">
      @if (feedback(); as message) {
        <nz-alert
          class="feedback"
          data-test="checklist-feedback"
          [nzType]="message.type"
          nzShowIcon
          [nzMessage]="message.text ?? (message.key | translate)"
        ></nz-alert>
      }
      <p data-test="open-items">
        <nz-tag [nzColor]="open() === 0 ? 'green' : 'gold'">{{
          'NOTARY.UI.checklist.openItems' | translate: { count: open() }
        }}</nz-tag>
      </p>
      <nz-table nzSize="small" [nzData]="rows()" [nzShowPagination]="false">
        <thead>
          <tr>
            <th>{{ 'NOTARY.UI.checklist.item' | translate }}</th>
            <th>{{ 'NOTARY.UI.column.status' | translate }}</th>
            <th>{{ 'NOTARY.UI.checklist.reference' | translate }}</th>
            <th>{{ 'NOTARY.UI.checklist.date' | translate }}</th>
            <th>{{ 'NOTARY.UI.checklist.instrument' | translate }}</th>
            <th>{{ 'NOTARY.UI.checklist.serial' | translate }}</th>
            <th>{{ 'NOTARY.UI.checklist.bank' | translate }}</th>
            <th>{{ 'NOTARY.UI.checklist.amount' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (item of rows(); track $index) {
            <tr data-test="checklist-row">
              <td>
                <nz-select
                  [nzDisabled]="frozen()"
                  [ngModel]="item.item_type"
                  (ngModelChange)="patch($index, { item_type: $event })"
                >
                  @for (type of types(); track type) {
                    <nz-option [nzValue]="type" [nzLabel]="'NOTARY.V.' + type | translate"></nz-option>
                  }
                </nz-select>
              </td>
              <td>
                <nz-select
                  [nzDisabled]="frozen()"
                  [ngModel]="item.status"
                  (ngModelChange)="patch($index, { status: $event })"
                >
                  @for (status of statuses(); track status) {
                    <nz-option
                      [nzValue]="status"
                      [nzLabel]="'NOTARY.V.' + status | translate"
                    ></nz-option>
                  }
                </nz-select>
              </td>
              <td>
                <input
                  nz-input
                  maxlength="120"
                  [attr.aria-label]="'NOTARY.UI.checklist.reference' | translate"
                  [disabled]="frozen()"
                  [ngModel]="item.reference"
                  (ngModelChange)="patch($index, { reference: $event })"
                />
              </td>
              <td>
                <input
                  nz-input
                  type="date"
                  [attr.aria-label]="'NOTARY.UI.checklist.date' | translate"
                  [disabled]="frozen()"
                  [ngModel]="item.document_date"
                  (ngModelChange)="patch($index, { document_date: $event })"
                />
              </td>
              <td>
                <nz-select
                  nzAllowClear
                  [nzDisabled]="frozen() || item.item_type !== 'payment_trace'"
                  [ngModel]="item.instrument_kind"
                  (ngModelChange)="patch($index, { instrument_kind: $event ?? null })"
                >
                  @for (kind of instruments; track kind) {
                    <nz-option [nzValue]="kind" [nzLabel]="'NOTARY.V.' + kind | translate"></nz-option>
                  }
                </nz-select>
              </td>
              <td>
                <input
                  nz-input
                  maxlength="60"
                  [attr.aria-label]="'NOTARY.UI.checklist.serial' | translate"
                  [disabled]="frozen() || item.item_type !== 'payment_trace'"
                  [ngModel]="item.serial_number"
                  (ngModelChange)="patch($index, { serial_number: $event })"
                />
              </td>
              <td>
                <input
                  nz-input
                  maxlength="120"
                  [attr.aria-label]="'NOTARY.UI.checklist.bank' | translate"
                  [disabled]="frozen() || item.item_type !== 'payment_trace'"
                  [ngModel]="item.bank_name"
                  (ngModelChange)="patch($index, { bank_name: $event })"
                />
              </td>
              <td>
                <nz-input-number
                  [nzMin]="0"
                  [nzDisabled]="frozen() || item.item_type !== 'payment_trace'"
                  [ngModel]="number(item.amount)"
                  (ngModelChange)="patch($index, { amount: '' + ($event ?? 0) })"
                ></nz-input-number>
              </td>
              <td>
                <button
                  nz-button
                  nzDanger
                  nzSize="small"
                  data-test="remove-item"
                  [disabled]="frozen()"
                  (click)="remove($index)"
                >
                  {{ 'NOTARY.UI.action.remove' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      <div class="row-actions">
        <button nz-button data-test="add-item" [disabled]="frozen()" (click)="add()">
          {{ 'NOTARY.UI.checklist.add' | translate }}
        </button>
        <button
          nz-button
          data-test="add-required"
          [disabled]="frozen() || missing().length === 0"
          (click)="addRequired()"
        >
          {{ 'NOTARY.UI.checklist.addRequired' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          data-test="save-checklist"
          [nzLoading]="store.busy()"
          [disabled]="frozen()"
          (click)="save()"
        >
          {{ 'NOTARY.UI.action.save' | translate }}
        </button>
      </div>
    </nz-card>
  `,
})
export class NotaryChecklistComponent {
  protected readonly store = inject(NotaryDossierStore);
  private readonly lookup = inject(NotaryLookupStore);

  protected readonly frozen = this.store.stipulated;
  protected readonly rows = signal<NtChecklistItem[]>([]);
  protected readonly feedback = signal<NtFeedback | null>(null);
  protected readonly instruments = ['assegno_circolare', 'bonifico', 'assegno_bancario', 'contanti'] as const;

  protected readonly types = computed(() => this.lookup.catalogs()?.checklist_item_types ?? []);
  protected readonly statuses = computed(() => this.lookup.catalogs()?.checklist_statuses ?? []);
  protected readonly open = computed(() => openItems(this.rows()));
  protected readonly missing = computed(() =>
    missingRequired(this.rows(), this.lookup.catalogs()?.required_checklist_items ?? []),
  );

  constructor() {
    effect(() => {
      const dossier = this.store.dossier();
      this.rows.set(dossier ? dossier.checklist.map((item) => ({ ...item })) : []);
    });
  }

  protected number(value: string | null | undefined): number {
    return toNumber(value);
  }

  protected add(): void {
    this.rows.update((rows) => [...rows, blankChecklistItem('payment_trace')]);
  }

  protected addRequired(): void {
    this.rows.update((rows) => [
      ...rows,
      ...missingRequired(rows, this.lookup.catalogs()?.required_checklist_items ?? []).map((type) =>
        blankChecklistItem(type),
      ),
    ]);
  }

  protected remove(index: number): void {
    this.rows.update((rows) => rows.filter((_, position) => position !== index));
  }

  protected patch(index: number, change: Partial<NtChecklistItem>): void {
    this.rows.update((rows) =>
      rows.map((row, position) => (position === index ? { ...row, ...change } : row)),
    );
  }

  protected async save(): Promise<void> {
    const outcome = await this.store.saveChecklist(checklistPayload(this.rows()));
    this.feedback.set(feedbackOf(outcome, 'NOTARY.UI.msg.checklistSaved'));
  }
}
