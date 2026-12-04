import { DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  FLEET_COMPLIANCE_TYPES,
  FleetComplianceType,
  FleetFiscalApiService,
  FleetUpcoming,
  FleetUpcomingDeadline,
  TranslateService,
} from '@core';
import { ModalActionsDirective, PageHeaderComponent, TranslatePipe } from '@shared';
import {
  DEADLINE_STAGE_COLORS,
  LEASE_CAP_COLORS,
  leaseDrivenPercent,
  leaseProgressStatus,
} from './fleet-fiscal.util';
import { apiErrorText, blankToNull, decimalOrNull } from './fleet.util';

type StageFilter = 'all' | '60' | '30' | '7' | 'overdue';

/** Compliance deadlines and lease mileage monitor (Mod 110): alert cards at 60 / 30 / 7 days, overdue, lease cap warnings, and the actions on each deadline. */
@Component({
  selector: 'app-fleet-compliance',
  styleUrl: './fleet.scss',
  imports: [
    DecimalPipe,
    FormsModule,
    ReactiveFormsModule,
    ModalActionsDirective,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzFormModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <app-page-header
      [title]="'FLEET_FISCAL.COMPLIANCE_TITLE' | translate"
      [subtitle]="'FLEET_FISCAL.COMPLIANCE_SUBTITLE' | translate"
    ></app-page-header>

    @if (upcoming(); as data) {
      <div class="stats-grid">
        <nz-card (click)="stage.set('60')" class="clickable"
          ><nz-statistic
            [nzTitle]="'FLEET_FISCAL.CARD_60' | translate"
            [nzValue]="data.summary.days_60"
          ></nz-statistic
        ></nz-card>
        <nz-card (click)="stage.set('30')" class="clickable"
          ><nz-statistic
            [nzTitle]="'FLEET_FISCAL.CARD_30' | translate"
            [nzValue]="data.summary.days_30"
          ></nz-statistic
        ></nz-card>
        <nz-card (click)="stage.set('7')" class="clickable"
          ><nz-statistic
            [nzTitle]="'FLEET_FISCAL.CARD_7' | translate"
            [nzValue]="data.summary.days_7"
          ></nz-statistic
        ></nz-card>
        <nz-card (click)="stage.set('overdue')" class="clickable"
          ><nz-statistic
            [nzTitle]="'FLEET_FISCAL.CARD_OVERDUE' | translate"
            [nzValue]="data.summary.overdue"
          ></nz-statistic
        ></nz-card>
        <nz-card
          ><nz-statistic
            [nzTitle]="'FLEET_FISCAL.CARD_LEASE_CAPS' | translate"
            [nzValue]="data.summary.lease_cap_warnings"
          ></nz-statistic
        ></nz-card>
      </div>

      @if (data.summary.overdue > 0) {
        <nz-alert
          class="alert-gap"
          nzType="error"
          nzShowIcon
          [nzMessage]="'FLEET_FISCAL.OVERDUE_ALERT' | translate: { count: data.summary.overdue }"
        ></nz-alert>
      }

      <div class="toolbar">
        <nz-select
          style="width: 210px"
          [ngModel]="stage()"
          (ngModelChange)="stage.set($event)"
          [attr.aria-label]="'FLEET_FISCAL.STAGE' | translate"
        >
          <nz-option nzValue="all" [nzLabel]="'FLEET_FISCAL.STAGE_ALL' | translate"></nz-option>
          <nz-option nzValue="60" [nzLabel]="'FLEET_FISCAL.STAGE_60' | translate"></nz-option>
          <nz-option nzValue="30" [nzLabel]="'FLEET_FISCAL.STAGE_30' | translate"></nz-option>
          <nz-option nzValue="7" [nzLabel]="'FLEET_FISCAL.STAGE_7' | translate"></nz-option>
          <nz-option
            nzValue="overdue"
            [nzLabel]="'FLEET_FISCAL.STAGE_OVERDUE' | translate"
          ></nz-option>
        </nz-select>
        <nz-select
          style="width: 220px"
          nzAllowClear
          [ngModel]="type()"
          (ngModelChange)="type.set($event)"
          [nzPlaceHolder]="'FLEET_FISCAL.DEADLINE_TYPE' | translate"
        >
          @for (value of types; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'FLEET_FISCAL.DEADLINE_' + value.toUpperCase() | translate"
            ></nz-option>
          }
        </nz-select>
      </div>

      <nz-card class="main-card" [nzTitle]="'FLEET_FISCAL.DEADLINES_TITLE' | translate">
        <nz-table #table [nzData]="visible()" nzSize="small" [nzPageSize]="25">
          <thead>
            <tr>
              <th>{{ 'FLEET_FISCAL.PLATE' | translate }}</th>
              <th>{{ 'FLEET_FISCAL.DEADLINE_TYPE' | translate }}</th>
              <th>{{ 'FLEET_FISCAL.EXPIRES_ON' | translate }}</th>
              <th>{{ 'FLEET_FISCAL.STAGE' | translate }}</th>
              <th class="num">{{ 'FLEET_FISCAL.COST' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.id) {
              <tr>
                <td>{{ row.license_plate }}</td>
                <td>
                  {{ 'FLEET_FISCAL.DEADLINE_' + row.deadline_type.toUpperCase() | translate }}
                </td>
                <td [class.row-overdue]="row.stage === 'overdue'">{{ row.expires_on }}</td>
                <td>
                  <nz-tag [nzColor]="stageColors[row.stage]">
                    @if (row.stage === 'overdue') {
                      {{ 'FLEET_FISCAL.DAYS_OVERDUE' | translate: { days: -row.days_to_expiry } }}
                    } @else {
                      {{ 'FLEET_FISCAL.DAYS_LEFT' | translate: { days: row.days_to_expiry } }}
                    }
                  </nz-tag>
                  @if (row.alert_stage) {
                    <span class="muted">{{ 'FLEET_FISCAL.ALERT_SENT' | translate }}</span>
                  }
                </td>
                <td class="num">{{ row.cost | number: '1.2-2' }} {{ row.currency }}</td>
                <td>
                  <div class="row-actions">
                    <button nz-button nzType="default" (click)="openRenew(row)">
                      {{ 'FLEET_FISCAL.RENEW' | translate }}
                    </button>
                    <button
                      nz-button
                      nzType="primary"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'FLEET_FISCAL.COMPLETE_CONFIRM' | translate"
                      (nzOnConfirm)="complete(row)"
                    >
                      {{ 'FLEET_FISCAL.MARK_COMPLETED' | translate }}
                    </button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        @if (visible().length === 0) {
          <nz-empty [nzNotFoundContent]="'FLEET_FISCAL.NO_DEADLINES' | translate"></nz-empty>
        }
      </nz-card>

      <nz-card class="main-card" [nzTitle]="'FLEET_FISCAL.LEASE_MONITOR_TITLE' | translate">
        <nz-table #capTable [nzData]="data.lease_caps" nzSize="small" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'FLEET_FISCAL.PLATE' | translate }}</th>
              <th>{{ 'FLEET_FISCAL.MAKE_MODEL' | translate }}</th>
              <th style="min-width: 200px">{{ 'FLEET_FISCAL.LEASE_CAP' | translate }}</th>
              <th class="num">{{ 'FLEET_FISCAL.PROJECTED_END' | translate }}</th>
              <th class="num">{{ 'FLEET_FISCAL.OVERRUN' | translate }}</th>
              <th>{{ 'FLEET_FISCAL.STATUS' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (cap of capTable.data; track cap.vehicle_id) {
              <tr>
                <td>{{ cap.license_plate }}</td>
                <td>{{ cap.make }} {{ cap.model }}</td>
                <td>
                  <nz-progress
                    [nzPercent]="drivenPercent(cap)"
                    [nzStatus]="progressStatus(cap)"
                    nzSize="small"
                  ></nz-progress>
                  <span class="muted"
                    >{{ cap.driven_km | number: '1.0-0' }} /
                    {{ cap.limit_km | number: '1.0-0' }} km</span
                  >
                </td>
                <td class="num">{{ cap.projected_end_mileage_km | number: '1.0-0' }} km</td>
                <td class="num">{{ cap.overrun_km | number: '1.0-0' }} km</td>
                <td>
                  <nz-tag [nzColor]="leaseColors[cap.status]">{{
                    'FLEET_FISCAL.LEASE_STATUS_' + cap.status.toUpperCase() | translate
                  }}</nz-tag>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        @if (data.lease_caps.length === 0) {
          <nz-empty [nzNotFoundContent]="'FLEET_FISCAL.NO_LEASE_WARNINGS' | translate"></nz-empty>
        }
      </nz-card>
    }

    <nz-modal
      appModalActions
      [(nzVisible)]="renewVisible"
      [nzTitle]="'FLEET_FISCAL.RENEW' | translate"
      (nzOnCancel)="renewVisible.set(false)"
      (nzOnOk)="saveRenew()"
      okAction="save"
      [nzOkDisabled]="renewForm.invalid"
    >
      <ng-container *nzModalContent>
        <form nz-form [formGroup]="renewForm" nzLayout="vertical">
          <div class="form-row">
            <nz-form-item>
              <nz-form-label nzRequired nzFor="renew-date">{{
                'FLEET_FISCAL.NEW_EXPIRY' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="renew-date" type="date" formControlName="expires_on"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="renew-cost">{{
                'FLEET_FISCAL.COST' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="renew-cost"
                  type="number"
                  min="0"
                  step="any"
                  formControlName="cost"
              /></nz-form-control>
            </nz-form-item>
          </div>
          <div class="form-row">
            <nz-form-item>
              <nz-form-label nzFor="renew-provider">{{
                'FLEET_FISCAL.PROVIDER' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="renew-provider" formControlName="provider" maxlength="160"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="renew-reference">{{
                'FLEET_FISCAL.REFERENCE' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="renew-reference" formControlName="reference" maxlength="80"
              /></nz-form-control>
            </nz-form-item>
          </div>
        </form>
      </ng-container>
    </nz-modal>
  `,
})
export class FleetComplianceComponent implements OnInit {
  private readonly api = inject(FleetFiscalApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly types = FLEET_COMPLIANCE_TYPES;
  readonly stageColors = DEADLINE_STAGE_COLORS;
  readonly leaseColors = LEASE_CAP_COLORS;
  readonly drivenPercent = leaseDrivenPercent;
  readonly progressStatus = leaseProgressStatus;

  readonly upcoming = signal<FleetUpcoming | null>(null);
  readonly stage = signal<StageFilter>('all');
  readonly type = signal<FleetComplianceType | null>(null);
  readonly renewVisible = signal(false);
  readonly renewing = signal<FleetUpcomingDeadline | null>(null);

  readonly renewForm = this.fb.group({
    expires_on: ['', [Validators.required]],
    cost: this.fb.control<number | null>(null, [Validators.min(0)]),
    provider: [''],
    reference: [''],
  });

  /** The deadlines of the selected stage and type, the earliest first. */
  visible(): FleetUpcomingDeadline[] {
    const stage = this.stage();
    const type = this.type();

    return (this.upcoming()?.deadlines ?? []).filter(
      (row) =>
        (stage === 'all' || row.stage === stage) && (type === null || row.deadline_type === type),
    );
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.getUpcoming().subscribe({
      next: (response) => this.upcoming.set(response.data),
      error: () => this.message.error(this.translate.instant('FLEET_FISCAL.ACTION_ERROR')),
    });
  }

  openRenew(row: FleetUpcomingDeadline): void {
    this.renewing.set(row);
    this.renewForm.reset({ expires_on: '', cost: Number(row.cost), provider: '', reference: '' });
    this.renewVisible.set(true);
  }

  saveRenew(): void {
    const row = this.renewing();
    if (!row) {
      return;
    }

    const value = this.renewForm.getRawValue();
    this.api
      .renewDeadline(row.id, {
        expires_on: value.expires_on,
        cost: decimalOrNull(value.cost),
        provider: blankToNull(value.provider),
        reference: blankToNull(value.reference),
      })
      .subscribe({
        next: () => {
          this.message.success(this.translate.instant('FLEET_FISCAL.DEADLINE_RENEWED'));
          this.renewVisible.set(false);
          this.load();
        },
        error: (error: unknown) =>
          this.message.error(
            apiErrorText(error) ?? this.translate.instant('FLEET_FISCAL.ACTION_ERROR'),
          ),
      });
  }

  complete(row: FleetUpcomingDeadline): void {
    this.api.completeDeadline(row.id).subscribe({
      next: () => {
        this.message.success(this.translate.instant('FLEET_FISCAL.DEADLINE_COMPLETED'));
        this.load();
      },
      error: (error: unknown) =>
        this.message.error(
          apiErrorText(error) ?? this.translate.instant('FLEET_FISCAL.ACTION_ERROR'),
        ),
    });
  }
}
