import { Component, computed, inject, linkedSignal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzTableModule } from 'ng-zorro-antd/table';
import { PermissionsService, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { GroupConsolidationStore } from './group-consolidation.store';
import {
  CONS_MODULE,
  ConsFxRow,
  enumKey,
  fxRateGrid,
  fxRatesComplete,
  fxRatesPayload,
} from './group-consolidation.util';

/** Editor of the exchange rates of a perimeter: closing, average and opening per currency, historical (equity) rate per foreign entity. */
@Component({
  selector: 'app-cons-fx-rates',
  imports: [FormsModule, TranslatePipe, NzButtonModule, NzInputModule, NzTableModule],
  template: `
    <h3>{{ 'CONS.UI.FX_TITLE' | translate }}</h3>
    <p class="hint">
      {{
        'CONS.UI.FX_HINT' | translate: { currency: store.perimeter()?.presentation_currency ?? '' }
      }}
    </p>
    @if (rows().length === 0) {
      <p data-testid="cons-fx-empty">{{ 'CONS.UI.FX_NOT_NEEDED' | translate }}</p>
    } @else {
      <nz-table
        [nzData]="rows()"
        [nzShowPagination]="false"
        nzSize="small"
        data-testid="cons-fx-table"
      >
        <thead>
          <tr>
            <th>{{ 'CONS.UI.FX_COL_CURRENCY' | translate }}</th>
            <th>{{ 'CONS.UI.FX_COL_TYPE' | translate }}</th>
            <th>{{ 'CONS.UI.FX_COL_ENTITY' | translate }}</th>
            <th>{{ 'CONS.UI.FX_COL_RATE' | translate }}</th>
            <th>{{ 'CONS.UI.FX_COL_DATE' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track $index; let i = $index) {
            <tr data-testid="cons-fx-row">
              <td>{{ row.currency }}</td>
              <td>{{ typeKey(row) | translate }}</td>
              <td>{{ row.node_name ?? '' }}</td>
              <td>
                <input
                  nz-input
                  nzSize="small"
                  inputmode="decimal"
                  [attr.aria-label]="typeKey(row) | translate"
                  [ngModel]="row.rate"
                  [disabled]="!canWrite || store.locked()"
                  (ngModelChange)="setRate(i, $event)"
                  data-testid="cons-fx-rate"
                />
              </td>
              <td>
                <input
                  nz-input
                  nzSize="small"
                  type="date"
                  [attr.aria-label]="'CONS.UI.FX_COL_DATE' | translate"
                  [ngModel]="row.rate_date"
                  [disabled]="!canWrite || store.locked()"
                  (ngModelChange)="setDate(i, $event)"
                />
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (canWrite && !store.locked()) {
        <button
          nz-button
          nzType="primary"
          class="save"
          [disabled]="!complete()"
          [nzLoading]="store.saving()"
          (click)="save()"
          data-testid="cons-fx-save"
        >
          {{ 'CONS.UI.SAVE_RATES' | translate }}
        </button>
      }
    }
  `,
  styles: ['.hint{opacity:.7}.save{margin-top:12px}'],
})
export class ConsFxRatesComponent implements OnInit {
  protected readonly store = inject(GroupConsolidationStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);

  protected readonly canWrite = inject(PermissionsService).canWrite(CONS_MODULE);
  private readonly grid = computed(() =>
    fxRateGrid(
      this.store.nodes(),
      this.store.fxRates(),
      this.store.perimeter()?.presentation_currency ?? '',
    ),
  );
  /** The editable copy of the grid; it restarts from the stored rates whenever they or the entities change. */
  protected readonly rows = linkedSignal<ConsFxRow[]>(() => this.grid());
  protected readonly complete = computed(() => fxRatesComplete(this.rows()));

  ngOnInit(): void {
    void this.store.loadFxRates();
  }

  protected typeKey(row: ConsFxRow): string {
    return enumKey('RATE_TYPE', row.rate_type);
  }

  protected setRate(index: number, rate: string): void {
    this.rows.update((rows) => rows.map((row, i) => (i === index ? { ...row, rate } : row)));
  }

  protected setDate(index: number, date: string | null): void {
    this.rows.update((rows) =>
      rows.map((row, i) => (i === index ? { ...row, rate_date: date === '' ? null : date } : row)),
    );
  }

  protected async save(): Promise<void> {
    if (await this.store.saveFxRates(fxRatesPayload(this.rows()))) {
      this.message.success(this.i18n.translate('CONS.UI.SAVED'));
    }
  }
}
