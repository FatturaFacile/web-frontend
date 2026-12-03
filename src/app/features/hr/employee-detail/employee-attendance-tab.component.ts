import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { AuthStore, EmployeeResource, I18nService, Mod074LeaveRequestRecord, PermissionsService } from '@core';
import { TranslatePipe } from '@shared';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { LeaveApprovalPanelComponent } from '../../leave-management/leave-approval-panel.component';
import { LeaveApprovalProgressComponent } from '../../leave-management/leave-approval-progress.component';
import { leaveStatusKey } from '../../leave-management/leave-approval.util';
import { STATUS_TAG_COLORS } from '../../leave-management/leave-management.util';
import { reportHttpError } from '../shared/hr-http.util';
import { Employee360Store } from './employee-360.store';
import { TimeBankAdjustment, TimeBankPanelComponent } from './time-bank-panel.component';
import { workLocationKey } from './employee-360.utils';
import { SectionStateComponent } from './section-state.component';

/** Roles that may write the time bank (the API answers 403 to anybody else). */
const TIME_BANK_WRITERS: readonly string[] = ['owner', 'admin'];

/**
 * Attendance and leave tab: leave balances, recent leave requests with the progress of their approval chain, the time
 * bank (balance, ledger, adjustment, overtime conversion) and the latest clock events with their work location.
 */
@Component({
  selector: 'app-employee-attendance-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    NzButtonModule,
    NzDividerModule,
    NzDrawerModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
    LeaveApprovalPanelComponent,
    LeaveApprovalProgressComponent,
    SectionStateComponent,
    TimeBankPanelComponent,
  ],
  template: `
    <h4 class="mb-2">{{ 'hrmSelfService.balances' | translate }}</h4>
    <app-section-state [loading]="store.leaveBalances.loading()" [error]="store.leaveBalances.error()">
      <nz-table #balances [nzData]="store.leaveBalances.data()" [nzShowPagination]="false" nzSize="small" [nzNoResult]="'hrmCommon.empty' | translate">
        <thead>
          <tr>
            <th>{{ 'leaveMgmt.field.leaveType' | translate }}</th>
            <th nzAlign="right">{{ 'hrmSelfService.entitlement' | translate }}</th>
            <th nzAlign="right">{{ 'hrmSelfService.carryover' | translate }}</th>
            <th nzAlign="right">{{ 'hrmSelfService.accrued' | translate }}</th>
            <th nzAlign="right">{{ 'hrmSelfService.used' | translate }}</th>
            <th nzAlign="right">{{ 'hrmSelfService.pending' | translate }}</th>
            <th nzAlign="right">{{ 'hrmSelfService.available' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of balances.data; track row.id) {
            <tr data-testid="balance-row">
              <td>{{ row.leave_type_name ?? row.leave_type_id }} ({{ row.fiscal_year }})</td>
              <td nzAlign="right">{{ row.entitlement_hours }}</td>
              <td nzAlign="right">{{ row.carryover_hours }}</td>
              <td nzAlign="right">{{ row.accrued_hours }}</td>
              <td nzAlign="right">{{ row.used_hours }}</td>
              <td nzAlign="right">{{ row.pending_hours }}</td>
              <td nzAlign="right"><strong>{{ row.available_hours }}</strong></td>
            </tr>
          }
        </tbody>
      </nz-table>
    </app-section-state>

    <nz-divider />
    <h4 class="mb-2">{{ 'HCM360.LEAVE_REQUESTS' | translate }}</h4>
    <app-section-state [loading]="store.leaveRequests.loading()" [error]="store.leaveRequests.error()">
      <nz-table #requests [nzData]="store.leaveRequests.data()" [nzShowPagination]="false" nzSize="small" [nzNoResult]="'hrmCommon.empty' | translate">
        <thead>
          <tr>
            <th>#</th>
            <th>{{ 'leaveMgmt.field.leaveType' | translate }}</th>
            <th>{{ 'leaveMgmt.field.startDate' | translate }}</th>
            <th>{{ 'leaveMgmt.field.endDate' | translate }}</th>
            <th>{{ 'hrmCommon.statusCol' | translate }}</th>
            <th>{{ 'HCM360.APPROVAL_PROGRESS' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (request of requests.data; track request.id) {
            <tr data-testid="request-row">
              <td>{{ request.request_number }}</td>
              <td>{{ 'leaveMgmt.type.' + request.leave_type | translate }}</td>
              <td>{{ request.start_date | date: 'mediumDate' }}</td>
              <td>{{ request.end_date | date: 'mediumDate' }}</td>
              <td>
                <nz-tag [nzColor]="statusColor(request)">{{ statusKey(request) | translate }}</nz-tag>
              </td>
              <td>
                @if (request.approval_steps?.length) {
                  <app-leave-approval-progress [approvalSteps]="request.approval_steps" />
                  <button nz-button nzSize="small" nzType="link" type="button" data-testid="open-approval" (click)="selected.set(request)">
                    {{ 'HCM360.APPROVAL_DETAILS' | translate }}
                  </button>
                } @else {
                  <span class="text-secondary">{{ 'HCM360.APPROVAL_NO_STEPS' | translate }}</span>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </app-section-state>

    <nz-divider />
    <app-section-state [loading]="store.timeBank.loading()" [error]="store.timeBank.error()">
      <app-time-bank-panel
        [balance]="store.timeBank.data().balance"
        [ledger]="store.timeBank.data().ledger"
        [canWrite]="canManageTimeBank()"
        [saving]="saving()"
        (adjust)="adjust($event)"
        (convert)="convert($event)"
      />
    </app-section-state>

    <nz-divider />
    <h4 class="mb-2">{{ 'HCM360.RECENT_EVENTS' | translate }}</h4>
    <app-section-state [loading]="store.events.loading()" [error]="store.events.error()">
      <nz-table #events [nzData]="store.events.data()" [nzShowPagination]="false" nzSize="small" [nzNoResult]="'hrmCommon.empty' | translate">
        <thead>
          <tr>
            <th>{{ 'hrmTime.occurredAt' | translate }}</th>
            <th>{{ 'hrmTime.eventType' | translate }}</th>
            <th>{{ 'HCM_MD.WORK_LOCATION' | translate }}</th>
            <th>{{ 'hrmCommon.notes' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (event of events.data; track event.id) {
            <tr data-testid="event-row">
              <td>{{ event.occurred_at | date: 'short' }}</td>
              <td>{{ 'hrmTime.eventTypeValue.' + event.event_type | translate }}</td>
              <td>
                <nz-tag [nzColor]="event.work_location ? 'blue' : 'default'" data-testid="location-tag">{{ locationKey(event.work_location) | translate }}</nz-tag>
                @if (event.work_location_note) {
                  <span class="text-secondary">{{ event.work_location_note }}</span>
                }
              </td>
              <td>{{ event.note }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </app-section-state>

    <nz-drawer [nzVisible]="selected() !== null" [nzTitle]="'HCM360.APPROVAL_PROGRESS' | translate" [nzWidth]="480" (nzOnClose)="selected.set(null)">
      <ng-container *nzDrawerContent>
        @if (selected(); as request) {
          <app-leave-approval-panel [request]="request" [canAct]="canApprove()" (decided)="onDecided()" />
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class EmployeeAttendanceTabComponent {
  protected readonly store = inject(Employee360Store);
  private readonly authStore = inject(AuthStore);
  private readonly permissions = inject(PermissionsService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  readonly employee = input.required<EmployeeResource>();

  private readonly bankPanel = viewChild(TimeBankPanelComponent);

  protected readonly saving = signal(false);
  protected readonly selected = signal<Mod074LeaveRequestRecord | null>(null);
  /** The time tracking identity: the linked user when the API exposes it, else the employee id (as the time screens do). */
  protected readonly userId = computed(() => this.employee().user_id ?? this.employee().id);
  protected readonly canManageTimeBank = computed(() => TIME_BANK_WRITERS.includes(this.authStore.activeRole().toLowerCase()));
  /** Same rule as the leave request list: HR or leave managers decide (the server checks the current approver). */
  protected readonly canApprove = computed(() => this.permissions.canWrite('hr') || this.permissions.canWrite('leave_management'));

  constructor() {
    effect(() => {
      const userId = this.userId();

      untracked(() => {
        void this.store.loadLeaveBalances();
        void this.store.loadLeaveRequests();
        void this.store.loadTimeBank(userId);
        void this.store.loadEvents(userId);
      });
    });
  }

  protected statusKey(request: Mod074LeaveRequestRecord): string {
    return leaveStatusKey(request.status);
  }

  protected statusColor(request: Mod074LeaveRequestRecord): string {
    return STATUS_TAG_COLORS[request.status] ?? 'default';
  }

  protected locationKey(location: string | null | undefined): string {
    return workLocationKey(location);
  }

  protected onDecided(): void {
    this.selected.set(null);
    void this.store.loadLeaveRequests(true);
    void this.store.loadLeaveBalances(true);
  }

  protected async adjust(event: TimeBankAdjustment): Promise<void> {
    await this.run(
      () => this.store.adjustTimeBank({ employee_id: this.userId(), minutes: event.minutes, date: event.date, reason: event.reason }),
      () => this.message.success(this.i18n.translate('HCM360.TB_ADJUST_DONE')),
    );
  }

  protected async convert(month: string): Promise<void> {
    await this.run(
      async () => {
        const result = await this.store.convertOvertime(this.userId(), month);

        this.message.success(
          this.i18n.translate('HCM360.TB_CONVERT_DONE', { credited: result.credited_minutes, capped: result.capped_minutes }),
        );
      },
      () => undefined,
    );
  }

  private async run(work: () => Promise<unknown>, onSuccess: () => void): Promise<void> {
    this.saving.set(true);

    try {
      await work();
      this.bankPanel()?.close();
      onSuccess();
    } catch (err) {
      reportHttpError(err, this.message, this.i18n);
    } finally {
      this.saving.set(false);
    }
  }
}
