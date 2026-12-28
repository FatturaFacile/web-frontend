import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { finalize } from 'rxjs';
import { ToolCalculatorsApiService } from '@core/api/tool-calculators-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import {
  HOLIDAY_CANTONS,
  TeleworkCalendarDay,
  TeleworkInput,
  TeleworkKind,
  TeleworkLevel,
} from '@core/models/tool-calculators.model';
import {
  downloadBlob,
  ExportButtonsComponent,
  ExportFormat,
  KpiCardComponent,
  KpiTone,
  PageHeaderComponent,
  parseDecimal,
  TranslatePipe,
} from '@shared';
import { restoreState } from '../drafts/restore-state';
import { ToolDraftsPanelComponent } from '../drafts/tool-drafts-panel.component';
import { toolCalculation } from '../tool-calculation';
import { fromIsoDate } from '../working-hours/working-hours-period';
import { calendarMonths, isoWeekday, weekdayNames } from './telework-calendar';

export interface TeleworkState {
  year: number;
  weeklyHours: string;
  workdays: number[];
  canton: string;
  excludeHolidays: boolean;
  /** The days that differ from the default, by `yyyy-mm-dd`. */
  days: Record<string, TeleworkKind>;
  name: string;
  employer: string;
}

/** What a click on a day sets; "default" removes the entry. */
export type TeleworkBrush = TeleworkKind | 'default';

/** The first year with teleworking limits, and the last one the calendar accepts. */
const FIRST_YEAR = 2024;
const LAST_YEAR = 2100;

const LEVEL_TONES: Record<TeleworkLevel, KpiTone> = {
  ok: 'success',
  tax: 'warning',
  social: 'danger',
};

const KINDS: readonly TeleworkKind[] = ['home', 'half', 'office', 'trip', 'off'];

function initialState(): TeleworkState {
  return {
    year: new Date().getFullYear(),
    weeklyHours: '40',
    workdays: [1, 2, 3, 4, 5],
    canton: 'TI',
    excludeHolidays: true,
    days: {},
    name: '',
    employer: '',
  };
}

@Component({
  selector: 'app-telework',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzFormModule,
    NzGridModule,
    NzInputModule,
    NzSelectModule,
    ExportButtonsComponent,
    KpiCardComponent,
    PageHeaderComponent,
    ToolDraftsPanelComponent,
    TranslatePipe,
  ],
  templateUrl: './telework.component.html',
  styleUrls: ['../tool-page.scss', './telework.component.scss'],
})
export class TeleworkComponent {
  private readonly api = inject(ToolCalculatorsApiService);
  private readonly i18n = inject(I18nService);

  protected readonly cantons = HOLIDAY_CANTONS;
  protected readonly kinds = KINDS;
  protected readonly brushes: readonly TeleworkBrush[] = [...KINDS, 'default'];
  protected readonly years = Array.from({ length: 8 }, (_, index) =>
    Math.max(FIRST_YEAR, new Date().getFullYear() - 3 + index),
  ).filter((year, index, all) => year <= LAST_YEAR && all.indexOf(year) === index);
  protected readonly exportFormats: readonly ExportFormat[] = ['pdf'];
  protected readonly tones = LEVEL_TONES;
  protected readonly state = signal<TeleworkState>(initialState());
  protected readonly brush = signal<TeleworkBrush>('home');
  protected readonly weekday = signal(5);
  protected readonly exporting = signal<ExportFormat | null>(null);
  protected readonly exportFailed = signal(false);

  private readonly weekly = computed(() => {
    const value = parseDecimal(this.state().weeklyHours, this.i18n.locale());
    const invalid =
      this.state().weeklyHours.trim() !== '' && (value === null || value <= 0 || value > 80);
    return { value: invalid ? null : value, invalid };
  });

  protected readonly weeklyInvalid = computed(() => this.weekly().invalid);

  private readonly request = computed<TeleworkInput | null>(() => {
    const state = this.state();
    const weekly = this.weekly();
    if (weekly.invalid || state.workdays.length === 0) {
      return null;
    }
    const prefix = `${state.year}-`;
    return {
      year: state.year,
      weekly_hours: weekly.value,
      workdays: state.workdays,
      canton: state.canton,
      exclude_holidays: state.excludeHolidays,
      days: Object.entries(state.days)
        .filter(([date]) => date.startsWith(prefix))
        .map(([date, kind]) => ({ date, kind })),
      name: state.name.trim(),
      employer: state.employer.trim(),
    };
  });

  protected readonly calculation = toolCalculation(this.request, (input) =>
    this.api.calculateTelework(input),
  );

  protected readonly weekdays = computed(() =>
    weekdayNames(this.i18n.locale()).map((name, index) => ({ day: index + 1, name })),
  );

  /** The calendar of the answer, with the entries typed since: a click shows before the API confirms it. */
  protected readonly months = computed(() => {
    const entries = this.state().days;
    const calendar = (this.calculation.result()?.calendar ?? []).map((day) => ({
      ...day,
      kind: entries[day.date] ?? day.default_kind,
    }));
    return calendarMonths(calendar, this.i18n.locale());
  });

  protected monthLabel(month: number | null): string {
    return this.months().find((candidate) => candidate.month === month)?.label ?? '';
  }

  protected patch(change: Partial<TeleworkState>): void {
    this.exportFailed.set(false);
    this.state.update((state) => ({ ...state, ...change }));
  }

  protected toggleWorkday(day: number, checked: boolean): void {
    const others = this.state().workdays.filter((other) => other !== day);
    this.patch({ workdays: checked ? [...others, day].sort((a, b) => a - b) : others });
  }

  protected paint(day: TeleworkCalendarDay): void {
    this.patch({ days: this.painted(this.state().days, day) });
  }

  /** Applies the brush to every working day of the year that falls on the chosen weekday. */
  protected paintWeekday(): void {
    let days = this.state().days;
    for (const day of this.calculation.result()?.calendar ?? []) {
      const date = fromIsoDate(day.date);
      if (date && day.default_kind !== 'none' && isoWeekday(date) === this.weekday()) {
        days = this.painted(days, day);
      }
    }
    this.patch({ days });
  }

  protected clearYear(): void {
    const prefix = `${this.state().year}-`;
    const entries = Object.entries(this.state().days).filter(([date]) => !date.startsWith(prefix));
    this.patch({ days: Object.fromEntries(entries) });
  }

  protected restore(payload: Record<string, unknown>): void {
    const state = restoreState(initialState(), payload);
    const days = Object.entries(state.days).filter(([, kind]) => KINDS.includes(kind));
    const workdays = state.workdays.filter((day) => Number.isInteger(day) && day >= 1 && day <= 7);
    this.patch({ ...state, workdays, days: Object.fromEntries(days) });
  }

  protected exportPdf(): void {
    const input = this.request();
    if (input === null) {
      return;
    }
    this.exporting.set('pdf');
    this.exportFailed.set(false);
    this.api
      .teleworkPdf(input)
      .pipe(finalize(() => this.exporting.set(null)))
      .subscribe({
        next: (blob) => downloadBlob(blob, `telework-${input.year}.pdf`),
        error: () => this.exportFailed.set(true),
      });
  }

  private painted(
    days: Record<string, TeleworkKind>,
    day: TeleworkCalendarDay,
  ): Record<string, TeleworkKind> {
    const brush = this.brush();
    const next = { ...days };
    if (brush === 'default' || brush === day.default_kind) {
      delete next[day.date];
    } else {
      next[day.date] = brush;
    }
    return next;
  }
}
