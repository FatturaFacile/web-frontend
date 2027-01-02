import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, input, OnInit, signal, untracked } from '@angular/core';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  I18nService,
  PermissionsService,
  SHELF_LIFE_ENFORCEMENT_MODES,
  SHELF_LIFE_REFERENCE_DATE_TYPES,
  SHELF_LIFE_SALES_CHANNELS,
  ShelfLifeEnforcementMode,
  ShelfLifeReferenceDateType,
  ShelfLifeRule,
  ShelfLifeRulePayload,
  ShelfLifeSalesChannel,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ShelfLifeLookupStore, ShelfLifeRulesStore } from './shelf-life.stores';
import { nullable, SHELF_LIFE_MODULE, ShelfLifeRuleError, validateRule } from './shelf-life.util';

/**
 * Minimum residual shelf-life agreements of the customers and sales channels: list, create, edit and delete. Used as a page
 * (`/sales/shelf-life-rules`) and, with a `customerId`, as the "minimum shelf life" section of the customer detail.
 */
@Component({
  selector: 'app-shelf-life-rules',
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [ShelfLifeRulesStore],
  styleUrl: './shelf-life.scss',
  template: `
    @if (!embedded()) {
      <app-page-header
        [title]="'PAGE_TITLE.SHELF_LIFE_RULES' | translate"
        [subtitle]="'shelfLife.rules.intro' | translate"
      >
        <div header-actions class="toolbar">
          @if (canWrite) {
            <button nz-button nzType="primary" type="button" data-test="new-rule" (click)="openNew()">
              {{ 'shelfLife.rules.new' | translate }}
            </button>
          }
        </div>
      </app-page-header>
    } @else if (canWrite) {
      <div class="toolbar">
        <span class="spacer"></span>
        <button nz-button nzType="primary" type="button" data-test="new-rule" (click)="openNew()">
          {{ 'shelfLife.rules.new' | translate }}
        </button>
      </div>
    }

    @if (store.failed()) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="'shelfLife.message.loadFailed' | translate"
      ></nz-alert>
    }

    @if (!embedded()) {
      <div class="toolbar">
        <label class="field" for="slr-f-customer">
          <span>{{ 'shelfLife.rules.customer' | translate }}</span>
          <nz-select
            nzId="slr-f-customer"
            nzAllowClear
            nzShowSearch
            [ngModel]="store.filters().customer_id ?? null"
            (ngModelChange)="store.setFilter('customer_id', $event)"
          >
            @for (option of lookups.customers(); track option.value) {
              <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="slr-f-channel">
          <span>{{ 'shelfLife.rules.salesChannel' | translate }}</span>
          <nz-select
            nzId="slr-f-channel"
            nzAllowClear
            [ngModel]="store.filters().sales_channel ?? null"
            (ngModelChange)="store.setFilter('sales_channel', $event)"
          >
            @for (channel of channels; track channel) {
              <nz-option
                [nzValue]="channel"
                [nzLabel]="'shelfLife.channel.' + channel | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="slr-f-active">
          <span>{{ 'shelfLife.rules.active' | translate }}</span>
          <nz-select
            nzId="slr-f-active"
            nzAllowClear
            [ngModel]="store.filters().is_active ?? null"
            (ngModelChange)="store.setFilter('is_active', $event)"
          >
            <nz-option [nzValue]="true" [nzLabel]="'shelfLife.common.yes' | translate"></nz-option>
            <nz-option [nzValue]="false" [nzLabel]="'shelfLife.common.no' | translate"></nz-option>
          </nz-select>
        </label>
      </div>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        [nzFrontPagination]="false"
        [nzData]="store.rows()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageSize]="store.meta()?.per_page ?? 20"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzScroll]="{ x: '1100px' }"
        [nzNoResult]="noRules"
        (nzPageIndexChange)="store.setPage($event)"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'shelfLife.rules.scope' | translate }}</th>
            <th scope="col">{{ 'shelfLife.rules.item' | translate }}</th>
            <th scope="col" class="numeric">{{ 'shelfLife.rules.minDays' | translate }}</th>
            <th scope="col" class="numeric">{{ 'shelfLife.rules.minPercent' | translate }}</th>
            <th scope="col">{{ 'shelfLife.rules.enforcementMode' | translate }}</th>
            <th scope="col">{{ 'shelfLife.rules.referenceDate' | translate }}</th>
            <th scope="col" class="numeric">{{ 'shelfLife.rules.priority' | translate }}</th>
            <th scope="col">{{ 'shelfLife.rules.active' | translate }}</th>
            <th scope="col">{{ 'shelfLife.column.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (rule of table.data; track rule.id) {
            <tr [attr.data-test]="'rule-' + rule.id">
              <td>
                @if (rule.customer_id) {
                  <div>{{ rule.customer_name }}</div>
                } @else {
                  <div class="hint">{{ 'shelfLife.rules.allCustomers' | translate }}</div>
                }
                @if (rule.sales_channel) {
                  <nz-tag>{{ 'shelfLife.channel.' + rule.sales_channel | translate }}</nz-tag>
                }
              </td>
              <td>
                @if (rule.stock_item_id) {
                  {{ rule.stock_item_name }}
                } @else if (rule.stock_item_category_id) {
                  {{ rule.stock_item_category_name }}
                } @else {
                  <span class="hint">{{ 'shelfLife.rules.allItems' | translate }}</span>
                }
              </td>
              <td class="numeric">{{ rule.min_residual_days ?? '-' }}</td>
              <td class="numeric">
                @if (rule.min_residual_percent !== null) {
                  {{ rule.min_residual_percent | number: '1.0-2' }} %
                } @else {
                  -
                }
              </td>
              <td>
                <nz-tag [nzColor]="rule.enforcement_mode === 'hard_block' ? 'red' : 'orange'">{{
                  'shelfLife.enforcement.' + rule.enforcement_mode | translate
                }}</nz-tag>
              </td>
              <td>{{ 'shelfLife.referenceDate.' + rule.reference_date_type | translate }}</td>
              <td class="numeric">{{ rule.priority }}</td>
              <td>
                <nz-tag [nzColor]="rule.is_active ? 'green' : 'default'">{{
                  (rule.is_active ? 'shelfLife.common.yes' : 'shelfLife.common.no') | translate
                }}</nz-tag>
              </td>
              <td>
                @if (canWrite) {
                  <button nz-button nzSize="small" type="button" (click)="openEdit(rule)">
                    {{ 'shelfLife.common.edit' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'shelfLife.message.confirmDeleteRule' | translate"
                    [nzOkText]="'shelfLife.common.delete' | translate"
                    [nzCancelText]="'shelfLife.common.cancel' | translate"
                    (nzOnConfirm)="remove(rule)"
                  >
                    {{ 'shelfLife.common.delete' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      <ng-template #noRules>
        <nz-empty [nzNotFoundContent]="'shelfLife.rules.empty' | translate"></nz-empty>
      </ng-template>
    </nz-spin>

    <nz-modal
      [nzVisible]="formOpen()"
      [nzTitle]="(editing() ? 'shelfLife.rules.edit' : 'shelfLife.rules.new') | translate"
      [nzOkText]="'shelfLife.common.save' | translate"
      [nzCancelText]="'shelfLife.common.cancel' | translate"
      [nzOkLoading]="store.busy()"
      [nzWidth]="720"
      (nzOnOk)="submit()"
      (nzOnCancel)="formOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (problems().length > 0) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            data-test="rule-errors"
            [nzMessage]="problemList"
          ></nz-alert>
          <ng-template #problemList>
            @for (problem of problems(); track problem) {
              <div>{{ problem | translate }}</div>
            }
            @for (text of serverErrors(); track text) {
              <div>{{ text }}</div>
            }
          </ng-template>
        }

        <form [formGroup]="form" class="form-grid">
          @if (!embedded()) {
            <label class="field" for="slr-customer">
              <span>{{ 'shelfLife.rules.customer' | translate }}</span>
              <nz-select
                nzId="slr-customer"
                nzAllowClear
                nzShowSearch
                formControlName="customer_id"
                [nzPlaceHolder]="'shelfLife.rules.allCustomers' | translate"
              >
                @for (option of lookups.customers(); track option.value) {
                  <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
                }
              </nz-select>
            </label>
          }
          <label class="field" for="slr-channel">
            <span>{{ 'shelfLife.rules.salesChannel' | translate }}</span>
            <nz-select nzId="slr-channel" nzAllowClear formControlName="sales_channel">
              @for (channel of channels; track channel) {
                <nz-option
                  [nzValue]="channel"
                  [nzLabel]="'shelfLife.channel.' + channel | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="slr-item">
            <span>{{ 'shelfLife.rules.item' | translate }}</span>
            <nz-select
              nzId="slr-item"
              nzAllowClear
              nzShowSearch
              formControlName="stock_item_id"
              [nzPlaceHolder]="'shelfLife.rules.allItems' | translate"
            >
              @for (option of lookups.items(); track option.value) {
                <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="slr-category">
            <span>{{ 'shelfLife.rules.category' | translate }}</span>
            <nz-select
              nzId="slr-category"
              nzAllowClear
              nzShowSearch
              formControlName="stock_item_category_id"
              [nzPlaceHolder]="'shelfLife.rules.allItems' | translate"
            >
              @for (option of lookups.categories(); track option.value) {
                <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="slr-days">
            <span>{{ 'shelfLife.rules.minDays' | translate }}</span>
            <nz-input-number
              nzId="slr-days"
              formControlName="min_residual_days"
              [nzMin]="0"
              [nzMax]="36500"
              [nzStep]="1"
              [nzPrecision]="0"
            ></nz-input-number>
          </label>
          <label class="field" for="slr-percent">
            <span>{{ 'shelfLife.rules.minPercent' | translate }}</span>
            <nz-input-number
              nzId="slr-percent"
              formControlName="min_residual_percent"
              [nzMin]="0"
              [nzMax]="100"
              [nzStep]="1"
              [nzPrecision]="2"
            ></nz-input-number>
          </label>
          <p class="wide hint">{{ 'shelfLife.rules.minPercentHint' | translate }}</p>
          <label class="field" for="slr-mode">
            <span>{{ 'shelfLife.rules.enforcementMode' | translate }}</span>
            <nz-select nzId="slr-mode" formControlName="enforcement_mode">
              @for (mode of modes; track mode) {
                <nz-option
                  [nzValue]="mode"
                  [nzLabel]="'shelfLife.enforcement.' + mode | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="slr-reference">
            <span>{{ 'shelfLife.rules.referenceDate' | translate }}</span>
            <nz-select nzId="slr-reference" formControlName="reference_date_type">
              @for (type of referenceTypes; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="'shelfLife.referenceDate.' + type | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="slr-priority">
            <span>{{ 'shelfLife.rules.priority' | translate }}</span>
            <nz-input-number
              nzId="slr-priority"
              formControlName="priority"
              [nzMin]="-1000"
              [nzMax]="1000"
              [nzStep]="1"
              [nzPrecision]="0"
            ></nz-input-number>
          </label>
          <label class="field" for="slr-active">
            <span>{{ 'shelfLife.rules.active' | translate }}</span>
            <nz-switch nzId="slr-active" formControlName="is_active"></nz-switch>
          </label>
          <label class="field wide" for="slr-notes">
            <span>{{ 'shelfLife.rules.notes' | translate }}</span>
            <textarea nz-input id="slr-notes" rows="3" formControlName="notes"></textarea>
          </label>
        </form>
      </ng-container>
    </nz-modal>
  `,
})
export class ShelfLifeRulesComponent implements OnInit {
  /** Customer of the customer detail; the list shows only its rules and the form fixes it. */
  readonly customerId = input<string | null>(null);

  protected readonly store = inject(ShelfLifeRulesStore);
  protected readonly lookups = inject(ShelfLifeLookupStore);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly i18n = inject(I18nService);
  private readonly message = inject(NzMessageService);

  protected readonly canWrite = inject(PermissionsService).canWrite(SHELF_LIFE_MODULE);
  protected readonly channels = SHELF_LIFE_SALES_CHANNELS;
  protected readonly modes = SHELF_LIFE_ENFORCEMENT_MODES;
  protected readonly referenceTypes = SHELF_LIFE_REFERENCE_DATE_TYPES;
  protected readonly embedded = computed(() => !!this.customerId());

  protected readonly formOpen = signal(false);
  protected readonly editing = signal<ShelfLifeRule | null>(null);
  protected readonly problems = signal<ShelfLifeRuleError[]>([]);
  protected readonly serverErrors = signal<string[]>([]);

  protected readonly form = this.fb.group({
    customer_id: [''],
    sales_channel: ['' as ShelfLifeSalesChannel | ''],
    stock_item_id: [''],
    stock_item_category_id: [''],
    min_residual_days: [null as number | null, [Validators.min(0), Validators.max(36500)]],
    min_residual_percent: [null as number | null, [Validators.min(0), Validators.max(100)]],
    enforcement_mode: ['hard_block' as ShelfLifeEnforcementMode, [Validators.required]],
    reference_date_type: ['shipment_date' as ShelfLifeReferenceDateType, [Validators.required]],
    priority: [0, [Validators.min(-1000), Validators.max(1000)]],
    is_active: [true],
    notes: ['', [Validators.maxLength(2000)]],
  });

  constructor() {
    effect(() => {
      const customerId = this.customerId();
      // The store reads its filters and replaces them: tracked, the effect would run itself again without end.
      untracked(() => void this.store.setCustomer(customerId));
    });
  }

  ngOnInit(): void {
    void this.lookups.load();
  }

  protected openNew(): void {
    this.editing.set(null);
    this.problems.set([]);
    this.serverErrors.set([]);
    this.form.reset({
      customer_id: this.customerId() ?? '',
      sales_channel: '',
      stock_item_id: '',
      stock_item_category_id: '',
      min_residual_days: null,
      min_residual_percent: null,
      enforcement_mode: 'hard_block',
      reference_date_type: 'shipment_date',
      priority: 0,
      is_active: true,
      notes: '',
    });
    this.formOpen.set(true);
  }

  protected openEdit(rule: ShelfLifeRule): void {
    this.editing.set(rule);
    this.problems.set([]);
    this.serverErrors.set([]);
    this.form.reset({
      customer_id: rule.customer_id ?? '',
      sales_channel: rule.sales_channel ?? '',
      stock_item_id: rule.stock_item_id ?? '',
      stock_item_category_id: rule.stock_item_category_id ?? '',
      min_residual_days: rule.min_residual_days,
      min_residual_percent: rule.min_residual_percent,
      enforcement_mode: rule.enforcement_mode,
      reference_date_type: rule.reference_date_type,
      priority: rule.priority,
      is_active: rule.is_active,
      notes: rule.notes ?? '',
    });
    this.formOpen.set(true);
  }

  protected async submit(): Promise<void> {
    const payload = this.payload();
    const problems = validateRule(payload);
    this.problems.set(problems);
    this.serverErrors.set([]);
    if (problems.length > 0 || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const outcome = await this.store.save(payload, this.editing()?.id);
    if (outcome.ok) {
      this.formOpen.set(false);
      this.message.success(this.i18n.translate('shelfLife.message.ruleSaved'));
    } else if (outcome.status === 403) {
      this.message.error(this.i18n.translate('shelfLife.message.forbidden'));
    } else if (outcome.status === 422) {
      this.serverErrors.set(Object.values(outcome.errors).map((messages) => messages[0] ?? ''));
    }
  }

  protected async remove(rule: ShelfLifeRule): Promise<void> {
    const outcome = await this.store.remove(rule.id);
    if (outcome.ok) {
      this.message.success(this.i18n.translate('shelfLife.message.ruleDeleted'));
    } else if (outcome.status === 403) {
      this.message.error(this.i18n.translate('shelfLife.message.forbidden'));
    }
  }

  /** The request body: blank selects become null so the API clears the field. */
  private payload(): ShelfLifeRulePayload {
    const value = this.form.getRawValue();
    return {
      customer_id: nullable(this.customerId() ?? value.customer_id),
      sales_channel: nullable(value.sales_channel),
      stock_item_id: nullable(value.stock_item_id),
      stock_item_category_id: nullable(value.stock_item_category_id),
      min_residual_days: nullable(value.min_residual_days),
      min_residual_percent: nullable(value.min_residual_percent),
      enforcement_mode: value.enforcement_mode,
      reference_date_type: value.reference_date_type,
      priority: value.priority ?? 0,
      is_active: value.is_active,
      notes: nullable(value.notes.trim()),
    };
  }
}
