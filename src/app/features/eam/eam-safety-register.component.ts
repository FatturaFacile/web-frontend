import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSegmentedModule } from 'ng-zorro-antd/segmented';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EamCatalogService, EamEnumPipe, EamEventsService } from './eam-catalog.service';
import { EamInspectionFormComponent, EamScheduleFormComponent } from './eam-safety-forms.component';
import { EamTPipe, EamTranslationService } from './eam-translation.service';
import { EAM_JURISDICTIONS, EamInspectionSchedule, EamJurisdiction } from './eam.models';
import { EamSafetyStore } from './eam.stores';
import { downloadBlob, outcomeColor, scheduleStatusColor, shortHash } from './eam.util';

interface Feedback {
  type: 'success' | 'error';
  text: string;
}

/** Regulatory safety register: CH (SUVA / CFSL / OMacch) and IT (D.Lgs. 81/08 Art. 71 / INAIL / Transizione 5.0) with the upcoming inspections, the signed entries and the PDF export. */
@Component({
  selector: 'app-eam-safety-register',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    EamEnumPipe,
    EamInspectionFormComponent,
    EamScheduleFormComponent,
    EamTPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzPopconfirmModule,
    NzSegmentedModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [EamSafetyStore],
  styleUrl: './eam.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EAM_SAFETY_REGISTER' | translate"
      [subtitle]="'EAM.UI.safety_hint' | eamT"
    >
      <button
        nz-button
        type="button"
        header-actions
        data-test="export-pdf"
        [nzLoading]="exporting()"
        (click)="exportPdf()"
      >
        {{ 'EAM.UI.export_pdf' | eamT }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="record-inspection"
        (click)="inspectionVisible.set(true)"
      >
        {{ 'EAM.UI.record_inspection_title' | eamT }}
      </button>
    </app-page-header>

    @if (feedback(); as message) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="message.type"
        [nzMessage]="message.text"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('EAM.UI.load_error' | eamT)"
      ></nz-alert>
    }

    <nz-segmented
      class="jurisdiction-switch"
      data-test="jurisdiction-switch"
      [nzOptions]="jurisdictionOptions()"
      [ngModel]="store.jurisdiction()"
      (ngModelChange)="switchJurisdiction($event)"
    ></nz-segmented>

    <nz-card nzSize="small" class="kpi-grid" data-test="jurisdiction-info">
      <strong>{{ 'EAM.UI.juris_title_' + store.jurisdiction() | eamT }}</strong>
      <p class="hint">{{ 'EAM.UI.juris_note_' + store.jurisdiction() | eamT }}</p>
      @if (info(); as details) {
        <p>
          {{ details.regulation }}
          @for (body of details.authority_bodies; track body) {
            <nz-tag>{{ body }}</nz-tag>
          }
        </p>
      }
    </nz-card>

    <nz-spin [nzSpinning]="store.loading()">
      <h3 class="section-title">
        {{ 'EAM.UI.upcoming_inspections' | eamT }}
        @if (store.overdueCount() > 0) {
          <nz-tag nzColor="red" data-test="overdue-count">{{ store.overdueCount() }}</nz-tag>
        }
      </h3>
      <nz-table
        nzSize="small"
        data-test="due-table"
        [nzData]="store.due()"
        [nzShowPagination]="false"
        [nzNoResult]="'EAM.UI.empty' | eamT"
      >
        <thead>
          <tr>
            <th>{{ 'EAM.UI.col_asset' | eamT }}</th>
            <th>{{ 'EAM.UI.inspection_type' | eamT }}</th>
            <th>{{ 'EAM.UI.next_due' | eamT }}</th>
            <th>{{ 'EAM.UI.col_status' | eamT }}</th>
            <th>{{ 'EAM.UI.findings' | eamT }}</th>
          </tr>
        </thead>
        <tbody>
          @for (entry of store.due(); track entry.id) {
            <tr [attr.data-test]="'due-' + entry.id">
              <td>{{ entry.asset_code }} — {{ entry.asset_name }}</td>
              <td>{{ entry.inspection_type }}</td>
              <td>{{ entry.next_due_on ? (entry.next_due_on | date: 'mediumDate') : '—' }}</td>
              <td>
                <nz-tag [nzColor]="scheduleTone(entry)">{{
                  'EAM.UI.schedule_' + entry.status | eamT
                }}</nz-tag>
                @if (entry.days_to_due !== null) {
                  <span class="hint">{{
                    'EAM.UI.days_to_due' | eamT: { days: entry.days_to_due }
                  }}</span>
                }
              </td>
              <td>
                @for (finding of entry.findings; track finding) {
                  <nz-tag nzColor="orange">{{ findingLabel(finding) }}</nz-tag>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      <h3 class="section-title">{{ 'EAM.UI.signed_register' | eamT }}</h3>
      <nz-table
        nzSize="small"
        [nzFrontPagination]="false"
        data-test="register-table"
        [nzData]="store.entries()"
        [nzTotal]="store.meta()?.total ?? store.entries().length"
        [nzPageSize]="store.meta()?.per_page ?? 15"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzNoResult]="'EAM.UI.empty' | eamT"
        (nzPageIndexChange)="page($event)"
      >
        <thead>
          <tr>
            <th>{{ 'EAM.UI.col_signed_at' | eamT }}</th>
            <th>{{ 'EAM.UI.col_asset' | eamT }}</th>
            <th>{{ 'EAM.UI.inspection_type' | eamT }}</th>
            <th>{{ 'EAM.UI.col_outcome' | eamT }}</th>
            <th>{{ 'EAM.UI.inspector_name' | eamT }}</th>
            <th>{{ 'EAM.UI.next_inspection_date' | eamT }}</th>
            <th>{{ 'EAM.UI.entry_hash' | eamT }}</th>
          </tr>
        </thead>
        <tbody>
          @for (entry of store.entries(); track entry.id) {
            <tr [attr.data-test]="'entry-' + entry.id">
              <td>{{ entry.signed_at | date: 'medium' }}</td>
              <td>
                {{ entry.asset_code }} — {{ entry.asset_name }}
                @if (entry.work_order_number) {
                  <div class="hint">{{ entry.work_order_number }}</div>
                }
              </td>
              <td>
                {{ entry.inspection_type }}
                @if (entry.regulation_reference) {
                  <div class="hint">{{ entry.regulation_reference }}</div>
                }
                @if (entry.notes) {
                  <div class="hint">{{ entry.notes }}</div>
                }
              </td>
              <td>
                <nz-tag [nzColor]="outcomeTone(entry.outcome)">{{
                  entry.outcome | eamEnum: 'outcome'
                }}</nz-tag>
              </td>
              <td>
                {{ entry.inspector_name ?? '—' }}
                @if (entry.inspector_license_or_body) {
                  <div class="hint">{{ entry.inspector_license_or_body }}</div>
                }
              </td>
              <td>
                {{
                  entry.next_mandatory_inspection_date
                    ? (entry.next_mandatory_inspection_date | date: 'mediumDate')
                    : '—'
                }}
              </td>
              <td>
                <details>
                  <summary class="hash" [attr.title]="entry.entry_hash">
                    {{ short(entry.entry_hash) }}
                  </summary>
                  <p class="hash">{{ entry.entry_hash }}</p>
                  @if (entry.previous_hash) {
                    <p class="hint">{{ 'EAM.UI.previous_hash' | eamT }}</p>
                    <p class="hash">{{ entry.previous_hash }}</p>
                  }
                  @if (entry.digital_signature_payload) {
                    <p class="hint">{{ 'EAM.UI.digital_signature' | eamT }}</p>
                    <p class="hash">{{ entry.digital_signature_payload }}</p>
                  }
                </details>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      <h3 class="section-title">
        {{ 'EAM.UI.schedules' | eamT }}
        <button
          nz-button
          nzSize="small"
          type="button"
          data-test="new-schedule"
          (click)="openSchedule(null)"
        >
          {{ 'EAM.UI.new_schedule' | eamT }}
        </button>
      </h3>
      <nz-table
        nzSize="small"
        data-test="schedules-table"
        [nzData]="store.schedules()"
        [nzShowPagination]="false"
        [nzNoResult]="'EAM.UI.empty' | eamT"
      >
        <thead>
          <tr>
            <th>{{ 'EAM.UI.col_asset' | eamT }}</th>
            <th>{{ 'EAM.UI.inspection_type' | eamT }}</th>
            <th>{{ 'EAM.UI.inspecting_body' | eamT }}</th>
            <th>{{ 'EAM.UI.interval_months' | eamT }}</th>
            <th>{{ 'EAM.UI.last_inspected_on' | eamT }}</th>
            <th>{{ 'EAM.UI.next_due' | eamT }}</th>
            <th>{{ 'EAM.UI.col_status' | eamT }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (schedule of store.schedules(); track schedule.id) {
            <tr [attr.data-test]="'schedule-' + schedule.id">
              <td>{{ schedule.asset_code }} — {{ schedule.asset_name }}</td>
              <td>
                {{ schedule.inspection_type }}
                @if (schedule.regulation_reference) {
                  <div class="hint">{{ schedule.regulation_reference }}</div>
                }
              </td>
              <td>{{ schedule.inspecting_body ?? '—' }}</td>
              <td>{{ schedule.interval_months }}</td>
              <td>
                {{
                  schedule.last_inspected_on
                    ? (schedule.last_inspected_on | date: 'mediumDate')
                    : '—'
                }}
              </td>
              <td>
                {{ schedule.next_due_on ? (schedule.next_due_on | date: 'mediumDate') : '—' }}
              </td>
              <td>
                <nz-tag [nzColor]="scheduleTone(schedule)">{{
                  'EAM.UI.schedule_' + schedule.status | eamT
                }}</nz-tag>
                @if (!schedule.is_active) {
                  <nz-tag>{{ 'EAM.UI.inactive' | eamT }}</nz-tag>
                }
              </td>
              <td>
                <span class="row-actions">
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="edit-schedule"
                    (click)="openSchedule(schedule)"
                  >
                    {{ 'EAM.UI.edit' | eamT }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    data-test="delete-schedule"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'EAM.UI.delete_confirm' | eamT"
                    (nzOnConfirm)="removeSchedule(schedule)"
                  >
                    {{ 'EAM.UI.delete' | eamT }}
                  </button>
                </span>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <app-eam-inspection-form [(visible)]="inspectionVisible" (recorded)="onRecorded()" />
    <app-eam-schedule-form
      [(visible)]="scheduleVisible"
      [schedule]="editing()"
      (saved)="onScheduleSaved()"
    />
  `,
})
export class EamSafetyRegisterComponent {
  protected readonly store = inject(EamSafetyStore);
  private readonly catalog = inject(EamCatalogService);
  private readonly events = inject(EamEventsService);
  private readonly texts = inject(EamTranslationService);

  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly inspectionVisible = signal(false);
  protected readonly scheduleVisible = signal(false);
  protected readonly editing = signal<EamInspectionSchedule | null>(null);
  protected readonly exporting = signal(false);

  protected readonly jurisdictionOptions = computed<{ label: string; value: EamJurisdiction }[]>(
    () =>
      EAM_JURISDICTIONS.map((value) => ({
        label: this.texts.t(`EAM.UI.juris_title_${value}`),
        value,
      })),
  );
  protected readonly info = computed(() => this.catalog.jurisdiction(this.store.jurisdiction()));

  constructor() {
    effect(() => {
      this.events.changes();
      untracked(() => void this.store.loadAll());
    });
  }

  protected switchJurisdiction(value: EamJurisdiction | string | number): void {
    void this.store.setJurisdiction(value === 'IT_DLGS81' ? 'IT_DLGS81' : 'CH_SUVA');
  }

  protected page(page: number): void {
    void this.store.loadAll(page);
  }

  protected openSchedule(schedule: EamInspectionSchedule | null): void {
    this.editing.set(schedule);
    this.scheduleVisible.set(true);
  }

  protected onRecorded(): void {
    this.feedback.set({ type: 'success', text: this.texts.t('EAM.UI.inspection_recorded') });
  }

  protected onScheduleSaved(): void {
    this.feedback.set({ type: 'success', text: this.texts.t('EAM.UI.schedule_saved') });
  }

  protected async removeSchedule(schedule: EamInspectionSchedule): Promise<void> {
    const outcome = await this.store.deleteSchedule(schedule.id);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', text: this.texts.t('EAM.UI.schedule_deleted') }
        : { type: 'error', text: outcome.problem?.detail ?? this.texts.t('EAM.UI.save_error') },
    );
  }

  /** One click download of the signed register of the active jurisdiction as a PDF. */
  protected async exportPdf(): Promise<void> {
    this.exporting.set(true);
    const outcome = await this.store.exportPdf();
    this.exporting.set(false);

    if (outcome.ok && outcome.value !== null) {
      downloadBlob(outcome.value.blob, outcome.value.filename);
      this.feedback.set({ type: 'success', text: this.texts.t('EAM.UI.export_done') });
    } else {
      this.feedback.set({
        type: 'error',
        text: outcome.problem?.detail ?? this.texts.t('EAM.UI.export_error'),
      });
    }
  }

  /** The text of a finding code; an unknown code is shown as it is. */
  protected findingLabel(code: string): string {
    const key = `EAM.UI.finding_${code}`;
    return this.texts.has(key) ? this.texts.t(key) : code;
  }

  protected scheduleTone = (entry: EamInspectionSchedule): string =>
    scheduleStatusColor(entry.status);
  protected outcomeTone = outcomeColor;
  protected short = shortHash;
}
