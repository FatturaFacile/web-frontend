import { Component, effect, inject, input, model, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AttendanceApiService, AttendanceAuditLog, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { errorMessage } from './attendance.util';

/** How many entries the drawer asks for: the most recent ones of the employee. */
export const AUDIT_DRAWER_PAGE_SIZE = 50;

/**
 * The immutable audit trail of an employee, read-only: who created, rectified, approved or rejected which punch, when,
 * from where and why. The log cannot be edited or deleted, so the drawer has no actions.
 */
@Component({
  selector: 'app-attendance-audit-drawer',
  imports: [
    TranslatePipe,
    NzAlertModule,
    NzDrawerModule,
    NzEmptyModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <nz-drawer
      [nzVisible]="open()"
      [nzTitle]="('TIMBRATURE.AUDIT_DRAWER.TITLE' | translate) + ' – ' + employeeName()"
      [nzWidth]="720"
      (nzOnClose)="open.set(false)"
    >
      <ng-container *nzDrawerContent>
        <p class="hint">{{ 'TIMBRATURE.AUDIT_DRAWER.IMMUTABLE' | translate }}</p>
        @if (error(); as message) {
          <nz-alert nzType="error" [nzMessage]="message" data-test="audit-error"></nz-alert>
        }
        <nz-spin [nzSpinning]="loading()">
          @if (logs().length === 0 && !loading() && !error()) {
            <nz-empty
              data-test="audit-empty"
              [nzNotFoundContent]="'TIMBRATURE.AUDIT_DRAWER.EMPTY' | translate"
            ></nz-empty>
          } @else {
            <nz-table
              #table
              nzSize="small"
              [nzData]="logs()"
              [nzShowPagination]="false"
              [nzPageSize]="pageSize"
            >
              <thead>
                <tr>
                  <th>{{ 'TIMBRATURE.AUDIT_DRAWER.WHEN' | translate }}</th>
                  <th>{{ 'TIMBRATURE.AUDIT_DRAWER.ACTION' | translate }}</th>
                  <th>{{ 'TIMBRATURE.AUDIT_DRAWER.REASON' | translate }}</th>
                  <th>{{ 'TIMBRATURE.AUDIT_DRAWER.ORIGIN' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (log of table.data; track log.id) {
                  <tr data-test="audit-row">
                    <td>{{ when(log.performed_at) }}</td>
                    <td>
                      <nz-tag>{{ actionKey(log.action) | translate }}</nz-tag>
                    </td>
                    <td>{{ log.reason ?? '–' }}</td>
                    <td>{{ log.ip_address ?? '–' }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
        </nz-spin>
      </ng-container>
    </nz-drawer>
  `,
})
export class AttendanceAuditDrawerComponent {
  private readonly api = inject(AttendanceApiService);
  private readonly translate = inject(TranslateService);

  readonly open = model(false);
  readonly employeeId = input.required<string>();
  readonly employeeName = input('');

  readonly pageSize = AUDIT_DRAWER_PAGE_SIZE;
  readonly logs = signal<AttendanceAuditLog[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    // Loads the trail of the employee every time the drawer opens, so a punch entered meanwhile shows up.
    effect(() => {
      if (this.open()) {
        this.load(this.employeeId());
      }
    });
  }

  actionKey(action: string): string {
    return `TIMBRATURE.AUDIT_LOG.ACTION_${action.toUpperCase()}`;
  }

  when(iso: string): string {
    return new Date(iso).toLocaleString(this.translate.locale());
  }

  private load(employeeId: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getAuditLogs({ employee_id: employeeId, per_page: AUDIT_DRAWER_PAGE_SIZE }).subscribe({
      next: (response) => {
        this.logs.set(response.data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.logs.set([]);
        this.error.set(errorMessage(error, (key, params) => this.translate.instant(key, params)));
        this.loading.set(false);
      },
    });
  }
}
