import { DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { SvyField, SvyPlausibilityResult, TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SvyFieldDrawerComponent } from './statistical-surveys-field-drawer.component';
import { SvySubmissionComponent } from './statistical-surveys-submission.component';
import { SvyDrilldownStore, SvyRunStore } from './statistical-surveys.stores';
import {
  authorityFlag,
  deadlineColor,
  deadlineSeverity,
  effectiveValue,
  fieldElementId,
  formatValue,
  plausibilityAlertType,
  sectionIndexOfField,
  SVY_WORKFLOW_STEPS,
  statusColor,
  workflowStepIndex,
  workflowStepStatus,
} from './statistical-surveys.util';

/**
 * Questionnaire and plausibility cockpit of one run: the survey, the period and the workflow, the plausibility banner with links
 * that jump to the field concerned, one tab per section with its fields, and for every computed number a button that opens the
 * drill-down drawer (formula, mapping, underlying records and the manual override).
 */
@Component({
  selector: 'app-svy-run',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    NgTemplateOutlet,
    NzAlertModule,
    NzButtonModule,
    NzSpinModule,
    NzStepsModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    SvyFieldDrawerComponent,
    SvySubmissionComponent,
    TranslatePipe,
  ],
  providers: [SvyRunStore, SvyDrilldownStore],
  styleUrl: './statistical-surveys.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.STATSURVEYS_RUN' | translate"
      [subtitle]="'STATSURVEY.UI.cockpit.subtitle' | translate"
    ></app-page-header>

    <div class="toolbar">
      <a nz-button routerLink="/statistical-surveys" data-test="back">{{
        'STATSURVEY.UI.action.backToList' | translate
      }}</a>
      <span class="spacer"></span>
      @if (store.run()) {
        <button
          nz-button
          nzType="primary"
          data-test="open-submission"
          (click)="submissionOpen.set(true)"
        >
          {{ 'STATSURVEY.UI.submission.open' | translate }}
        </button>
      }
    </div>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('STATSURVEY.UI.error.unknown' | translate)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.run(); as run) {
        <div class="run-header">
          <h2 data-test="survey-title">
            {{ 'STATSURVEY.V.SURVEY.' + run.obligation.survey_code | translate }}
          </h2>
          <nz-tag data-test="authority-badge">
            <span class="authority-flag" aria-hidden="true">{{
              flag(run.obligation.authority)
            }}</span>
            {{ 'STATSURVEY.V.AUTHORITY.' + run.obligation.authority | translate }}
          </nz-tag>
          <nz-tag [nzColor]="statusColor(run.obligation.status)" data-test="status-tag">{{
            'STATSURVEY.V.STATUS.' + run.obligation.status | translate
          }}</nz-tag>
        </div>

        <div class="run-meta" data-test="run-meta">
          <span
            >{{ 'STATSURVEY.UI.field.period' | translate }}:
            <strong>{{ run.obligation.reference_period }}</strong> ({{
              run.obligation.reference_year
            }}, {{ 'STATSURVEY.V.PERIODICITY.' + run.obligation.periodicity | translate }})</span
          >
          <span
            >{{ 'STATSURVEY.UI.field.mandatoryDeadline' | translate }}:
            <nz-tag [nzColor]="deadlineTagColor(run.obligation)">{{
              run.obligation.mandatory_deadline | date: 'mediumDate'
            }}</nz-tag></span
          >
          <span
            >{{ 'STATSURVEY.UI.field.run' | translate }}: #{{ run.run_number }} ·
            {{ run.compiled_at | date: 'short' }}</span
          >
          <span>{{ 'STATSURVEY.V.EXPORT_FORMAT.' + run.export_format | translate }}</span>
        </div>

        <nz-steps
          class="workflow"
          data-test="workflow"
          nzSize="small"
          [nzCurrent]="stepIndex()"
          [nzStatus]="stepStatus()"
        >
          @for (step of steps; track step) {
            <nz-step [nzTitle]="'STATSURVEY.V.STATUS.' + step | translate"></nz-step>
          }
        </nz-steps>

        <nz-alert
          class="feedback"
          data-test="plausibility-banner"
          [nzType]="alertType(run.plausibility_status)"
          nzShowIcon
          [nzMessage]="'STATSURVEY.V.PLAUSIBILITY_STATUS.' + run.plausibility_status | translate"
          [nzDescription]="plausibility"
        ></nz-alert>
        <ng-template #plausibility>
          @if (run.plausibility_status === 'FAILED') {
            <p data-test="export-blocked-note">
              {{ 'STATSURVEY.UI.cockpit.exportBlocked' | translate }}
            </p>
          }
          @if (store.groups().errors.length > 0) {
            <strong>{{
              'STATSURVEY.UI.cockpit.errors' | translate: { count: store.groups().errors.length }
            }}</strong>
            <ul class="plausibility-list" data-test="plausibility-errors">
              @for (result of store.groups().errors; track result.code) {
                <ng-container
                  *ngTemplateOutlet="check; context: { $implicit: result, severity: 'ERROR' }"
                ></ng-container>
              }
            </ul>
          }
          @if (store.groups().warnings.length > 0) {
            <strong>{{
              'STATSURVEY.UI.cockpit.warnings'
                | translate: { count: store.groups().warnings.length }
            }}</strong>
            <ul class="plausibility-list" data-test="plausibility-warnings">
              @for (result of store.groups().warnings; track result.code) {
                <ng-container
                  *ngTemplateOutlet="check; context: { $implicit: result, severity: 'WARNING' }"
                ></ng-container>
              }
            </ul>
          }
          @if (store.groups().passed.length > 0) {
            <details data-test="plausibility-passed">
              <summary>
                {{
                  'STATSURVEY.UI.cockpit.passed'
                    | translate: { count: store.groups().passed.length }
                }}
              </summary>
              <ul class="plausibility-list">
                @for (result of store.groups().passed; track result.code) {
                  <li>
                    <nz-tag nzColor="green">{{ 'STATSURVEY.UI.cockpit.ok' | translate }}</nz-tag>
                    <span>{{ messageOf(result) }}</span>
                  </li>
                }
              </ul>
            </details>
          }
        </ng-template>

        <ng-template #check let-result let-severity="severity">
          <li data-test="plausibility-check">
            <nz-tag [nzColor]="severity === 'ERROR' ? 'red' : 'orange'">{{
              'STATSURVEY.V.SEVERITY.' + severity | translate
            }}</nz-tag>
            <span>{{ messageOf(result) }}</span>
            @if (result.expected !== null && result.actual !== null) {
              <span class="hint">{{
                'STATSURVEY.UI.cockpit.expectedActual'
                  | translate: { expected: result.expected, actual: result.actual }
              }}</span>
            }
            @for (code of result.field_codes; track code) {
              <button
                nz-button
                nzType="link"
                nzSize="small"
                data-test="jump-link"
                (click)="jumpTo(code)"
              >
                {{ store.fieldLabels().get(code) ?? code | translate }}
              </button>
            }
            @if (result.hint_key) {
              <span class="hint">{{ result.hint_key | translate }}</span>
            }
          </li>
        </ng-template>

        <nz-tabs
          data-test="sections"
          [nzSelectedIndex]="activeTab()"
          (nzSelectedIndexChange)="activeTab.set($event)"
        >
          @for (section of store.sections(); track section.section_code) {
            <nz-tab [nzTitle]="section.label_key | translate">
              <ng-template nz-tab>
                <nz-table
                  #table
                  nzSize="small"
                  [nzData]="section.fields"
                  [nzShowPagination]="false"
                  [nzPageSize]="500"
                  [nzNoResult]="'STATSURVEY.UI.empty.fields' | translate"
                >
                  <thead>
                    <tr>
                      <th>{{ 'STATSURVEY.UI.column.field' | translate }}</th>
                      <th class="num">{{ 'STATSURVEY.UI.column.value' | translate }}</th>
                      <th>{{ 'STATSURVEY.UI.column.flags' | translate }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (field of table.data; track field.id) {
                      <tr
                        class="field-row"
                        data-test="field-row"
                        [class.jumped]="jumped() === field.field_code"
                      >
                        <td>{{ field.field_label_key | translate }}</td>
                        <td class="num">
                          <button
                            type="button"
                            class="value-button"
                            data-test="value-button"
                            [id]="elementId(field.field_code)"
                            [class.overridden]="field.is_overridden"
                            [class.flagged]="field.has_plausibility_flag"
                            [attr.aria-label]="
                              'STATSURVEY.UI.cockpit.openDrilldown'
                                | translate
                                  : {
                                      field: (field.field_label_key | translate),
                                      value: format(field),
                                    }
                            "
                            (click)="openField(field)"
                          >
                            {{ format(field) }}
                          </button>
                          @if (field.is_overridden) {
                            <span class="raw-value"
                              >{{ 'STATSURVEY.UI.cockpit.computed' | translate }}:
                              {{ formatRaw(field) }}</span
                            >
                          }
                        </td>
                        <td>
                          @if (field.is_overridden) {
                            <nz-tag nzColor="orange">{{
                              'STATSURVEY.UI.drawer.overridden' | translate
                            }}</nz-tag>
                          }
                          @if (field.has_plausibility_flag) {
                            <nz-tag nzColor="red">{{
                              'STATSURVEY.UI.cockpit.flagged' | translate
                            }}</nz-tag>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </nz-table>
              </ng-template>
            </nz-tab>
          }
        </nz-tabs>

        <app-svy-field-drawer
          [runId]="run.id"
          [fieldId]="drawerFieldId()"
          (closed)="drawerFieldId.set(null)"
        ></app-svy-field-drawer>
      }
    </nz-spin>

    <app-svy-submission
      [open]="submissionOpen()"
      (closed)="submissionOpen.set(false)"
    ></app-svy-submission>
  `,
})
export class SvyRunComponent implements OnInit {
  protected readonly store = inject(SvyRunStore);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(TranslateService);

  protected readonly steps = SVY_WORKFLOW_STEPS;
  protected readonly flag = authorityFlag;
  protected readonly statusColor = statusColor;
  protected readonly alertType = plausibilityAlertType;
  protected readonly elementId = fieldElementId;

  protected readonly activeTab = signal(0);
  protected readonly jumped = signal<string | null>(null);
  protected readonly drawerFieldId = signal<string | null>(null);
  protected readonly submissionOpen = signal(false);

  protected readonly stepIndex = computed(() => {
    const run = this.store.run();
    return run === null ? 0 : workflowStepIndex(run.obligation.status);
  });
  protected readonly stepStatus = computed(() => {
    const run = this.store.run();
    return run === null ? 'process' : workflowStepStatus(run.obligation.status);
  });

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const runId = params.get('runId');
      if (runId !== null) {
        this.activeTab.set(0);
        this.drawerFieldId.set(null);
        void this.store.load(runId);
      }
    });
  }

  protected deadlineTagColor(obligation: Parameters<typeof deadlineSeverity>[0]): string {
    return deadlineColor(deadlineSeverity(obligation));
  }

  protected format(field: SvyField): string {
    return formatValue(effectiveValue(field), field.unit, this.i18n.currentLanguage());
  }

  protected formatRaw(field: SvyField): string {
    return formatValue(field.computed_raw_value, field.unit, this.i18n.currentLanguage());
  }

  /** The message the API localised, or its key translated with the figures of the check. */
  protected messageOf(result: SvyPlausibilityResult): string {
    return (
      result.message ??
      this.i18n.instant(result.message_key, {
        expected: result.expected ?? '',
        actual: result.actual ?? '',
      })
    );
  }

  protected openField(field: SvyField): void {
    this.drawerFieldId.set(field.id);
  }

  /** Opens the section of the field, then moves the focus to its value so a keyboard user lands on it. */
  protected jumpTo(fieldCode: string): void {
    const run = this.store.run();
    if (run === null) {
      return;
    }
    const index = sectionIndexOfField(run, fieldCode);
    if (index < 0) {
      return;
    }
    this.activeTab.set(index);
    this.jumped.set(fieldCode);
    afterNextRender(() => this.focusWhenReady(fieldElementId(fieldCode), 20), {
      injector: this.injector,
    });
  }

  /** The tab content renders lazily: try again on the next frames until the element exists. */
  private focusWhenReady(id: string, attemptsLeft: number): void {
    const element = document.getElementById(id);
    if (element !== null) {
      element.scrollIntoView({ block: 'center' });
      element.focus();
      return;
    }
    if (attemptsLeft > 0) {
      requestAnimationFrame(() => this.focusWhenReady(id, attemptsLeft - 1));
    }
  }
}
