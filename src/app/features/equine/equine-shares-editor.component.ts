import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzTableModule } from 'ng-zorro-antd/table';
import { EqShare, EqSharePayload } from '@core';
import { TranslatePipe } from '@shared';
import { EquineContactSelectComponent } from './equine-contact-select.component';
import { sharesAreComplete, sharesTotal, toNumber, todayIso } from './equine.util';

/** One editable line of the syndicate table. */
export interface ShareRow {
  owner_customer_id: string | null;
  owner_name: string;
  percentage: number | null;
  manager: boolean;
  valid_from: string;
  valid_to: string;
}

export function rowOfShare(share: EqShare): ShareRow {
  return {
    owner_customer_id: share.owner_customer_id,
    owner_name: share.owner_name,
    percentage: toNumber(share.ownership_percentage),
    manager: share.is_syndicate_manager,
    valid_from: share.valid_from ?? '',
    valid_to: share.valid_to ?? '',
  };
}

/** Payload of the shares endpoint for the rows that name an owner. */
export function payloadOfRows(rows: readonly ShareRow[]): EqSharePayload[] {
  return rows.map((row) => ({
    owner_customer_id: row.owner_customer_id ?? '',
    ownership_percentage: row.percentage ?? 0,
    is_syndicate_manager: row.manager,
    valid_from: row.valid_from === '' ? null : row.valid_from,
    valid_to: row.valid_to === '' ? null : row.valid_to,
  }));
}

/**
 * Co-ownership syndicate manager: an editable table of shares with a live sum validator. The shares must total exactly
 * 100.0000 and every line needs an owner and a start date, otherwise saving is disabled and an alert shows the gap.
 */
@Component({
  selector: 'app-equine-shares-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    EquineContactSelectComponent,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzInputNumberModule,
    NzTableModule,
    TranslatePipe,
  ],
  styleUrl: './equine.scss',
  template: `
    <div data-test="shares-editor">
      <nz-table
        nzSize="small"
        [nzData]="rows()"
        [nzShowPagination]="false"
        [nzNoResult]="'EQUINE.UI.shares.empty' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'EQUINE.UI.shares.owner' | translate }}</th>
            <th>{{ 'EQUINE.UI.shares.percentage' | translate }}</th>
            <th>{{ 'EQUINE.UI.shares.manager' | translate }}</th>
            <th>{{ 'EQUINE.UI.shares.validFrom' | translate }}</th>
            <th>{{ 'EQUINE.UI.shares.validTo' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track $index; let i = $index) {
            <tr data-test="share-row">
              <td>
                @if (row.owner_name !== '') {
                  {{ row.owner_name }}
                } @else {
                  <app-equine-contact-select
                    [inputId]="'eq-share-owner-' + i"
                    [value]="row.owner_customer_id"
                    (valueChange)="patch(i, { owner_customer_id: $event })"
                  ></app-equine-contact-select>
                }
              </td>
              <td>
                <nz-input-number
                  [nzMin]="0"
                  [nzMax]="100"
                  [nzStep]="0.0001"
                  [nzPrecision]="4"
                  [ngModel]="row.percentage"
                  (ngModelChange)="patch(i, { percentage: $event })"
                ></nz-input-number>
              </td>
              <td>
                <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                <label
                  nz-checkbox
                  [ngModel]="row.manager"
                  (ngModelChange)="patch(i, { manager: $event })"
                ></label>
              </td>
              <td>
                <input
                  nz-input
                  type="date"
                  [ngModel]="row.valid_from"
                  (ngModelChange)="patch(i, { valid_from: $event })"
                />
              </td>
              <td>
                <input
                  nz-input
                  type="date"
                  [ngModel]="row.valid_to"
                  (ngModelChange)="patch(i, { valid_to: $event })"
                />
              </td>
              <td>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  data-test="remove-share"
                  (click)="remove(i)"
                >
                  {{ 'EQUINE.UI.action.remove' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      <div class="toolbar section-title">
        <button nz-button data-test="add-share" (click)="add()">
          {{ 'EQUINE.UI.shares.add' | translate }}
        </button>
        <strong data-test="shares-total"
          >{{ 'EQUINE.UI.shares.total' | translate }}: {{ total() | number: '1.4-4' }} %</strong
        >
        <span class="spacer"></span>
        <button
          nz-button
          nzType="primary"
          data-test="save-shares"
          [disabled]="!canSave()"
          [nzLoading]="saving()"
          (click)="save.emit(payload())"
        >
          {{ 'EQUINE.UI.action.save' | translate }}
        </button>
      </div>

      @if (!complete()) {
        <nz-alert
          class="feedback"
          data-test="shares-alert"
          nzType="warning"
          nzShowIcon
          [nzMessage]="
            'EQUINE.UI.shares.notComplete'
              | translate
                : { total: (total() | number: '1.4-4')!, missing: (missing() | number: '1.4-4')! }
          "
        ></nz-alert>
      }
    </div>
  `,
})
export class EquineSharesEditorComponent {
  readonly shares = input<EqShare[]>([]);
  readonly saving = input(false);
  readonly save = output<EqSharePayload[]>();

  /** The editable lines, rebuilt from the saved shares whenever they change. */
  protected readonly rows = linkedSignal<ShareRow[]>(() => this.shares().map(rowOfShare));

  protected readonly payload = computed(() => payloadOfRows(this.rows()));
  protected readonly total = computed(() => sharesTotal(this.payload()));
  protected readonly complete = computed(() => sharesAreComplete(this.payload()));
  protected readonly missing = computed(() => Math.round((100 - this.total()) * 10_000) / 10_000);
  protected readonly canSave = computed(
    () =>
      this.complete() &&
      !this.saving() &&
      this.rows().every((row) => row.owner_customer_id !== null && row.valid_from !== ''),
  );

  protected patch(index: number, change: Partial<ShareRow>): void {
    this.rows.update((rows) =>
      rows.map((row, position) => (position === index ? { ...row, ...change } : row)),
    );
  }

  protected add(): void {
    this.rows.update((rows) => [
      ...rows,
      {
        owner_customer_id: null,
        owner_name: '',
        percentage: null,
        manager: false,
        valid_from: todayIso(),
        valid_to: '',
      },
    ]);
  }

  protected remove(index: number): void {
    this.rows.update((rows) => rows.filter((_, position) => position !== index));
  }
}
