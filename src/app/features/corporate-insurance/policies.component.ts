import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CI_JURISDICTIONS, CI_POLICY_CATEGORIES, CI_POLICY_STATUSES, CiPolicy } from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { CiFeedback } from './ci-feedback';
import { alertColor, enumKey, policyStatusColor } from './corporate-insurance.util';
import { PoliciesStore } from './policies.store';
import { PolicyFormComponent } from './policy-form.component';

/** Days of the "expiring only" filter of the register. */
export const EXPIRING_WINDOW_DAYS = 90;

/**
 * The policy register (Mod 225): server paged table with the filters (search, status, category, jurisdiction, expiring only), the status tags, the
 * insurer and broker, the ceiling, the deductible and uncovered terms and the cancellation countdown of the tacit renewal, plus the create / edit form.
 */
@Component({
  selector: 'app-ci-policies',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MoneyPipe,
    PageHeaderComponent,
    PolicyFormComponent,
    RouterLink,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [PoliciesStore],
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.CORPORATE_INSURANCE_POLICIES' | translate"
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

    <div class="toolbar">
      <input
        nz-input
        type="search"
        [attr.aria-label]="'corporate_insurance.label.search_policies' | translate"
        [placeholder]="'corporate_insurance.label.search_policies' | translate"
        [ngModel]="store.filters().q ?? ''"
        (ngModelChange)="store.setFilters({ q: $event })"
      />
      <nz-select
        nzAllowClear
        [nzPlaceHolder]="'corporate_insurance.label.status' | translate"
        [ngModel]="store.filters().status ?? null"
        (ngModelChange)="store.setFilters({ status: $event ?? null })"
      >
        @for (status of statuses; track status) {
          <nz-option
            [nzValue]="status"
            [nzLabel]="enumKey('policy_status', status) | translate"
          ></nz-option>
        }
      </nz-select>
      <nz-select
        nzAllowClear
        [nzPlaceHolder]="'corporate_insurance.label.category' | translate"
        [ngModel]="store.filters().category ?? null"
        (ngModelChange)="store.setFilters({ category: $event ?? null })"
      >
        @for (category of categories; track category) {
          <nz-option
            [nzValue]="category"
            [nzLabel]="enumKey('policy_category', category) | translate"
          ></nz-option>
        }
      </nz-select>
      <nz-select
        nzAllowClear
        [nzPlaceHolder]="'corporate_insurance.label.fiscal_jurisdiction' | translate"
        [ngModel]="store.filters().fiscal_jurisdiction ?? null"
        (ngModelChange)="store.setFilters({ fiscal_jurisdiction: $event ?? null })"
      >
        @for (jurisdiction of jurisdictions; track jurisdiction) {
          <nz-option
            [nzValue]="jurisdiction"
            [nzLabel]="enumKey('jurisdiction', jurisdiction) | translate"
          ></nz-option>
        }
      </nz-select>
      <label class="switch">
        <nz-switch
          [ngModel]="expiringOnly()"
          (ngModelChange)="store.setFilters({ expiring_within_days: $event ? expiringDays : null })"
        ></nz-switch>
        {{ 'corporate_insurance.label.expiring_only' | translate }}
      </label>
      <button nz-button (click)="store.resetFilters()">
        {{ 'corporate_insurance.action.reset' | translate }}
      </button>
      <button nz-button nzType="primary" (click)="openNew()">
        {{ 'corporate_insurance.action.create_policy' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.rows().length === 0 && !store.loading()) {
        <nz-empty [nzNotFoundContent]="'corporate_insurance.label.empty' | translate"></nz-empty>
      } @else {
        <nz-table
          #table
          nzSize="small"
          nzTableLayout="auto"
          [nzScroll]="{ x: '1200px' }"
          [nzData]="store.rows()"
          [nzFrontPagination]="false"
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          [nzPageSize]="store.meta()?.per_page ?? 20"
          (nzPageIndexChange)="store.setPage($event)"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'corporate_insurance.label.policy_number' | translate }}</th>
              <th scope="col">{{ 'corporate_insurance.label.category' | translate }}</th>
              <th scope="col">
                {{ 'corporate_insurance.label.insurer' | translate }} /
                {{ 'corporate_insurance.label.broker' | translate }}
              </th>
              <th scope="col">{{ 'corporate_insurance.label.status' | translate }}</th>
              <th scope="col">{{ 'corporate_insurance.label.period' | translate }}</th>
              <th scope="col">{{ 'corporate_insurance.label.ceiling_amount' | translate }}</th>
              <th scope="col">{{ 'corporate_insurance.label.deductible_fixed' | translate }}</th>
              <th scope="col">
                {{ 'corporate_insurance.label.uncovered_percentage' | translate }}
              </th>
              <th scope="col">{{ 'corporate_insurance.label.gross_premium' | translate }}</th>
              <th scope="col">{{ 'corporate_insurance.label.renewal_countdown' | translate }}</th>
              <th scope="col">{{ 'corporate_insurance.label.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (policy of table.data; track policy.id) {
              <tr>
                <td>
                  <a [routerLink]="['/corporate-insurance/policies', policy.id]">{{
                    policy.policy_number
                  }}</a>
                  <br /><small>{{ policy.internal_protocol }}</small>
                </td>
                <td>{{ enumKey('policy_category', policy.category) | translate }}</td>
                <td>
                  {{ policy.insurer_name }}
                  @if (policy.broker_name) {
                    <br /><small>{{ policy.broker_name }}</small>
                  }
                </td>
                <td>
                  <nz-tag [nzColor]="statusColor(policy.status)">{{
                    enumKey('policy_status', policy.status) | translate
                  }}</nz-tag>
                </td>
                <td>{{ policy.effective_date }} → {{ policy.expiration_date }}</td>
                <td>{{ policy.ceiling_amount | money: policy.currency }}</td>
                <td>{{ policy.deductible_fixed | money: policy.currency }}</td>
                <td>
                  {{ policy.uncovered_percentage }}%
                  @if (policy.uncovered_min > 0) {
                    <br /><small>min {{ policy.uncovered_min | money: policy.currency }}</small>
                  }
                </td>
                <td>{{ policy.gross_premium | money: policy.currency }}</td>
                <td>
                  @if (policy.status === 'ACTIVE') {
                    <nz-tag
                      [nzColor]="alertColor(policy.renewal.alert_level, policy.renewal.lapsed)"
                    >
                      @if (policy.renewal.lapsed) {
                        {{ 'corporate_insurance.label.lapsed' | translate }}
                      } @else {
                        {{ policy.renewal.days_to_deadline }}
                        {{ 'corporate_insurance.label.days' | translate }}
                      }
                    </nz-tag>
                    @if (policy.tacit_renewal) {
                      <small
                        [title]="'corporate_insurance.label.tacit_renewal_warning' | translate"
                      >
                        {{ 'corporate_insurance.label.tacit_renewal' | translate }}
                      </small>
                    }
                  }
                </td>
                <td>
                  <div class="row-actions">
                    <button nz-button nzSize="small" (click)="openEdit(policy)">
                      {{ 'corporate_insurance.action.edit' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      nz-popconfirm
                      [nzPopconfirmTitle]="'corporate_insurance.action.confirm_delete' | translate"
                      (nzOnConfirm)="remove(policy)"
                    >
                      {{ 'corporate_insurance.action.delete' | translate }}
                    </button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>

    <app-ci-policy-form
      [open]="formOpen()"
      [policy]="editing()"
      [presets]="store.presets()"
      (closed)="formOpen.set(false)"
      (saved)="onSaved()"
    />
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-bottom: 16px;
    }
    .toolbar nz-select,
    .toolbar input {
      min-width: 180px;
      width: auto;
    }
    .switch {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .row-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
  `,
})
export class PoliciesComponent implements OnInit {
  protected readonly store = inject(PoliciesStore);
  private readonly feedback = inject(CiFeedback);

  protected readonly statuses = CI_POLICY_STATUSES;
  protected readonly categories = CI_POLICY_CATEGORIES;
  protected readonly jurisdictions = CI_JURISDICTIONS;
  protected readonly enumKey = enumKey;
  protected readonly statusColor = policyStatusColor;
  protected readonly alertColor = alertColor;
  protected readonly expiringDays = EXPIRING_WINDOW_DAYS;

  protected readonly expiringOnly = computed(
    () => (this.store.filters().expiring_within_days ?? null) !== null,
  );
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<CiPolicy | null>(null);

  ngOnInit(): void {
    void this.store.init();
  }

  protected openNew(): void {
    this.editing.set(null);
    this.formOpen.set(true);
  }

  protected openEdit(policy: CiPolicy): void {
    this.editing.set(policy);
    this.formOpen.set(true);
  }

  protected onSaved(): void {
    this.formOpen.set(false);
    void this.store.load();
  }

  protected async remove(policy: CiPolicy): Promise<void> {
    const outcome = await this.store.remove(policy.id);
    if (outcome.ok) {
      this.feedback.success('corporate_insurance.message.policy_deleted');
    } else {
      this.feedback.failure(outcome);
    }
  }
}
