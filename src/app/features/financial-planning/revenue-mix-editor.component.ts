import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzTableModule } from 'ng-zorro-antd/table';
import { SfpRevenueMix, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { FinancialPlanningStore } from './financial-planning.store';

const BLANK: SfpRevenueMix = { category: '', share_pct: 0, volume_growth_delta_pct: 0, price_index_delta_pct: 0 };

/** Total of the shares of a revenue mix (it must reach 100 for the model to weight the categories as intended). */
export function mixShareTotal(rows: readonly SfpRevenueMix[]): number {
  return Math.round(rows.reduce((carry, row) => carry + (row.share_pct || 0), 0) * 100) / 100;
}

/** Editable revenue mix of the selected scenario: share and growth gaps per category, stored with the scenario. */
@Component({
  selector: 'app-sfp-revenue-mix-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TranslatePipe, NzButtonModule, NzInputModule, NzInputNumberModule, NzTableModule],
  template: `
    <h4>{{ 'sfp.drivers.revenue_mix' | translate }}</h4>
    <nz-table #table [nzData]="rows()" [nzFrontPagination]="false" nzSize="small" [nzScroll]="{ x: '520px' }">
      <thead>
        <tr>
          <th>{{ 'sfp.drivers.mix_category' | translate }}</th>
          <th>{{ 'sfp.drivers.mix_share' | translate }}</th>
          <th>{{ 'sfp.drivers.mix_volume_delta' | translate }}</th>
          <th>{{ 'sfp.drivers.mix_price_delta' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (row of rows(); track $index; let i = $index) {
          <tr>
            <td>
              <input nz-input [attr.aria-label]="'sfp.drivers.mix_category' | translate" [ngModel]="row.category" (ngModelChange)="patch(i, { category: $event })" [disabled]="readonly()" />
            </td>
            <td>
              <nz-input-number [nzMin]="0" [nzMax]="100" [nzStep]="1" [ngModel]="row.share_pct" (ngModelChange)="patch(i, { share_pct: $event ?? 0 })" [nzDisabled]="readonly()"></nz-input-number>
            </td>
            <td>
              <nz-input-number [nzStep]="0.5" [ngModel]="row.volume_growth_delta_pct" (ngModelChange)="patch(i, { volume_growth_delta_pct: $event ?? 0 })" [nzDisabled]="readonly()"></nz-input-number>
            </td>
            <td>
              <nz-input-number [nzStep]="0.5" [ngModel]="row.price_index_delta_pct" (ngModelChange)="patch(i, { price_index_delta_pct: $event ?? 0 })" [nzDisabled]="readonly()"></nz-input-number>
            </td>
            <td>
              @if (!readonly()) {
                <button nz-button nzSize="small" nzDanger type="button" (click)="remove(i)">{{ 'sfp.action.delete' | translate }}</button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
    @if (!readonly()) {
      <div class="actions">
        <button nz-button nzSize="small" type="button" data-testid="sfp-mix-add" (click)="add()">{{ 'sfp.action.add_row' | translate }}</button>
        <button nz-button nzSize="small" nzType="primary" type="button" data-testid="sfp-mix-save" [nzLoading]="store.saving()" (click)="save()">
          {{ 'sfp.action.save' | translate }}
        </button>
        <span class="total" [class.off]="total() !== 100">{{ total() }} %</span>
      </div>
    }
  `,
  styles: `
    .actions {
      display: flex;
      gap: 8px;
      align-items: center;
      margin-top: 8px;
    }
    .total.off {
      color: var(--ant-warning-color, #faad14);
    }
  `,
})
export class RevenueMixEditorComponent {
  protected readonly store = inject(FinancialPlanningStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly readonly = input(false);

  protected readonly rows = signal<SfpRevenueMix[]>([]);
  protected readonly total = computed(() => mixShareTotal(this.rows()));

  constructor() {
    effect(() => {
      this.rows.set((this.store.scenario()?.revenue_mix ?? []).map((row) => ({ ...row })));
    });
  }

  protected patch(index: number, change: Partial<SfpRevenueMix>): void {
    this.rows.update((rows) => rows.map((row, i) => (i === index ? { ...row, ...change } : row)));
  }

  protected add(): void {
    this.rows.update((rows) => [...rows, { ...BLANK }]);
  }

  protected remove(index: number): void {
    this.rows.update((rows) => rows.filter((_, i) => i !== index));
  }

  protected async save(): Promise<void> {
    const rows = this.rows().filter((row) => row.category.trim() !== '');
    if (await this.store.saveRevenueMix(rows)) {
      this.message.success(this.translate.instant('sfp.msg.saved'));
    }
  }
}
