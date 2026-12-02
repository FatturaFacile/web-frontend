import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PermissionsService,
  TP_AXES,
  TP_BENEFIT_CHECKS,
  TP_COST_CLASSIFICATIONS,
  TP_DRIVERS,
  TP_METHODS,
  TP_SERVICE_CATEGORIES,
  TP_AGREEMENT_STATUSES,
  TpAgreement,
  TpAgreementPayload,
  TpAxis,
  TpChecklistItem,
  TpClassificationRule,
  TpCostClassification,
  TpDriver,
  TpMethod,
  TpServiceCategory,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { AgreementsStore } from './agreements.store';
import {
  agreementStatusColor,
  blankToNull,
  customKeySum,
  isCustomKeyComplete,
  toNumber,
  TRANSFER_PRICING_MODULE,
} from './transfer-pricing.util';

type RuleField = 'cost_center_id' | 'nature_type' | 'source_type' | 'account_code' | 'keyword';

interface RuleRow {
  field: RuleField;
  value: string;
  classification: TpCostClassification;
}

interface AgreementForm {
  provider_tenant_id: string | null;
  recipient_tenant_id: string | null;
  recipient_contact_id: string | null;
  contract_code: string;
  title: string;
  service_category: TpServiceCategory;
  tp_method: TpMethod;
  markup_percentage: number;
  allocation_driver: TpDriver;
  driver_value: number;
  driver_certified_by: string;
  driver_certified_at: string;
  driver_period: string;
  driver_source: string;
  shared_cost_center_ids: string[];
  rules: RuleRow[];
  currency: string;
  vat_rate: number;
  jurisdiction_axis: TpAxis;
  effective_from: string;
  effective_to: string;
  notes: string;
  benefit_test_description: string;
  checklist: TpChecklistItem[];
}

const RULE_FIELDS: readonly RuleField[] = [
  'cost_center_id',
  'nature_type',
  'source_type',
  'account_code',
  'keyword',
];
const NATURES = [
  'direct_material',
  'direct_labor',
  'variable_overhead',
  'fixed_overhead',
  'opex',
] as const;

function emptyChecklist(): TpChecklistItem[] {
  return TP_BENEFIT_CHECKS.map((key) => ({ key, checked: false, evidence_note: '' }));
}

function emptyForm(markup: number): AgreementForm {
  return {
    provider_tenant_id: null,
    recipient_tenant_id: null,
    recipient_contact_id: null,
    contract_code: '',
    title: '',
    service_category: 'MANAGEMENT_FEES',
    tp_method: 'COST_PLUS',
    markup_percentage: markup,
    allocation_driver: 'HEADCOUNT',
    driver_value: 0,
    driver_certified_by: '',
    driver_certified_at: '',
    driver_period: '',
    driver_source: '',
    shared_cost_center_ids: [],
    rules: [],
    currency: 'CHF',
    vat_rate: 0,
    jurisdiction_axis: 'CH_IT',
    effective_from: '',
    effective_to: '',
    notes: '',
    benefit_test_description: '',
    checklist: emptyChecklist(),
  };
}

/**
 * Intercompany service agreements and the benefit test registry (Mod 226): CH-IT and group agreements with the OECD method, the contractual mark-up, the
 * certified allocation driver (a custom key must add up to 100%), the shared cost centers and classification rules, and the benefit test checklist with the
 * contract attachment. Activation needs the shared centers and a certified driver.
 */
@Component({
  selector: 'app-tp-agreements',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [AgreementsStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.TP_AGREEMENTS' | translate"></app-page-header>

    @if (store.error(); as key) {
      <nz-alert
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="key | translate"
        (nzOnClose)="store.clearError()"
      ></nz-alert>
    }

    <div class="toolbar">
      <input
        nz-input
        type="search"
        [placeholder]="'tp.agreements.search' | translate"
        [ngModel]="store.filters().q ?? ''"
        (ngModelChange)="store.setFilters({ q: $event })"
      />
      <nz-select
        nzAllowClear
        [nzPlaceHolder]="'tp.field.status' | translate"
        [ngModel]="store.filters().status ?? null"
        (ngModelChange)="store.setFilters({ status: $event ?? null })"
      >
        @for (status of statuses; track status) {
          <nz-option
            [nzValue]="status"
            [nzLabel]="'tp.enum.AgreementStatus.' + status | translate"
          ></nz-option>
        }
      </nz-select>
      <nz-select
        nzAllowClear
        [nzPlaceHolder]="'tp.field.serviceCategory' | translate"
        [ngModel]="store.filters().service_category ?? null"
        (ngModelChange)="store.setFilters({ service_category: $event ?? null })"
      >
        @for (category of categories; track category) {
          <nz-option
            [nzValue]="category"
            [nzLabel]="'tp.enum.ServiceCategory.' + category | translate"
          ></nz-option>
        }
      </nz-select>
      @if (canWrite()) {
        <button nz-button nzType="primary" (click)="openNew()">
          {{ 'tp.action.newAgreement' | translate }}
        </button>
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.rows().length === 0 && !store.loading()) {
        <nz-empty [nzNotFoundContent]="'tp.agreements.empty' | translate"></nz-empty>
      } @else {
        <nz-table
          #table
          nzSize="small"
          [nzData]="store.rows()"
          [nzFrontPagination]="false"
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          [nzPageSize]="store.meta()?.per_page ?? 20"
          (nzPageIndexChange)="store.setPage($event)"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'tp.field.contractCode' | translate }}</th>
              <th scope="col">{{ 'tp.field.title' | translate }}</th>
              <th scope="col">{{ 'tp.field.recipient' | translate }}</th>
              <th scope="col">{{ 'tp.field.serviceCategory' | translate }}</th>
              <th scope="col">{{ 'tp.field.method' | translate }}</th>
              <th scope="col">{{ 'tp.field.markup' | translate }}</th>
              <th scope="col">{{ 'tp.field.driver' | translate }}</th>
              <th scope="col">{{ 'tp.field.benefitTest' | translate }}</th>
              <th scope="col">{{ 'tp.field.status' | translate }}</th>
              <th scope="col"></th>
            </tr>
          </thead>
          <tbody>
            @for (agreement of table.data; track agreement.id) {
              <tr>
                <td>{{ agreement.contract_code }}</td>
                <td>{{ agreement.title }}</td>
                <td>{{ agreement.recipient_name }}</td>
                <td>{{ 'tp.enum.ServiceCategory.' + agreement.service_category | translate }}</td>
                <td>
                  <nz-tag>{{ 'tp.enum.TpMethod.' + agreement.tp_method | translate }}</nz-tag>
                </td>
                <td>{{ agreement.markup_percentage }} %</td>
                <td>{{ 'tp.enum.AllocationDriver.' + agreement.allocation_driver | translate }}</td>
                <td>
                  <nz-tag [nzColor]="agreement.benefit_test_verified ? 'green' : 'orange'">
                    {{
                      (agreement.benefit_test_verified
                        ? 'tp.benefit.verified'
                        : 'tp.benefit.pending'
                      ) | translate
                    }}
                  </nz-tag>
                </td>
                <td>
                  <nz-tag [nzColor]="statusColor(agreement.status)">{{
                    'tp.enum.AgreementStatus.' + agreement.status | translate
                  }}</nz-tag>
                </td>
                <td class="row-actions">
                  <button nz-button nzSize="small" (click)="openEdit(agreement)">
                    {{ (canWrite() ? 'tp.action.edit' : 'tp.action.view') | translate }}
                  </button>
                  @if (canWrite()) {
                    @if (agreement.status === 'DRAFT' || agreement.status === 'SUSPENDED') {
                      <button
                        nz-button
                        nzSize="small"
                        nzType="primary"
                        (click)="run(store.activate(agreement.id))"
                      >
                        {{ 'tp.action.activate' | translate }}
                      </button>
                    }
                    @if (agreement.status === 'ACTIVE') {
                      <button
                        nz-button
                        nzSize="small"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'tp.confirm.suspend' | translate"
                        (nzOnConfirm)="run(store.suspend(agreement.id))"
                      >
                        {{ 'tp.action.suspend' | translate }}
                      </button>
                    }
                    @if (agreement.status === 'DRAFT') {
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        nz-popconfirm
                        [nzPopconfirmTitle]="'tp.confirm.deleteAgreement' | translate"
                        (nzOnConfirm)="run(store.remove(agreement.id))"
                      >
                        {{ 'tp.action.delete' | translate }}
                      </button>
                    }
                  }
                  @if (agreement.contract_attachment_path) {
                    <button nz-button nzSize="small" (click)="store.downloadAttachment(agreement)">
                      {{ 'tp.action.downloadContract' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      nzPlacement="right"
      [nzWidth]="720"
      [nzTitle]="
        (editingId() === null ? 'tp.action.newAgreement' : 'tp.action.editAgreement') | translate
      "
      (nzOnClose)="drawerOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <form class="form" (ngSubmit)="save()">
          <h4>{{ 'tp.section.parties' | translate }}</h4>
          <label class="field" for="a-provider">
            <span>{{ 'tp.field.provider' | translate }}</span>
            <nz-select
              nzId="a-provider"
              name="provider"
              [ngModel]="form().provider_tenant_id"
              (ngModelChange)="patch({ provider_tenant_id: $event })"
            >
              @for (entity of entities(); track entity.tenant_id) {
                <nz-option [nzValue]="entity.tenant_id" [nzLabel]="entity.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="a-recipient">
            <span>{{ 'tp.field.recipient' | translate }}</span>
            <nz-select
              nzId="a-recipient"
              name="recipient"
              [ngModel]="form().recipient_tenant_id"
              (ngModelChange)="patch({ recipient_tenant_id: $event })"
            >
              @for (entity of entities(); track entity.tenant_id) {
                <nz-option [nzValue]="entity.tenant_id" [nzLabel]="entity.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="a-contact">
            <span>{{ 'tp.field.recipientContact' | translate }}</span>
            <nz-select
              nzId="a-contact"
              nzAllowClear
              nzShowSearch
              name="contact"
              [ngModel]="form().recipient_contact_id"
              (ngModelChange)="patch({ recipient_contact_id: $event ?? null })"
            >
              @for (contact of store.dictionary()?.contacts ?? []; track contact.id) {
                <nz-option [nzValue]="contact.id" [nzLabel]="contact.name"></nz-option>
              }
            </nz-select>
            <small class="hint">{{ 'tp.field.recipientContactHint' | translate }}</small>
          </label>

          <h4>{{ 'tp.section.contract' | translate }}</h4>
          <label class="field" for="a-code">
            <span>{{ 'tp.field.contractCode' | translate }}</span>
            <input
              id="a-code"
              nz-input
              name="code"
              [ngModel]="form().contract_code"
              (ngModelChange)="patch({ contract_code: $event })"
            />
          </label>
          <label class="field" for="a-title">
            <span>{{ 'tp.field.title' | translate }}</span>
            <input
              id="a-title"
              nz-input
              name="title"
              [ngModel]="form().title"
              (ngModelChange)="patch({ title: $event })"
            />
          </label>
          <label class="field" for="a-category">
            <span>{{ 'tp.field.serviceCategory' | translate }}</span>
            <nz-select
              nzId="a-category"
              name="category"
              [ngModel]="form().service_category"
              (ngModelChange)="patch({ service_category: $event })"
            >
              @for (category of categories; track category) {
                <nz-option
                  [nzValue]="category"
                  [nzLabel]="'tp.enum.ServiceCategory.' + category | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="a-axis">
            <span>{{ 'tp.field.axis' | translate }}</span>
            <nz-select
              nzId="a-axis"
              name="axis"
              [ngModel]="form().jurisdiction_axis"
              (ngModelChange)="patch({ jurisdiction_axis: $event })"
            >
              @for (axis of axes; track axis) {
                <nz-option
                  [nzValue]="axis"
                  [nzLabel]="'tp.enum.JurisdictionAxis.' + axis | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="a-method">
            <span>{{ 'tp.field.method' | translate }}</span>
            <nz-select
              nzId="a-method"
              name="method"
              [ngModel]="form().tp_method"
              (ngModelChange)="patch({ tp_method: $event })"
            >
              @for (method of methods; track method) {
                <nz-option
                  [nzValue]="method"
                  [nzLabel]="'tp.enum.TpMethod.' + method | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="a-markup">
            <span>{{ 'tp.field.markup' | translate }}</span>
            <input
              id="a-markup"
              nz-input
              type="number"
              min="0"
              max="100"
              step="0.01"
              name="markup"
              [ngModel]="form().markup_percentage"
              (ngModelChange)="patch({ markup_percentage: toNum($event) })"
            />
          </label>
          <label class="field" for="a-currency">
            <span>{{ 'tp.field.currency' | translate }}</span>
            <nz-select
              nzId="a-currency"
              name="currency"
              [ngModel]="form().currency"
              (ngModelChange)="patch({ currency: $event })"
            >
              @for (currency of store.dictionary()?.currencies ?? ['CHF', 'EUR']; track currency) {
                <nz-option [nzValue]="currency" [nzLabel]="currency"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="a-vat">
            <span>{{ 'tp.field.vatRate' | translate }}</span>
            <input
              id="a-vat"
              nz-input
              type="number"
              min="0"
              max="100"
              step="0.01"
              name="vat"
              [ngModel]="form().vat_rate"
              (ngModelChange)="patch({ vat_rate: toNum($event) })"
            />
          </label>
          <label class="field" for="a-from">
            <span>{{ 'tp.field.effectiveFrom' | translate }}</span>
            <input
              id="a-from"
              nz-input
              type="date"
              name="from"
              [ngModel]="form().effective_from"
              (ngModelChange)="patch({ effective_from: $event })"
            />
          </label>
          <label class="field" for="a-to">
            <span>{{ 'tp.field.effectiveTo' | translate }}</span>
            <input
              id="a-to"
              nz-input
              type="date"
              name="to"
              [ngModel]="form().effective_to"
              (ngModelChange)="patch({ effective_to: $event })"
            />
          </label>

          <h4>{{ 'tp.section.driver' | translate }}</h4>
          <label class="field" for="a-driver">
            <span>{{ 'tp.field.driver' | translate }}</span>
            <nz-select
              nzId="a-driver"
              name="driver"
              [ngModel]="form().allocation_driver"
              (ngModelChange)="patch({ allocation_driver: $event })"
            >
              @for (driver of drivers; track driver) {
                <nz-option
                  [nzValue]="driver"
                  [nzLabel]="'tp.enum.AllocationDriver.' + driver | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="a-driver-value">
            <span>{{
              (isCustomKey() ? 'tp.field.driverPercent' : 'tp.field.driverValue') | translate
            }}</span>
            <input
              id="a-driver-value"
              nz-input
              type="number"
              min="0"
              step="0.01"
              name="driverValue"
              [ngModel]="form().driver_value"
              (ngModelChange)="patch({ driver_value: toNum($event) })"
            />
          </label>
          @if (isCustomKey()) {
            <nz-alert
              [nzType]="customKeyComplete() ? 'success' : 'warning'"
              nzShowIcon
              [nzMessage]="'tp.driver.customKeySum' | translate"
              [nzDescription]="customSum().toFixed(2) + ' % / 100.00 %'"
            ></nz-alert>
          }
          <label class="field" for="a-certified-by">
            <span>{{ 'tp.field.certifiedBy' | translate }}</span>
            <input
              id="a-certified-by"
              nz-input
              name="certifiedBy"
              [ngModel]="form().driver_certified_by"
              (ngModelChange)="patch({ driver_certified_by: $event })"
            />
          </label>
          <label class="field" for="a-certified-at">
            <span>{{ 'tp.field.certifiedAt' | translate }}</span>
            <input
              id="a-certified-at"
              nz-input
              type="date"
              name="certifiedAt"
              [ngModel]="form().driver_certified_at"
              (ngModelChange)="patch({ driver_certified_at: $event })"
            />
          </label>
          <label class="field" for="a-driver-period">
            <span>{{ 'tp.field.driverPeriod' | translate }}</span>
            <input
              id="a-driver-period"
              nz-input
              name="driverPeriod"
              [ngModel]="form().driver_period"
              (ngModelChange)="patch({ driver_period: $event })"
            />
          </label>
          <label class="field" for="a-driver-source">
            <span>{{ 'tp.field.driverSource' | translate }}</span>
            <input
              id="a-driver-source"
              nz-input
              name="driverSource"
              [ngModel]="form().driver_source"
              (ngModelChange)="patch({ driver_source: $event })"
            />
          </label>

          <h4>{{ 'tp.section.costBase' | translate }}</h4>
          <label class="field" for="a-centers">
            <span>{{ 'tp.field.sharedCenters' | translate }}</span>
            <nz-select
              nzId="a-centers"
              nzMode="multiple"
              name="centers"
              [ngModel]="form().shared_cost_center_ids"
              (ngModelChange)="patch({ shared_cost_center_ids: $event })"
            >
              @for (center of store.dictionary()?.cost_centers ?? []; track center.id) {
                <nz-option
                  [nzValue]="center.id"
                  [nzLabel]="center.code + ' · ' + center.name"
                ></nz-option>
              }
            </nz-select>
          </label>
          <div class="rules">
            <span>{{ 'tp.field.classificationRules' | translate }}</span>
            @for (rule of form().rules; track $index; let index = $index) {
              <div class="rule-row">
                <nz-select
                  [ngModel]="rule.field"
                  [name]="'rf' + index"
                  (ngModelChange)="patchRule(index, { field: $event, value: '' })"
                >
                  @for (field of ruleFields; track field) {
                    <nz-option
                      [nzValue]="field"
                      [nzLabel]="'tp.rule.' + field | translate"
                    ></nz-option>
                  }
                </nz-select>
                @if (rule.field === 'cost_center_id') {
                  <nz-select
                    [ngModel]="rule.value"
                    [name]="'rv' + index"
                    (ngModelChange)="patchRule(index, { value: $event })"
                  >
                    @for (center of store.dictionary()?.cost_centers ?? []; track center.id) {
                      <nz-option
                        [nzValue]="center.id"
                        [nzLabel]="center.code + ' · ' + center.name"
                      ></nz-option>
                    }
                  </nz-select>
                } @else if (rule.field === 'nature_type') {
                  <nz-select
                    [ngModel]="rule.value"
                    [name]="'rv' + index"
                    (ngModelChange)="patchRule(index, { value: $event })"
                  >
                    @for (nature of natures; track nature) {
                      <nz-option
                        [nzValue]="nature"
                        [nzLabel]="'tp.nature.' + nature | translate"
                      ></nz-option>
                    }
                  </nz-select>
                } @else {
                  <input
                    nz-input
                    [name]="'rv' + index"
                    [ngModel]="rule.value"
                    (ngModelChange)="patchRule(index, { value: $event })"
                  />
                }
                <nz-select
                  [ngModel]="rule.classification"
                  [name]="'rc' + index"
                  (ngModelChange)="patchRule(index, { classification: $event })"
                >
                  @for (classification of classifications; track classification) {
                    <nz-option
                      [nzValue]="classification"
                      [nzLabel]="'tp.enum.CostClassification.' + classification | translate"
                    ></nz-option>
                  }
                </nz-select>
                <button nz-button nzSize="small" nzDanger type="button" (click)="removeRule(index)">
                  {{ 'tp.action.remove' | translate }}
                </button>
              </div>
            }
            <button nz-button nzSize="small" type="button" (click)="addRule()">
              {{ 'tp.action.addRule' | translate }}
            </button>
          </div>

          <h4>{{ 'tp.section.benefitTest' | translate }}</h4>
          <label class="field" for="a-benefit">
            <span>{{ 'tp.field.benefitDescription' | translate }}</span>
            <textarea
              id="a-benefit"
              nz-input
              rows="3"
              name="benefit"
              [ngModel]="form().benefit_test_description"
              (ngModelChange)="patch({ benefit_test_description: $event })"
            ></textarea>
          </label>
          @for (item of form().checklist; track item.key; let index = $index) {
            <div class="check-row">
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label
                nz-checkbox
                [name]="'ck' + index"
                [ngModel]="item.checked"
                (ngModelChange)="patchCheck(index, { checked: $event })"
              >
                {{ 'tp.check.' + item.key | translate }}
              </label>
              <input
                nz-input
                [name]="'cn' + index"
                [placeholder]="'tp.field.evidenceNote' | translate"
                [ngModel]="item.evidence_note ?? ''"
                (ngModelChange)="patchCheck(index, { evidence_note: $event })"
              />
            </div>
          }
          <label class="field" for="a-notes">
            <span>{{ 'tp.field.notes' | translate }}</span>
            <textarea
              id="a-notes"
              nz-input
              rows="2"
              name="notes"
              [ngModel]="form().notes"
              (ngModelChange)="patch({ notes: $event })"
            ></textarea>
          </label>
          <label class="field" for="a-doc">
            <span>{{ 'tp.field.contractDocument' | translate }}</span>
            <input id="a-doc" type="file" accept=".pdf,.png,.jpg,.jpeg" (change)="onFile($event)" />
          </label>

          @if (canWrite()) {
            <div class="actions">
              @if (editingId() !== null) {
                <button
                  nz-button
                  type="button"
                  [disabled]="!allChecked()"
                  (click)="verifyBenefitTest()"
                >
                  {{ 'tp.action.verifyBenefitTest' | translate }}
                </button>
              }
              <button nz-button type="button" (click)="drawerOpen.set(false)">
                {{ 'tp.action.cancel' | translate }}
              </button>
              <button
                nz-button
                nzType="primary"
                type="submit"
                [disabled]="!formValid()"
                [nzLoading]="store.saving()"
              >
                {{ 'tp.action.save' | translate }}
              </button>
            </div>
          }
        </form>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 16px;
    }
    .toolbar nz-select,
    .toolbar input {
      min-width: 180px;
      width: auto;
    }
    .row-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .hint {
      color: #8c8c8c;
    }
    .rules {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .rule-row {
      display: grid;
      grid-template-columns: 1fr 1.4fr 1.4fr auto;
      gap: 8px;
    }
    .check-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      align-items: center;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 12px;
    }
  `,
})
export class AgreementsComponent implements OnInit {
  protected readonly store = inject(AgreementsStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly permissions = inject(PermissionsService);

  protected readonly statuses = TP_AGREEMENT_STATUSES;
  protected readonly categories = TP_SERVICE_CATEGORIES;
  protected readonly methods = TP_METHODS;
  protected readonly drivers = TP_DRIVERS;
  protected readonly axes = TP_AXES;
  protected readonly classifications = TP_COST_CLASSIFICATIONS;
  protected readonly ruleFields = RULE_FIELDS;
  protected readonly natures = NATURES;
  protected readonly statusColor = agreementStatusColor;
  protected readonly toNum = toNumber;

  protected readonly drawerOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly form = signal<AgreementForm>(emptyForm(5));
  protected readonly document = signal<File | null>(null);

  protected readonly canWrite = computed(() => this.permissions.canWrite(TRANSFER_PRICING_MODULE));
  protected readonly entities = computed(() => this.store.dictionary()?.entities ?? []);
  protected readonly isCustomKey = computed(() => this.form().allocation_driver === 'CUSTOM_KEY');
  /** Live total of the custom key: the other custom key agreements of the same provider plus the value being typed. */
  protected readonly customSum = computed(() => {
    const form = this.form();
    const editing = this.editingId();
    const others = this.store
      .rows()
      .filter(
        (agreement) =>
          agreement.id !== editing &&
          agreement.allocation_driver === 'CUSTOM_KEY' &&
          agreement.provider_tenant_id === form.provider_tenant_id &&
          agreement.status !== 'EXPIRED',
      )
      .map((agreement) => agreement.driver_certified_values);
    return customKeySum([...others, form.driver_value]);
  });
  protected readonly customKeyComplete = computed(() => isCustomKeyComplete(this.customSum()));
  protected readonly allChecked = computed(() =>
    this.form().checklist.every((item) => item.checked),
  );
  protected readonly formValid = computed(() => {
    const form = this.form();
    return (
      form.provider_tenant_id !== null &&
      form.recipient_tenant_id !== null &&
      form.provider_tenant_id !== form.recipient_tenant_id &&
      form.contract_code.trim() !== '' &&
      form.title.trim() !== '' &&
      form.effective_from !== '' &&
      form.markup_percentage >= 0
    );
  });

  ngOnInit(): void {
    void this.store.init();
  }

  protected patch(change: Partial<AgreementForm>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  protected patchRule(index: number, change: Partial<RuleRow>): void {
    this.form.update((form) => ({
      ...form,
      rules: form.rules.map((rule, position) =>
        position === index ? { ...rule, ...change } : rule,
      ),
    }));
  }

  protected addRule(): void {
    this.form.update((form) => ({
      ...form,
      rules: [...form.rules, { field: 'keyword', value: '', classification: 'ELIGIBLE_INDIRECT' }],
    }));
  }

  protected removeRule(index: number): void {
    this.form.update((form) => ({
      ...form,
      rules: form.rules.filter((_, position) => position !== index),
    }));
  }

  protected patchCheck(index: number, change: Partial<TpChecklistItem>): void {
    this.form.update((form) => ({
      ...form,
      checklist: form.checklist.map((item, position) =>
        position === index ? { ...item, ...change } : item,
      ),
    }));
  }

  protected onFile(event: Event): void {
    this.document.set((event.target as HTMLInputElement).files?.item(0) ?? null);
  }

  protected openNew(): void {
    this.editingId.set(null);
    this.document.set(null);
    const entities = this.entities();
    this.form.set({
      ...emptyForm(this.store.dictionary()?.defaults.default_markup_pct ?? 5),
      provider_tenant_id: entities[0]?.tenant_id ?? null,
    });
    this.drawerOpen.set(true);
  }

  protected openEdit(agreement: TpAgreement): void {
    this.editingId.set(agreement.id);
    this.document.set(null);
    const values = agreement.driver_certified_values;
    const saved = agreement.benefit_test_checklist ?? [];
    this.form.set({
      provider_tenant_id: agreement.provider_tenant_id,
      recipient_tenant_id: agreement.recipient_tenant_id,
      recipient_contact_id: agreement.recipient_contact_id,
      contract_code: agreement.contract_code,
      title: agreement.title,
      service_category: agreement.service_category,
      tp_method: agreement.tp_method,
      markup_percentage: toNumber(agreement.markup_percentage),
      allocation_driver: agreement.allocation_driver,
      driver_value: toNumber(values?.value),
      driver_certified_by: values?.certified_by ?? '',
      driver_certified_at: values?.certified_at ?? '',
      driver_period: values?.period ?? '',
      driver_source: values?.source ?? '',
      shared_cost_center_ids: agreement.shared_cost_center_ids ?? [],
      rules: (agreement.classification_rules ?? []).map((rule) => this.toRuleRow(rule)),
      currency: agreement.currency,
      vat_rate: toNumber(agreement.vat_rate),
      jurisdiction_axis: agreement.jurisdiction_axis,
      effective_from: agreement.effective_from,
      effective_to: agreement.effective_to ?? '',
      notes: agreement.notes ?? '',
      benefit_test_description: agreement.benefit_test_description ?? '',
      checklist: TP_BENEFIT_CHECKS.map(
        (key) =>
          saved.find((item) => item.key === key) ?? { key, checked: false, evidence_note: '' },
      ),
    });
    this.drawerOpen.set(true);
  }

  private toRuleRow(rule: TpClassificationRule): RuleRow {
    const field = RULE_FIELDS.find((candidate) => rule.match[candidate] !== undefined) ?? 'keyword';
    return { field, value: String(rule.match[field] ?? ''), classification: rule.classification };
  }

  private payload(): TpAgreementPayload {
    const form = this.form();
    const entity = this.entities().find(
      (candidate) => candidate.tenant_id === form.recipient_tenant_id,
    );
    const certified = form.driver_value > 0 && form.driver_certified_at !== '';
    return {
      group_id: entity?.group_id ?? null,
      provider_company_id: null,
      provider_tenant_id: form.provider_tenant_id as string,
      recipient_company_id: null,
      recipient_tenant_id: form.recipient_tenant_id as string,
      recipient_contact_id: form.recipient_contact_id,
      contract_code: form.contract_code.trim(),
      title: form.title.trim(),
      service_category: form.service_category,
      tp_method: form.tp_method,
      markup_percentage: form.markup_percentage.toFixed(4),
      allocation_driver: form.allocation_driver,
      driver_certified_values:
        form.driver_value > 0
          ? {
              value: form.driver_value,
              certified_by: blankToNull(form.driver_certified_by),
              certified_at: certified ? form.driver_certified_at : null,
              period: blankToNull(form.driver_period),
              source: blankToNull(form.driver_source),
            }
          : null,
      benefit_test_description: blankToNull(form.benefit_test_description),
      benefit_test_checklist: form.checklist.map((item) => ({
        key: item.key,
        checked: item.checked,
        evidence_note: blankToNull(item.evidence_note),
      })),
      shared_cost_center_ids: form.shared_cost_center_ids,
      classification_rules: form.rules
        .filter((rule) => rule.value.trim() !== '')
        .map((rule) => ({
          match: { [rule.field]: rule.value.trim() },
          classification: rule.classification,
        })),
      currency: form.currency,
      vat_rate: form.vat_rate.toFixed(2),
      jurisdiction_axis: form.jurisdiction_axis,
      effective_from: form.effective_from,
      effective_to: blankToNull(form.effective_to),
      notes: blankToNull(form.notes),
    };
  }

  protected async save(): Promise<void> {
    if (!this.formValid()) {
      return;
    }
    const outcome = await this.store.save(this.editingId(), this.payload(), this.document());
    if (outcome.ok) {
      this.message.success(this.translate.instant('tp.message.agreementSaved'));
      this.drawerOpen.set(false);
    } else {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'tp.error.generic'));
    }
  }

  protected async verifyBenefitTest(): Promise<void> {
    const id = this.editingId();
    if (id === null) {
      return;
    }
    const form = this.form();
    const outcome = await this.store.saveBenefitTest(id, {
      verified: true,
      checklist: form.checklist.map((item) => ({
        key: item.key,
        checked: item.checked,
        evidence_note: blankToNull(item.evidence_note),
      })),
      description: blankToNull(form.benefit_test_description),
    });
    if (outcome.ok) {
      this.message.success(this.translate.instant('tp.message.benefitVerified'));
    } else {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'tp.error.generic'));
    }
  }

  protected async run(action: Promise<{ ok: boolean; errorKey: string | null }>): Promise<void> {
    const outcome = await action;
    if (!outcome.ok) {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'tp.error.generic'));
    }
  }
}
