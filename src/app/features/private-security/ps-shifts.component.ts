import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PermissionsService,
  PS_SERVICE_TYPES,
  PsEligibility,
  PsServiceType,
  PsShift,
  PsShiftPayload,
  PsShiftStatus,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PsViolationsComponent } from './ps-violations.component';
import { PsLookupStore, PsShiftsStore } from './private-security.stores';
import {
  addDays,
  feedbackOf,
  fromLocalInput,
  isShiftOpen,
  nextShiftStatuses,
  overlapsDay,
  PS_MODULE_DISPATCH,
  PS_MODULE_FIELD,
  PS_MODULE_SHIFTS,
  PsFeedback,
  shiftColor,
  shiftsByGuard,
  toLocalInput,
  weekDays,
} from './private-security.util';

/** Draft of the shift form; `id` is null for a new shift. Dates are `datetime-local` values. */
export interface PsShiftDraft {
  id: string | null;
  security_guard_id: string;
  site_id: string;
  patrol_tour_id: string;
  service_type: PsServiceType;
  vehicle_code: string;
  scheduled_start_at: string;
  scheduled_end_at: string;
  requires_armed_guard: boolean;
  handover_notes: string;
}

export function blankShift(start: Date = new Date()): PsShiftDraft {
  const begin = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 20, 0);
  const end = new Date(begin.getTime() + 8 * 60 * 60 * 1000);
  return {
    id: null,
    security_guard_id: '',
    site_id: '',
    patrol_tour_id: '',
    service_type: 'fixed_guarding',
    vehicle_code: '',
    scheduled_start_at: toLocalInput(begin.toISOString()),
    scheduled_end_at: toLocalInput(end.toISOString()),
    requires_armed_guard: false,
    handover_notes: '',
  };
}

export function shiftDraftOf(shift: PsShift): PsShiftDraft {
  return {
    id: shift.id,
    security_guard_id: shift.security_guard_id,
    site_id: shift.site_id ?? '',
    patrol_tour_id: shift.patrol_tour_id ?? '',
    service_type: shift.service_type,
    vehicle_code: shift.vehicle_code ?? '',
    scheduled_start_at: toLocalInput(shift.scheduled_start_at),
    scheduled_end_at: toLocalInput(shift.scheduled_end_at),
    requires_armed_guard: shift.requires_armed_guard,
    handover_notes: shift.handover_notes ?? '',
  };
}

export function shiftPayload(draft: PsShiftDraft): PsShiftPayload {
  return {
    security_guard_id: draft.security_guard_id,
    site_id: draft.site_id || null,
    patrol_tour_id: draft.patrol_tour_id || null,
    service_type: draft.service_type,
    vehicle_code: draft.vehicle_code.trim() || null,
    scheduled_start_at: fromLocalInput(draft.scheduled_start_at) ?? undefined,
    scheduled_end_at: fromLocalInput(draft.scheduled_end_at) ?? undefined,
    requires_armed_guard: draft.requires_armed_guard,
    handover_notes: draft.handover_notes.trim() || null,
  };
}

/** Delay before the eligibility of the chosen guard is asked to the API after the last change of the form. */
export const PS_ELIGIBILITY_DEBOUNCE_MS = 250;

/**
 * H24/365 shift planner: a weekly timeline by guard and a table by site, guard and service type. Choosing a guard in the assignment form asks the API
 * whether the guard may stand the shift: an expired or missing decree, firearm licence, medical certificate or shooting range qualification is shown
 * at once and blocks the save; the 422 compliance refusal of the API is shown the same way.
 */
@Component({
  selector: 'app-ps-shifts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    PsViolationsComponent,
    TranslatePipe,
  ],
  providers: [PsShiftsStore],
  styleUrl: './private-security.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.PRIVATE_SECURITY_SHIFTS' | translate"
      [subtitle]="'PRIVATE_SECURITY.UI.shifts.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('PRIVATE_SECURITY.UI.error.unknown' | translate)"
      ></nz-alert>
    }

    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        [nzType]="f.type === 'success' ? 'success' : 'error'"
        nzShowIcon
        nzCloseable
        [nzMessage]="f.text ?? (f.key | translate)"
        (nzOnClose)="feedback.set(null)"
      >
      </nz-alert>
      @if (f.violations.length > 0) {
        <app-ps-violations [violations]="f.violations"></app-ps-violations>
      }
    }

    <div class="toolbar">
      <button nz-button data-test="week-previous" (click)="store.moveWeek(-1)">‹</button>
      <strong data-test="week-label">{{ store.weekStart() }} → {{ store.weekEnd() }}</strong>
      <button nz-button data-test="week-next" (click)="store.moveWeek(1)">›</button>
      <label class="field" for="ps-shift-guard-filter">
        <span>{{ 'PRIVATE_SECURITY.UI.column.guard' | translate }}</span>
        <nz-select
          nzId="ps-shift-guard-filter"
          nzAllowClear
          [nzPlaceHolder]="'PRIVATE_SECURITY.UI.filter.all' | translate"
          [ngModel]="store.guardId()"
          (ngModelChange)="store.setFilters($event ?? null, store.siteId())"
        >
          @for (guard of lookups.activeGuards(); track guard.id) {
            <nz-option [nzValue]="guard.id" [nzLabel]="guard.full_name"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="ps-shift-site-filter">
        <span>{{ 'PRIVATE_SECURITY.UI.column.site' | translate }}</span>
        <nz-select
          nzId="ps-shift-site-filter"
          nzAllowClear
          [nzPlaceHolder]="'PRIVATE_SECURITY.UI.filter.all' | translate"
          [ngModel]="store.siteId()"
          (ngModelChange)="store.setFilters(store.guardId(), $event ?? null)"
        >
          @for (site of lookups.activeSites(); track site.id) {
            <nz-option [nzValue]="site.id" [nzLabel]="site.name"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="ps-shift-view">
        <span>{{ 'PRIVATE_SECURITY.UI.shifts.view' | translate }}</span>
        <nz-select nzId="ps-shift-view" [ngModel]="view()" (ngModelChange)="view.set($event)">
          <nz-option
            nzValue="timeline"
            [nzLabel]="'PRIVATE_SECURITY.UI.shifts.timeline' | translate"
          ></nz-option>
          <nz-option
            nzValue="table"
            [nzLabel]="'PRIVATE_SECURITY.UI.shifts.table' | translate"
          ></nz-option>
        </nz-select>
      </label>
      <span class="spacer"></span>
      @if (canSchedule()) {
        <button nz-button nzType="primary" data-test="new-shift" (click)="newShift()">
          {{ 'PRIVATE_SECURITY.UI.shifts.newShift' | translate }}
        </button>
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (view() === 'timeline') {
        <table class="timeline" data-test="timeline">
          <thead>
            <tr>
              <th class="guard">{{ 'PRIVATE_SECURITY.UI.column.guard' | translate }}</th>
              @for (day of days(); track day.getTime()) {
                <th>{{ day | date: 'EEE d/M' }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (group of groups(); track group.guardId) {
              <tr data-test="timeline-row">
                <th class="guard">{{ group.name }}</th>
                @for (day of days(); track day.getTime()) {
                  <td>
                    @for (shift of group.shifts; track shift.id) {
                      @if (overlaps(shift, day)) {
                        <span
                          class="chip"
                          data-test="timeline-chip"
                          [class.in-progress]="shift.shift_status === 'in_progress'"
                          [class.man-down]="shift.man_down_alert_active"
                          [class.closed]="!isOpen(shift)"
                          tabindex="0"
                          role="button"
                          (click)="editShift(shift)"
                          (keydown.enter)="editShift(shift)"
                        >
                          {{ shift.scheduled_start_at | date: 'HH:mm' }}–{{ shift.scheduled_end_at | date: 'HH:mm' }}
                          · {{ 'PRIVATE_SECURITY.V.service_type.' + shift.service_type | translate }}
                        </span>
                      }
                    }
                  </td>
                }
              </tr>
            } @empty {
              <tr>
                <td [attr.colspan]="8" class="hint">{{ 'PRIVATE_SECURITY.UI.empty.shifts' | translate }}</td>
              </tr>
            }
          </tbody>
        </table>
      } @else {
        <nz-table
          #table
          nzSize="small"
          [nzData]="store.shifts()"
          [nzShowPagination]="store.shifts().length > 20"
          [nzPageSize]="20"
          [nzNoResult]="'PRIVATE_SECURITY.UI.empty.shifts' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'PRIVATE_SECURITY.UI.column.guard' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.column.site' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.column.service' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.column.from' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.column.until' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.column.status' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (shift of table.data; track shift.id) {
              <tr data-test="shift-row">
                <td>{{ shift.guard?.full_name }}</td>
                <td>{{ shift.site?.name ?? '—' }}</td>
                <td>
                  {{ 'PRIVATE_SECURITY.V.service_type.' + shift.service_type | translate }}
                  @if (shift.requires_armed_guard) {
                    <nz-tag nzColor="volcano">{{ 'PRIVATE_SECURITY.UI.shifts.armed' | translate }}</nz-tag>
                  }
                </td>
                <td>{{ shift.scheduled_start_at | date: 'short' }}</td>
                <td>{{ shift.scheduled_end_at | date: 'short' }}</td>
                <td>
                  <nz-tag [nzColor]="statusColor(shift.shift_status)">{{
                    'PRIVATE_SECURITY.V.shift_status.' + shift.shift_status | translate
                  }}</nz-tag>
                  @if (shift.man_down_alert_active) {
                    <nz-tag nzColor="red" data-test="man-down-tag">{{
                      'PRIVATE_SECURITY.UI.shifts.manDown' | translate
                    }}</nz-tag>
                  }
                </td>
                <td>
                  @if (canField()) {
                    @for (next of nextStatuses(shift); track next) {
                      <button
                        nz-button
                        nzSize="small"
                        [attr.data-test]="'status-' + next"
                        (click)="changeStatus(shift, next)"
                      >
                        {{ 'PRIVATE_SECURITY.UI.shifts.to.' + next | translate }}
                      </button>
                    }
                    @if (shift.shift_status === 'in_progress' && !shift.man_down_alert_active) {
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        data-test="trigger-man-down"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'PRIVATE_SECURITY.UI.shifts.manDownConfirm' | translate"
                        (nzOnConfirm)="manDown(shift)"
                      >
                        {{ 'PRIVATE_SECURITY.UI.shifts.manDown' | translate }}
                      </button>
                    }
                  }
                  @if (shift.man_down_alert_active && canDispatch()) {
                    <button
                      nz-button
                      nzSize="small"
                      nzType="primary"
                      nzDanger
                      data-test="acknowledge-man-down"
                      (click)="acknowledgeManDown(shift)"
                    >
                      {{ 'PRIVATE_SECURITY.UI.action.acknowledge' | translate }}
                    </button>
                  }
                  @if (canSchedule() && isOpen(shift)) {
                    <button nz-button nzSize="small" data-test="edit-shift" (click)="editShift(shift)">
                      {{ 'PRIVATE_SECURITY.UI.action.edit' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>

    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'PRIVATE_SECURITY.UI.shifts.shiftForm' | translate"
      [nzOkText]="'PRIVATE_SECURITY.UI.action.save' | translate"
      [nzCancelText]="'PRIVATE_SECURITY.UI.action.cancel' | translate"
      [nzOkDisabled]="!canSave()"
      [nzOkLoading]="saving()"
      nzWidth="720px"
      (nzOnOk)="save()"
      (nzOnCancel)="open.set(false)"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as f) {
          <nz-alert
            class="feedback"
            data-test="dialog-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate)"
          ></nz-alert>
          <app-ps-violations [violations]="f.violations"></app-ps-violations>
        }

        <div class="form-grid">
          <label class="field" for="ps-shift-guard">
            <span>{{ 'PRIVATE_SECURITY.UI.column.guard' | translate }} *</span>
            <nz-select
              nzId="ps-shift-guard"
              nzShowSearch
              [ngModel]="shift().security_guard_id"
              (ngModelChange)="patch({ security_guard_id: $event })"
            >
              @for (guard of lookups.activeGuards(); track guard.id) {
                <nz-option [nzValue]="guard.id" [nzLabel]="guard.full_name + ' · ' + guard.badge_number"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ps-shift-service">
            <span>{{ 'PRIVATE_SECURITY.UI.column.service' | translate }} *</span>
            <nz-select
              nzId="ps-shift-service"
              [ngModel]="shift().service_type"
              (ngModelChange)="patch({ service_type: $event })"
            >
              @for (type of serviceTypes; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="'PRIVATE_SECURITY.V.service_type.' + type | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ps-shift-site">
            <span>{{ 'PRIVATE_SECURITY.UI.column.site' | translate }}</span>
            <nz-select
              nzId="ps-shift-site"
              nzAllowClear
              [ngModel]="shift().site_id || null"
              (ngModelChange)="patch({ site_id: $event ?? '' })"
            >
              @for (site of lookups.activeSites(); track site.id) {
                <nz-option [nzValue]="site.id" [nzLabel]="site.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ps-shift-tour">
            <span>{{ 'PRIVATE_SECURITY.UI.shifts.tour' | translate }}</span>
            <nz-select
              nzId="ps-shift-tour"
              nzAllowClear
              [ngModel]="shift().patrol_tour_id || null"
              (ngModelChange)="patch({ patrol_tour_id: $event ?? '' })"
            >
              @for (tour of lookups.tours(); track tour.id) {
                <nz-option [nzValue]="tour.id" [nzLabel]="tour.tour_code + ' · ' + tour.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ps-shift-start">
            <span>{{ 'PRIVATE_SECURITY.UI.column.from' | translate }} *</span>
            <input
              nz-input
              id="ps-shift-start"
              type="datetime-local"
              [ngModel]="shift().scheduled_start_at"
              (ngModelChange)="patch({ scheduled_start_at: $event })"
            />
          </label>
          <label class="field" for="ps-shift-end">
            <span>{{ 'PRIVATE_SECURITY.UI.column.until' | translate }} *</span>
            <input
              nz-input
              id="ps-shift-end"
              type="datetime-local"
              [ngModel]="shift().scheduled_end_at"
              (ngModelChange)="patch({ scheduled_end_at: $event })"
            />
          </label>
          <label class="field" for="ps-shift-vehicle">
            <span>{{ 'PRIVATE_SECURITY.UI.field.vehicleCode' | translate }}</span>
            <input
              nz-input
              id="ps-shift-vehicle"
              [ngModel]="shift().vehicle_code"
              (ngModelChange)="patch({ vehicle_code: $event })"
            />
          </label>
          <label class="field" for="ps-shift-armed">
            <span>{{ 'PRIVATE_SECURITY.UI.shifts.requiresArmed' | translate }}</span>
            <nz-switch
              nzId="ps-shift-armed"
              [ngModel]="shift().requires_armed_guard"
              (ngModelChange)="patch({ requires_armed_guard: $event })"
            ></nz-switch>
          </label>
        </div>

        @if (shift().security_guard_id !== '') {
          <div class="eligibility" data-test="eligibility">
            @if (checking()) {
              <nz-spin nzSimple></nz-spin>
            } @else if (eligibility(); as result) {
              @if (result.eligible) {
                <nz-alert
                  data-test="eligible"
                  nzType="success"
                  nzShowIcon
                  [nzMessage]="'PRIVATE_SECURITY.UI.shifts.eligible' | translate"
                ></nz-alert>
              } @else {
                <nz-alert
                  data-test="not-eligible"
                  nzType="error"
                  nzShowIcon
                  [nzMessage]="'PRIVATE_SECURITY.UI.shifts.notEligible' | translate"
                  [nzDescription]="blockers"
                ></nz-alert>
                <ng-template #blockers>
                  <app-ps-violations [violations]="result.violations"></app-ps-violations>
                </ng-template>
              }
            }
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class PsShiftsComponent implements OnInit {
  protected readonly store = inject(PsShiftsStore);
  protected readonly lookups = inject(PsLookupStore);
  private readonly permissions = inject(PermissionsService);

  protected readonly serviceTypes = PS_SERVICE_TYPES;
  protected readonly view = signal<'timeline' | 'table'>('timeline');
  protected readonly feedback = signal<PsFeedback | null>(null);
  protected readonly dialogError = signal<PsFeedback | null>(null);
  protected readonly saving = signal(false);
  protected readonly open = signal(false);
  protected readonly shift = signal<PsShiftDraft>(blankShift());
  protected readonly eligibility = signal<PsEligibility | null>(null);
  protected readonly checking = signal(false);

  protected readonly days = computed(() => weekDays(new Date(`${this.store.weekStart()}T00:00:00`)));
  protected readonly groups = computed(() => shiftsByGuard(this.store.shifts()));
  /** The form can be saved when the required fields are set and the guard is not known to be blocked. */
  protected readonly canSave = computed(() => {
    const draft = this.shift();
    return (
      draft.security_guard_id !== '' &&
      draft.scheduled_start_at !== '' &&
      draft.scheduled_end_at !== '' &&
      draft.scheduled_end_at > draft.scheduled_start_at &&
      this.eligibility()?.eligible !== false &&
      !this.checking() &&
      !this.saving()
    );
  });

  private eligibilityTimer: ReturnType<typeof setTimeout> | null = null;
  private eligibilityRun = 0;

  ngOnInit(): Promise<void> {
    void this.lookups.load();
    return this.store.load();
  }

  protected canSchedule(): boolean {
    return this.permissions.canWrite(PS_MODULE_SHIFTS);
  }

  protected canField(): boolean {
    return this.permissions.canWrite(PS_MODULE_FIELD);
  }

  protected canDispatch(): boolean {
    return this.permissions.canWrite(PS_MODULE_DISPATCH);
  }

  protected statusColor = shiftColor;
  protected isOpen = isShiftOpen;
  protected overlaps = overlapsDay;

  protected nextStatuses(shift: PsShift): PsShiftStatus[] {
    return nextShiftStatuses(shift.shift_status);
  }

  protected newShift(): void {
    this.dialogError.set(null);
    this.eligibility.set(null);
    this.shift.set(blankShift(addDays(new Date(`${this.store.weekStart()}T00:00:00`), 0)));
    this.open.set(true);
  }

  protected editShift(shift: PsShift): void {
    if (!this.canSchedule() || !isShiftOpen(shift)) {
      return;
    }
    this.dialogError.set(null);
    this.shift.set(shiftDraftOf(shift));
    this.open.set(true);
    this.scheduleEligibility(0);
  }

  /** Changes of the form; the fields that decide the eligibility of the guard ask the API again. */
  protected patch(patch: Partial<PsShiftDraft>): void {
    this.shift.update((current) => ({ ...current, ...patch }));
    if ('security_guard_id' in patch || 'service_type' in patch || 'requires_armed_guard' in patch || 'scheduled_end_at' in patch) {
      this.scheduleEligibility(PS_ELIGIBILITY_DEBOUNCE_MS);
    }
  }

  private scheduleEligibility(delay: number): void {
    if (this.eligibilityTimer !== null) {
      clearTimeout(this.eligibilityTimer);
    }
    this.eligibility.set(null);
    this.eligibilityTimer = setTimeout(() => void this.checkEligibility(), delay);
  }

  /** Asks the API whether the chosen guard may stand the shift (the answer of an older question is dropped). */
  protected async checkEligibility(): Promise<void> {
    const draft = this.shift();
    if (draft.security_guard_id === '') {
      this.eligibility.set(null);
      return;
    }
    const run = ++this.eligibilityRun;
    this.checking.set(true);
    const result = await this.store.checkEligibility(draft.security_guard_id, {
      service_type: draft.service_type,
      requires_armed_guard: draft.requires_armed_guard,
      until: fromLocalInput(draft.scheduled_end_at) ?? undefined,
    });
    if (run === this.eligibilityRun) {
      this.eligibility.set(result);
      this.checking.set(false);
    }
  }

  protected async save(): Promise<void> {
    const draft = this.shift();
    this.saving.set(true);
    const outcome = await this.store.saveShift(shiftPayload(draft), draft.id);
    this.saving.set(false);
    if (outcome.ok) {
      this.open.set(false);
      this.feedback.set(feedbackOf(outcome, 'PRIVATE_SECURITY.UI.shifts.saved'));
    } else {
      // The compliance block of the API (422) lists every credential; the form shows it and stays open.
      this.dialogError.set(feedbackOf(outcome, ''));
      if (outcome.violations.length > 0) {
        this.eligibility.set({
          eligible: false,
          violations: outcome.violations,
          guard_id: draft.security_guard_id,
          until: draft.scheduled_end_at,
        });
      }
    }
  }

  protected async changeStatus(shift: PsShift, status: PsShiftStatus): Promise<void> {
    const outcome = await this.store.changeStatus(shift.id, status, null);
    this.feedback.set(feedbackOf(outcome, 'PRIVATE_SECURITY.UI.shifts.statusChanged'));
  }

  protected async manDown(shift: PsShift): Promise<void> {
    const outcome = await this.store.triggerManDown(shift.id);
    this.feedback.set(feedbackOf(outcome, 'PRIVATE_SECURITY.UI.shifts.manDownSent'));
  }

  protected async acknowledgeManDown(shift: PsShift): Promise<void> {
    const outcome = await this.store.acknowledgeManDown(shift.id, null);
    this.feedback.set(feedbackOf(outcome, 'PRIVATE_SECURITY.UI.shifts.manDownAcknowledged'));
  }
}
