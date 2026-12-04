import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  WTS_CAMPAIGN_CHANNELS,
  WTS_DISPATCH_STATUSES,
  WtsCampaignChannel,
  WtsCampaignSettings,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WtsCampaignStore } from './workshop-tire-shop.stores';
import {
  blankToNull,
  feedbackOf,
  isMonthDay,
  parseWindows,
  T,
  WtsFeedback,
} from './workshop-tire-shop.util';
import { WtsFeedbackComponent } from './wts-feedback.component';

interface SettingsForm {
  enabled: boolean;
  inspectionWindows: string[];
  seasonWindows: string[];
  summerFrom: string;
  winterFrom: string;
  channels: WtsCampaignChannel[];
  templateInspection: string;
  templateSeason: string;
  baseUrl: string;
}

function formOf(settings: WtsCampaignSettings): SettingsForm {
  return {
    enabled: settings.enabled,
    inspectionWindows: settings.inspection_windows.map(String),
    seasonWindows: settings.season_windows.map(String),
    summerFrom: settings.season_switch.summer_from,
    winterFrom: settings.season_switch.winter_from,
    channels: [...settings.channels],
    templateInspection: settings.template_codes.inspection ?? '',
    templateSeason: settings.template_codes.season ?? '',
    baseUrl: settings.booking_base_url ?? '',
  };
}

/**
 * Seasonal and inspection campaigns: the reminder windows, the start of the seasons, the channels and templates, the manual run (with a dry run
 * that only lists the customers who would be reminded), and the history of the runs with the reminders of every run.
 */
@Component({
  selector: 'app-wts-campaigns',
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    WtsFeedbackComponent,
  ],
  providers: [WtsCampaignStore],
  styleUrl: './workshop-tire-shop.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.WTS_CAMPAIGNS' | translate"></app-page-header>
    <app-wts-feedback [feedback]="feedback()"></app-wts-feedback>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-tabs>
        <nz-tab [nzTitle]="T + '.campaign.settings' | translate">
          @if (form(); as f) {
            <div class="form-grid" data-test="settings">
              <label class="field">
                <span>{{ T + '.campaign.enabled' | translate }}</span>
                <nz-switch
                  [ngModel]="f.enabled"
                  (ngModelChange)="patch({ enabled: $event })"
                  data-test="c-enabled"
                ></nz-switch>
              </label>
              <label class="field">
                <span>{{ T + '.campaign.inspectionWindows' | translate }}</span>
                <nz-select
                  nzMode="tags"
                  [ngModel]="f.inspectionWindows"
                  (ngModelChange)="patch({ inspectionWindows: $event })"
                  data-test="c-inspection-windows"
                ></nz-select>
              </label>
              <label class="field">
                <span>{{ T + '.campaign.seasonWindows' | translate }}</span>
                <nz-select
                  nzMode="tags"
                  [ngModel]="f.seasonWindows"
                  (ngModelChange)="patch({ seasonWindows: $event })"
                  data-test="c-season-windows"
                ></nz-select>
              </label>
              <label class="field">
                <span>{{ T + '.campaign.summerFrom' | translate }}</span>
                <input
                  nz-input
                  maxlength="5"
                  data-test="c-summer"
                  [ngModel]="f.summerFrom"
                  (ngModelChange)="patch({ summerFrom: $event })"
                />
              </label>
              <label class="field">
                <span>{{ T + '.campaign.winterFrom' | translate }}</span>
                <input
                  nz-input
                  maxlength="5"
                  data-test="c-winter"
                  [ngModel]="f.winterFrom"
                  (ngModelChange)="patch({ winterFrom: $event })"
                />
              </label>
              <label class="field">
                <span>{{ T + '.campaign.channels' | translate }}</span>
                <nz-select
                  nzMode="multiple"
                  [ngModel]="f.channels"
                  (ngModelChange)="patch({ channels: $event })"
                  data-test="c-channels"
                >
                  @for (channel of channels; track channel) {
                    <nz-option
                      [nzValue]="channel"
                      [nzLabel]="T + '.enum.CAMPAIGN_CHANNEL.' + channel | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field">
                <span>{{ T + '.campaign.templateInspection' | translate }}</span>
                <input
                  nz-input
                  data-test="c-template-inspection"
                  [ngModel]="f.templateInspection"
                  (ngModelChange)="patch({ templateInspection: $event })"
                />
              </label>
              <label class="field">
                <span>{{ T + '.campaign.templateSeason' | translate }}</span>
                <input
                  nz-input
                  data-test="c-template-season"
                  [ngModel]="f.templateSeason"
                  (ngModelChange)="patch({ templateSeason: $event })"
                />
              </label>
              <label class="field wide">
                <span>{{ T + '.campaign.baseUrl' | translate }}</span>
                <input
                  nz-input
                  type="url"
                  data-test="c-base-url"
                  [ngModel]="f.baseUrl"
                  (ngModelChange)="patch({ baseUrl: $event })"
                />
              </label>
            </div>
            <div class="actions gap">
              <button
                nz-button
                nzType="primary"
                type="button"
                data-test="settings-save"
                [nzLoading]="store.saving()"
                [disabled]="!valid()"
                (click)="save()"
              >
                {{ T + '.btn.save' | translate }}
              </button>
            </div>
          }

          <nz-card class="section" [nzTitle]="T + '.campaign.runNow' | translate">
            <div class="toolbar">
              <label class="field">
                <span>{{ T + '.campaign.dryRun' | translate }}</span>
                <nz-switch
                  [ngModel]="dryRun()"
                  (ngModelChange)="dryRun.set($event)"
                  data-test="dry-run"
                ></nz-switch>
              </label>
              <button
                nz-button
                nzType="primary"
                type="button"
                data-test="run"
                [nzLoading]="store.saving()"
                (click)="run()"
              >
                {{ (dryRun() ? T + '.btn.dryRun' : T + '.btn.run') | translate }}
              </button>
            </div>
            @if (store.lastResult(); as result) {
              <p data-test="run-summary">
                {{
                  T + '.campaign.summary'
                    | translate
                      : {
                          dispatched: result.counts.dispatched,
                          candidates: result.counts.candidates,
                        }
                }}
                <nz-tag
                  >{{ T + '.campaign.skipped' | translate }}: {{ result.counts.skipped }}</nz-tag
                >
                <nz-tag nzColor="red"
                  >{{ T + '.campaign.failed' | translate }}: {{ result.counts.failed }}</nz-tag
                >
              </p>
              <nz-table
                nzSize="small"
                data-test="candidates"
                [nzData]="result.candidates"
                [nzShowPagination]="false"
              >
                <thead>
                  <tr>
                    <th>{{ T + '.vehicle.plate' | translate }}</th>
                    <th>{{ T + '.campaign.kind' | translate }}</th>
                    <th>{{ T + '.campaign.window' | translate }}</th>
                    <th>{{ T + '.campaign.period' | translate }}</th>
                    <th>{{ T + '.general.status' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (candidate of result.candidates; track $index) {
                    <tr>
                      <td>{{ candidate.license_plate }}</td>
                      <td>{{ T + '.enum.CAMPAIGN_KIND.' + candidate.kind | translate }}</td>
                      <td>{{ candidate.window_days }}</td>
                      <td>{{ candidate.period }}</td>
                      <td>{{ statusText(candidate.status) | translate }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
          </nz-card>
        </nz-tab>

        <nz-tab [nzTitle]="T + '.campaign.runs' | translate">
          <nz-table
            nzSize="small"
            data-test="runs"
            [nzData]="store.runs()"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th>{{ T + '.general.date' | translate }}</th>
                <th>{{ T + '.campaign.candidates' | translate }}</th>
                <th>{{ T + '.campaign.dispatched' | translate }}</th>
                <th>{{ T + '.campaign.skipped' | translate }}</th>
                <th>{{ T + '.campaign.failed' | translate }}</th>
                <th>{{ T + '.general.actions' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (run of store.runs(); track run.id) {
                <tr [attr.data-test]="'run-' + run.id">
                  <td>{{ run.started_at | date: 'short' }}</td>
                  <td>{{ run.candidates_count }}</td>
                  <td>{{ run.dispatched_count }}</td>
                  <td>{{ run.skipped_count }}</td>
                  <td>{{ run.failed_count }}</td>
                  <td>
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      [attr.data-test]="'dispatches-' + run.id"
                      (click)="store.openDispatches(run.id)"
                    >
                      {{ T + '.campaign.dispatches' | translate }}
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6">{{ T + '.general.empty' | translate }}</td>
                </tr>
              }
            </tbody>
          </nz-table>

          @if (store.openRun()) {
            <h4 class="section-title">{{ T + '.campaign.dispatches' | translate }}</h4>
            <nz-table
              nzSize="small"
              data-test="dispatches"
              [nzData]="store.dispatches()"
              [nzShowPagination]="false"
            >
              <thead>
                <tr>
                  <th>{{ T + '.campaign.kind' | translate }}</th>
                  <th>{{ T + '.campaign.window' | translate }}</th>
                  <th>{{ T + '.campaign.channel' | translate }}</th>
                  <th>{{ T + '.general.status' | translate }}</th>
                  <th>{{ T + '.campaign.sentAt' | translate }}</th>
                  <th>{{ T + '.campaign.link' | translate }}</th>
                  <th>{{ T + '.campaign.error' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (dispatch of store.dispatches(); track dispatch.id) {
                  <tr>
                    <td>{{ T + '.enum.CAMPAIGN_KIND.' + dispatch.kind | translate }}</td>
                    <td>{{ dispatch.window_days }}</td>
                    <td>
                      @if (dispatch.channel) {
                        {{ T + '.enum.CAMPAIGN_CHANNEL.' + dispatch.channel | translate }}
                      }
                    </td>
                    <td>
                      <nz-tag>{{
                        T + '.enum.DISPATCH_STATUS.' + dispatch.status | translate
                      }}</nz-tag>
                    </td>
                    <td>{{ dispatch.sent_at | date: 'short' }}</td>
                    <td>
                      @if (dispatch.booking_link) {
                        <a
                          [href]="dispatch.booking_link"
                          target="_blank"
                          rel="noopener noreferrer"
                          >{{ T + '.campaign.link' | translate }}</a
                        >
                      }
                    </td>
                    <td>{{ dispatch.error }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
        </nz-tab>
      </nz-tabs>
    </nz-spin>
  `,
})
export class WtsCampaignsComponent implements OnInit {
  protected readonly store = inject(WtsCampaignStore);

  protected readonly T = T;
  protected readonly channels = WTS_CAMPAIGN_CHANNELS;
  protected readonly feedback = signal<WtsFeedback | null>(null);
  protected readonly form = signal<SettingsForm | null>(null);
  protected readonly dryRun = signal(true);

  protected readonly valid = computed(() => {
    const f = this.form();
    return (
      f !== null &&
      isMonthDay(f.summerFrom) &&
      isMonthDay(f.winterFrom) &&
      parseWindows(f.inspectionWindows).length > 0 &&
      parseWindows(f.seasonWindows).length > 0 &&
      f.channels.length > 0
    );
  });

  async ngOnInit(): Promise<void> {
    await this.store.load();
    const settings = this.store.settings();
    if (settings) {
      this.form.set(formOf(settings));
    }
  }

  protected patch(change: Partial<SettingsForm>): void {
    this.form.update((form) => (form ? { ...form, ...change } : form));
  }

  /** The status of a candidate: a dispatch status has its text, `would_send` of a dry run is the code of the preview. */
  protected statusText(status: string): string {
    return (WTS_DISPATCH_STATUSES as readonly string[]).includes(status)
      ? `${T}.enum.DISPATCH_STATUS.${status}`
      : `${T}.campaign.candidates`;
  }

  protected async save(): Promise<void> {
    const f = this.form();
    if (!f || !this.valid()) {
      return;
    }
    const outcome = await this.store.saveSettings({
      enabled: f.enabled,
      inspection_windows: parseWindows(f.inspectionWindows),
      season_windows: parseWindows(f.seasonWindows),
      season_switch: { summer_from: f.summerFrom, winter_from: f.winterFrom },
      channels: f.channels,
      template_codes: {
        inspection: blankToNull(f.templateInspection),
        season: blankToNull(f.templateSeason),
      },
      booking_base_url: blankToNull(f.baseUrl),
    });
    this.feedback.set(feedbackOf(outcome, `${T}.message.settings_saved`));
    const settings = this.store.settings();
    if (outcome.ok && settings) {
      this.form.set(formOf(settings));
    }
  }

  protected async run(): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.run(this.dryRun()), `${T}.message.campaign_run`));
  }
}
