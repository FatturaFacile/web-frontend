import { DatePipe, JsonPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { VoiceAssistantApiService } from '../data-access/voice-assistant-api.service';
import { VOICE_PLATFORMS, VoiceExecutionLog, VoiceLogFilter, VoiceLogStatus, VoicePlatform } from '../models/voice-assistant.models';
import { allConfigurableIntents, apiErrorText, platformColor, platformIcon, statusColor } from '../voice-assistant.util';

export const VOICE_LOG_STATUSES: readonly VoiceLogStatus[] = ['success', 'blocked_pin_required', 'failed'];

/** The audit viewer of the voice commands: filterable table with the PIN badge and the status, and a drawer with the slots and the spoken answer. */
@Component({
  selector: 'app-voice-logs',
  imports: [
    DatePipe,
    JsonPipe,
    ReactiveFormsModule,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzInputModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
  ],
  template: `
    <app-page-header [title]="'VOICE.LOGS.TITLE' | translate" [subtitle]="'VOICE.LOGS.SUBTITLE' | translate" />
    <nz-card>
      <form class="filters" [formGroup]="filters" (ngSubmit)="apply()">
        <nz-select formControlName="platform" nzAllowClear [nzPlaceHolder]="'VOICE.LOGS.FILTER_PLATFORM' | translate" data-testid="filter-platform">
          @for (platform of platforms; track platform) {
            <nz-option [nzValue]="platform" [nzLabel]="('VOICE.PLATFORM.' + platform.toUpperCase()) | translate"></nz-option>
          }
        </nz-select>
        <nz-select formControlName="intent" nzAllowClear nzShowSearch [nzPlaceHolder]="'VOICE.LOGS.FILTER_INTENT' | translate" data-testid="filter-intent">
          @for (intent of intents; track intent) {
            <nz-option [nzValue]="intent" [nzLabel]="('VOICE.INTENT.' + intent.toUpperCase()) | translate"></nz-option>
          }
        </nz-select>
        <nz-select formControlName="status" nzAllowClear [nzPlaceHolder]="'VOICE.LOGS.FILTER_STATUS' | translate" data-testid="filter-status">
          @for (status of statuses; track status) {
            <nz-option [nzValue]="status" [nzLabel]="('VOICE.LOGS.STATUS_' + status.toUpperCase()) | translate"></nz-option>
          }
        </nz-select>
        <nz-range-picker formControlName="dates" data-testid="filter-dates"></nz-range-picker>
        <input nz-input formControlName="search" [placeholder]="'VOICE.LOGS.FILTER_SEARCH' | translate" data-testid="filter-search" />
        <button nz-button nzType="primary" type="submit" data-testid="filter-apply">{{ 'VOICE.LOGS.APPLY' | translate }}</button>
        <button nz-button type="button" (click)="clear()" data-testid="filter-clear">{{ 'VOICE.LOGS.CLEAR' | translate }}</button>
      </form>

      <nz-table
        #table
        [nzData]="rows()"
        [nzLoading]="loading()"
        [nzFrontPagination]="false"
        [nzTotal]="total()"
        [nzPageIndex]="page()"
        [nzPageSize]="pageSize"
        nzSize="small"
        [nzNoResult]="'VOICE.LOGS.EMPTY' | translate"
        (nzPageIndexChange)="goTo($event)"
      >
        <thead>
          <tr>
            <th>{{ 'VOICE.LOGS.TIME' | translate }}</th>
            <th>{{ 'VOICE.LOGS.USER' | translate }}</th>
            <th>{{ 'VOICE.LOGS.PLATFORM' | translate }}</th>
            <th>{{ 'VOICE.LOGS.UTTERANCE' | translate }}</th>
            <th>{{ 'VOICE.LOGS.INTENT' | translate }}</th>
            <th>{{ 'VOICE.LOGS.PIN' | translate }}</th>
            <th>{{ 'VOICE.LOGS.STATUS' | translate }}</th>
            <th>{{ 'VOICE.LOGS.DURATION' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (log of table.data; track log.id) {
            <tr data-testid="log-row">
              <td>{{ log.created_at | date: 'short' }}</td>
              <td>{{ log.user?.name ?? '-' }}</td>
              <td><nz-tag [nzColor]="colorOf(log.voice_platform)"><i [class]="iconOf(log.voice_platform)" aria-hidden="true"></i> {{ 'VOICE.PLATFORM.' + log.voice_platform.toUpperCase() | translate }}</nz-tag></td>
              <td>{{ log.transcribed_utterance ?? '-' }}</td>
              <td>{{ log.resolved_intent_name ? (intentLabelKey(log.resolved_intent_name) | translate) : '-' }}</td>
              <td>
                @if (!log.requires_pin_verification) {
                  <nz-tag data-testid="pin-badge">{{ 'VOICE.LOGS.PIN_NOT_REQUIRED' | translate }}</nz-tag>
                } @else if (log.pin_verified) {
                  <nz-tag nzColor="green" data-testid="pin-badge">{{ 'VOICE.LOGS.PIN_VERIFIED' | translate }}</nz-tag>
                } @else {
                  <nz-tag nzColor="orange" data-testid="pin-badge">{{ 'VOICE.LOGS.PIN_NOT_VERIFIED' | translate }}</nz-tag>
                }
              </td>
              <td><nz-tag [nzColor]="statusColorOf(log.status)" data-testid="status-badge">{{ 'VOICE.LOGS.STATUS_' + log.status.toUpperCase() | translate }}</nz-tag></td>
              <td>{{ 'VOICE.LOGS.DURATION_MS' | translate: { ms: log.execution_duration_ms } }}</td>
              <td><button nz-button nzSize="small" nzType="link" type="button" (click)="open(log)" data-testid="log-details">{{ 'VOICE.LOGS.DETAILS' | translate }}</button></td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>

    <nz-drawer [nzVisible]="selected() !== null" [nzTitle]="'VOICE.LOGS.DRAWER_TITLE' | translate" nzWidth="520" (nzOnClose)="selected.set(null)">
      <ng-container *nzDrawerContent>
        @if (selected(); as log) {
          <nz-descriptions nzBordered nzSize="small" [nzColumn]="1" data-testid="log-drawer">
            <nz-descriptions-item [nzTitle]="'VOICE.LOGS.TIME' | translate">{{ log.created_at | date: 'medium' }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'VOICE.LOGS.STATUS' | translate">{{ 'VOICE.LOGS.STATUS_' + log.status.toUpperCase() | translate }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'VOICE.LOGS.UTTERANCE' | translate">{{ log.transcribed_utterance ?? '-' }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'VOICE.LOGS.INTENT' | translate">{{ log.resolved_intent_name ?? '-' }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'VOICE.LOGS.COMMAND' | translate"><code>{{ log.executed_command_or_query ?? '-' }}</code></nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'VOICE.LOGS.ERROR_CODE' | translate">{{ log.error_code ?? '-' }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'VOICE.LOGS.SESSION' | translate"><code>{{ log.session_id ?? '-' }}</code></nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'VOICE.LOGS.CORRELATION' | translate"><code>{{ log.correlation_id ?? '-' }}</code></nz-descriptions-item>
          </nz-descriptions>
          <h4 class="section">{{ 'VOICE.LOGS.SLOTS' | translate }}</h4>
          <pre data-testid="log-slots">{{ log.slot_parameters_json | json }}</pre>
          <h4 class="section">{{ 'VOICE.LOGS.SPOKEN_RESPONSE' | translate }}</h4>
          <p data-testid="log-spoken">{{ log.spoken_response_text ?? '-' }}</p>
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 16px;
    }
    .filters nz-select {
      min-width: 190px;
    }
    .section {
      margin-top: 16px;
    }
    pre {
      background: rgba(0, 0, 0, 0.04);
      border-radius: 4px;
      padding: 8px;
      white-space: pre-wrap;
    }
  `,
})
export class VoiceLogsComponent implements OnInit {
  private readonly api = inject(VoiceAssistantApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly toast = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly platforms = VOICE_PLATFORMS;
  protected readonly statuses = VOICE_LOG_STATUSES;
  protected readonly intents = [...allConfigurableIntents(), 'verify_spoken_security_pin'];
  protected readonly pageSize = 25;
  protected readonly rows = signal<VoiceExecutionLog[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly loading = signal(false);
  protected readonly selected = signal<VoiceExecutionLog | null>(null);

  protected readonly filters = this.fb.group({
    platform: this.fb.control<VoicePlatform | null>(null),
    intent: this.fb.control<string | null>(null),
    status: this.fb.control<VoiceLogStatus | null>(null),
    dates: this.fb.control<Date[]>([]),
    search: this.fb.control(''),
  });

  ngOnInit(): void {
    this.load();
  }

  protected apply(): void {
    this.page.set(1);
    this.load();
  }

  protected clear(): void {
    this.filters.reset({ platform: null, intent: null, status: null, dates: [], search: '' });
    this.apply();
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  protected open(log: VoiceExecutionLog): void {
    this.selected.set(log);
  }

  protected iconOf(platform: VoicePlatform): string {
    return platformIcon(platform);
  }

  protected colorOf(platform: VoicePlatform): string {
    return platformColor(platform);
  }

  protected statusColorOf(status: VoiceLogStatus): string {
    return statusColor(status);
  }

  protected intentLabelKey(intent: string): string {
    return `VOICE.INTENT.${intent.toUpperCase()}`;
  }

  /** The filter as the API takes it: empty fields are left out and the date range becomes two ISO days. */
  protected buildFilter(): VoiceLogFilter {
    const value = this.filters.getRawValue();
    const [from, to] = value.dates;
    const filter: VoiceLogFilter = { per_page: this.pageSize, page: this.page() };

    if (value.platform) {
      filter.platform = value.platform;
    }
    if (value.intent) {
      filter.intent = value.intent;
    }
    if (value.status) {
      filter.status = value.status;
    }
    if (value.search.trim() !== '') {
      filter.search = value.search.trim();
    }
    if (from) {
      filter.date_from = isoDay(from);
    }
    if (to) {
      filter.date_to = isoDay(to);
    }
    return filter;
  }

  private load(): void {
    this.loading.set(true);
    this.api.getLogs(this.buildFilter()).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.total.set(response.meta.total);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.toast.error(apiErrorText(error, this.i18n.translate('VOICE.LOGS.LOAD_ERROR')));
      },
    });
  }
}

function isoDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
