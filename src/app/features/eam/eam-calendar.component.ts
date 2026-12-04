import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { firstValueFrom } from 'rxjs';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EamApiService } from './eam-api.service';
import { EamEventsService } from './eam-catalog.service';
import { EamTPipe, EamTranslationService } from './eam-translation.service';
import { EAM_CALENDAR_KINDS, EamCalendarItem, EamLookup } from './eam.models';
import { EamCalendarStore } from './eam.stores';
import { buildCalendarRows, calendarKindColor, isoDate, parseDay, rangeDays } from './eam.util';

/** Maintenance vs production timeline: one row per work centre, one column per day, bars coloured by kind (production, preventive, breakdown, safety inspection, capacity block). */
@Component({
  selector: 'app-eam-calendar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    EamTPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzSelectModule,
    NzSpinModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [EamCalendarStore],
  styleUrl: './eam.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EAM_CALENDAR' | translate"
      [subtitle]="'EAM.UI.calendar_hint' | eamT"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('EAM.UI.load_error' | eamT)"
      ></nz-alert>
    }

    <div class="toolbar">
      <button nz-button type="button" data-test="cal-prev" (click)="store.shift(-step())">
        ‹ {{ 'EAM.UI.previous' | eamT }}
      </button>
      <button nz-button type="button" data-test="cal-today" (click)="store.goToday()">
        {{ 'EAM.UI.today' | eamT }}
      </button>
      <button nz-button type="button" data-test="cal-next" (click)="store.shift(step())">
        {{ 'EAM.UI.next' | eamT }} ›
      </button>
      <strong data-test="cal-range"
        >{{ store.from() | date: 'mediumDate' }} – {{ store.to() | date: 'mediumDate' }}</strong
      >
      <label class="field">
        <span>{{ 'EAM.UI.calendar_span' | eamT }}</span>
        <nz-select
          data-test="cal-span"
          [ngModel]="store.dayCount()"
          (ngModelChange)="store.setDayCount($event)"
        >
          <nz-option [nzValue]="7" [nzLabel]="'EAM.UI.span_week' | eamT"></nz-option>
          <nz-option [nzValue]="14" [nzLabel]="'EAM.UI.span_two_weeks' | eamT"></nz-option>
          <nz-option [nzValue]="28" [nzLabel]="'EAM.UI.span_four_weeks' | eamT"></nz-option>
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'EAM.UI.work_center' | eamT }}</span>
        <nz-select
          nzAllowClear
          data-test="cal-work-center"
          [nzPlaceHolder]="'EAM.UI.all_work_centers' | eamT"
          [ngModel]="store.workCenterId()"
          (ngModelChange)="store.setWorkCenter($event ?? null)"
        >
          @for (center of workCenters(); track center.id) {
            <nz-option [nzValue]="center.id" [nzLabel]="center.label"></nz-option>
          }
        </nz-select>
      </label>
    </div>

    <div class="cal-legend" data-test="cal-legend">
      @for (kind of kinds; track kind) {
        <span>
          <span class="swatch" [style.background]="color(kind)"></span
          >{{ 'EAM.UI.cal_kind_' + kind | eamT }}
        </span>
      }
      <span data-test="cal-legend-conflict">
        <span class="swatch conflict"></span>{{ 'EAM.UI.cal_conflict' | eamT }}
      </span>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <div class="cal-scroll">
        <div class="cal-grid" data-test="cal-grid" [style.--cal-days]="store.dayCount()">
          <div class="cal-head">{{ 'EAM.UI.work_center' | eamT }}</div>
          @for (day of days(); track day) {
            <div
              class="cal-head"
              [class.weekend]="isWeekend(day)"
              [class.today]="day === today"
              [attr.data-test]="'cal-day-' + day"
            >
              {{ dayDate(day) | date: 'EEE d' }}
            </div>
          }
          @for (row of rows(); track row.workCenterId ?? 'none') {
            <div class="cal-resource" [attr.data-test]="'cal-row-' + (row.workCenterId ?? 'none')">
              {{ resourceName(row.workCenterId) }}
            </div>
            <div class="cal-lane" [style.grid-template-rows]="'repeat(' + row.lanes + ', 26px)'">
              @for (bar of row.bars; track bar.item.id) {
                @if (bar.item.work_order_id) {
                  <a
                    class="cal-bar"
                    [style.grid-column]="bar.column + ' / span ' + bar.span"
                    [style.grid-row]="bar.lane + 1"
                    [style.background-color]="color(bar.item.kind)"
                    [class.conflict]="bar.item.conflict"
                    [attr.title]="title(bar.item)"
                    [attr.data-test]="'cal-bar-' + bar.item.id"
                    [routerLink]="['/eam/work-orders']"
                    [queryParams]="{ open: bar.item.work_order_id }"
                    >{{ bar.item.title }}</a
                  >
                } @else {
                  <div
                    class="cal-bar"
                    [style.grid-column]="bar.column + ' / span ' + bar.span"
                    [style.grid-row]="bar.lane + 1"
                    [style.background-color]="color(bar.item.kind)"
                    [class.conflict]="bar.item.conflict"
                    [attr.title]="title(bar.item)"
                    [attr.data-test]="'cal-bar-' + bar.item.id"
                  >
                    {{ bar.item.title }}
                  </div>
                }
              }
            </div>
          }
        </div>
      </div>
      @if (!store.loading() && store.items().length === 0) {
        <p class="hint" data-test="cal-empty">{{ 'EAM.UI.empty' | eamT }}</p>
      }
    </nz-spin>
  `,
})
export class EamCalendarComponent implements OnInit {
  protected readonly store = inject(EamCalendarStore);
  private readonly api = inject(EamApiService);
  private readonly events = inject(EamEventsService);
  private readonly texts = inject(EamTranslationService);

  protected readonly kinds = EAM_CALENDAR_KINDS;
  protected readonly workCenters = signal<EamLookup[]>([]);
  protected readonly today = isoDate(new Date());

  protected readonly days = computed(() => rangeDays(this.store.from(), this.store.dayCount()));
  protected readonly step = computed(() =>
    this.store.dayCount() >= 14 ? 7 : this.store.dayCount(),
  );
  protected readonly rows = computed(() => {
    const selected = this.store.workCenterId();
    const ids = selected !== null ? [selected] : this.workCenters().map((center) => center.id);
    return buildCalendarRows(this.store.items(), ids, this.store.from(), this.store.dayCount());
  });

  constructor() {
    effect(() => {
      this.events.changes();
      untracked(() => void this.store.load());
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      const list = (await firstValueFrom(this.api.lookupWorkCenters())).data;
      this.workCenters.set(Array.isArray(list) ? list : []);
    } catch {
      this.workCenters.set([]);
    }
  }

  protected color = calendarKindColor;

  protected dayDate(day: string): Date {
    return parseDay(day);
  }

  protected isWeekend(day: string): boolean {
    const weekday = parseDay(day).getDay();
    return weekday === 0 || weekday === 6;
  }

  protected resourceName(workCenterId: string | null): string {
    if (workCenterId === null) {
      return this.texts.t('EAM.UI.no_work_center');
    }
    return this.workCenters().find((center) => center.id === workCenterId)?.label ?? workCenterId;
  }

  protected title(item: EamCalendarItem): string {
    const end = item.ends_at ?? '…';
    const range = `${item.starts_at.slice(0, 16).replace('T', ' ')} → ${end.slice(0, 16).replace('T', ' ')}`;
    return item.conflict
      ? `${item.title} (${range}) — ${this.texts.t('EAM.UI.cal_conflict')}`
      : `${item.title} (${range})`;
  }
}
