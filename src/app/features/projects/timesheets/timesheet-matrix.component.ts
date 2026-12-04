import { HttpErrorResponse } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EditableRow, TimesheetMatrixStore } from './timesheet-matrix.store';
import { ProjectOption, ReconciliationStatus } from './timesheets.models';
import {
  formatHours,
  formatTotal,
  mondayOfWeek,
  parseDuration,
  reconciliationColor,
  statusColor,
  todayIso,
  weekIsoOf,
} from './timesheets.utils';

/**
 * Weekly timesheet (Mod 080): a keyboard-driven grid of project, WBS node, activity and billable flag by day, with the
 * totals, the comparison with the clocked attendance (Mod 072), the copy of the previous week and the submission to
 * the managers.
 */
@Component({
  selector: 'app-timesheet-matrix',
  styleUrl: './timesheet-matrix.component.scss',
  imports: [
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  template: `
    <app-page-header
      [title]="'PROJECT_TIMESHEETS.TITLE' | translate"
      [subtitle]="'PROJECT_TIMESHEETS.SUBTITLE' | translate"
    />
    <p class="ts-links">
      <a routerLink="/projects/timesheets/approvals">{{
        'PROJECT_TIMESHEETS.APPROVALS_LINK' | translate
      }}</a>
      <a routerLink="/projects/expenses">{{ 'PROJECT_TIMESHEETS.EXPENSES_LINK' | translate }}</a>
    </p>

    <div
      class="ts-toolbar"
      role="toolbar"
      [attr.aria-label]="'PROJECT_TIMESHEETS.TOOLBAR' | translate"
    >
      <button nz-button type="button" data-testid="ts-prev" (click)="shift(-1)">
        {{ 'PROJECT_TIMESHEETS.PREVIOUS_WEEK' | translate }}
      </button>
      <button nz-button type="button" data-testid="ts-current" (click)="goToCurrent()">
        {{ 'PROJECT_TIMESHEETS.CURRENT_WEEK' | translate }}
      </button>
      <button nz-button type="button" data-testid="ts-next" (click)="shift(1)">
        {{ 'PROJECT_TIMESHEETS.NEXT_WEEK' | translate }}
      </button>
      <label for="ts-week-picker" class="ts-sr">{{
        'PROJECT_TIMESHEETS.PICK_WEEK' | translate
      }}</label>
      <nz-date-picker
        nzId="ts-week-picker"
        nzMode="week"
        [ngModel]="pickerDate()"
        (ngModelChange)="onPicked($event)"
      />
      <strong class="ts-week" data-testid="ts-week">{{ store.week() }}</strong>
      @if (store.period(); as period) {
        <nz-tag data-testid="ts-status" [nzColor]="statusColor(period.status)">
          {{ 'PROJECT_TIMESHEETS.STATUS_' + period.status.toUpperCase() | translate }}
        </nz-tag>
      }
      <span class="ts-spacer"></span>
      @if (store.editable()) {
        <label for="ts-include-hours">{{
          'PROJECT_TIMESHEETS.COPY_INCLUDE_HOURS' | translate
        }}</label>
        <nz-switch
          nzId="ts-include-hours"
          nzSize="small"
          data-testid="ts-include-hours"
          [ngModel]="includeHours()"
          (ngModelChange)="includeHours.set($event)"
        />
        <button
          nz-button
          type="button"
          data-testid="ts-copy"
          [nzLoading]="store.saving()"
          (click)="copyPrevious()"
        >
          {{ 'PROJECT_TIMESHEETS.COPY_PREVIOUS_WEEK' | translate }}
        </button>
        <button
          nz-button
          type="button"
          data-testid="ts-save"
          [disabled]="!store.dirty()"
          [nzLoading]="store.saving()"
          (click)="save()"
        >
          {{ 'PROJECT_TIMESHEETS.SAVE' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          type="button"
          data-testid="ts-submit"
          [nzLoading]="store.saving()"
          (click)="submit()"
        >
          {{ 'PROJECT_TIMESHEETS.SUBMIT_WEEK' | translate }}
        </button>
      }
    </div>

    @if (store.error()) {
      <nz-alert
        class="ts-block"
        nzType="error"
        nzShowIcon
        [nzMessage]="'PROJECT_TIMESHEETS.ERROR_GENERIC' | translate"
      />
    }
    @if (store.period()?.status === 'Rejected' && store.period()?.rejection_reason) {
      <nz-alert
        class="ts-block"
        nzType="warning"
        nzShowIcon
        data-testid="ts-rejected"
        [nzMessage]="'PROJECT_TIMESHEETS.REJECTED_BANNER' | translate"
        [nzDescription]="store.period()?.rejection_reason ?? null"
      />
    }
    @if (store.hasDiscrepancy() && store.total() > 0) {
      <nz-alert
        class="ts-block"
        nzType="warning"
        nzShowIcon
        data-testid="ts-discrepancy-banner"
        [nzMessage]="
          'PROJECT_TIMESHEETS.DISCREPANCY_BANNER' | translate: { delta: signed(store.weekDelta()) }
        "
      />
    }

    <nz-spin [nzSpinning]="store.loading()">
      <div class="ts-scroll">
        <table
          class="ts-grid"
          role="grid"
          [attr.aria-label]="'PROJECT_TIMESHEETS.GRID_LABEL' | translate: { week: store.week() }"
        >
          <thead>
            <tr>
              <th scope="col" class="ts-first">
                {{ 'PROJECT_TIMESHEETS.COL_ACTIVITY' | translate }}
              </th>
              @for (day of store.days(); track day.date) {
                <th scope="col" class="ts-day" [class.ts-holiday]="day.is_holiday">
                  {{ dayLabel(day.date) }}
                </th>
              }
              <th scope="col" class="ts-total">{{ 'PROJECT_TIMESHEETS.COL_TOTAL' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of store.rows(); track row.key; let r = $index) {
              <tr [attr.data-testid]="'ts-row-' + r">
                <th scope="row" class="ts-first">
                  <div class="ts-row-head">
                    <span class="ts-project"
                      >{{ row.project_number }} · {{ row.project_name }}</span
                    >
                    @if (row.wbs_name) {
                      <nz-tag>{{ row.wbs_name }}</nz-tag>
                    }
                    @if (row.ticket_label) {
                      <nz-tag>{{ row.ticket_label }}</nz-tag>
                    }
                    <span class="ts-activity">{{ activityLabel(row.activity_type_code) }}</span>
                  </div>
                  <div class="ts-row-tools">
                    <nz-switch
                      nzSize="small"
                      [ngModel]="row.is_billable"
                      [nzDisabled]="!store.editable()"
                      [attr.aria-label]="'PROJECT_TIMESHEETS.BILLABLE_TOGGLE' | translate"
                      [nzCheckedChildren]="'$'"
                      [nzUnCheckedChildren]="'-'"
                      (ngModelChange)="store.setBillable(row.key, $event)"
                    />
                    <span class="ts-billable-badge" [class.is-billable]="row.is_billable">
                      {{
                        (row.is_billable
                          ? 'PROJECT_TIMESHEETS.BILLABLE'
                          : 'PROJECT_TIMESHEETS.NON_BILLABLE'
                        ) | translate
                      }}
                    </span>
                    <button
                      nz-button
                      nzSize="small"
                      nzType="text"
                      type="button"
                      [attr.aria-expanded]="isExpanded(row.key)"
                      (click)="toggleNotes(row.key)"
                    >
                      {{ 'PROJECT_TIMESHEETS.NOTES' | translate }}
                    </button>
                    @if (store.editable()) {
                      <button
                        nz-button
                        nzSize="small"
                        nzType="text"
                        nzDanger
                        type="button"
                        [attr.aria-label]="'PROJECT_TIMESHEETS.REMOVE_ROW' | translate"
                        (click)="store.removeRow(row.key)"
                      >
                        {{ 'PROJECT_TIMESHEETS.REMOVE_ROW' | translate }}
                      </button>
                    }
                  </div>
                </th>
                @for (date of store.dates(); track date; let c = $index) {
                  <td class="ts-cell">
                    <input
                      class="ts-input"
                      type="text"
                      inputmode="decimal"
                      autocomplete="off"
                      [id]="cellId(r, c)"
                      [value]="cellText(row, date)"
                      [disabled]="store.isLocked(row, date)"
                      [attr.aria-invalid]="isInvalid(row.key, date) ? 'true' : null"
                      [attr.aria-label]="cellLabel(row, date)"
                      [attr.title]="'PROJECT_TIMESHEETS.CELL_HINT' | translate"
                      (change)="commit(row, date, $event)"
                      (keydown)="onCellKey($event, r, c, row, date)"
                    />
                  </td>
                }
                <td class="ts-total" data-testid="ts-row-total">
                  {{ format(store.rowTotals()[row.key]) }}
                </td>
              </tr>
              @if (isExpanded(row.key)) {
                <tr class="ts-notes">
                  <td [attr.colspan]="store.days().length + 2">
                    <div class="ts-notes-grid">
                      @for (date of store.dates(); track date) {
                        <div>
                          <label [for]="noteId(row.key, date)">{{ dayLabel(date) }}</label>
                          <input
                            nz-input
                            nzSize="small"
                            maxlength="2000"
                            [id]="noteId(row.key, date)"
                            [value]="row.notes[date] ?? ''"
                            [disabled]="store.isLocked(row, date)"
                            (change)="store.setNote(row.key, date, $any($event.target).value)"
                          />
                        </div>
                      }
                    </div>
                  </td>
                </tr>
              }
            } @empty {
              <tr>
                <td
                  [attr.colspan]="store.days().length + 2"
                  class="ts-empty"
                  data-testid="ts-empty"
                >
                  {{ 'PROJECT_TIMESHEETS.EMPTY' | translate }}
                </td>
              </tr>
            }
          </tbody>
          <tfoot>
            <tr data-testid="ts-footer-daily">
              <th scope="row" class="ts-first">
                {{ 'PROJECT_TIMESHEETS.FOOT_LOGGED' | translate }}
              </th>
              @for (date of store.dates(); track date) {
                <td class="ts-foot">{{ format(store.dailyTotals()[date]) }}</td>
              }
              <td class="ts-total" data-testid="ts-grand-total">{{ format(store.total()) }}</td>
            </tr>
            <tr>
              <th scope="row" class="ts-first">
                {{ 'PROJECT_TIMESHEETS.FOOT_BILLABLE' | translate }}
              </th>
              <td [attr.colspan]="store.days().length" class="ts-foot-wide">
                <span data-testid="ts-billable">{{ format(store.billable()) }}</span>
              </td>
              <td class="ts-total"></td>
            </tr>
            <tr>
              <th scope="row" class="ts-first">
                {{ 'PROJECT_TIMESHEETS.FOOT_NON_BILLABLE' | translate }}
              </th>
              <td [attr.colspan]="store.days().length" class="ts-foot-wide">
                <span data-testid="ts-non-billable">{{ format(store.nonBillable()) }}</span>
              </td>
              <td class="ts-total"></td>
            </tr>
            <tr>
              <th scope="row" class="ts-first">
                {{ 'PROJECT_TIMESHEETS.FOOT_UTILIZATION' | translate }}
              </th>
              <td [attr.colspan]="store.days().length" class="ts-foot-wide">
                <span data-testid="ts-utilization">{{ store.utilization() }} %</span>
              </td>
              <td class="ts-total"></td>
            </tr>
            <tr class="ts-reconciliation" data-testid="ts-reconciliation">
              <th scope="row" class="ts-first">
                {{ 'PROJECT_TIMESHEETS.FOOT_ATTENDANCE' | translate }}
              </th>
              @for (day of store.reconciliation(); track day.date) {
                <td class="ts-foot">
                  <div>{{ format(day.attendance) || '0' }}</div>
                  <nz-tag
                    [nzColor]="reconciliationColor(day.status)"
                    [attr.data-status]="day.status"
                    [attr.title]="
                      'PROJECT_TIMESHEETS.RECON_' + day.status.toUpperCase() | translate
                    "
                  >
                    {{ badge(day.status, day.delta_hours) }}
                  </nz-tag>
                </td>
              }
              <td class="ts-total">{{ signed(store.weekDelta()) }}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </nz-spin>

    @if (store.editable() && store.options(); as options) {
      <nz-card class="ts-block" nzSize="small" [nzTitle]="'PROJECT_TIMESHEETS.ADD_ROW' | translate">
        <div class="ts-add">
          <div>
            <label for="ts-add-project">{{ 'PROJECT_TIMESHEETS.PROJECT' | translate }}</label>
            <nz-select
              nzId="ts-add-project"
              nzShowSearch
              [ngModel]="addProject()"
              (ngModelChange)="onProject($event)"
            >
              @for (project of options.projects; track project.id) {
                <nz-option
                  [nzValue]="project.id"
                  [nzLabel]="project.project_number + ' · ' + project.name"
                />
              }
            </nz-select>
          </div>
          <div>
            <label for="ts-add-wbs">{{ 'PROJECT_TIMESHEETS.WBS' | translate }}</label>
            <nz-select
              nzId="ts-add-wbs"
              nzAllowClear
              [ngModel]="addWbs()"
              (ngModelChange)="addWbs.set($event)"
            >
              @for (node of selectedProject()?.wbs_nodes ?? []; track node.id) {
                <nz-option [nzValue]="node.id" [nzLabel]="node.code + ' ' + node.name" />
              }
            </nz-select>
          </div>
          <div>
            <label for="ts-add-ticket">{{ 'PROJECT_TIMESHEETS.TICKET' | translate }}</label>
            <nz-select
              nzId="ts-add-ticket"
              nzAllowClear
              [ngModel]="addTicket()"
              (ngModelChange)="addTicket.set($event)"
            >
              @for (ticket of selectedProject()?.tickets ?? []; track ticket.id) {
                <nz-option [nzValue]="ticket.id" [nzLabel]="ticket.number + ' ' + ticket.title" />
              }
            </nz-select>
          </div>
          <div>
            <label for="ts-add-activity">{{ 'PROJECT_TIMESHEETS.ACTIVITY' | translate }}</label>
            <nz-select
              nzId="ts-add-activity"
              [ngModel]="addActivity()"
              (ngModelChange)="addActivity.set($event)"
            >
              @for (type of options.activity_types; track type.code) {
                <nz-option [nzValue]="type.code" [nzLabel]="type.label_key | translate" />
              }
            </nz-select>
          </div>
          <div class="ts-add-billable">
            <label for="ts-add-billable">{{ 'PROJECT_TIMESHEETS.BILLABLE' | translate }}</label>
            <nz-switch
              nzId="ts-add-billable"
              [ngModel]="addBillable()"
              (ngModelChange)="addBillable.set($event)"
            />
          </div>
          <button
            nz-button
            nzType="primary"
            type="button"
            data-testid="ts-add"
            [disabled]="!canAdd()"
            (click)="addRow()"
          >
            {{ 'PROJECT_TIMESHEETS.ADD_ROW_ACTION' | translate }}
          </button>
        </div>
      </nz-card>
    }

    <nz-modal
      [nzVisible]="discrepancyOpen()"
      [nzTitle]="'PROJECT_TIMESHEETS.DISCREPANCY_TITLE' | translate"
      [nzOkText]="'PROJECT_TIMESHEETS.DISCREPANCY_CONFIRM' | translate"
      [nzCancelText]="'PROJECT_TIMESHEETS.CANCEL' | translate"
      [nzOkLoading]="store.saving()"
      (nzOnOk)="confirmDiscrepancy()"
      (nzOnCancel)="discrepancyOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <p data-testid="ts-discrepancy-text">
          {{
            'PROJECT_TIMESHEETS.DISCREPANCY_TEXT' | translate: { delta: signed(store.weekDelta()) }
          }}
        </p>
        <label for="ts-discrepancy-note">{{
          'PROJECT_TIMESHEETS.DISCREPANCY_NOTE' | translate
        }}</label>
        <textarea
          nz-input
          id="ts-discrepancy-note"
          rows="3"
          maxlength="1000"
          [ngModel]="discrepancyNote()"
          (ngModelChange)="discrepancyNote.set($event)"
        ></textarea>
      </ng-container>
    </nz-modal>
  `,
})
export class TimesheetMatrixComponent implements OnInit {
  readonly store = inject(TimesheetMatrixStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly document = inject(DOCUMENT);

  readonly includeHours = signal(false);
  readonly expanded = signal<ReadonlySet<string>>(new Set());
  readonly invalid = signal<ReadonlySet<string>>(new Set());
  readonly discrepancyOpen = signal(false);
  readonly discrepancyNote = signal('');

  readonly addProject = signal<string | null>(null);
  readonly addWbs = signal<string | null>(null);
  readonly addTicket = signal<string | null>(null);
  readonly addActivity = signal<string | null>(null);
  readonly addBillable = signal(true);

  readonly pickerDate = computed(() => new Date(`${mondayOfWeek(this.store.week())}T12:00:00`));
  readonly selectedProject = computed<ProjectOption | null>(
    () =>
      this.store.options()?.projects.find((project) => project.id === this.addProject()) ?? null,
  );
  readonly canAdd = computed(() => this.addProject() !== null && this.addActivity() !== null);

  readonly statusColor = statusColor;
  readonly reconciliationColor = reconciliationColor;

  async ngOnInit(): Promise<void> {
    await Promise.all([this.store.load(), this.store.loadOptions().catch(() => undefined)]);
    this.addActivity.set(this.store.options()?.activity_types[0]?.code ?? null);
  }

  format(value: number | undefined): string {
    return formatHours(value ?? 0) || '0';
  }

  signed(value: number): string {
    return `${value > 0 ? '+' : ''}${formatTotal(value)}`;
  }

  badge(status: ReconciliationStatus, delta: number): string {
    return status === 'Matched'
      ? this.i18n.translate('PROJECT_TIMESHEETS.RECON_MATCHED')
      : `Δ ${this.signed(delta)}h`;
  }

  dayLabel(date: string): string {
    return new Intl.DateTimeFormat(this.i18n.locale(), {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
    }).format(new Date(`${date}T12:00:00`));
  }

  activityLabel(code: string): string {
    const type = this.store.options()?.activity_types.find((candidate) => candidate.code === code);

    return type ? this.i18n.translate(type.label_key) : code;
  }

  cellId(row: number, column: number): string {
    return `ts-cell-${row}-${column}`;
  }

  noteId(rowKey: string, date: string): string {
    return `ts-note-${rowKey}-${date}`;
  }

  cellText(row: EditableRow, date: string): string {
    return formatHours(row.hours[date] ?? 0);
  }

  cellLabel(row: EditableRow, date: string): string {
    return this.i18n.translate('PROJECT_TIMESHEETS.CELL_LABEL', {
      project: row.project_name,
      date: this.dayLabel(date),
    });
  }

  isInvalid(rowKey: string, date: string): boolean {
    return this.invalid().has(`${rowKey}|${date}`);
  }

  isExpanded(rowKey: string): boolean {
    return this.expanded().has(rowKey);
  }

  toggleNotes(rowKey: string): void {
    this.expanded.update((current) => {
      const next = new Set(current);

      if (!next.delete(rowKey)) {
        next.add(rowKey);
      }

      return next;
    });
  }

  commit(row: EditableRow, date: string, event: Event): void {
    const input = event.target as HTMLInputElement;
    const hours = parseDuration(input.value);
    const key = `${row.key}|${date}`;

    if (hours === null) {
      this.invalid.update((current) => new Set(current).add(key));

      return;
    }

    this.invalid.update((current) => {
      const next = new Set(current);
      next.delete(key);

      return next;
    });
    this.store.setHours(row.key, date, hours);
    input.value = formatHours(hours);
  }

  /** Arrow keys and Enter move between cells; Left and Right only at the edge of the text so it stays editable. */
  onCellKey(event: KeyboardEvent, r: number, c: number, row: EditableRow, date: string): void {
    const input = event.target as HTMLInputElement;
    const lastRow = this.store.rows().length - 1;
    const lastColumn = this.store.days().length - 1;
    let target: [number, number] | null = null;

    switch (event.key) {
      case 'ArrowUp':
        target = [Math.max(0, r - 1), c];
        break;
      case 'ArrowDown':
        target = [Math.min(lastRow, r + 1), c];
        break;
      case 'Enter':
        this.commit(row, date, event);
        target = [Math.min(lastRow, r + 1), c];
        break;
      case 'ArrowLeft':
        if (input.selectionStart === 0 && input.selectionEnd === 0 && c > 0) {
          target = [r, c - 1];
        }
        break;
      case 'ArrowRight':
        if (
          input.selectionStart === input.value.length &&
          input.selectionEnd === input.value.length &&
          c < lastColumn
        ) {
          target = [r, c + 1];
        }
        break;
      default:
        break;
    }

    if (target === null) {
      return;
    }

    event.preventDefault();
    const next = this.document.getElementById(
      this.cellId(target[0], target[1]),
    ) as HTMLInputElement | null;

    if (next !== null && !next.disabled) {
      next.focus();
      next.select();
    }
  }

  async shift(offset: number): Promise<void> {
    await this.store.shift(offset);
  }

  async goToCurrent(): Promise<void> {
    await this.store.goToWeek(weekIsoOf(todayIso()));
  }

  async onPicked(date: Date | null): Promise<void> {
    if (date !== null) {
      await this.store.goToWeek(weekIsoOf(todayIso(date)));
    }
  }

  onProject(projectId: string | null): void {
    this.addProject.set(projectId);
    this.addWbs.set(null);
    this.addTicket.set(null);
    this.addBillable.set(this.selectedProject()?.is_billable_default ?? true);
  }

  addRow(): void {
    const project = this.selectedProject();
    const activity = this.addActivity();

    if (project === null || activity === null) {
      return;
    }

    const wbs = project.wbs_nodes.find((node) => node.id === this.addWbs()) ?? null;
    const ticket = project.tickets.find((candidate) => candidate.id === this.addTicket()) ?? null;
    const spec = {
      project_id: project.id,
      project_name: project.name,
      project_number: project.project_number,
      wbs_node_id: wbs?.id ?? null,
      wbs_name: wbs ? `${wbs.code} ${wbs.name}` : null,
      ticket_id: ticket?.id ?? null,
      ticket_label: ticket ? `${ticket.number} ${ticket.title}` : null,
      activity_type_code: activity,
      is_billable: this.addBillable(),
    };

    if (this.store.hasRow(spec)) {
      this.message.warning(this.i18n.translate('PROJECT_TIMESHEETS.ROW_EXISTS'));

      return;
    }

    this.store.addRow(spec);
  }

  async save(): Promise<void> {
    if (!this.validate(false)) {
      return;
    }

    if (await this.store.save()) {
      this.message.success(this.i18n.translate('PROJECT_TIMESHEETS.SAVED'));
    }
  }

  async copyPrevious(): Promise<void> {
    if (await this.store.copyPrevious(this.includeHours())) {
      this.message.success(this.i18n.translate('PROJECT_TIMESHEETS.COPIED'));
    }
  }

  async submit(): Promise<void> {
    if (!this.validate(true)) {
      return;
    }

    if (this.store.hasDiscrepancy()) {
      this.discrepancyOpen.set(true);

      return;
    }

    await this.doSubmit(false, null);
  }

  async confirmDiscrepancy(): Promise<void> {
    await this.doSubmit(true, this.discrepancyNote().trim() || null);
  }

  /** Pre-submission checks: every cell is a valid duration and, to submit, some hours are logged. */
  private validate(forSubmit: boolean): boolean {
    if (this.invalid().size > 0) {
      this.message.error(this.i18n.translate('PROJECT_TIMESHEETS.INVALID_CELLS'));

      return false;
    }

    if (forSubmit && this.store.total() <= 0) {
      this.message.error(this.i18n.translate('PROJECT_TIMESHEETS.NOTHING_TO_SUBMIT'));

      return false;
    }

    return true;
  }

  private async doSubmit(acknowledge: boolean, note: string | null): Promise<void> {
    try {
      await this.store.submit(acknowledge, note);
      this.discrepancyOpen.set(false);
      this.message.success(this.i18n.translate('PROJECT_TIMESHEETS.SUBMITTED'));
      await this.store.load();
    } catch (error) {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 422 &&
        error.error?.errors?.acknowledge_discrepancy
      ) {
        this.discrepancyOpen.set(true);

        return;
      }

      this.message.error(this.i18n.translate('PROJECT_TIMESHEETS.ERROR_GENERIC'));
    }
  }
}
