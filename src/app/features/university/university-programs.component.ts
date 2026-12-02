import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  UNI_JURISDICTIONS,
  UniCourse,
  UniCoursePayload,
  UniPrerequisitePayload,
  UniProgram,
  UniProgramPayload,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { UniCourseFormComponent } from './university-course-form.component';
import { UniFeedbackComponent } from './university-feedback.component';
import { UniPrerequisiteMatrixComponent } from './university-prerequisite-matrix.component';
import { UniProgramFormComponent } from './university-program-form.component';
import { UniProgramsStore } from './university.stores';
import { feedbackOf, UniFeedback } from './university.util';

/**
 * Degree programs and cohorts (Italian CFU / Swiss ECTS regime), the course catalog and the interactive prerequisite matrix. A refusal of the API (a
 * prerequisite cycle, a program with students...) is shown with its translated code.
 */
@Component({
  selector: 'app-uni-programs',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    UniCourseFormComponent,
    UniFeedbackComponent,
    UniPrerequisiteMatrixComponent,
    UniProgramFormComponent,
  ],
  providers: [UniProgramsStore],
  styleUrl: './university.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.UNIVERSITY_PROGRAMS' | translate"
      [subtitle]="'UNI.UI.programs.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('UNI.UI.error.unknown' | translate)"
      ></nz-alert>
    }
    <app-uni-feedback [feedback]="feedback()" (dismissed)="feedback.set(null)"></app-uni-feedback>

    <div class="toolbar">
      <label class="field" for="uni-filter-jurisdiction">
        <span>{{ 'UNI.UI.field.jurisdiction' | translate }}</span>
        <nz-select
          nzId="uni-filter-jurisdiction"
          nzAllowClear
          [nzPlaceHolder]="'UNI.UI.filter.all' | translate"
          [ngModel]="jurisdiction()"
          (ngModelChange)="onJurisdiction($event)"
        >
          @for (item of jurisdictions; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'UNI.V.JURISDICTION.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      <button nz-button nzType="primary" data-test="new-program" (click)="openProgram(null)">
        {{ 'UNI.UI.programs.create' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        data-test="programs"
        [nzFrontPagination]="false"
        [nzData]="store.items()"
      >
        <thead>
          <tr>
            <th>{{ 'UNI.UI.field.code' | translate }}</th>
            <th>{{ 'UNI.UI.field.name' | translate }}</th>
            <th>{{ 'UNI.UI.field.jurisdiction' | translate }}</th>
            <th>{{ 'UNI.UI.field.level' | translate }}</th>
            <th>{{ 'UNI.UI.field.cohort' | translate }}</th>
            <th class="num">{{ 'UNI.UI.field.requiredCredits' | translate }}</th>
            <th>{{ 'UNI.UI.field.scale' | translate }}</th>
            <th>{{ 'UNI.UI.field.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (program of table.data; track program.id) {
            <tr [attr.data-test]="'program-' + program.code">
              <td>{{ program.code }}</td>
              <td>
                {{ program.name }}
                @if (!program.is_active) {
                  <nz-tag>{{ 'UNI.UI.field.inactive' | translate }}</nz-tag>
                }
              </td>
              <td>{{ 'UNI.V.JURISDICTION.' + program.jurisdiction | translate }}</td>
              <td>{{ 'UNI.V.DEGREE_LEVEL.' + program.level | translate }}</td>
              <td>{{ program.academic_year_cohort }}</td>
              <td class="num">{{ program.required_credits_cfu_ects }}</td>
              <td>{{ 'UNI.V.GRADE_SCALE.' + program.degree_scale | translate }}</td>
              <td>
                <div class="row-actions">
                  <button
                    nz-button
                    nzSize="small"
                    [attr.data-test]="'open-' + program.code"
                    (click)="select(program)"
                  >
                    {{ 'UNI.UI.programs.catalog' | translate }}
                  </button>
                  <button nz-button nzSize="small" (click)="openProgram(program)">
                    {{ 'UNI.UI.action.edit' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    nz-popconfirm
                    [nzPopconfirmTitle]="'UNI.UI.action.confirmDelete' | translate"
                    (nzOnConfirm)="removeProgram(program)"
                  >
                    {{ 'UNI.UI.action.delete' | translate }}
                  </button>
                </div>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    @if (store.selected(); as program) {
      <h3 class="section-title">
        {{ 'UNI.UI.programs.catalogOf' | translate: { name: program.name } }}
      </h3>
      <div class="toolbar">
        <span class="spacer"></span>
        <button nz-button nzType="primary" data-test="new-course" (click)="openCourse(null)">
          {{ 'UNI.UI.courses.create' | translate }}
        </button>
      </div>
      <nz-table
        #courses
        nzSize="small"
        data-test="courses"
        [nzFrontPagination]="false"
        [nzData]="store.courses()"
      >
        <thead>
          <tr>
            <th>{{ 'UNI.UI.field.code' | translate }}</th>
            <th>{{ 'UNI.UI.field.name' | translate }}</th>
            <th>{{ 'UNI.UI.field.category' | translate }}</th>
            <th class="num">{{ 'UNI.UI.field.credits' | translate }}</th>
            <th class="num">{{ 'UNI.UI.field.workloadHours' | translate }}</th>
            <th>{{ 'UNI.UI.field.studyYear' | translate }}</th>
            <th>{{ 'UNI.UI.field.teacher' | translate }}</th>
            <th>{{ 'UNI.UI.field.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (course of courses.data; track course.id) {
            <tr>
              <td>{{ course.code }}</td>
              <td>
                {{ course.name }}
                @if (course.is_mandatory) {
                  <nz-tag nzColor="blue">{{ 'UNI.UI.field.mandatory' | translate }}</nz-tag>
                }
              </td>
              <td>{{ 'UNI.V.CATEGORY.' + course.taf_or_category | translate }}</td>
              <td class="num">{{ course.cfu_ects }}</td>
              <td class="num">{{ course.workload_hours }}</td>
              <td>{{ course.academic_year }} / {{ course.semester }}</td>
              <td>{{ course.teacher_name ?? '—' }}</td>
              <td>
                <div class="row-actions">
                  <button nz-button nzSize="small" (click)="openCourse(course)">
                    {{ 'UNI.UI.action.edit' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    nz-popconfirm
                    [nzPopconfirmTitle]="'UNI.UI.action.confirmDelete' | translate"
                    (nzOnConfirm)="removeCourse(course)"
                  >
                    {{ 'UNI.UI.action.delete' | translate }}
                  </button>
                </div>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      <h3 class="section-title">{{ 'UNI.UI.matrix.title' | translate }}</h3>
      <p class="hint">{{ 'UNI.UI.matrix.hint' | translate }}</p>
      <app-uni-prerequisite-matrix
        [courses]="store.courses()"
        [edges]="store.prerequisites()"
        (save)="savePrerequisite($event)"
        (remove)="removePrerequisite($event)"
      ></app-uni-prerequisite-matrix>

      <app-uni-course-form
        [open]="courseOpen()"
        [program]="program"
        [course]="editingCourse()"
        [saving]="saving()"
        [feedback]="formFeedback()"
        (save)="saveCourse($event)"
        (closed)="courseOpen.set(false)"
      ></app-uni-course-form>
    }

    <app-uni-program-form
      [open]="programOpen()"
      [program]="editingProgram()"
      [saving]="saving()"
      [feedback]="formFeedback()"
      (save)="saveProgram($event)"
      (closed)="programOpen.set(false)"
    ></app-uni-program-form>
  `,
})
export class UniProgramsComponent implements OnInit {
  protected readonly store = inject(UniProgramsStore);
  protected readonly jurisdictions = UNI_JURISDICTIONS;
  protected readonly jurisdiction = signal<string | null>(null);
  protected readonly feedback = signal<UniFeedback | null>(null);
  protected readonly formFeedback = signal<UniFeedback | null>(null);
  protected readonly saving = signal(false);
  protected readonly programOpen = signal(false);
  protected readonly courseOpen = signal(false);
  protected readonly editingProgram = signal<UniProgram | null>(null);
  protected readonly editingCourse = signal<UniCourse | null>(null);

  ngOnInit(): void {
    void this.store.load();
  }

  protected onJurisdiction(value: string | null): void {
    this.jurisdiction.set(value);
    void this.store.load({ jurisdiction: value, page: 1 });
  }

  protected openProgram(program: UniProgram | null): void {
    this.editingProgram.set(program);
    this.formFeedback.set(null);
    this.programOpen.set(true);
  }

  protected openCourse(course: UniCourse | null): void {
    this.editingCourse.set(course);
    this.formFeedback.set(null);
    this.courseOpen.set(true);
  }

  protected async select(program: UniProgram): Promise<void> {
    const outcome = await this.store.select(program);
    this.feedback.set(outcome.ok ? null : feedbackOf(outcome, ''));
  }

  protected async saveProgram(payload: UniProgramPayload): Promise<void> {
    this.saving.set(true);
    const outcome = await this.store.saveProgram(this.editingProgram()?.id ?? null, payload);
    this.saving.set(false);
    this.formFeedback.set(outcome.ok ? null : feedbackOf(outcome, ''));
    if (outcome.ok) {
      this.programOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'UNI.MSG.program_saved'));
    }
  }

  protected async removeProgram(program: UniProgram): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.deleteProgram(program.id), 'UNI.MSG.program_deleted'),
    );
  }

  protected async saveCourse(payload: UniCoursePayload): Promise<void> {
    this.saving.set(true);
    const outcome = await this.store.saveCourse(this.editingCourse()?.id ?? null, payload);
    this.saving.set(false);
    this.formFeedback.set(outcome.ok ? null : feedbackOf(outcome, ''));
    if (outcome.ok) {
      this.courseOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'UNI.MSG.course_saved'));
    }
  }

  protected async removeCourse(course: UniCourse): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.deleteCourse(course.id), 'UNI.MSG.course_deleted'),
    );
  }

  protected async savePrerequisite(payload: UniPrerequisitePayload): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.savePrerequisite(payload), 'UNI.MSG.prerequisite_saved'),
    );
  }

  protected async removePrerequisite(id: string): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.deletePrerequisite(id), 'UNI.MSG.prerequisite_deleted'),
    );
  }
}
