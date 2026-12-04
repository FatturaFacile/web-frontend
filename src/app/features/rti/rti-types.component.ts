import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  RTI_BILLING_CYCLES,
  RTI_CATEGORIES,
  RTI_COUNTERPARTY_TYPES,
  RTI_CURRENCIES,
  RTI_TRACKING_MODES,
  RtiContainerType,
  RtiCounterpartyType,
  RtiResolvedTerms,
  RtiRule,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { RtiContactSelectComponent, RtiTypeSelectComponent } from './rti-selects.component';
import { RtiCatalogStore } from './rti.stores';
import { activeFilters, isoDate, RtiProblem } from './rti.util';

/** Container types (master catalog) and the free-days / demurrage rules per counterparty, with the resolver that shows which rule wins. */
@Component({
  selector: 'app-rti-types',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    RtiContactSelectComponent,
    RtiTypeSelectComponent,
    TranslatePipe,
  ],
  providers: [RtiCatalogStore],
  styleUrl: './rti.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.RTI_TYPES' | translate"
      [subtitle]="'RTI.UI.types_hint' | translate"
    ></app-page-header>

    @if (feedback(); as message) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        [nzType]="message.type"
        [nzMessage]="message.text ?? (message.key | translate)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('RTI.UI.load_error' | translate)"
      ></nz-alert>
    }

    <nz-tabs (nzSelectedIndexChange)="onTab($event)">
      <nz-tab [nzTitle]="'RTI.UI.tab_types' | translate">
        <div class="toolbar">
          <label class="field grow">
            <span>{{ 'RTI.UI.search' | translate }}</span>
            <input
              nz-input
              data-test="type-search"
              [ngModel]="typeSearch()"
              (ngModelChange)="typeSearch.set($event)"
              (keyup.enter)="searchTypes()"
            />
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.col_category' | translate }}</span>
            <nz-select
              nzAllowClear
              data-test="type-category"
              [ngModel]="typeCategory()"
              (ngModelChange)="typeCategory.set($event ?? null); searchTypes()"
            >
              @for (value of categories; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'RTI.V.CATEGORY.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <button
            nz-button
            type="button"
            data-test="type-new"
            nzType="primary"
            (click)="openType(null)"
          >
            {{ 'RTI.UI.new_type' | translate }}
          </button>
        </div>
        <nz-spin [nzSpinning]="store.loading()">
          <nz-table
            nzSize="small"
            data-test="types-table"
            [nzData]="store.types()"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th>{{ 'RTI.UI.col_code' | translate }}</th>
                <th>{{ 'RTI.UI.col_name' | translate }}</th>
                <th>{{ 'RTI.UI.col_category' | translate }}</th>
                <th>{{ 'RTI.UI.col_tracking' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_free_days' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_daily_rate' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_replacement_value' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_deposit_amount' | translate }}</th>
                <th>{{ 'RTI.UI.col_sanitation' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_units' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (type of store.types(); track type.id) {
                <tr [attr.data-test]="'type-row-' + type.code">
                  <td>{{ type.code }}</td>
                  <td>
                    {{ type.name }}
                    @if (!type.is_active) {
                      <nz-tag>{{ 'RTI.UI.inactive' | translate }}</nz-tag>
                    }
                  </td>
                  <td>{{ 'RTI.V.CATEGORY.' + type.category | translate }}</td>
                  <td>{{ 'RTI.V.TRACKING.' + type.tracking_mode | translate }}</td>
                  <td class="num">{{ type.default_free_days }}</td>
                  <td class="num">
                    {{ type.default_daily_demurrage_rate | number: '1.2-4' }} {{ type.currency }}
                  </td>
                  <td class="num">
                    {{ type.replacement_value | number: '1.2-2' }} {{ type.currency }}
                  </td>
                  <td class="num">
                    {{ type.deposit_amount | number: '1.2-2' }} {{ type.currency }}
                  </td>
                  <td>
                    @if (type.requires_sanitation_on_return) {
                      <nz-tag nzColor="warning">{{ 'RTI.UI.on_return' | translate }}</nz-tag>
                    }
                    @if (type.requires_periodic_inspection) {
                      <nz-tag nzColor="blue"
                        >ADR {{ type.inspection_interval_months }}
                        {{ 'RTI.UI.months' | translate }}</nz-tag
                      >
                    }
                  </td>
                  <td class="num">{{ type.units_count ?? 0 }}</td>
                  <td class="row-actions">
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      [attr.data-test]="'type-edit-' + type.code"
                      (click)="openType(type)"
                    >
                      {{ 'RTI.UI.edit' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'RTI.UI.confirm_delete' | translate"
                      [attr.data-test]="'type-delete-' + type.code"
                      (nzOnConfirm)="removeType(type)"
                    >
                      {{ 'RTI.UI.delete' | translate }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'RTI.UI.tab_rules' | translate">
        <ng-template nz-tab>
          <div class="toolbar">
            <button
              nz-button
              type="button"
              data-test="rule-new"
              nzType="primary"
              (click)="openRule(null)"
            >
              {{ 'RTI.UI.new_rule' | translate }}
            </button>
          </div>
          <nz-table
            nzSize="small"
            data-test="rules-table"
            [nzData]="store.rules()"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th>{{ 'RTI.UI.col_counterparty_type' | translate }}</th>
                <th>{{ 'RTI.UI.col_counterparty' | translate }}</th>
                <th>{{ 'RTI.UI.col_type' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_free_days' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_grace_days' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_daily_rate' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_buyout_days' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_replacement_price' | translate }}</th>
                <th>{{ 'RTI.UI.col_validity' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (rule of store.rules(); track rule.id) {
                <tr>
                  <td>{{ 'RTI.V.COUNTERPARTY.' + rule.counterparty_type | translate }}</td>
                  <td>
                    {{
                      rule.counterparty_id
                        ? rule.counterparty_id.slice(0, 8)
                        : ('RTI.UI.all_counterparties' | translate)
                    }}
                  </td>
                  <td>{{ rule.container_type_code ?? ('RTI.UI.all_types' | translate) }}</td>
                  <td class="num">{{ rule.free_days }}</td>
                  <td class="num">{{ rule.grace_period_days }}</td>
                  <td class="num">
                    {{ rule.daily_demurrage_rate | number: '1.2-4' }} {{ rule.currency }}
                  </td>
                  <td class="num">{{ rule.buyout_threshold_days ?? '—' }}</td>
                  <td class="num">
                    {{
                      rule.replacement_unit_price === null
                        ? '—'
                        : (rule.replacement_unit_price | number: '1.2-2')
                    }}
                  </td>
                  <td>
                    {{ rule.valid_from ?? '…' }} → {{ rule.valid_to ?? '…' }}
                    @if (!rule.is_active) {
                      <nz-tag>{{ 'RTI.UI.inactive' | translate }}</nz-tag>
                    }
                  </td>
                  <td class="row-actions">
                    <button nz-button nzSize="small" type="button" (click)="openRule(rule)">
                      {{ 'RTI.UI.edit' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'RTI.UI.confirm_delete' | translate"
                      (nzOnConfirm)="removeRule(rule)"
                    >
                      {{ 'RTI.UI.delete' | translate }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>

          <h3 class="section-title">{{ 'RTI.UI.resolver_title' | translate }}</h3>
          <p class="hint">{{ 'RTI.UI.resolver_hint' | translate }}</p>
          <div class="toolbar" data-test="resolver">
            <div class="field">
              <span>{{ 'RTI.UI.col_type' | translate }}</span>
              <app-rti-type-select
                testId="resolver-type"
                [value]="resolveType()"
                (valueChange)="resolveType.set($event)"
              />
            </div>
            <label class="field">
              <span>{{ 'RTI.UI.col_counterparty_type' | translate }}</span>
              <nz-select
                data-test="resolver-kind"
                [ngModel]="resolveKind()"
                (ngModelChange)="resolveKind.set($event)"
              >
                @for (value of counterpartyTypes; track value) {
                  <nz-option
                    [nzValue]="value"
                    [nzLabel]="'RTI.V.COUNTERPARTY.' + value | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <div class="field">
              <span>{{ 'RTI.UI.col_counterparty' | translate }}</span>
              <app-rti-contact-select
                testId="resolver-contact"
                [value]="resolveContact()"
                (valueChange)="resolveContact.set($event)"
              />
            </div>
            <button
              nz-button
              type="button"
              data-test="resolve"
              [disabled]="!resolveType()"
              (click)="resolve()"
            >
              {{ 'RTI.UI.resolve' | translate }}
            </button>
          </div>
          @if (resolved(); as terms) {
            <nz-card nzSize="small" data-test="resolved">
              <p>
                <strong>{{ 'RTI.V.SOURCE.' + terms.source | translate }}</strong>
              </p>
              <p>
                {{
                  'RTI.UI.resolved_text'
                    | translate
                      : {
                          free: terms.free_days,
                          grace: terms.grace_period_days,
                          rate: (terms.daily_demurrage_rate | number: '1.2-4') ?? '',
                          currency: terms.currency,
                        }
                }}
              </p>
              @if (terms.buyout_threshold_days !== null) {
                <p>
                  {{
                    'RTI.UI.resolved_buyout'
                      | translate
                        : {
                            days: terms.buyout_threshold_days,
                            price: (terms.replacement_unit_price | number: '1.2-2') ?? '',
                            currency: terms.currency,
                          }
                  }}
                </p>
              }
            </nz-card>
          }
        </ng-template>
      </nz-tab>
    </nz-tabs>

    <nz-modal
      [nzVisible]="typeOpen()"
      [nzTitle]="(editingType() ? 'RTI.UI.edit_type' : 'RTI.UI.new_type') | translate"
      [nzOkText]="'RTI.UI.save' | translate"
      [nzCancelText]="'RTI.UI.cancel' | translate"
      [nzOkDisabled]="typeForm.invalid"
      [nzOkLoading]="saving()"
      nzWidth="760px"
      (nzOnOk)="saveType()"
      (nzOnCancel)="typeOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (modalProblem(); as problem) {
          <nz-alert
            class="feedback"
            data-test="modal-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="problem.detail ?? ('RTI.UI.save_error' | translate)"
          ></nz-alert>
        }
        <form class="form-grid" [formGroup]="typeForm" data-test="type-form">
          <label class="field">
            <span>{{ 'RTI.UI.col_code' | translate }}</span>
            <input nz-input formControlName="code" data-test="type-code" />
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.col_name' | translate }}</span>
            <input nz-input formControlName="name" data-test="type-name" />
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.col_category' | translate }}</span>
            <nz-select formControlName="category">
              @for (value of categories; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'RTI.V.CATEGORY.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.col_tracking' | translate }}</span>
            <nz-select formControlName="tracking_mode" data-test="type-tracking">
              @for (value of trackingModes; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'RTI.V.TRACKING.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.pool_provider' | translate }}</span>
            <input nz-input formControlName="pool_provider" placeholder="CHEP, LPR, IFCO, EPAL" />
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.currency' | translate }}</span>
            <nz-select formControlName="currency">
              @for (value of currencies; track value) {
                <nz-option [nzValue]="value" [nzLabel]="value"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.tare_weight_kg' | translate }}</span>
            <nz-input-number formControlName="tare_weight_kg" [nzMin]="0"></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.capacity_liters' | translate }}</span>
            <nz-input-number formControlName="capacity_liters" [nzMin]="0"></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.dimensions_cm' | translate }}</span>
            <input nz-input formControlName="dimensions_cm" placeholder="120x80x100" />
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.col_replacement_value' | translate }}</span>
            <nz-input-number formControlName="replacement_value" [nzMin]="0"></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.col_deposit_amount' | translate }}</span>
            <nz-input-number formControlName="deposit_amount" [nzMin]="0"></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.col_free_days' | translate }}</span>
            <nz-input-number
              formControlName="default_free_days"
              [nzMin]="0"
              data-test="type-free-days"
            ></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.col_daily_rate' | translate }}</span>
            <nz-input-number
              formControlName="default_daily_demurrage_rate"
              [nzMin]="0"
              data-test="type-rate"
            ></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.billing_cycle' | translate }}</span>
            <nz-select formControlName="billing_cycle">
              @for (value of billingCycles; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'RTI.V.BILLING_CYCLE.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.max_uses' | translate }}</span>
            <nz-input-number
              formControlName="max_uses_before_sanitation"
              [nzMin]="0"
            ></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.inspection_interval' | translate }}</span>
            <nz-input-number
              formControlName="inspection_interval_months"
              [nzMin]="1"
              data-test="type-interval"
            ></nz-input-number>
          </label>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label class="field wide" nz-checkbox formControlName="requires_sanitation_on_return">{{
            'RTI.UI.requires_sanitation' | translate
          }}</label>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label
            class="field wide"
            nz-checkbox
            formControlName="requires_periodic_inspection"
            data-test="type-inspection"
            >{{ 'RTI.UI.requires_inspection' | translate }}</label
          >
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label class="field wide" nz-checkbox formControlName="is_active">{{
            'RTI.UI.active' | translate
          }}</label>
          <label class="field wide">
            <span>{{ 'RTI.UI.description' | translate }}</span>
            <textarea nz-input rows="2" formControlName="description"></textarea>
          </label>
        </form>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="ruleOpen()"
      [nzTitle]="(editingRule() ? 'RTI.UI.edit_rule' : 'RTI.UI.new_rule') | translate"
      [nzOkText]="'RTI.UI.save' | translate"
      [nzCancelText]="'RTI.UI.cancel' | translate"
      [nzOkDisabled]="ruleForm.invalid"
      [nzOkLoading]="saving()"
      nzWidth="760px"
      (nzOnOk)="saveRule()"
      (nzOnCancel)="ruleOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (modalProblem(); as problem) {
          <nz-alert
            class="feedback"
            data-test="modal-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="problem.detail ?? ('RTI.UI.save_error' | translate)"
          ></nz-alert>
        }
        <form class="form-grid" [formGroup]="ruleForm" data-test="rule-form">
          <label class="field">
            <span>{{ 'RTI.UI.col_counterparty_type' | translate }}</span>
            <nz-select formControlName="counterparty_type">
              @for (value of counterpartyTypes; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'RTI.V.COUNTERPARTY.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <div class="field">
            <span
              >{{ 'RTI.UI.col_counterparty' | translate }} ({{
                'RTI.UI.optional_default_tier' | translate
              }})</span
            >
            <app-rti-contact-select
              testId="rule-contact"
              [value]="ruleForm.controls.counterparty_id.value"
              (valueChange)="ruleForm.controls.counterparty_id.setValue($event)"
            />
          </div>
          <div class="field">
            <span
              >{{ 'RTI.UI.col_type' | translate }} ({{
                'RTI.UI.optional_any_type' | translate
              }})</span
            >
            <app-rti-type-select
              testId="rule-type"
              [value]="ruleForm.controls.rti_container_type_id.value"
              (valueChange)="ruleForm.controls.rti_container_type_id.setValue($event)"
            />
          </div>
          <label class="field">
            <span>{{ 'RTI.UI.col_free_days' | translate }}</span>
            <nz-input-number
              formControlName="free_days"
              [nzMin]="0"
              data-test="rule-free-days"
            ></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.col_grace_days' | translate }}</span>
            <nz-input-number formControlName="grace_period_days" [nzMin]="0"></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.col_daily_rate' | translate }}</span>
            <nz-input-number
              formControlName="daily_demurrage_rate"
              [nzMin]="0"
              data-test="rule-rate"
            ></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.col_buyout_days' | translate }}</span>
            <nz-input-number formControlName="buyout_threshold_days" [nzMin]="1"></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.col_replacement_price' | translate }}</span>
            <nz-input-number formControlName="replacement_unit_price" [nzMin]="0"></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.currency' | translate }}</span>
            <nz-select formControlName="currency">
              @for (value of currencies; track value) {
                <nz-option [nzValue]="value" [nzLabel]="value"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.valid_from' | translate }}</span>
            <nz-date-picker formControlName="valid_from"></nz-date-picker>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.valid_to' | translate }}</span>
            <nz-date-picker formControlName="valid_to"></nz-date-picker>
          </label>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label class="field wide" nz-checkbox formControlName="is_active">{{
            'RTI.UI.active' | translate
          }}</label>
        </form>
      </ng-container>
    </nz-modal>
  `,
})
export class RtiTypesComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly store = inject(RtiCatalogStore);

  protected readonly categories = RTI_CATEGORIES;
  protected readonly trackingModes = RTI_TRACKING_MODES;
  protected readonly billingCycles = RTI_BILLING_CYCLES;
  protected readonly counterpartyTypes = RTI_COUNTERPARTY_TYPES;
  protected readonly currencies = RTI_CURRENCIES;

  protected readonly feedback = signal<{
    type: 'success' | 'error';
    key: string;
    text: string | null;
  } | null>(null);
  protected readonly modalProblem = signal<RtiProblem | null>(null);
  protected readonly saving = signal(false);
  protected readonly typeSearch = signal('');
  protected readonly typeCategory = signal<string | null>(null);

  protected readonly typeOpen = signal(false);
  protected readonly editingType = signal<RtiContainerType | null>(null);
  protected readonly ruleOpen = signal(false);
  protected readonly editingRule = signal<RtiRule | null>(null);

  protected readonly resolveType = signal<string | null>(null);
  protected readonly resolveKind = signal<RtiCounterpartyType>('customer');
  protected readonly resolveContact = signal<string | null>(null);
  protected readonly resolved = signal<RtiResolvedTerms | null>(null);

  protected readonly typeForm = this.fb.group({
    code: ['', [Validators.required, Validators.maxLength(40)]],
    name: ['', [Validators.required, Validators.maxLength(160)]],
    description: [''],
    category: ['ibc_tank', Validators.required],
    tracking_mode: ['serialized', Validators.required],
    pool_provider: [''],
    tare_weight_kg: this.fb.control<number | null>(null),
    capacity_liters: this.fb.control<number | null>(null),
    dimensions_cm: [''],
    replacement_value: [0],
    deposit_amount: [0],
    currency: ['EUR'],
    default_free_days: [30],
    default_daily_demurrage_rate: [0],
    billing_cycle: ['monthly'],
    requires_sanitation_on_return: [false],
    max_uses_before_sanitation: [1],
    requires_periodic_inspection: [false],
    inspection_interval_months: this.fb.control<number | null>(null),
    is_active: [true],
  });

  protected readonly ruleForm = this.fb.group({
    counterparty_type: ['customer', Validators.required],
    counterparty_id: this.fb.control<string | null>(null),
    rti_container_type_id: this.fb.control<string | null>(null),
    free_days: [30, [Validators.required, Validators.min(0)]],
    grace_period_days: [0],
    daily_demurrage_rate: [0, [Validators.required, Validators.min(0)]],
    buyout_threshold_days: this.fb.control<number | null>(null),
    replacement_unit_price: this.fb.control<number | null>(null),
    currency: ['EUR'],
    valid_from: this.fb.control<Date | null>(null),
    valid_to: this.fb.control<Date | null>(null),
    is_active: [true],
  });

  ngOnInit(): void {
    void this.store.loadTypes();
  }

  protected onTab(index: number): void {
    if (index === 1 && this.store.rules().length === 0) {
      void this.store.loadRules();
    }
  }

  protected searchTypes(): void {
    void this.store.loadTypes(
      activeFilters({ search: this.typeSearch(), category: this.typeCategory() ?? undefined }),
    );
  }

  protected openType(type: RtiContainerType | null): void {
    this.editingType.set(type);
    this.modalProblem.set(null);
    if (type === null) {
      this.typeForm.reset();
    } else {
      this.typeForm.reset({
        code: type.code,
        name: type.name,
        description: type.description ?? '',
        category: type.category,
        tracking_mode: type.tracking_mode,
        pool_provider: type.pool_provider ?? '',
        tare_weight_kg: type.tare_weight_kg,
        capacity_liters: type.capacity_liters,
        dimensions_cm: type.dimensions_cm ?? '',
        replacement_value: type.replacement_value,
        deposit_amount: type.deposit_amount ?? 0,
        currency: type.currency,
        default_free_days: type.default_free_days,
        default_daily_demurrage_rate: type.default_daily_demurrage_rate,
        billing_cycle: type.billing_cycle,
        requires_sanitation_on_return: type.requires_sanitation_on_return,
        max_uses_before_sanitation: type.max_uses_before_sanitation,
        requires_periodic_inspection: type.requires_periodic_inspection,
        inspection_interval_months: type.inspection_interval_months,
        is_active: type.is_active,
      });
    }
    this.typeOpen.set(true);
  }

  protected async saveType(): Promise<void> {
    if (this.typeForm.invalid) {
      return;
    }
    this.saving.set(true);
    const raw = this.typeForm.getRawValue();
    const outcome = await this.store.saveType(
      {
        ...raw,
        category: raw.category as RtiContainerType['category'],
        tracking_mode: raw.tracking_mode as RtiContainerType['tracking_mode'],
        billing_cycle: raw.billing_cycle as RtiContainerType['billing_cycle'],
        pool_provider: raw.pool_provider.trim() === '' ? null : raw.pool_provider,
        dimensions_cm: raw.dimensions_cm.trim() === '' ? null : raw.dimensions_cm,
        description: raw.description.trim() === '' ? null : raw.description,
      },
      this.editingType()?.id ?? null,
    );
    this.saving.set(false);
    this.modalProblem.set(outcome.problem);
    if (outcome.ok) {
      this.typeOpen.set(false);
      this.feedback.set({ type: 'success', key: 'RTI.UI.saved', text: null });
    }
  }

  protected async removeType(type: RtiContainerType): Promise<void> {
    const outcome = await this.store.removeType(type.id);
    this.feedback.set(
      outcome.ok
        ? null
        : { type: 'error', key: 'RTI.UI.save_error', text: outcome.problem?.detail ?? null },
    );
  }

  protected openRule(rule: RtiRule | null): void {
    this.editingRule.set(rule);
    this.modalProblem.set(null);
    if (rule === null) {
      this.ruleForm.reset();
    } else {
      this.ruleForm.reset({
        counterparty_type: rule.counterparty_type,
        counterparty_id: rule.counterparty_id,
        rti_container_type_id: rule.rti_container_type_id,
        free_days: rule.free_days,
        grace_period_days: rule.grace_period_days,
        daily_demurrage_rate: rule.daily_demurrage_rate,
        buyout_threshold_days: rule.buyout_threshold_days,
        replacement_unit_price: rule.replacement_unit_price,
        currency: rule.currency,
        valid_from: rule.valid_from ? new Date(rule.valid_from) : null,
        valid_to: rule.valid_to ? new Date(rule.valid_to) : null,
        is_active: rule.is_active,
      });
    }
    this.ruleOpen.set(true);
  }

  protected async saveRule(): Promise<void> {
    if (this.ruleForm.invalid) {
      return;
    }
    this.saving.set(true);
    const raw = this.ruleForm.getRawValue();
    const outcome = await this.store.saveRule(
      {
        ...raw,
        counterparty_type: raw.counterparty_type as RtiCounterpartyType,
        valid_from: raw.valid_from ? isoDate(raw.valid_from) : null,
        valid_to: raw.valid_to ? isoDate(raw.valid_to) : null,
      },
      this.editingRule()?.id ?? null,
    );
    this.saving.set(false);
    this.modalProblem.set(outcome.problem);
    if (outcome.ok) {
      this.ruleOpen.set(false);
      void this.store.loadRules();
    }
  }

  protected async removeRule(rule: RtiRule): Promise<void> {
    const outcome = await this.store.removeRule(rule.id);
    this.feedback.set(
      outcome.ok
        ? null
        : { type: 'error', key: 'RTI.UI.save_error', text: outcome.problem?.detail ?? null },
    );
  }

  protected async resolve(): Promise<void> {
    const typeId = this.resolveType();
    if (!typeId) {
      return;
    }
    const outcome = await this.store.resolve({
      rti_container_type_id: typeId,
      counterparty_type: this.resolveKind(),
      counterparty_id: this.resolveContact(),
    });
    this.resolved.set(outcome.value);
    this.feedback.set(
      outcome.ok
        ? null
        : { type: 'error', key: 'RTI.UI.save_error', text: outcome.problem?.detail ?? null },
    );
  }
}
