import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import {
  MfcAllocationMethod,
  MfcProductType,
  MfcRule,
  MfcRulePayload,
  PermissionsService,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { ManufacturingCostingStore } from './manufacturing-costing.store';
import {
  MFC_ALLOCATION_METHODS,
  MFC_MODULE,
  MFC_PRODUCT_TYPES,
} from './manufacturing-costing.util';

interface RuleForm {
  id: string | null;
  bom_id: string | null;
  product_item_id: string | null;
  product_type: MfcProductType;
  allocation_method: MfcAllocationMethod;
  output_ratio_qty: number;
  unit_sales_price: number;
  further_processing_cost_unit: number;
  selling_cost_unit: number;
  physical_basis_unit: number;
  fixed_percentage: number | null;
  is_active: boolean;
}

function emptyForm(): RuleForm {
  return {
    id: null,
    bom_id: null,
    product_item_id: null,
    product_type: 'co_product',
    allocation_method: 'relative_sales_value',
    output_ratio_qty: 1,
    unit_sales_price: 0,
    further_processing_cost_unit: 0,
    selling_cost_unit: 0,
    physical_basis_unit: 0,
    fixed_percentage: null,
    is_active: true,
  };
}

/**
 * Maintenance of the co / by-product allocation rules of a bill of materials output: the product type, the joint cost allocation method (relative
 * sales value, net realizable value, physical quantity or fixed percentage) and its basis.
 */
@Component({
  selector: 'app-mfc-rules',
  imports: [
    DecimalPipe,
    FormsModule,
    TranslatePipe,
    NzButtonModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nz-table
      [nzData]="store.rules()"
      [nzShowPagination]="false"
      nzSize="small"
      data-testid="mfc-rules-table"
    >
      <thead>
        <tr>
          <th>{{ 'manufacturing.costing.rules.col.bom' | translate }}</th>
          <th>{{ 'manufacturing.costing.rules.col.item' | translate }}</th>
          <th>{{ 'manufacturing.costing.rules.col.type' | translate }}</th>
          <th>{{ 'manufacturing.costing.rules.col.method' | translate }}</th>
          <th class="num">{{ 'manufacturing.costing.rules.col.ratio' | translate }}</th>
          <th class="num">{{ 'manufacturing.costing.rules.col.basis' | translate }}</th>
          <th>{{ 'manufacturing.costing.rules.col.active' | translate }}</th>
          @if (canWrite) {
            <th></th>
          }
        </tr>
      </thead>
      <tbody>
        @for (rule of store.rules(); track rule.id) {
          <tr data-testid="mfc-rule-row">
            <td>{{ bomLabel(rule.bom_id) }}</td>
            <td>{{ itemLabel(rule.product_item_id) }}</td>
            <td>
              {{ 'manufacturing.costing.enum.product_type.' + rule.product_type | translate }}
            </td>
            <td>
              {{
                'manufacturing.costing.enum.allocation_method.' + rule.allocation_method | translate
              }}
            </td>
            <td class="num">{{ rule.output_ratio_qty | number: '1.0-4' }}</td>
            <td class="num">{{ basis(rule) | number: '1.0-4' }}</td>
            <td>
              {{
                (rule.is_active
                  ? 'manufacturing.costing.common.yes'
                  : 'manufacturing.costing.common.no'
                ) | translate
              }}
            </td>
            @if (canWrite) {
              <td class="actions">
                <button nz-button nzSize="small" (click)="edit(rule)" data-testid="mfc-rule-edit">
                  {{ 'manufacturing.costing.action.edit' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  (click)="confirmDelete(rule)"
                  data-testid="mfc-rule-delete"
                >
                  {{ 'manufacturing.costing.action.delete' | translate }}
                </button>
              </td>
            }
          </tr>
        }
      </tbody>
    </nz-table>

    @if (canWrite) {
      <h4 class="title">{{ 'manufacturing.costing.rules.form.title' | translate }}</h4>
      <div class="mfc-form" data-testid="mfc-rule-form">
        <label>
          <span>{{ 'manufacturing.costing.rules.col.bom' | translate }}</span>
          <nz-select
            nzShowSearch
            [ngModel]="form().bom_id"
            (ngModelChange)="patch({ bom_id: $event })"
            [disabled]="form().id !== null"
            data-testid="mfc-rule-bom"
          >
            @for (bom of store.boms(); track bom.id) {
              <nz-option [nzValue]="bom.id" [nzLabel]="bom.code + ' · ' + bom.name" />
            }
          </nz-select>
        </label>
        <label>
          <span>{{ 'manufacturing.costing.rules.col.item' | translate }}</span>
          <nz-select
            nzShowSearch
            [ngModel]="form().product_item_id"
            (ngModelChange)="patch({ product_item_id: $event })"
            [disabled]="form().id !== null"
            data-testid="mfc-rule-item"
          >
            @for (item of store.items(); track item.id) {
              <nz-option [nzValue]="item.id" [nzLabel]="item.code + ' · ' + item.name" />
            }
          </nz-select>
        </label>
        <label>
          <span>{{ 'manufacturing.costing.rules.col.type' | translate }}</span>
          <nz-select
            [ngModel]="form().product_type"
            (ngModelChange)="patch({ product_type: $event })"
          >
            @for (type of productTypes; track type) {
              <nz-option
                [nzValue]="type"
                [nzLabel]="'manufacturing.costing.enum.product_type.' + type | translate"
              />
            }
          </nz-select>
        </label>
        <label>
          <span>{{ 'manufacturing.costing.rules.col.method' | translate }}</span>
          <nz-select
            [ngModel]="form().allocation_method"
            (ngModelChange)="patch({ allocation_method: $event })"
            data-testid="mfc-rule-method"
          >
            @for (method of methods; track method) {
              <nz-option
                [nzValue]="method"
                [nzLabel]="'manufacturing.costing.enum.allocation_method.' + method | translate"
              />
            }
          </nz-select>
        </label>
        <label>
          <span>{{ 'manufacturing.costing.rules.field.ratio' | translate }}</span>
          <nz-input-number
            [ngModel]="form().output_ratio_qty"
            (ngModelChange)="patch({ output_ratio_qty: $event ?? 0 })"
            [nzMin]="0"
          />
        </label>
        <label>
          <span>{{ 'manufacturing.costing.rules.field.sales_price' | translate }}</span>
          <nz-input-number
            [ngModel]="form().unit_sales_price"
            (ngModelChange)="patch({ unit_sales_price: $event ?? 0 })"
            [nzMin]="0"
          />
        </label>
        <label>
          <span>{{ 'manufacturing.costing.rules.field.further_cost' | translate }}</span>
          <nz-input-number
            [ngModel]="form().further_processing_cost_unit"
            (ngModelChange)="patch({ further_processing_cost_unit: $event ?? 0 })"
            [nzMin]="0"
          />
        </label>
        <label>
          <span>{{ 'manufacturing.costing.rules.field.selling_cost' | translate }}</span>
          <nz-input-number
            [ngModel]="form().selling_cost_unit"
            (ngModelChange)="patch({ selling_cost_unit: $event ?? 0 })"
            [nzMin]="0"
          />
        </label>
        <label>
          <span>{{ 'manufacturing.costing.rules.field.physical_basis' | translate }}</span>
          <nz-input-number
            [ngModel]="form().physical_basis_unit"
            (ngModelChange)="patch({ physical_basis_unit: $event ?? 0 })"
            [nzMin]="0"
          />
        </label>
        @if (form().allocation_method === 'fixed_percentage') {
          <label>
            <span>{{ 'manufacturing.costing.rules.field.fixed_percentage' | translate }}</span>
            <nz-input-number
              [ngModel]="form().fixed_percentage"
              (ngModelChange)="patch({ fixed_percentage: $event })"
              [nzMin]="0"
              [nzMax]="100"
              data-testid="mfc-rule-percentage"
            />
          </label>
        }
        <label>
          <span>{{ 'manufacturing.costing.rules.col.active' | translate }}</span>
          <nz-switch [ngModel]="form().is_active" (ngModelChange)="patch({ is_active: $event })" />
        </label>
      </div>
      <div class="actions">
        <button
          nz-button
          nzType="primary"
          [disabled]="!valid()"
          [nzLoading]="store.loading()"
          (click)="save()"
          data-testid="mfc-rule-save"
        >
          {{ 'manufacturing.costing.action.save' | translate }}
        </button>
        @if (form().id !== null) {
          <button nz-button (click)="reset()">
            {{ 'manufacturing.costing.action.cancel' | translate }}
          </button>
        }
      </div>
    }
  `,
  styles: [
    '.num{text-align:right;white-space:nowrap}.actions{display:flex;gap:8px;margin-top:12px}.title{margin-top:20px}.mfc-form{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}.mfc-form label{display:flex;flex-direction:column;gap:4px;font-size:12px}.mfc-form nz-select,.mfc-form nz-input-number{width:100%}',
  ],
})
export class MfcRulesComponent implements OnInit {
  protected readonly store = inject(ManufacturingCostingStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);

  protected readonly canWrite = inject(PermissionsService).canWrite(MFC_MODULE);
  protected readonly productTypes = MFC_PRODUCT_TYPES;
  protected readonly methods = MFC_ALLOCATION_METHODS;
  protected readonly form = signal<RuleForm>(emptyForm());
  protected readonly valid = computed(() => {
    const form = this.form();

    return (
      form.bom_id !== null &&
      form.product_item_id !== null &&
      form.output_ratio_qty > 0 &&
      (form.allocation_method !== 'fixed_percentage' || form.fixed_percentage !== null)
    );
  });

  ngOnInit(): Promise<void> {
    return this.store.loadRules();
  }

  protected patch(change: Partial<RuleForm>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  protected bomLabel(id: string): string {
    return this.store.boms().find((b) => b.id === id)?.code ?? id;
  }

  protected itemLabel(id: string): string {
    return this.store.itemLabels()[id] ?? id;
  }

  /** The basis the allocation method works on, for the table. */
  protected basis(rule: MfcRule): number {
    switch (rule.allocation_method) {
      case 'physical_quantity':
        return rule.physical_basis_unit;
      case 'fixed_percentage':
        return rule.fixed_percentage ?? 0;
      case 'net_realizable_value':
        return rule.unit_sales_price - rule.further_processing_cost_unit - rule.selling_cost_unit;
      default:
        return rule.unit_sales_price;
    }
  }

  protected edit(rule: MfcRule): void {
    this.form.set({ ...rule });
  }

  protected reset(): void {
    this.form.set(emptyForm());
  }

  protected async save(): Promise<void> {
    const form = this.form();

    if (!this.valid() || form.bom_id === null || form.product_item_id === null) {
      return;
    }

    const payload: MfcRulePayload = {
      bom_id: form.bom_id,
      product_item_id: form.product_item_id,
      product_type: form.product_type,
      allocation_method: form.allocation_method,
      output_ratio_qty: form.output_ratio_qty,
      unit_sales_price: form.unit_sales_price,
      further_processing_cost_unit: form.further_processing_cost_unit,
      selling_cost_unit: form.selling_cost_unit,
      physical_basis_unit: form.physical_basis_unit,
      fixed_percentage:
        form.allocation_method === 'fixed_percentage' ? form.fixed_percentage : null,
      is_active: form.is_active,
    };

    if (await this.store.saveRule(payload, form.id ?? undefined)) {
      this.message.success(this.i18n.translate('manufacturing.costing.message.saved'));
      this.reset();
    }
  }

  protected confirmDelete(rule: MfcRule): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('manufacturing.costing.rules.deleteConfirmTitle'),
      nzContent: this.i18n.translate('manufacturing.costing.rules.deleteConfirmText'),
      nzOkText: this.i18n.translate('manufacturing.costing.action.delete'),
      nzCancelText: this.i18n.translate('manufacturing.costing.action.cancel'),
      nzOkDanger: true,
      nzOnOk: async () => {
        if (await this.store.deleteRule(rule.id)) {
          this.message.success(this.i18n.translate('manufacturing.costing.message.deleted'));
        }
      },
    });
  }
}
