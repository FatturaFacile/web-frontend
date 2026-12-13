import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { EnterpriseAuthApiService, I18nService, MfaComplianceRow, MfaComplianceStatus, MfaReportFilters, SettingsApiService } from '@core';
import { TranslatePipe } from '@shared';
import { enterpriseErrorText } from './enterprise-security.util';

const STATUS_COLOR: Record<MfaComplianceStatus, string> = { compliant: 'green', grace: 'gold', non_compliant: 'red', not_required: 'default' };
const ROLE_COLOR: Record<string, string> = { owner: 'purple', admin: 'volcano', accountant: 'geekblue', hr: 'cyan', member: 'default' };
const HOUR_MS = 3_600_000;
const DAY_HOURS = 24;

/** Whole days and hours left until the end of a grace period; null when there is none or it is over. */
export function graceRemaining(endsAt: string | null, now: Date = new Date()): { days: number; hours: number } | null {
  if (endsAt === null) {
    return null;
  }
  const left = new Date(endsAt).getTime() - now.getTime();
  if (Number.isNaN(left) || left <= 0) {
    return null;
  }
  const totalHours = Math.ceil(left / HOUR_MS);
  return { days: Math.floor(totalHours / DAY_HOURS), hours: totalHours % DAY_HOURS };
}

/**
 * Second factor compliance of the members: who has no factor, whether the policy requires one of them, the grace period
 * that is left and the last sign-in, with the administrator reset of a member who lost the factor.
 */
@Component({
  selector: 'app-mfa-compliance-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, NzAlertModule, NzButtonModule, NzCardModule, NzInputModule, NzSelectModule, NzTableModule, NzTagModule, TranslatePipe],
  template: `
    <nz-card [nzTitle]="'security.report.title' | translate" data-testid="mfa-report">
      <p class="muted">{{ 'security.report.help' | translate }}</p>

      @if (errorText(); as text) {
        <nz-alert nzType="error" nzShowIcon [nzMessage]="text" class="gap" data-testid="mfa-report-error"></nz-alert>
      }

      <div class="filters">
        <nz-select [ngModel]="status()" (ngModelChange)="setStatus($event)" nzAllowClear [nzPlaceHolder]="'security.report.filter_status' | translate" style="width: 240px" data-testid="mfa-report-status">
          @for (option of statuses; track option) {
            <nz-option [nzValue]="option" [nzLabel]="'security.report.status.' + option | translate"></nz-option>
          }
        </nz-select>
        <input nz-input [ngModel]="search()" (ngModelChange)="search.set($event)" (keyup.enter)="applySearch()" [placeholder]="'security.report.search' | translate" style="width: 260px" data-testid="mfa-report-search" />
        <button nz-button type="button" (click)="applySearch()">{{ 'security.report.apply' | translate }}</button>
      </div>

      <nz-table
        #table
        nzSize="small"
        [nzData]="rows()"
        [nzLoading]="loading()"
        [nzFrontPagination]="false"
        [nzTotal]="total()"
        [nzPageIndex]="page()"
        [nzPageSize]="pageSize"
        (nzPageIndexChange)="goTo($event)"
      >
        <thead>
          <tr>
            <th>{{ 'security.report.col_member' | translate }}</th>
            <th>{{ 'security.report.col_role' | translate }}</th>
            <th>{{ 'security.report.col_methods' | translate }}</th>
            <th>{{ 'security.report.col_status' | translate }}</th>
            <th>{{ 'security.report.col_last_login' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.user_id) {
            <tr [attr.data-testid]="'mfa-row-' + row.user_id">
              <td>
                <strong>{{ row.name }}</strong><br />
                <span class="muted">{{ row.email }}</span>
              </td>
              <td>
                @if (row.role) {
                  <nz-tag [nzColor]="roleColor(row.role)">{{ row.role }}</nz-tag>
                }
              </td>
              <td>
                @for (method of row.methods; track method) {
                  <nz-tag>{{ 'security.report.method.' + method | translate }}</nz-tag>
                } @empty {
                  <span class="muted">—</span>
                }
              </td>
              <td>
                <nz-tag [nzColor]="statusColor(row.status)" data-testid="mfa-status">{{ 'security.report.status.' + row.status | translate }}</nz-tag>
                @if (row.status === 'grace') {
                  @if (remaining(row); as left) {
                    <div class="muted" data-testid="mfa-grace">{{ 'security.report.grace_left' | translate: { days: left.days, hours: left.hours } }}</div>
                  }
                }
              </td>
              <td>{{ row.last_login_at ? (row.last_login_at | date: 'medium') : '—' }}</td>
              <td>
                @if (row.mfa_enrolled) {
                  <button nz-button nzSize="small" nzDanger type="button" [attr.data-testid]="'mfa-reset-' + row.user_id" (click)="confirmReset(row)">
                    {{ 'security.report.reset' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>
  `,
  styles: `
    .filters { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
    .gap { display: block; margin-bottom: 16px; }
    .muted { color: var(--ff-color-text-secondary); }
  `,
})
export class MfaComplianceReportComponent implements OnInit {
  private readonly api = inject(EnterpriseAuthApiService);
  private readonly settings = inject(SettingsApiService);
  private readonly modal = inject(NzModalService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly statuses: MfaComplianceStatus[] = ['non_compliant', 'grace', 'not_required', 'compliant'];
  protected readonly pageSize = 25;

  protected readonly rows = signal<MfaComplianceRow[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly loading = signal(false);
  protected readonly errorText = signal<string | null>(null);
  protected readonly status = signal<MfaComplianceStatus | null>(null);
  protected readonly search = signal('');

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    const filters: MfaReportFilters = { page: this.page(), per_page: this.pageSize };
    if (this.status() !== null) {
      filters.status = this.status() as MfaComplianceStatus;
    }
    if (this.search().trim() !== '') {
      filters.search = this.search().trim();
    }

    this.loading.set(true);
    this.errorText.set(null);
    this.api.getMfaReport(filters).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.total.set(response.meta.total);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorText.set(enterpriseErrorText(error) ?? this.i18n.translate('security.report.load_failed'));
      },
    });
  }

  protected setStatus(value: MfaComplianceStatus | null): void {
    this.status.set(value);
    this.page.set(1);
    this.load();
  }

  protected applySearch(): void {
    this.page.set(1);
    this.load();
  }

  protected goTo(page: number): void {
    if (page === this.page()) {
      return;
    }
    this.page.set(page);
    this.load();
  }

  protected confirmReset(row: MfaComplianceRow): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('security.report.reset_title', { name: row.name }),
      nzContent: this.i18n.translate('security.report.reset_body'),
      nzOkText: this.i18n.translate('security.report.reset'),
      nzOkDanger: true,
      nzOnOk: () =>
        new Promise<void>((resolve) => {
          this.settings.resetUserTwoFactor(row.user_id).subscribe({
            next: () => {
              this.message.success(this.i18n.translate('security.report.reset_done', { name: row.name }));
              this.load();
              resolve();
            },
            error: (error: unknown) => {
              this.message.error(enterpriseErrorText(error) ?? this.i18n.translate('security.report.reset_failed'));
              resolve();
            },
          });
        }),
    });
  }

  protected remaining(row: MfaComplianceRow): { days: number; hours: number } | null {
    return graceRemaining(row.grace_ends_at);
  }

  protected statusColor(status: MfaComplianceStatus): string {
    return STATUS_COLOR[status];
  }

  protected roleColor(role: string): string {
    return ROLE_COLOR[role] ?? 'default';
  }
}
