import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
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
  WorkingHoursEntry,
  WorkingHoursInput,
  WorkingHoursPeriod,
} from '@core/models/tool-calculators.model';
import {
  AppMoneyPipe,
  downloadBlob,
  ExportButtonsComponent,
  ExportFormat,
  KpiCardComponent,
  PageHeaderComponent,
  parseDecimal,
  TranslatePipe,
} from '@shared';
import { toIsoDate } from '../../../shared/utils/iso-date';
import { restoreState } from '../drafts/restore-state';
import { ToolDraftsPanelComponent } from '../drafts/tool-drafts-panel.component';
import { toolCalculation } from '../tool-calculation';
import {
  formatDuration,
  fromIsoDate,
  parsePause,
  periodRange,
  shiftPeriod,
} from './working-hours-period';

/** What was typed for a day. */
export interface HoursEntry {
  start: string;
  end: string;
  pause: string;
}

export interface WorkingHoursState {
  period: WorkingHoursPeriod;
  anchor: string;
  canton: string;
  excludeHolidays: boolean;
  /** By `yyyy-mm-dd`. */
  days: Record<string, HoursEntry>;
  contractHours: string;
  rate: string;
  vacationWeeks: number;
  holidayPercent: string;
  thirteenth: boolean;
  name: string;
  employer: string;
}

const EMPTY_ENTRY: HoursEntry = { start: '', end: '', pause: '' };

function initialState(): WorkingHoursState {
  return {
    period: 'week',
    anchor: toIsoDate(new Date()),
    canton: 'TI',
    excludeHolidays: true,
    days: {},
    contractHours: '',
    rate: '',
    vacationWeeks: 4,
    holidayPercent: '',
    thirteenth: false,
    name: '',
    employer: '',
  };
}

@Component({
  selector: 'app-working-hours',
  imports: [
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzFormModule,
    NzGridModule,
    NzInputModule,
    NzSelectModule,
    AppMoneyPipe,
    ExportButtonsComponent,
    KpiCardComponent,
    PageHeaderComponent,
    ToolDraftsPanelComponent,
    TranslatePipe,
  ],
  templateUrl: './working-hours.component.html',
  styleUrl: '../tool-page.scss',
})
export class WorkingHoursComponent {
  private readonly api = inject(ToolCalculatorsApiService);
  private readonly i18n = inject(I18nService);

  protected readonly cantons = HOLIDAY_CANTONS;
  protected readonly periods: readonly WorkingHoursPeriod[] = ['week', 'two_weeks', 'month'];
  protected readonly exportFormats: readonly ExportFormat[] = ['pdf'];
  protected readonly duration = formatDuration;
  protected readonly state = signal<WorkingHoursState>(initialState());
  protected readonly exporting = signal<ExportFormat | null>(null);
  protected readonly exportFailed = signal(false);

  private readonly range = computed(() => {
    const anchor = fromIsoDate(this.state().anchor);
    return anchor === null ? null : periodRange(this.state().period, anchor);
  });

  private readonly numbers = computed(() => {
    const locale = this.i18n.locale();
    const { contractHours, rate, holidayPercent } = this.state();
    const read = (text: string, maximum: number) => {
      const value = parseDecimal(text, locale);
      const invalid = text.trim() !== '' && (value === null || value < 0 || value > maximum);
      return { value: invalid ? null : value, invalid };
    };
    return {
      contract: read(contractHours, 168),
      rate: read(rate, 100_000),
      holiday: read(holidayPercent, 50),
    };
  });

  protected readonly invalid = computed(() => ({
    contract: this.numbers().contract.invalid,
    rate: this.numbers().rate.invalid,
    holiday: this.numbers().holiday.invalid,
  }));

  private readonly request = computed<WorkingHoursInput | null>(() => {
    const range = this.range();
    if (range === null) {
      return null;
    }
    const state = this.state();
    const numbers = this.numbers();
    const days: WorkingHoursEntry[] = Object.entries(state.days).flatMap(([date, entry]) => {
      const pause = parsePause(entry.pause);
      return date < range.from || date > range.to || pause === null
        ? []
        : [{ date, start: entry.start || null, end: entry.end || null, pause_minutes: pause }];
    });
    return {
      period: state.period,
      anchor: state.anchor,
      canton: state.canton,
      exclude_holidays: state.excludeHolidays,
      days,
      contract_weekly_hours: numbers.contract.value,
      hourly_rate: numbers.rate.value,
      vacation_weeks: state.vacationWeeks,
      holiday_percent: numbers.holiday.value,
      thirteenth: state.thirteenth,
      name: state.name.trim(),
      employer: state.employer.trim(),
    };
  });

  protected readonly calculation = toolCalculation(this.request, (input) =>
    this.api.calculateWorkingHours(input),
  );

  /** The days of the period with what was typed for them. */
  protected readonly days = computed(() => {
    const entries = this.state().days;
    const locale = this.i18n.locale();
    const format = new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
    });
    return (this.calculation.result()?.days ?? []).map((day) => {
      const entry = entries[day.date] ?? EMPTY_ENTRY;
      const date = fromIsoDate(day.date);
      return {
        ...day,
        label: date === null ? day.date : format.format(date),
        entry,
        invalidPause: parsePause(entry.pause) === null,
      };
    });
  });

  protected patch(change: Partial<WorkingHoursState>): void {
    this.exportFailed.set(false);
    this.state.update((state) => ({ ...state, ...change }));
  }

  protected patchDay(date: string, change: Partial<HoursEntry>): void {
    const days = this.state().days;
    this.patch({ days: { ...days, [date]: { ...(days[date] ?? EMPTY_ENTRY), ...change } } });
  }

  protected move(step: 1 | -1): void {
    const anchor = fromIsoDate(this.state().anchor) ?? new Date();
    this.patch({ anchor: toIsoDate(shiftPeriod(this.state().period, anchor, step)) });
  }

  /** Copies the first filled day of the period to the empty working days. */
  protected fillWeekdays(): void {
    const days = this.days();
    const source = days.find((day) => day.entry.start && day.entry.end)?.entry;
    if (!source) {
      return;
    }
    const filled = { ...this.state().days };
    for (const day of days) {
      if (!day.weekend && !day.holiday && !day.entry.start && !day.entry.end) {
        filled[day.date] = { ...source };
      }
    }
    this.patch({ days: filled });
  }

  protected clearPeriod(): void {
    const dates = new Set(this.days().map((day) => day.date));
    const entries = Object.entries(this.state().days).filter(([date]) => !dates.has(date));
    this.patch({ days: Object.fromEntries(entries) });
  }

  protected restore(payload: Record<string, unknown>): void {
    const state = restoreState(initialState(), payload);
    const days = Object.entries(state.days).map(([date, entry]) => [
      date,
      restoreState(EMPTY_ENTRY, { ...entry }),
    ]);
    this.patch({ ...state, days: Object.fromEntries(days) });
  }

  protected exportPdf(): void {
    const input = this.request();
    if (input === null) {
      return;
    }
    this.exporting.set('pdf');
    this.exportFailed.set(false);
    this.api
      .workingHoursPdf(input)
      .pipe(finalize(() => this.exporting.set(null)))
      .subscribe({
        next: (blob) => downloadBlob(blob, `working-hours-${input.anchor}.pdf`),
        error: () => this.exportFailed.set(true),
      });
  }
}
