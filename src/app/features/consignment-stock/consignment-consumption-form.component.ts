import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CONSIGNMENT_CONSUMPTION_MODES } from '@core';
import { TranslatePipe } from '@shared';
import { ConsignmentConsumptionStore } from './consignment-stock.stores';
import { documentRoute, isoDate } from './consignment-stock.util';

/**
 * Declaration of the consumption of one agreement, in two modes: the partner states what it sold (manual) or counts the shelf and the consumption is the
 * difference with the books (inventory). The quantity and the FIFO attribution are computed instantly here; the server preview cites the DDT of every
 * attribution and nothing is posted until the user confirms.
 */
@Component({
  selector: 'app-consignment-consumption-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzRadioModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    RouterLink,
    TranslatePipe,
  ],
  providers: [ConsignmentConsumptionStore],
  styleUrl: './consignment-stock.scss',
  template: `
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="consumption-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('CONSIGNMENT.UI.save_error' | translate)"
      ></nz-alert>
    }

    @if (store.result(); as done) {
      <nz-alert
        class="feedback"
        data-test="consumption-done"
        nzType="success"
        nzShowIcon
        [nzMessage]="'CONSIGNMENT.UI.declaration_posted' | translate"
        [nzDescription]="resultTpl"
      ></nz-alert>
      <ng-template #resultTpl>
        @if (documentLink(done.generated_document_type); as link) {
          <a [routerLink]="link" data-test="document-link">
            {{ 'CONSIGNMENT.V.DOCUMENT.' + done.generated_document_type | translate }}
          </a>
        }
        @for (alert of done.replenishment_alerts; track alert.product_id) {
          <div class="hint">
            {{
              'CONSIGNMENT.UI.below_minimum'
                | translate: { product: alert.product_name, qty: alert.suggested_qty }
            }}
          </div>
        }
      </ng-template>
    } @else {
      <nz-spin [nzSpinning]="store.loading()">
        <div class="toolbar">
          <div class="field">
            <span>{{ 'CONSIGNMENT.UI.mode' | translate }}</span>
            <nz-radio-group
              data-test="mode"
              [ngModel]="store.mode()"
              (ngModelChange)="store.setMode($event)"
            >
              @for (mode of modes; track mode) {
                <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                <label nz-radio-button [nzValue]="mode">{{
                  'CONSIGNMENT.V.MODE.' + mode | translate
                }}</label>
              }
            </nz-radio-group>
          </div>
          <label class="field">
            <span>{{ 'CONSIGNMENT.UI.period_date' | translate }}</span>
            <nz-date-picker
              data-test="period-date"
              (ngModelChange)="store.setPeriod($event ? isoDate($event) : null)"
              [ngModel]="null"
            ></nz-date-picker>
          </label>
        </div>

        <p class="hint" data-test="mode-hint">
          {{
            (store.mode() === 'shelf_difference'
              ? 'CONSIGNMENT.UI.mode_shelf_hint'
              : 'CONSIGNMENT.UI.mode_direct_hint'
            ) | translate
          }}
        </p>

        <nz-table
          nzSize="small"
          data-test="consumption-lines"
          [nzData]="store.lines()"
          [nzShowPagination]="false"
          [nzNoResult]="'CONSIGNMENT.UI.no_open_stock' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'CONSIGNMENT.UI.col_product' | translate }}</th>
              <th class="num">{{ 'CONSIGNMENT.UI.col_open_qty' | translate }}</th>
              <th class="num">
                {{
                  (store.mode() === 'shelf_difference'
                    ? 'CONSIGNMENT.UI.col_counted_qty'
                    : 'CONSIGNMENT.UI.col_consumed_qty'
                  ) | translate
                }}
              </th>
              <th class="num">{{ 'CONSIGNMENT.UI.col_consumed_calc' | translate }}</th>
              <th class="num">{{ 'CONSIGNMENT.UI.col_estimated_net' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (line of store.lines(); track line.product_id; let i = $index) {
              <tr>
                <td>{{ line.sku }} — {{ line.product_name }}</td>
                <td class="num">{{ line.remaining_open_qty | number: '1.0-3' }}</td>
                <td class="num">
                  @if (store.mode() === 'shelf_difference') {
                    <nz-input-number
                      [nzMin]="0"
                      [attr.data-test]="'counted-' + line.product_id"
                      [ngModel]="line.counted"
                      (ngModelChange)="store.setCounted(line.product_id, $event)"
                    ></nz-input-number>
                  } @else {
                    <nz-input-number
                      [nzMin]="0"
                      [nzMax]="line.remaining_open_qty"
                      [attr.data-test]="'consumed-' + line.product_id"
                      [ngModel]="line.consumed"
                      (ngModelChange)="store.setConsumed(line.product_id, $event)"
                    ></nz-input-number>
                  }
                  @if (store.local()[i]?.invalid) {
                    <div class="error-text" data-test="count-error">
                      {{ 'CONSIGNMENT.UI.count_above_books' | translate }}
                    </div>
                  }
                </td>
                <td class="num" [attr.data-test]="'calc-' + line.product_id">
                  {{ store.local()[i]?.consumed ?? 0 | number: '1.0-3' }}
                </td>
                <td class="num">{{ store.local()[i]?.net ?? 0 | number: '1.2-2' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>

        <label class="field notes">
          <span>{{ 'CONSIGNMENT.UI.notes' | translate }}</span>
          <textarea
            nz-input
            rows="2"
            data-test="notes"
            [ngModel]="store.notes()"
            (ngModelChange)="store.setNotes($event)"
          ></textarea>
        </label>

        @if (store.preview(); as preview) {
          <h4 class="section-title">{{ 'CONSIGNMENT.UI.fifo_preview' | translate }}</h4>
          <nz-table
            nzSize="small"
            data-test="preview-table"
            [nzData]="preview.lines"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th>{{ 'CONSIGNMENT.UI.col_product' | translate }}</th>
                <th>{{ 'CONSIGNMENT.UI.col_ddt' | translate }}</th>
                <th>{{ 'CONSIGNMENT.UI.col_batch' | translate }}</th>
                <th class="num">{{ 'CONSIGNMENT.UI.col_qty' | translate }}</th>
                <th class="num">{{ 'CONSIGNMENT.UI.col_unit_price' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of preview.lines; track line.product_id) {
                @for (allocation of line.allocations; track allocation.lot_position_id) {
                  <tr>
                    <td>{{ line.product_name }}</td>
                    <td>
                      {{
                        'CONSIGNMENT.UI.ddt_ref'
                          | translate: { ddt: allocation.ddt_number, date: allocation.ddt_date }
                      }}
                    </td>
                    <td>{{ allocation.batch_or_serial_number ?? '' }}</td>
                    <td class="num">{{ allocation.quantity | number: '1.0-3' }}</td>
                    <td class="num">{{ allocation.unit_price | number: '1.2-4' }}</td>
                  </tr>
                }
              }
            </tbody>
          </nz-table>
          <div class="totals" data-test="preview-totals">
            <span
              >{{ 'CONSIGNMENT.UI.total_net' | translate }}:
              {{ preview.total_net | number: '1.2-2' }}</span
            >
            <strong>
              {{ 'CONSIGNMENT.UI.total_gross' | translate }}:
              {{ preview.total_gross | number: '1.2-2' }}
            </strong>
            @if (preview.generated_document_type; as type) {
              <nz-tag
                >{{ 'CONSIGNMENT.UI.will_generate' | translate }}:
                {{ 'CONSIGNMENT.V.DOCUMENT.' + type | translate }}</nz-tag
              >
            }
          </div>
          @for (alert of preview.replenishment_alerts; track alert.product_id) {
            <nz-alert
              class="feedback"
              nzType="warning"
              nzShowIcon
              [nzMessage]="
                'CONSIGNMENT.UI.below_minimum'
                  | translate: { product: alert.product_name, qty: alert.suggested_qty }
              "
            ></nz-alert>
          }
        }

        <div class="actions">
          <button
            nz-button
            type="button"
            data-test="preview"
            [disabled]="!store.canSubmit()"
            [nzLoading]="store.previewing()"
            (click)="store.runPreview()"
          >
            {{ 'CONSIGNMENT.UI.preview' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="confirm"
            [disabled]="store.preview() === null || !store.canSubmit()"
            [nzLoading]="store.saving()"
            (click)="confirm()"
          >
            {{ 'CONSIGNMENT.UI.confirm_declaration' | translate }}
          </button>
        </div>
      </nz-spin>
    }
  `,
})
export class ConsignmentConsumptionFormComponent {
  protected readonly store = inject(ConsignmentConsumptionStore);

  readonly agreementId = input<string | null>(null);
  /** Limits the form to one product (opened from a lot row). */
  readonly productId = input<string | null>(null);
  readonly declared = output<void>();

  protected readonly modes = CONSIGNMENT_CONSUMPTION_MODES;
  protected readonly isoDate = isoDate;

  constructor() {
    effect(() => {
      const agreementId = this.agreementId();
      const productId = this.productId();
      untracked(() => {
        if (agreementId === null) {
          this.store.reset();
        } else {
          void this.store.open(agreementId, productId);
        }
      });
    });
  }

  protected documentLink(type: Parameters<typeof documentRoute>[0]): string[] | null {
    return documentRoute(type);
  }

  protected async confirm(): Promise<void> {
    const outcome = await this.store.confirm();
    if (outcome.ok) {
      this.declared.emit();
    }
  }
}
