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
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CI_ADJUSTMENT_STATUSES, CiAdjustment, CiAdjustmentDirection } from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { AdjustmentsStore } from './adjustments.store';
import { CiFeedback } from './ci-feedback';
import {
  adjustmentStatusColor,
  adjustmentStep,
  amountOf,
  CiOutcome,
  canLeaveStep,
  componentLabelKey,
  enumKey,
  todayParam,
} from './corporate-insurance.util';

/** What the review step shows: the figures of the saved adjustment, else the preview with the overrides typed so far. */
interface ReviewView {
  components: { key: string; base: number; rate: number; premium: number }[];
  computedPremium: number;
  minimumApplied: boolean;
  finalPremium: number;
  provisionalPaid: number;
  delta: number;
  taxRate: number;
  taxAmount: number;
  grossDelta: number;
  direction: CiAdjustmentDirection;
  saved: boolean;
}

/**
 * Year-end premium adjustment (Mod 225): a three step wizard (policy and year, certified data extraction with manual overrides, review with the
 * minimum guaranteed premium, the tax and the posting of the accrual to the General Ledger) and the history of the adjustments.
 */
@Component({
  selector: 'app-ci-premium-adjustments',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MoneyPipe,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzGridModule,
    NzInputModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzStepsModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [AdjustmentsStore],
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.CORPORATE_INSURANCE_PREMIUM_ADJUSTMENTS' | translate"
    ></app-page-header>

    @if (store.error(); as key) {
      <nz-alert
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="key | translate"
        (nzOnClose)="store.clearError()"
      ></nz-alert>
    }

    <nz-card class="card">
      <nz-steps [nzCurrent]="store.step()" nzSize="small">
        <nz-step [nzTitle]="'corporate_insurance.step.select' | translate"></nz-step>
        <nz-step [nzTitle]="'corporate_insurance.step.extract' | translate"></nz-step>
        <nz-step [nzTitle]="'corporate_insurance.step.review' | translate"></nz-step>
      </nz-steps>

      <nz-spin [nzSpinning]="store.extracting() || store.busy()">
        @switch (store.step()) {
          @case (0) {
            <div class="step">
              @if (store.policies().length === 0) {
                <nz-empty
                  [nzNotFoundContent]="'corporate_insurance.label.no_adjustable_policy' | translate"
                ></nz-empty>
              } @else {
                <div nz-row [nzGutter]="12">
                  <div nz-col nzXs="24" nzMd="10" class="field">
                    <label for="a-policy">{{
                      'corporate_insurance.label.adjustable_policy' | translate
                    }}</label>
                    <nz-select
                      nzId="a-policy"
                      [nzPlaceHolder]="'corporate_insurance.label.select_placeholder' | translate"
                      [ngModel]="store.policyId()"
                      (ngModelChange)="store.selectPolicy($event)"
                    >
                      @for (policy of store.policies(); track policy.id) {
                        <nz-option
                          [nzValue]="policy.id"
                          [nzLabel]="policy.policy_number + ' · ' + policy.insurer_name"
                        ></nz-option>
                      }
                    </nz-select>
                  </div>
                  <div nz-col nzXs="12" nzMd="6" class="field">
                    <label for="a-year">{{
                      'corporate_insurance.label.fiscal_year' | translate
                    }}</label>
                    <nz-input-number
                      nzId="a-year"
                      [nzMin]="2000"
                      [nzMax]="2100"
                      [nzStep]="1"
                      [ngModel]="store.fiscalYear()"
                      (ngModelChange)="store.setFiscalYear($event)"
                    ></nz-input-number>
                  </div>
                  <div nz-col nzXs="12" nzMd="8" class="field">
                    <label for="a-paid">{{
                      'corporate_insurance.label.provisional_paid' | translate
                    }}</label>
                    <nz-input-number
                      nzId="a-paid"
                      [nzMin]="0"
                      [nzPrecision]="2"
                      [ngModel]="store.provisionalPaid()"
                      (ngModelChange)="store.setProvisionalPaid($event)"
                    ></nz-input-number>
                  </div>
                </div>
              }
              <div class="actions">
                <button nz-button nzType="primary" [disabled]="!canNext()" (click)="store.goTo(1)">
                  {{ 'corporate_insurance.action.next' | translate }}
                </button>
              </div>
            </div>
          }
          @case (1) {
            <div class="step">
              <button
                nz-button
                nzType="primary"
                [nzLoading]="store.extracting()"
                (click)="extract()"
              >
                {{ 'corporate_insurance.label.extract_certified' | translate }}
              </button>

              @if (store.preview(); as preview) {
                <p class="meta">
                  {{ 'corporate_insurance.label.extracted_at' | translate }}:
                  {{ preview.extraction.period_start }} → {{ preview.extraction.period_end }}
                </p>
                <div nz-row [nzGutter]="[16, 16]">
                  <div nz-col nzXs="24" nzLg="12">
                    <nz-card
                      nzSize="small"
                      [nzTitle]="'corporate_insurance.label.revenue_by_zone' | translate"
                    >
                      <nz-table
                        #zones
                        nzSize="small"
                        [nzData]="entries(preview.extraction.revenue_by_zone)"
                        [nzShowPagination]="false"
                      >
                        <tbody>
                          @for (zone of zones.data; track zone.key) {
                            <tr>
                              <th scope="row">
                                {{ enumKey('geographic_zone', zone.key) | translate }}
                              </th>
                              <td>{{ zone.value | money: currency() }}</td>
                            </tr>
                          }
                        </tbody>
                      </nz-table>
                    </nz-card>
                  </div>
                  <div nz-col nzXs="24" nzLg="12">
                    <nz-card
                      nzSize="small"
                      [nzTitle]="'corporate_insurance.label.payroll_by_risk_class' | translate"
                    >
                      <nz-table
                        #classes
                        nzSize="small"
                        [nzData]="entries(preview.extraction.payroll.by_risk_class)"
                        [nzShowPagination]="false"
                      >
                        <tbody>
                          @for (item of classes.data; track item.key) {
                            <tr>
                              <th scope="row">{{ enumKey('risk_class', item.key) | translate }}</th>
                              <td>{{ item.value | money: currency() }}</td>
                            </tr>
                          }
                          <tr>
                            <th scope="row">
                              {{ 'corporate_insurance.label.occupational_basis' | translate }}
                            </th>
                            <td>
                              {{
                                preview.extraction.payroll.occupational_accident_basis
                                  | money: currency()
                              }}
                            </td>
                          </tr>
                          <tr>
                            <th scope="row">
                              {{ 'corporate_insurance.label.non_occupational_basis' | translate }}
                            </th>
                            <td>
                              {{
                                preview.extraction.payroll.non_occupational_basis
                                  | money: currency()
                              }}
                            </td>
                          </tr>
                          <tr>
                            <th scope="row">
                              {{ 'corporate_insurance.label.employees_count' | translate }} /
                              {{ 'corporate_insurance.label.payslips_count' | translate }}
                            </th>
                            <td>
                              {{ preview.extraction.payroll.employees }} /
                              {{ preview.extraction.payroll.payslips }}
                            </td>
                          </tr>
                        </tbody>
                      </nz-table>
                    </nz-card>
                  </div>
                  <div nz-col nzXs="24" nzLg="8">
                    <nz-card
                      nzSize="small"
                      [nzTitle]="'corporate_insurance.label.average_inventory' | translate"
                    >
                      <nz-statistic
                        [nzValue]="preview.extraction.inventory.average_value | money: currency()"
                      ></nz-statistic>
                      <small
                        >{{ 'corporate_insurance.label.inventory_snapshots' | translate }}:
                        {{ preview.extraction.inventory.snapshots }}</small
                      >
                    </nz-card>
                  </div>
                  <div nz-col nzXs="24" nzLg="16">
                    <nz-card
                      nzSize="small"
                      [nzTitle]="'corporate_insurance.label.insured_values' | translate"
                    >
                      <nz-table
                        #assets
                        nzSize="small"
                        nzTableLayout="auto"
                        [nzData]="preview.extraction.assets.items"
                        [nzPageSize]="5"
                      >
                        <thead>
                          <tr>
                            <th scope="col">{{ 'corporate_insurance.label.asset' | translate }}</th>
                            <th scope="col">
                              {{ 'corporate_insurance.label.declared_value' | translate }}
                            </th>
                            <th scope="col">
                              {{ 'corporate_insurance.label.book_value' | translate }}
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (asset of assets.data; track asset.asset_id) {
                            <tr>
                              <td>
                                <nz-tag>{{
                                  enumKey('covered_asset_type', asset.asset_type) | translate
                                }}</nz-tag>
                                {{ asset.asset_label ?? asset.asset_id }}
                              </td>
                              <td>{{ asset.declared_value | money: currency() }}</td>
                              <td>{{ asset.book_value | money: currency() }}</td>
                            </tr>
                          }
                        </tbody>
                        <tfoot>
                          <tr>
                            <th scope="row">{{ 'corporate_insurance.label.total' | translate }}</th>
                            <td>
                              {{
                                preview.extraction.assets.total_declared_value | money: currency()
                              }}
                            </td>
                            <td>
                              {{ preview.extraction.assets.total_book_value | money: currency() }}
                            </td>
                          </tr>
                        </tfoot>
                      </nz-table>
                    </nz-card>
                  </div>
                </div>

                <h4 class="section">
                  {{ 'corporate_insurance.label.manual_overrides' | translate }}
                </h4>
                <nz-table
                  #overrides
                  nzSize="small"
                  nzTableLayout="auto"
                  [nzData]="store.bases()"
                  [nzShowPagination]="false"
                >
                  <thead>
                    <tr>
                      <th scope="col">{{ 'corporate_insurance.label.component' | translate }}</th>
                      <th scope="col">
                        {{ 'corporate_insurance.label.declared_base' | translate }}
                      </th>
                      <th scope="col">
                        {{ 'corporate_insurance.label.override_unit' | translate }}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (component of overrides.data; track component.key) {
                      <tr>
                        <td>{{ componentLabelKey(component.key, basis()) | translate }}</td>
                        <td>{{ component.base | money: currency() }}</td>
                        <td>
                          <nz-input-number
                            [attr.aria-label]="
                              'corporate_insurance.label.override_unit' | translate
                            "
                            [nzMin]="0"
                            [nzPrecision]="2"
                            [ngModel]="store.overrides()[component.key] ?? null"
                            (ngModelChange)="store.setOverride(component.key, $event)"
                          ></nz-input-number>
                        </td>
                      </tr>
                    }
                  </tbody>
                </nz-table>
                <div class="field notes">
                  <label for="a-notes"
                    >{{ 'corporate_insurance.label.override_notes' | translate
                    }}{{ hasOverrides() ? ' *' : '' }}</label
                  >
                  <textarea
                    id="a-notes"
                    nz-input
                    rows="3"
                    [ngModel]="store.notes()"
                    (ngModelChange)="store.setNotes($event)"
                  ></textarea>
                  @if (hasOverrides() && store.notes().trim() === '') {
                    <small class="err">{{
                      'corporate_insurance.error.override_notes_required' | translate
                    }}</small>
                  }
                </div>
              }

              <div class="actions">
                <button nz-button (click)="store.goTo(0)">
                  {{ 'corporate_insurance.action.back' | translate }}
                </button>
                <button
                  nz-button
                  nzType="primary"
                  [disabled]="!canReview()"
                  (click)="store.goTo(2)"
                >
                  {{ 'corporate_insurance.action.next' | translate }}
                </button>
              </div>
            </div>
          }
          @default {
            <div class="step">
              @if (review(); as view) {
                <nz-table
                  #components
                  nzSize="small"
                  nzTableLayout="auto"
                  [nzData]="view.components"
                  [nzShowPagination]="false"
                >
                  <thead>
                    <tr>
                      <th scope="col">{{ 'corporate_insurance.label.component' | translate }}</th>
                      <th scope="col">
                        {{ 'corporate_insurance.label.declared_base' | translate }}
                      </th>
                      <th scope="col">
                        {{ 'corporate_insurance.label.rate_per_mille' | translate }}
                      </th>
                      <th scope="col">
                        {{ 'corporate_insurance.label.component_premium' | translate }}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (component of components.data; track component.key) {
                      <tr>
                        <td>{{ componentLabelKey(component.key, basis()) | translate }}</td>
                        <td>{{ component.base | money: currency() }}</td>
                        <td>{{ component.rate }}</td>
                        <td>{{ component.premium | money: currency() }}</td>
                      </tr>
                    }
                  </tbody>
                </nz-table>

                <div nz-row [nzGutter]="[16, 16]" class="figures">
                  <div nz-col nzXs="12" nzMd="6">
                    <nz-statistic
                      [nzValue]="view.computedPremium | money: currency()"
                      [nzTitle]="'corporate_insurance.label.computed_premium' | translate"
                    ></nz-statistic>
                    @if (view.minimumApplied) {
                      <nz-tag nzColor="gold">{{
                        'corporate_insurance.label.minimum_applied' | translate
                      }}</nz-tag>
                    }
                  </div>
                  <div nz-col nzXs="12" nzMd="6">
                    <nz-statistic
                      [nzValue]="view.finalPremium | money: currency()"
                      [nzTitle]="'corporate_insurance.label.final_premium' | translate"
                    ></nz-statistic>
                  </div>
                  <div nz-col nzXs="12" nzMd="6">
                    <nz-statistic
                      [nzValue]="view.provisionalPaid | money: currency()"
                      [nzTitle]="'corporate_insurance.label.provisional_paid' | translate"
                    ></nz-statistic>
                  </div>
                  <div nz-col nzXs="12" nzMd="6">
                    <nz-statistic
                      [nzValue]="view.delta | money: currency()"
                      [nzTitle]="'corporate_insurance.label.adjustment_delta' | translate"
                    ></nz-statistic>
                  </div>
                  <div nz-col nzXs="12" nzMd="6">
                    <nz-statistic
                      [nzValue]="view.taxAmount | money: currency()"
                      [nzTitle]="
                        ('corporate_insurance.label.adjustment_tax' | translate) +
                        ' (' +
                        view.taxRate +
                        '%)'
                      "
                    ></nz-statistic>
                  </div>
                  <div nz-col nzXs="12" nzMd="6">
                    <nz-statistic
                      [nzValue]="view.grossDelta | money: currency()"
                      [nzTitle]="'corporate_insurance.label.gross_delta' | translate"
                    ></nz-statistic>
                  </div>
                  <div nz-col nzXs="24" nzMd="12">
                    <span class="outcome"
                      >{{ 'corporate_insurance.label.outcome' | translate }}:</span
                    >
                    <nz-tag [nzColor]="view.direction === 'credit' ? 'green' : 'blue'">{{
                      enumKey('direction', view.direction) | translate
                    }}</nz-tag>
                    <small>
                      @if (view.direction === 'credit') {
                        {{ 'corporate_insurance.label.accrual_credit_hint' | translate }}
                      } @else {
                        {{ 'corporate_insurance.label.accrual_payable_hint' | translate }}
                      }
                    </small>
                  </div>
                </div>

                @if (store.current(); as current) {
                  <nz-steps class="timeline" nzSize="small" [nzCurrent]="timelineStep()">
                    @for (status of statuses; track status) {
                      <nz-step
                        [nzTitle]="enumKey('adjustment_status', status) | translate"
                      ></nz-step>
                    }
                  </nz-steps>
                  @if (current.accrual_journal_entry_id) {
                    <p>
                      {{ 'corporate_insurance.label.accrual_entry' | translate }}:
                      <code>{{ current.accrual_journal_entry_id }}</code> ({{
                        current.accrual_posting_date
                      }})
                    </p>
                  }
                }

                <div class="actions wrap">
                  <button nz-button (click)="store.goTo(1)" [disabled]="!store.actions().saveDraft">
                    {{ 'corporate_insurance.action.back' | translate }}
                  </button>
                  <button
                    nz-button
                    [disabled]="!store.actions().saveDraft || store.busy()"
                    (click)="saveDraft()"
                  >
                    {{ 'corporate_insurance.action.save_draft' | translate }}
                  </button>
                  <button
                    nz-button
                    [disabled]="!store.actions().certify || store.busy()"
                    (click)="
                      run(store.certify(), 'corporate_insurance.message.adjustment_certified')
                    "
                  >
                    {{ 'corporate_insurance.action.certify' | translate }}
                  </button>
                  <button
                    nz-button
                    [disabled]="!store.actions().submit || store.busy()"
                    (click)="
                      run(store.submit(), 'corporate_insurance.message.adjustment_submitted')
                    "
                  >
                    {{ 'corporate_insurance.action.submit' | translate }}
                  </button>
                </div>
                <div class="actions wrap">
                  <input
                    nz-input
                    class="reference"
                    [attr.aria-label]="'corporate_insurance.label.settlement_reference' | translate"
                    [placeholder]="'corporate_insurance.label.settlement_reference' | translate"
                    [ngModel]="reference()"
                    (ngModelChange)="reference.set($event)"
                  />
                  <button
                    nz-button
                    [disabled]="!store.actions().settle || store.busy()"
                    (click)="settle()"
                  >
                    {{ 'corporate_insurance.action.settle_adjustment' | translate }}
                  </button>
                </div>
                <div class="actions wrap">
                  <label for="a-posting">{{
                    'corporate_insurance.label.accrual_posting_date' | translate
                  }}</label>
                  <input
                    id="a-posting"
                    nz-input
                    type="date"
                    class="date"
                    [ngModel]="postingDate()"
                    (ngModelChange)="postingDate.set($event)"
                  />
                  <button
                    nz-button
                    nzType="primary"
                    [disabled]="!store.actions().postAccrual || store.busy()"
                    (click)="postAccrual()"
                  >
                    {{ 'corporate_insurance.action.post_accrual' | translate }}
                  </button>
                </div>
              } @else {
                <nz-empty
                  [nzNotFoundContent]="'corporate_insurance.label.empty' | translate"
                ></nz-empty>
              }
            </div>
          }
        }
      </nz-spin>
    </nz-card>

    <h3 class="section">{{ 'corporate_insurance.label.adjustments_history' | translate }}</h3>
    <div class="toolbar">
      <nz-select
        nzAllowClear
        [nzPlaceHolder]="'corporate_insurance.label.policy' | translate"
        [ngModel]="store.filters().policy_id ?? null"
        (ngModelChange)="store.setFilters({ policy_id: $event ?? null })"
      >
        @for (policy of store.policies(); track policy.id) {
          <nz-option [nzValue]="policy.id" [nzLabel]="policy.policy_number"></nz-option>
        }
      </nz-select>
      <nz-input-number
        [attr.aria-label]="'corporate_insurance.label.fiscal_year' | translate"
        [nzPlaceHolder]="'corporate_insurance.label.fiscal_year' | translate"
        [nzMin]="2000"
        [nzMax]="2100"
        [ngModel]="store.filters().fiscal_year ?? null"
        (ngModelChange)="store.setFilters({ fiscal_year: $event ?? null })"
      ></nz-input-number>
      <nz-select
        nzAllowClear
        [nzPlaceHolder]="'corporate_insurance.label.status' | translate"
        [ngModel]="store.filters().status ?? null"
        (ngModelChange)="store.setFilters({ status: $event ?? null })"
      >
        @for (status of statuses; track status) {
          <nz-option
            [nzValue]="status"
            [nzLabel]="enumKey('adjustment_status', status) | translate"
          ></nz-option>
        }
      </nz-select>
    </div>
    <nz-spin [nzSpinning]="store.loading()">
      @if (store.rows().length === 0 && !store.loading()) {
        <nz-empty [nzNotFoundContent]="'corporate_insurance.label.empty' | translate"></nz-empty>
      } @else {
        <nz-table
          #table
          nzSize="small"
          nzTableLayout="auto"
          [nzData]="store.rows()"
          [nzFrontPagination]="false"
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          [nzPageSize]="store.meta()?.per_page ?? 10"
          (nzPageIndexChange)="store.setPage($event)"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'corporate_insurance.label.policy' | translate }}</th>
              <th scope="col">{{ 'corporate_insurance.label.fiscal_year' | translate }}</th>
              <th scope="col">{{ 'corporate_insurance.label.status' | translate }}</th>
              <th scope="col">{{ 'corporate_insurance.label.final_premium' | translate }}</th>
              <th scope="col">{{ 'corporate_insurance.label.adjustment_delta' | translate }}</th>
              <th scope="col">{{ 'corporate_insurance.label.outcome' | translate }}</th>
              <th scope="col">{{ 'corporate_insurance.label.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.id) {
              <tr>
                <td>{{ row.policy?.policy_number ?? row.policy_id }}</td>
                <td>{{ row.fiscal_year }}</td>
                <td>
                  <nz-tag [nzColor]="statusColor(row.status)">{{
                    enumKey('adjustment_status', row.status) | translate
                  }}</nz-tag>
                </td>
                <td>{{ row.final_premium | money: row.currency }}</td>
                <td>{{ row.adjustment_delta | money: row.currency }}</td>
                <td>{{ enumKey('direction', row.direction) | translate }}</td>
                <td>
                  <div class="row-actions">
                    <button nz-button nzSize="small" (click)="reopen(row)">
                      {{ 'corporate_insurance.action.view' | translate }}
                    </button>
                    @if (row.status === 'DRAFT') {
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        nz-popconfirm
                        [nzPopconfirmTitle]="
                          'corporate_insurance.action.confirm_delete' | translate
                        "
                        (nzOnConfirm)="remove(row)"
                      >
                        {{ 'corporate_insurance.action.delete' | translate }}
                      </button>
                    }
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>
  `,
  styles: `
    .card {
      margin-bottom: 24px;
    }
    .step {
      margin-top: 24px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 12px;
    }
    .field nz-input-number {
      width: 100%;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 16px;
    }
    .actions.wrap {
      flex-wrap: wrap;
      align-items: center;
    }
    .reference {
      max-width: 280px;
    }
    .date {
      width: 170px;
    }
    .section {
      margin: 16px 0 8px;
    }
    .meta {
      margin: 12px 0;
    }
    .figures {
      margin-top: 16px;
    }
    .timeline {
      margin: 24px 0 8px;
    }
    .outcome {
      margin-right: 8px;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 16px;
    }
    .toolbar nz-select {
      min-width: 200px;
    }
    .row-actions {
      display: flex;
      gap: 4px;
    }
    .err {
      color: #cf1322;
    }
  `,
})
export class PremiumAdjustmentsComponent implements OnInit {
  protected readonly store = inject(AdjustmentsStore);
  private readonly feedback = inject(CiFeedback);

  protected readonly statuses = CI_ADJUSTMENT_STATUSES;
  protected readonly enumKey = enumKey;
  protected readonly componentLabelKey = componentLabelKey;
  protected readonly statusColor = adjustmentStatusColor;

  protected readonly reference = signal('');
  protected readonly postingDate = signal(todayParam());

  protected readonly currency = computed(
    () => this.store.policy()?.currency ?? this.store.current()?.currency ?? 'CHF',
  );
  protected readonly basis = computed(
    () =>
      this.store.policy()?.adjustment_basis ??
      this.store.current()?.policy?.adjustment_basis ??
      null,
  );
  protected readonly hasOverrides = computed(() =>
    Object.values(this.store.overrides()).some((value) => value !== null && value !== undefined),
  );
  protected readonly timelineStep = computed(() =>
    adjustmentStep(this.store.current()?.status ?? null),
  );

  protected readonly canNext = computed(() =>
    canLeaveStep(0, {
      policyId: this.store.policyId(),
      fiscalYear: this.store.fiscalYear(),
      extracted: this.store.preview() !== null,
      overrides: this.store.overrides(),
      notes: this.store.notes(),
    }),
  );
  protected readonly canReview = computed(() =>
    canLeaveStep(1, {
      policyId: this.store.policyId(),
      fiscalYear: this.store.fiscalYear(),
      extracted: this.store.preview() !== null,
      overrides: this.store.overrides(),
      notes: this.store.notes(),
    }),
  );

  protected readonly review = computed<ReviewView | null>(() => {
    const current = this.store.current();
    if (current !== null) {
      return {
        components: current.components.map((component) => ({
          key: component.key,
          base: amountOf(component.base),
          rate: amountOf(component.rate_per_mille),
          premium: amountOf(component.premium),
        })),
        computedPremium: amountOf(current.computed_premium),
        minimumApplied: current.minimum_applied,
        finalPremium: amountOf(current.final_premium),
        provisionalPaid: amountOf(current.provisional_premium_paid),
        delta: amountOf(current.adjustment_delta),
        taxRate: amountOf(current.tax_rate),
        taxAmount: amountOf(current.tax_amount),
        grossDelta: amountOf(current.gross_delta),
        direction: current.direction,
        saved: true,
      };
    }
    const calculation = this.store.calculation();
    const policy = this.store.policy();
    if (calculation === null || policy === null) {
      return null;
    }
    return {
      components: calculation.components.map((component) => ({
        key: component.key,
        base: component.base,
        rate: component.rate,
        premium: component.premium,
      })),
      computedPremium: calculation.computedPremium,
      minimumApplied: calculation.minimumApplied,
      finalPremium: calculation.finalPremium,
      provisionalPaid: this.store.provisionalPaid() ?? policy.provisional_premium,
      delta: calculation.delta,
      taxRate: policy.tax_rate,
      taxAmount: calculation.taxAmount,
      grossDelta: calculation.grossDelta,
      direction: calculation.direction,
      saved: false,
    };
  });

  ngOnInit(): void {
    void this.store.init();
  }

  protected entries(
    record: Record<string, number | string>,
  ): { key: string; value: number | string }[] {
    return Object.entries(record).map(([key, value]) => ({ key, value }));
  }

  protected async extract(): Promise<void> {
    const outcome = await this.store.extract();
    if (outcome.ok) {
      this.feedback.success('corporate_insurance.message.extracted');
    } else {
      this.feedback.failure(outcome);
    }
  }

  protected async saveDraft(): Promise<void> {
    await this.run(this.store.saveDraft(), 'corporate_insurance.message.adjustment_saved');
  }

  protected settle(): Promise<void> {
    const reference = this.reference().trim();
    return this.run(
      this.store.settle(reference === '' ? null : reference),
      'corporate_insurance.message.adjustment_settled',
    );
  }

  protected postAccrual(): Promise<void> {
    return this.run(
      this.store.postAccrual(this.postingDate() || null),
      'corporate_insurance.message.accrual_posted',
    );
  }

  protected async run(action: Promise<CiOutcome>, message: string): Promise<void> {
    const outcome = await action;
    if (outcome.ok) {
      this.feedback.success(message);
    } else {
      this.feedback.failure(outcome);
    }
  }

  protected async reopen(adjustment: CiAdjustment): Promise<void> {
    await this.store.reopen(adjustment);
  }

  protected async remove(adjustment: CiAdjustment): Promise<void> {
    const outcome = await this.store.remove(adjustment.id);
    if (outcome.ok) {
      this.feedback.success('corporate_insurance.message.adjustment_deleted');
    } else {
      this.feedback.failure(outcome);
    }
  }
}
