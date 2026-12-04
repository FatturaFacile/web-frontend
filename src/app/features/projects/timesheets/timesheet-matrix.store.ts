import { computed, inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TimesheetsApiService } from './timesheets-api.service';
import {
  AttendanceDay,
  MatrixDay,
  MatrixRow,
  MatrixSavePayload,
  MatrixSaveRow,
  PeriodStatus,
  ReconciliationStatus,
  TimesheetOptions,
  TimesheetPeriod,
  WeeklyMatrix,
} from './timesheets.models';
import { classifyAttendance, shiftWeek, todayIso, weekDates, weekIsoOf } from './timesheets.utils';

/** A row of the grid being edited: hours and notes per date, kept as numbers so the totals follow every keystroke. */
export interface EditableRow {
  key: string;
  project_id: string;
  project_name: string;
  project_number: string;
  wbs_node_id: string | null;
  wbs_name: string | null;
  ticket_id: string | null;
  ticket_label: string | null;
  activity_type_code: string;
  is_billable: boolean;
  hours: Record<string, number>;
  notes: Record<string, string>;
  /** Dates whose entries are locked (approved, rejected by the project manager or already billed). */
  locked: Record<string, boolean>;
}

export interface NewRowSpec {
  project_id: string;
  project_name: string;
  project_number: string;
  wbs_node_id: string | null;
  wbs_name: string | null;
  ticket_id: string | null;
  ticket_label: string | null;
  activity_type_code: string;
  is_billable: boolean;
}

export interface DayAttendance extends AttendanceDay {
  date: string;
  logged: number;
  attendance: number;
  delta_hours: number;
  status: ReconciliationStatus;
}

function toEditable(row: MatrixRow): EditableRow {
  const hours: Record<string, number> = {};
  const notes: Record<string, string> = {};
  const locked: Record<string, boolean> = {};

  for (const [date, cell] of Object.entries(row.cells)) {
    hours[date] = Number(cell.hours);
    notes[date] = cell.description ?? '';
    locked[date] = !cell.is_editable;
  }

  return { ...row, hours, notes, locked };
}

let nextRowId = 1;

/**
 * State of the weekly timesheet grid (Mod 080): the week being edited, its rows, the totals and the comparison with the
 * clocked attendance (Mod 072), recomputed on every edit, and the calls that save, copy and submit the week.
 */
@Service()
export class TimesheetMatrixStore {
  private readonly api = inject(TimesheetsApiService);

  readonly week = signal(weekIsoOf(todayIso()));
  readonly days = signal<MatrixDay[]>(
    weekDates(this.week()).map((date, index) => ({ date, weekday: index + 1 })),
  );
  readonly period = signal<TimesheetPeriod | null>(null);
  readonly rows = signal<EditableRow[]>([]);
  readonly attendance = signal<Record<string, AttendanceDay>>({});
  readonly options = signal<TimesheetOptions | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly dirty = signal(false);

  readonly status = computed<PeriodStatus>(() => this.period()?.status ?? 'Draft');
  readonly editable = computed(() => this.period()?.is_editable ?? true);
  readonly dates = computed(() => this.days().map((day) => day.date));

  readonly dailyTotals = computed<Record<string, number>>(() => {
    const totals: Record<string, number> = {};

    for (const date of this.dates()) {
      totals[date] = this.rows().reduce((sum, row) => sum + (row.hours[date] ?? 0), 0);
    }

    return totals;
  });

  readonly rowTotals = computed<Record<string, number>>(() => {
    const totals: Record<string, number> = {};

    for (const row of this.rows()) {
      totals[row.key] = this.dates().reduce((sum, date) => sum + (row.hours[date] ?? 0), 0);
    }

    return totals;
  });

  readonly total = computed(() =>
    Object.values(this.dailyTotals()).reduce((sum, hours) => sum + hours, 0),
  );

  readonly billable = computed(() =>
    this.rows()
      .filter((row) => row.is_billable)
      .reduce((sum, row) => sum + (this.rowTotals()[row.key] ?? 0), 0),
  );

  readonly nonBillable = computed(() => this.total() - this.billable());

  /** Billable hours over the logged hours, in percent. */
  readonly utilization = computed(() =>
    this.total() > 0 ? Math.round((this.billable() / this.total()) * 1000) / 10 : 0,
  );

  /** Attendance against logged hours day by day, recomputed with the hours being typed. */
  readonly reconciliation = computed<DayAttendance[]>(() =>
    this.dates().map((date) => {
      const server = this.attendance()[date];
      const attendance = Number(server?.attendance_hours ?? 0);
      const logged = this.dailyTotals()[date] ?? 0;
      const status = classifyAttendance(attendance, logged);

      return {
        attendance_hours: server?.attendance_hours ?? '0.00',
        logged_hours: logged.toFixed(2),
        delta: (attendance - logged).toFixed(2),
        date,
        logged,
        attendance,
        delta_hours: Math.round((attendance - logged) * 100) / 100,
        status,
      };
    }),
  );

  readonly weekDelta = computed(
    () =>
      Math.round(this.reconciliation().reduce((sum, day) => sum + day.delta_hours, 0) * 100) / 100,
  );
  readonly hasDiscrepancy = computed(() =>
    this.reconciliation().some((day) => day.status !== 'Matched'),
  );

  async loadOptions(): Promise<void> {
    if (this.options() !== null) {
      return;
    }

    this.options.set((await firstValueFrom(this.api.options())).data);
  }

  async load(week: string = this.week()): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    try {
      this.apply((await firstValueFrom(this.api.matrix(week))).data);
    } catch (error) {
      this.error.set(messageOf(error));
    } finally {
      this.loading.set(false);
    }
  }

  async goToWeek(week: string): Promise<void> {
    await this.load(week);
  }

  async shift(offset: number): Promise<void> {
    await this.load(shiftWeek(this.week(), offset));
  }

  setHours(rowKey: string, date: string, hours: number): void {
    this.patchRow(rowKey, (row) => ({ ...row, hours: { ...row.hours, [date]: hours } }));
  }

  setNote(rowKey: string, date: string, note: string): void {
    this.patchRow(rowKey, (row) => ({ ...row, notes: { ...row.notes, [date]: note } }));
  }

  setBillable(rowKey: string, billable: boolean): void {
    this.patchRow(rowKey, (row) => ({ ...row, is_billable: billable }));
  }

  addRow(spec: NewRowSpec): void {
    const row: EditableRow = {
      ...spec,
      key: `new-${nextRowId++}`,
      hours: {},
      notes: {},
      locked: {},
    };

    this.rows.update((rows) => [...rows, row]);
    this.dirty.set(true);
  }

  removeRow(rowKey: string): void {
    this.rows.update((rows) => rows.filter((row) => row.key !== rowKey));
    this.dirty.set(true);
  }

  isLocked(row: EditableRow, date: string): boolean {
    return !this.editable() || row.locked[date] === true;
  }

  /** Whether a row of the same project, WBS node, ticket, activity and billable flag is already in the grid. */
  hasRow(spec: NewRowSpec): boolean {
    return this.rows().some(
      (row) =>
        row.project_id === spec.project_id &&
        row.wbs_node_id === spec.wbs_node_id &&
        row.ticket_id === spec.ticket_id &&
        row.activity_type_code === spec.activity_type_code &&
        row.is_billable === spec.is_billable,
    );
  }

  payload(): MatrixSavePayload {
    const rows: MatrixSaveRow[] = this.rows().map((row) => ({
      project_id: row.project_id,
      wbs_node_id: row.wbs_node_id,
      ticket_id: row.ticket_id,
      activity_type_code: row.activity_type_code,
      is_billable: row.is_billable,
      cells: Object.fromEntries(
        this.dates()
          .filter((date) => (row.hours[date] ?? 0) > 0)
          .map((date) => [date, { hours: row.hours[date], description: row.notes[date] || null }]),
      ),
    }));

    return { week_iso: this.week(), rows };
  }

  async save(): Promise<boolean> {
    this.saving.set(true);
    this.error.set(null);

    try {
      this.apply((await firstValueFrom(this.api.saveMatrix(this.payload()))).data);

      return true;
    } catch (error) {
      this.error.set(messageOf(error));

      return false;
    } finally {
      this.saving.set(false);
    }
  }

  async copyPrevious(includeHours: boolean): Promise<boolean> {
    this.saving.set(true);
    this.error.set(null);

    try {
      this.apply((await firstValueFrom(this.api.copyPreviousWeek(this.week(), includeHours))).data);

      return true;
    } catch (error) {
      this.error.set(messageOf(error));

      return false;
    } finally {
      this.saving.set(false);
    }
  }

  /** Saves the pending edits, then submits the week; throws the HTTP error so the caller can ask for the discrepancy note. */
  async submit(acknowledge: boolean, note: string | null): Promise<void> {
    if (this.dirty() && !(await this.save())) {
      throw new Error(this.error() ?? 'save failed');
    }

    this.saving.set(true);

    try {
      const { data } = await firstValueFrom(
        this.api.submitWeek({
          week_iso: this.week(),
          acknowledge_discrepancy: acknowledge,
          discrepancy_note: note,
        }),
      );

      this.period.set(data.period);
    } finally {
      this.saving.set(false);
    }
  }

  private patchRow(rowKey: string, change: (row: EditableRow) => EditableRow): void {
    this.rows.update((rows) => rows.map((row) => (row.key === rowKey ? change(row) : row)));
    this.dirty.set(true);
  }

  private apply(matrix: WeeklyMatrix): void {
    this.week.set(matrix.period.week_iso);
    this.days.set(matrix.days);
    this.period.set(matrix.period);
    this.rows.set(matrix.rows.map(toEditable));
    this.attendance.set(matrix.attendance.daily);
    this.dirty.set(false);
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'error';
}
