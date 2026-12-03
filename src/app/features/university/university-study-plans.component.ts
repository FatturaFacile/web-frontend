import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  OnInit,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { UniCourse, UniPlanLock, UniStudyPlan } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { UniCareerPickerComponent } from './university-career-picker.component';
import { UniFeedbackComponent } from './university-feedback.component';
import { UniPersonaStore, UniPlansStore } from './university.stores';
import {
  academicYearOf,
  academicYearOptions,
  blankToNull,
  diagnosticKey,
  diagnosticParams,
  feedbackOf,
  PREVIEW_DEBOUNCE_MS,
  progressPercent,
  progressStatus,
  selectionTotal,
  toggleSelection,
  UniFeedback,
} from './university.util';

/** Courses grouped by year of study, in the order of the catalog. */
export function groupByYear(
  courses: readonly UniCourse[],
): { year: number; courses: UniCourse[] }[] {
  const years = [...new Set(courses.map((course) => course.academic_year))].sort((a, b) => a - b);
  return years.map((year) => ({
    year,
    courses: courses.filter((course) => course.academic_year === year),
  }));
}

/** Codes of the prerequisite courses that lock a course (the unmet prerequisites of the preview). */
export function lockCodes(
  locks: readonly UniPlanLock[],
  courses: readonly UniCourse[],
): { code: string; rule: string }[] {
  return locks.map((lock) => ({
    code:
      courses.find((course) => course.id === lock.prerequisite_course_id)?.code ??
      lock.prerequisite_course_id,
    rule: lock.rule_type,
  }));
}

/** Individual study plan builder with live validation, the prerequisite locks and, for the registrar office, the approval queue. */
@Component({
  selector: 'app-uni-study-plans',
  imports: [
    DatePipe,
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzInputModule,
    NzModalModule,
    NzProgressModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    UniCareerPickerComponent,
    UniFeedbackComponent,
  ],
  providers: [UniPlansStore],
  styleUrl: './university.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.UNIVERSITY_STUDY_PLANS' | translate"
      [subtitle]="'UNI.UI.plans.subtitle' | translate"
    ></app-page-header>
    <app-uni-feedback [feedback]="feedback()" (dismissed)="feedback.set(null)"></app-uni-feedback>

    <div class="toolbar">
      <app-uni-career-picker></app-uni-career-picker>
      <label class="field" for="uni-plan-year">
        <span>{{ 'UNI.UI.field.academicYear' | translate }}</span>
        <nz-select
          nzId="uni-plan-year"
          data-test="plan-year"
          [ngModel]="year()"
          [nzDisabled]="store.editing() !== null"
          (ngModelChange)="year.set($event)"
        >
          @for (item of years; track item) {
            <nz-option [nzValue]="item" [nzLabel]="item"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="uni-plan-curriculum">
        <span>{{ 'UNI.UI.plans.curriculum' | translate }}</span>
        <input
          nz-input
          id="uni-plan-curriculum"
          [ngModel]="curriculum()"
          (ngModelChange)="curriculum.set($event)"
        />
      </label>
      <span class="spacer"></span>
      <button
        nz-button
        data-test="plan-save"
        [disabled]="!editable()"
        [nzLoading]="saving()"
        (click)="save()"
      >
        {{ 'UNI.UI.plans.saveDraft' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="plan-submit"
        [disabled]="!canSubmit()"
        [nzLoading]="saving()"
        (click)="submit()"
      >
        {{ 'UNI.UI.plans.submit' | translate }}
      </button>
    </div>

    @if (persona.careerId() !== null) {
      <div class="two-columns">
        <nz-card [nzTitle]="'UNI.UI.plans.courses' | translate" [nzLoading]="store.loading()">
          @for (group of groups(); track group.year) {
            <h4>{{ 'UNI.UI.plans.yearOf' | translate: { year: group.year } }}</h4>
            @for (course of group.courses; track course.id) {
              <div
                class="course-card"
                [attr.data-test]="'course-' + course.code"
                [class.selected]="store.selectedSet().has(course.id)"
                [class.locked]="isLocked(course)"
                [class.passed]="store.passed().has(course.id)"
              >
                <label
                  nz-checkbox
                  [attr.for]="'uni-plan-' + course.code"
                  [nzId]="'uni-plan-' + course.code"
                  [attr.data-test]="'select-' + course.code"
                  [ngModel]="store.selectedSet().has(course.id) || store.passed().has(course.id)"
                  [nzDisabled]="!editable() || store.passed().has(course.id)"
                  (ngModelChange)="toggle(course)"
                >
                  <strong>{{ course.code }}</strong> {{ course.name }}
                </label>
                <nz-tag
                  >{{ course.cfu_ects }}
                  {{ course.taf_or_category.startsWith('TAF') ? 'CFU' : 'ECTS' }}</nz-tag
                >
                <nz-tag>{{ 'UNI.V.CATEGORY.' + course.taf_or_category | translate }}</nz-tag>
                @if (course.is_mandatory) {
                  <nz-tag nzColor="blue">{{ 'UNI.UI.field.mandatory' | translate }}</nz-tag>
                }
                @if (store.passed().has(course.id)) {
                  <nz-tag nzColor="green" [attr.data-test]="'passed-' + course.code">{{
                    'UNI.UI.plans.passed' | translate
                  }}</nz-tag>
                }
                @for (lock of locksOf(course); track lock.code) {
                  <nz-tag nzColor="orange" [attr.data-test]="'lock-' + course.code">
                    <span aria-hidden="true">🔒</span>
                    {{ 'UNI.UI.plans.lock.' + lock.rule | translate: { code: lock.code } }}
                  </nz-tag>
                }
              </div>
            }
          }
        </nz-card>

        <nz-card [nzTitle]="'UNI.UI.plans.progress' | translate">
          @if (store.preview(); as preview) {
            <p data-test="total">
              {{
                'UNI.UI.plans.total'
                  | translate: { credits: preview.total_credits, required: requiredCredits() }
              }}
              <nz-tag [nzColor]="preview.valid ? 'green' : 'red'">{{
                (preview.valid ? 'UNI.UI.plans.valid' : 'UNI.UI.plans.invalid') | translate
              }}</nz-tag>
            </p>
            @for (progress of preview.categories; track progress.category) {
              <div class="progress-row" [attr.data-test]="'progress-' + progress.category">
                <span
                  >{{ 'UNI.V.CATEGORY.' + progress.category | translate }}: {{ progress.credits }} /
                  {{ progress.min }}{{ progress.max === null ? '' : ' – ' + progress.max }}</span
                >
                <nz-progress
                  [nzPercent]="percent(progress)"
                  [nzStatus]="status(progress)"
                  nzSize="small"
                ></nz-progress>
              </div>
            }
            <h4>{{ 'UNI.UI.plans.diagnostics' | translate }}</h4>
            <ul class="check-list" data-test="diagnostics">
              @for (diagnostic of preview.diagnostics; track $index) {
                <li>
                  <nz-tag [nzColor]="diagnostic.severity === 'error' ? 'red' : 'gold'">{{
                    'UNI.UI.plans.severity.' + diagnostic.severity | translate
                  }}</nz-tag>
                  {{ key(diagnostic) | translate: params(diagnostic) }}
                </li>
              } @empty {
                <li class="hint">{{ 'UNI.UI.plans.noDiagnostics' | translate }}</li>
              }
            </ul>
          }
        </nz-card>
      </div>

      <h3 class="section-title">{{ 'UNI.UI.plans.myPlans' | translate }}</h3>
      <nz-table
        nzSize="small"
        data-test="plans"
        [nzFrontPagination]="false"
        [nzData]="store.plans()"
      >
        <thead>
          <tr>
            <th>{{ 'UNI.UI.field.academicYear' | translate }}</th>
            <th>{{ 'UNI.UI.field.status' | translate }}</th>
            <th class="num">{{ 'UNI.UI.field.credits' | translate }}</th>
            <th>{{ 'UNI.UI.field.reason' | translate }}</th>
            <th>{{ 'UNI.UI.field.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (plan of store.plans(); track plan.id) {
            <tr>
              <td>{{ plan.academic_year }}</td>
              <td>
                <nz-tag>{{ 'UNI.V.PLAN_STATUS.' + plan.status | translate }}</nz-tag>
              </td>
              <td class="num">{{ plan.total_credits }}</td>
              <td>{{ plan.rejection_reason ?? '—' }}</td>
              <td>
                @if (plan.status === 'draft' || plan.status === 'rejected') {
                  <button
                    nz-button
                    nzSize="small"
                    [attr.data-test]="'edit-' + plan.id"
                    (click)="edit(plan)"
                  >
                    {{ 'UNI.UI.action.edit' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    }

    @if (persona.registrar()) {
      <h3 class="section-title">{{ 'UNI.UI.plans.queue' | translate }}</h3>
      <nz-table
        nzSize="small"
        data-test="queue"
        [nzFrontPagination]="false"
        [nzData]="store.queue()"
      >
        <thead>
          <tr>
            <th>{{ 'UNI.UI.field.academicYear' | translate }}</th>
            <th class="num">{{ 'UNI.UI.field.credits' | translate }}</th>
            <th>{{ 'UNI.UI.plans.submittedAt' | translate }}</th>
            <th>{{ 'UNI.UI.field.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (plan of store.queue(); track plan.id) {
            <tr>
              <td>{{ plan.academic_year }}</td>
              <td class="num">{{ plan.total_credits }}</td>
              <td>{{ plan.submitted_at | date: 'medium' }}</td>
              <td>
                <div class="row-actions">
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    [attr.data-test]="'approve-' + plan.id"
                    (click)="approve(plan)"
                  >
                    {{ 'UNI.UI.action.approve' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    [attr.data-test]="'reject-' + plan.id"
                    (click)="askReject(plan)"
                  >
                    {{ 'UNI.UI.action.reject' | translate }}
                  </button>
                </div>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    }

    <nz-modal
      [nzVisible]="rejecting() !== null"
      [nzTitle]="'UNI.UI.plans.rejectTitle' | translate"
      [nzFooter]="rejectFooter"
      (nzOnCancel)="rejecting.set(null)"
    >
      <ng-container *nzModalContent>
        <label class="field" for="uni-reject-reason">
          <span>{{ 'UNI.UI.field.reason' | translate }}</span>
          <textarea
            nz-input
            id="uni-reject-reason"
            rows="3"
            data-test="reject-reason"
            [ngModel]="reason()"
            (ngModelChange)="reason.set($event)"
          ></textarea>
        </label>
      </ng-container>
    </nz-modal>
    <ng-template #rejectFooter>
      <button nz-button (click)="rejecting.set(null)">
        {{ 'UNI.UI.action.cancel' | translate }}
      </button>
      <button
        nz-button
        nzDanger
        nzType="primary"
        data-test="reject-confirm"
        [disabled]="reason().trim() === ''"
        (click)="reject()"
      >
        {{ 'UNI.UI.action.reject' | translate }}
      </button>
    </ng-template>
  `,
})
export class UniStudyPlansComponent implements OnInit {
  protected readonly store = inject(UniPlansStore);
  protected readonly persona = inject(UniPersonaStore);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly years = academicYearOptions();
  protected readonly year = signal(academicYearOf(new Date()));
  protected readonly curriculum = signal('');
  protected readonly feedback = signal<UniFeedback | null>(null);
  protected readonly saving = signal(false);
  protected readonly rejecting = signal<UniStudyPlan | null>(null);
  protected readonly reason = signal('');
  protected readonly groups = computed(() => groupByYear(this.store.catalog()?.courses ?? []));
  protected readonly requiredCredits = computed(
    () => this.store.catalog()?.program.required_credits_cfu_ects ?? 0,
  );
  protected readonly editable = computed(() => {
    const editing = this.store.editing();
    return editing === null || editing.status === 'draft' || editing.status === 'rejected';
  });
  protected readonly canSubmit = computed(
    () => this.store.editing()?.status === 'draft' && (this.store.preview()?.valid ?? false),
  );
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const careerId = this.persona.careerId();
      if (careerId !== null) {
        untracked(() => void this.store.loadCareer(careerId));
      }
    });
    this.destroyRef.onDestroy(() => this.clearTimer());
  }

  ngOnInit(): void {
    void this.persona.load().then(() => {
      if (this.persona.registrar()) {
        void this.store.loadQueue();
      }
    });
  }

  protected percent = progressPercent;
  protected status = progressStatus;
  protected key = diagnosticKey;
  protected params = diagnosticParams;

  protected locksOf(course: UniCourse): { code: string; rule: string }[] {
    return lockCodes(this.store.locks()[course.id] ?? [], this.store.catalog()?.courses ?? []);
  }

  protected isLocked(course: UniCourse): boolean {
    return !this.store.passed().has(course.id) && this.locksOf(course).length > 0;
  }

  protected toggle(course: UniCourse): void {
    this.store.setSelection(toggleSelection(this.store.selected(), course.id));
    this.schedulePreview();
  }

  /** Validates the selection a moment after the last click, so a burst of clicks makes one request. */
  private schedulePreview(): void {
    this.clearTimer();
    this.timer = setTimeout(() => {
      const careerId = this.persona.careerId();
      if (careerId !== null) {
        void this.store.requestPreview(careerId);
      }
    }, PREVIEW_DEBOUNCE_MS);
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  protected edit(plan: UniStudyPlan): void {
    this.store.edit(plan);
    this.year.set(plan.academic_year);
    this.curriculum.set(plan.curriculum ?? '');
    this.schedulePreview();
  }

  protected selectedCredits(): number {
    return selectionTotal(this.store.catalog()?.courses ?? [], this.store.selectedSet());
  }

  protected async save(): Promise<void> {
    const careerId = this.persona.careerId();
    if (careerId === null) {
      return;
    }
    this.saving.set(true);
    this.feedback.set(
      feedbackOf(
        await this.store.saveDraft(careerId, this.year(), blankToNull(this.curriculum())),
        'UNI.MSG.plan_saved',
      ),
    );
    this.saving.set(false);
  }

  protected async submit(): Promise<void> {
    const careerId = this.persona.careerId();
    const plan = this.store.editing();
    if (careerId === null || plan === null) {
      return;
    }
    this.saving.set(true);
    this.feedback.set(
      feedbackOf(await this.store.submit(careerId, plan.id), 'UNI.MSG.plan_submitted'),
    );
    this.saving.set(false);
  }

  protected async approve(plan: UniStudyPlan): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.approve(plan.id), 'UNI.MSG.plan_approved'));
  }

  protected askReject(plan: UniStudyPlan): void {
    this.reason.set('');
    this.rejecting.set(plan);
  }

  protected async reject(): Promise<void> {
    const plan = this.rejecting();
    if (plan === null) {
      return;
    }
    this.feedback.set(
      feedbackOf(await this.store.reject(plan.id, this.reason().trim()), 'UNI.MSG.plan_rejected'),
    );
    this.rejecting.set(null);
  }
}
