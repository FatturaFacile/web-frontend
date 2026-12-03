import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { MfcManualEntryType, MfcPostEntryPayload, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { ManufacturingCostingStore } from './manufacturing-costing.store';
import { MFC_MANUAL_ENTRY_TYPES } from './manufacturing-costing.util';

interface EntryForm {
  entry_type: MfcManualEntryType;
  amount: number | null;
  quantity: number | null;
  minutes: number | null;
  standard_rate: number | null;
  posting_date: string;
  mfg_item_id: string | null;
  work_center_id: string | null;
  description: string;
}

function emptyForm(): EntryForm {
  return {
    entry_type: 'labor_time',
    amount: null,
    quantity: null,
    minutes: null,
    standard_rate: null,
    posting_date: '',
    mfg_item_id: null,
    work_center_id: null,
    description: '',
  };
}

/** Manual posting of labor, machine time, absorbed overhead or by-product recovery to the WIP ledger of an order. */
@Component({
  selector: 'app-mfc-entry-form',
  imports: [
    FormsModule,
    TranslatePipe,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="mfc-form" data-testid="mfc-entry-form" (ngSubmit)="submit()">
      <label>
        <span>{{ 'manufacturing.costing.entry.field.type' | translate }}</span>
        <nz-select
          name="type"
          [ngModel]="form().entry_type"
          (ngModelChange)="patch({ entry_type: $event })"
          data-testid="mfc-entry-type"
        >
          @for (type of types; track type) {
            <nz-option
              [nzValue]="type"
              [nzLabel]="'manufacturing.costing.enum.entry_type.' + type | translate"
            />
          }
        </nz-select>
      </label>
      <label>
        <span>{{ 'manufacturing.costing.entry.field.amount' | translate }}</span>
        <nz-input-number
          name="amount"
          [ngModel]="form().amount"
          (ngModelChange)="patch({ amount: $event })"
          [nzMin]="0"
          [nzStep]="10"
          data-testid="mfc-entry-amount"
        />
      </label>
      @if (byProduct()) {
        <label>
          <span>{{ 'manufacturing.costing.entry.field.quantity' | translate }}</span>
          <nz-input-number
            name="quantity"
            [ngModel]="form().quantity"
            (ngModelChange)="patch({ quantity: $event })"
            [nzMin]="0"
            data-testid="mfc-entry-quantity"
          />
        </label>
        <label>
          <span>{{ 'manufacturing.costing.entry.field.item' | translate }}</span>
          <nz-select
            name="item"
            nzShowSearch
            nzAllowClear
            [ngModel]="form().mfg_item_id"
            (ngModelChange)="patch({ mfg_item_id: $event ?? null })"
            data-testid="mfc-entry-item"
          >
            @for (item of store.items(); track item.id) {
              <nz-option [nzValue]="item.id" [nzLabel]="item.code + ' · ' + item.name" />
            }
          </nz-select>
        </label>
      } @else {
        <label>
          <span>{{ 'manufacturing.costing.entry.field.minutes' | translate }}</span>
          <nz-input-number
            name="minutes"
            [ngModel]="form().minutes"
            (ngModelChange)="patch({ minutes: $event })"
            [nzMin]="0"
          />
        </label>
        <label>
          <span>{{ 'manufacturing.costing.entry.field.standard_rate' | translate }}</span>
          <nz-input-number
            name="rate"
            [ngModel]="form().standard_rate"
            (ngModelChange)="patch({ standard_rate: $event })"
            [nzMin]="0"
          />
        </label>
        <label>
          <span>{{ 'manufacturing.costing.entry.field.work_center' | translate }}</span>
          <nz-select
            name="center"
            nzShowSearch
            nzAllowClear
            [ngModel]="form().work_center_id"
            (ngModelChange)="patch({ work_center_id: $event ?? null })"
          >
            @for (center of store.workCenters(); track center.id) {
              <nz-option [nzValue]="center.id" [nzLabel]="center.code + ' · ' + center.name" />
            }
          </nz-select>
        </label>
      }
      <label>
        <span>{{ 'manufacturing.costing.entry.field.posting_date' | translate }}</span>
        <input
          nz-input
          type="date"
          name="date"
          [ngModel]="form().posting_date"
          (ngModelChange)="patch({ posting_date: $event })"
        />
      </label>
      <label class="wide">
        <span>{{ 'manufacturing.costing.entry.field.description' | translate }}</span>
        <input
          nz-input
          name="description"
          maxlength="240"
          [ngModel]="form().description"
          (ngModelChange)="patch({ description: $event })"
        />
      </label>
      <div class="actions">
        <button
          nz-button
          nzType="primary"
          type="submit"
          [disabled]="!valid()"
          [nzLoading]="store.loading()"
          data-testid="mfc-entry-submit"
        >
          {{ 'manufacturing.costing.entry.post' | translate }}
        </button>
      </div>
    </form>
  `,
  styles: [
    '.mfc-form{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;margin-bottom:16px}.mfc-form label{display:flex;flex-direction:column;gap:4px;font-size:12px}.mfc-form .wide{grid-column:span 2}.mfc-form nz-select,.mfc-form nz-input-number{width:100%}.actions{display:flex;align-items:flex-end}',
  ],
})
export class MfcEntryFormComponent {
  protected readonly store = inject(ManufacturingCostingStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);

  readonly orderId = input.required<string>();

  protected readonly types = MFC_MANUAL_ENTRY_TYPES;
  protected readonly form = signal<EntryForm>(emptyForm());
  protected readonly byProduct = computed(() => this.form().entry_type === 'by_product_recovery');
  protected readonly valid = computed(() => {
    const form = this.form();

    return (
      (form.amount ?? 0) > 0 &&
      (form.entry_type !== 'by_product_recovery' ||
        ((form.quantity ?? 0) > 0 && form.mfg_item_id !== null))
    );
  });

  protected patch(change: Partial<EntryForm>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  protected async submit(): Promise<void> {
    if (!this.valid()) {
      return;
    }

    const form = this.form();
    const byProduct = form.entry_type === 'by_product_recovery';
    const payload: MfcPostEntryPayload = {
      entry_type: form.entry_type,
      amount: form.amount ?? 0,
      posting_date: form.posting_date === '' ? null : form.posting_date,
      description: form.description.trim() === '' ? null : form.description.trim(),
      ...(byProduct
        ? { quantity: form.quantity, mfg_item_id: form.mfg_item_id }
        : {
            minutes: form.minutes,
            standard_rate: form.standard_rate,
            work_center_id: form.work_center_id,
          }),
    };

    if (await this.store.postEntry(this.orderId(), payload)) {
      this.message.success(this.i18n.translate('manufacturing.costing.message.posted'));
      this.form.set({ ...emptyForm(), entry_type: form.entry_type });
    }
  }
}
