import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { SS_RETENTION_MODES, SsRetentionMode } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SkiDashboardStore, SkiLookupStore } from './ski-school.stores';
import { feedbackOf, SsFeedback } from './ski-school.util';

/**
 * Control tower of the school: lessons of the day and of the week, lessons still without an instructor, courses running, students enrolled,
 * what is left to invoice, licences about to expire, and the settings (jurisdiction, default secretariat retention, public booking portal).
 */
@Component({
  selector: 'app-ski-school-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzSwitchModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [SkiDashboardStore],
  styleUrl: './ski-school.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.SKI_SCHOOL_DASHBOARD' | translate"
      [subtitle]="'skiSchool.section.dashboardSubtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <div class="toolbar">
      <span class="spacer"></span>
      <a nz-button routerLink="../planning">{{ 'NAV.SKI_SCHOOL_PLANNING' | translate }}</a>
      <a nz-button routerLink="../courses">{{ 'NAV.SKI_SCHOOL_COURSES' | translate }}</a>
      <a nz-button routerLink="../payouts">{{ 'NAV.SKI_SCHOOL_PAYOUTS' | translate }}</a>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.stats(); as stats) {
        @if (stats.unassigned_lessons > 0) {
          <nz-alert
            class="feedback"
            data-test="unassigned-banner"
            nzType="warning"
            nzShowIcon
            [nzMessage]="
              'skiSchool.alert.unassigned' | translate: { count: stats.unassigned_lessons }
            "
          ></nz-alert>
        }
        @if (stats.expiring_licenses > 0) {
          <nz-alert
            class="feedback"
            data-test="license-banner"
            nzType="warning"
            nzShowIcon
            [nzMessage]="'skiSchool.alert.licenses' | translate: { count: stats.expiring_licenses }"
          ></nz-alert>
        }

        <div class="kpi-grid">
          <nz-card data-test="kpi-today">
            <nz-statistic
              [nzTitle]="'skiSchool.kpi.lessonsToday' | translate"
              [nzValue]="stats.lessons_today"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-week">
            <nz-statistic
              [nzTitle]="'skiSchool.kpi.lessonsWeek' | translate"
              [nzValue]="stats.lessons_week"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-unassigned">
            <nz-statistic
              [nzTitle]="'skiSchool.kpi.unassigned' | translate"
              [nzValue]="stats.unassigned_lessons"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-instructors">
            <nz-statistic
              [nzTitle]="'skiSchool.kpi.instructors' | translate"
              [nzValue]="stats.active_instructors"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-courses">
            <nz-statistic
              [nzTitle]="'skiSchool.kpi.courses' | translate"
              [nzValue]="stats.running_courses"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-students">
            <nz-statistic
              [nzTitle]="'skiSchool.kpi.students' | translate"
              [nzValue]="stats.enrolled_students"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-to-invoice">
            <nz-statistic
              [nzTitle]="'skiSchool.kpi.toInvoice' | translate"
              [nzValue]="stats.lessons_to_invoice + stats.enrollments_to_invoice"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-payable">
            <nz-statistic
              [nzTitle]="'skiSchool.kpi.monthPayable' | translate: { month: stats.month }"
              [nzValue]="(stats.month_net_payable | number: '1.2-2')!"
            ></nz-statistic>
          </nz-card>
        </div>
      }
    </nz-spin>

    <h3 class="section-title">{{ 'skiSchool.section.settings' | translate }}</h3>
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.key | translate: f.params"
      ></nz-alert>
    }
    <nz-card>
      <div class="form-grid">
        <label class="field" for="ss-jurisdiction">
          <span>{{ 'skiSchool.field.jurisdiction' | translate }}</span>
          <nz-select nzId="ss-jurisdiction" [(ngModel)]="jurisdiction">
            <nz-option nzValue="IT" nzLabel="IT"></nz-option>
            <nz-option nzValue="CH" nzLabel="CH"></nz-option>
          </nz-select>
        </label>
        <label class="field" for="ss-retention-mode">
          <span>{{ 'skiSchool.field.defaultRetentionMode' | translate }}</span>
          <nz-select nzId="ss-retention-mode" [(ngModel)]="retentionMode">
            @for (mode of retentionModes; track mode) {
              <nz-option
                [nzValue]="mode"
                [nzLabel]="'skiSchool.retentionMode.' + mode | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="ss-retention-value">
          <span>{{ 'skiSchool.field.defaultRetentionValue' | translate }}</span>
          <nz-input-number
            nzId="ss-retention-value"
            [nzMin]="0"
            [(ngModel)]="retentionValue"
          ></nz-input-number>
        </label>
        <label class="field" for="ss-meeting-point">
          <span>{{ 'skiSchool.field.meetingPoint' | translate }}</span>
          <input nz-input id="ss-meeting-point" [(ngModel)]="meetingPoint" />
        </label>
        <label class="field" for="ss-slug">
          <span>{{ 'skiSchool.field.publicSlug' | translate }}</span>
          <input nz-input id="ss-slug" [(ngModel)]="slug" />
        </label>
        <label class="field" for="ss-booking">
          <span>{{ 'skiSchool.field.bookingEnabled' | translate }}</span>
          <nz-switch nzId="ss-booking" [(ngModel)]="bookingEnabled"></nz-switch>
        </label>
      </div>
      @if (publicPath(); as path) {
        <p class="hint" data-test="public-link">
          {{ 'skiSchool.label.publicLink' | translate }}: <a [routerLink]="path">{{ path }}</a>
        </p>
      }
      <button nz-button nzType="primary" data-test="save-settings" (click)="saveSettings()">
        {{ 'skiSchool.action.save' | translate }}
      </button>
    </nz-card>
  `,
})
export class SkiSchoolDashboardComponent implements OnInit {
  protected readonly store = inject(SkiDashboardStore);
  private readonly lookup = inject(SkiLookupStore);

  protected readonly retentionModes = SS_RETENTION_MODES;
  protected readonly feedback = signal<SsFeedback | null>(null);
  protected jurisdiction: 'IT' | 'CH' = 'IT';
  protected retentionMode: SsRetentionMode = 'PERCENT';
  protected retentionValue = 0;
  protected meetingPoint: string | null = null;
  protected slug = '';
  protected bookingEnabled = false;

  protected readonly publicPath = computed(() => {
    const settings = this.lookup.reference()?.settings;
    return settings?.booking_enabled ? `/ski-school/book/${settings.public_slug}` : null;
  });

  async ngOnInit(): Promise<void> {
    await Promise.all([this.store.load(), this.lookup.load(true)]);
    const settings = this.lookup.reference()?.settings;
    if (settings) {
      this.jurisdiction = settings.jurisdiction;
      this.retentionMode = settings.default_retention_mode;
      this.retentionValue = Number(settings.default_retention_value);
      this.meetingPoint = settings.meeting_point;
      this.slug = settings.public_slug;
      this.bookingEnabled = settings.booking_enabled;
    }
  }

  protected async saveSettings(): Promise<void> {
    const outcome = await this.lookup.saveSettings({
      jurisdiction: this.jurisdiction,
      default_retention_mode: this.retentionMode,
      default_retention_value: this.retentionValue,
      meeting_point: this.meetingPoint,
      ...(this.slug === '' ? {} : { public_slug: this.slug }),
      booking_enabled: this.bookingEnabled,
    });
    this.feedback.set(feedbackOf(outcome, 'skiSchool.message.settingsSaved'));
  }
}
