import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { GrQuota } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { GrantsFeedbackComponent } from './grants-shared.components';
import { GrantsScheduleStore } from './grants.stores';
import { enumKey, feedbackOf, GrFeedback, quotaColor } from './grants.util';

/**
 * OIC 16 amortisation and F24 ceiling schedule of a dossier: the depreciation of the asset against the grant income released from the deferred income
 * (risconti passivi) year by year, next to the annual F24 quotas with their lock (interconnection, GSE ex-post, auditor certification) and compensation.
 */
@Component({
  selector: 'app-grants-schedule',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    DecimalPipe,
    FormsModule,
    GrantsFeedbackComponent,
    NzButtonModule,
    NzInputNumberModule,
    NzModalModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [GrantsScheduleStore],
  styleUrl: './grants.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.GRANTS_SCHEDULE' | translate"
      [subtitle]="'GRANTS.SCHEDULE.subtitle' | translate"
    ></app-page-header>

    <app-grants-feedback [feedback]="feedback()"></app-grants-feedback>

    <div class="toolbar">
      <button nz-button nzType="primary" data-test="sync" (click)="sync()">
        {{ 'GRANTS.SCHEDULE.sync' | translate }}
      </button>
      <nz-tag nzColor="success" data-test="available"
        >{{ 'GRANTS.KPI.availableF24' | translate }}:
        {{ store.availableCeiling() | currency: 'EUR' : 'symbol' : '1.0-0' }}</nz-tag
      >
      <nz-tag nzColor="error" data-test="locked"
        >{{ 'GRANTS.KPI.lockedF24' | translate }}:
        {{ store.lockedCeiling() | currency: 'EUR' : 'symbol' : '1.0-0' }}</nz-tag
      >
    </div>

    <div class="schedule-grid">
      <div>
        <h3>{{ 'GRANTS.SCHEDULE.oic16' | translate }}</h3>
        <nz-table
          #deferred
          nzSize="small"
          [nzData]="store.deferred()"
          [nzLoading]="store.loading()"
          [nzShowPagination]="false"
          [nzNoResult]="'GRANTS.SCHEDULE.noDeferred' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'GRANTS.COL.year' | translate }}</th>
              <th class="numeric">{{ 'GRANTS.SCHEDULE.depreciation' | translate }}</th>
              <th class="numeric">{{ 'GRANTS.SCHEDULE.rate' | translate }}</th>
              <th class="numeric">{{ 'GRANTS.SCHEDULE.released' | translate }}</th>
              <th class="numeric">{{ 'GRANTS.SCHEDULE.balance' | translate }}</th>
              <th>{{ 'GRANTS.SCHEDULE.posted' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of deferred.data; track row.id) {
              <tr [attr.data-test]="'deferred-' + row.fiscal_year">
                <td>{{ row.fiscal_year }}</td>
                <td class="numeric">
                  {{ row.asset_depreciation_amount | currency: 'EUR' : 'symbol' : '1.2-2' }}
                </td>
                <td class="numeric">{{ row.asset_depreciation_rate_pct | number: '1.2-2' }}%</td>
                <td class="numeric">
                  {{ row.grant_revenue_recognized_amount | currency: 'EUR' : 'symbol' : '1.2-2' }}
                </td>
                <td class="numeric">
                  {{ row.remaining_deferred_income_balance | currency: 'EUR' : 'symbol' : '1.2-2' }}
                </td>
                <td>
                  <nz-tag [nzColor]="row.is_posted ? 'success' : 'default'">{{
                    (row.is_posted ? 'GRANTS.SCHEDULE.yes' : 'GRANTS.SCHEDULE.no') | translate
                  }}</nz-tag>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        <p class="hint">
          {{ 'GRANTS.SCHEDULE.totalReleased' | translate }}:
          {{ store.totalRecognized() | currency: 'EUR' : 'symbol' : '1.2-2' }}
        </p>
      </div>

      <div>
        <h3>{{ 'GRANTS.SCHEDULE.f24' | translate }}</h3>
        <nz-table
          #quotas
          nzSize="small"
          [nzData]="store.quotas()"
          [nzLoading]="store.loading()"
          [nzShowPagination]="false"
          [nzNoResult]="'GRANTS.SCHEDULE.noQuotas' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'GRANTS.COL.installment' | translate }}</th>
              <th>{{ 'GRANTS.COL.year' | translate }}</th>
              <th>{{ 'GRANTS.SCHEDULE.taxCode' | translate }}</th>
              <th class="numeric">{{ 'GRANTS.COL.quota' | translate }}</th>
              <th class="numeric">{{ 'GRANTS.SCHEDULE.used' | translate }}</th>
              <th class="numeric">{{ 'GRANTS.SCHEDULE.available' | translate }}</th>
              <th>{{ 'GRANTS.COL.status' | translate }}</th>
              <th>{{ 'GRANTS.COL.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (quota of quotas.data; track quota.id) {
              <tr [attr.data-test]="'quota-' + quota.installment_number">
                <td>{{ quota.installment_number }} / {{ quota.total_installments }}</td>
                <td>{{ quota.installment_year }}</td>
                <td>{{ quota.tax_code }}</td>
                <td class="numeric">
                  {{ quota.allocated_quota_amount | currency: 'EUR' : 'symbol' : '1.2-2' }}
                </td>
                <td class="numeric">
                  {{ quota.utilized_amount | currency: 'EUR' : 'symbol' : '1.2-2' }}
                </td>
                <td class="numeric">
                  {{ quota.available_balance | currency: 'EUR' : 'symbol' : '1.2-2' }}
                </td>
                <td>
                  <nz-tag [nzColor]="color(quota)">{{
                    statusKey(quota.status) | translate
                  }}</nz-tag>
                </td>
                <td>
                  <button
                    nz-button
                    nzSize="small"
                    data-test="utilize"
                    [disabled]="!quota.unlock_condition_met || quota.available_balance <= 0"
                    (click)="openUtilize(quota)"
                  >
                    {{ 'GRANTS.SCHEDULE.utilize' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        <p class="hint">{{ 'GRANTS.SCHEDULE.lockHint' | translate }}</p>
      </div>
    </div>

    <nz-modal
      [nzVisible]="target() !== null"
      [nzTitle]="'GRANTS.SCHEDULE.utilize' | translate"
      [nzOkText]="'GRANTS.ACTION.save' | translate"
      [nzCancelText]="'GRANTS.ACTION.cancel' | translate"
      [nzOkDisabled]="!amount() || amount()! <= 0"
      (nzOnOk)="utilize()"
      (nzOnCancel)="target.set(null)"
    >
      <ng-container *nzModalContent>
        <div class="field">
          <label for="gq-amount">{{ 'GRANTS.FIELD.amount' | translate }}</label>
          <nz-input-number
            id="gq-amount"
            data-test="utilize-amount"
            [ngModel]="amount()"
            (ngModelChange)="amount.set($event)"
            [nzMin]="0.01"
            [nzMax]="target()?.available_balance ?? 0"
          ></nz-input-number>
        </div>
      </ng-container>
    </nz-modal>

    <p>
      <a [routerLink]="['/grants']">{{ 'NAV.GRANTS_DASHBOARD' | translate }}</a>
    </p>
  `,
})
export class GrantsScheduleComponent implements OnInit {
  protected readonly store = inject(GrantsScheduleStore);
  private readonly route = inject(ActivatedRoute);

  protected readonly feedback = signal<GrFeedback | null>(null);
  protected readonly target = signal<GrQuota | null>(null);
  protected readonly amount = signal<number | null>(null);

  private readonly dossierId = (): string => this.route.snapshot.paramMap.get('dossierId') ?? '';

  ngOnInit(): void {
    void this.store.load(this.dossierId());
  }

  protected color(quota: GrQuota): 'default' | 'success' | 'processing' | 'error' {
    return quotaColor(quota.status);
  }

  protected statusKey(status: string): string {
    return enumKey('QUOTA_STATUS', status);
  }

  protected async sync(): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.sync(this.dossierId(), null), 'GRANTS.MSG.synchronised'),
    );
  }

  protected openUtilize(quota: GrQuota): void {
    this.amount.set(quota.available_balance);
    this.target.set(quota);
  }

  protected async utilize(): Promise<void> {
    const quota = this.target();
    const amount = this.amount();
    if (!quota || !amount) {
      return;
    }
    const outcome = await this.store.utilize(this.dossierId(), quota.id, amount);
    this.feedback.set(feedbackOf(outcome, 'GRANTS.MSG.quota_utilized'));
    if (outcome.ok) {
      this.target.set(null);
    }
  }
}
