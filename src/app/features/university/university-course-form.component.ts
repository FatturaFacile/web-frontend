import { Component, computed, input, linkedSignal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { UniCategory, UniCourse, UniCoursePayload, UniProgram } from '@core';
import { TranslatePipe } from '@shared';
import { UniFeedbackComponent } from './university-feedback.component';
import { blankToNull, categoriesOf, UniFeedback } from './university.util';

export interface CourseDraft {
  code: string;
  name: string;
  ssd: string;
  cfu_ects: number | null;
  workload_hours: number | null;
  academic_year: number | null;
  semester: number | null;
  taf_or_category: UniCategory | null;
  is_mandatory: boolean;
  teacher_name: string;
  is_active: boolean;
}

export function draftOfCourse(course: UniCourse | null): CourseDraft {
  return {
    code: course?.code ?? '',
    name: course?.name ?? '',
    ssd: course?.ssd ?? '',
    cfu_ects: course?.cfu_ects ?? 6,
    workload_hours: course?.workload_hours ?? null,
    academic_year: course?.academic_year ?? 1,
    semester: course?.semester ?? 1,
    taf_or_category: course?.taf_or_category ?? null,
    is_mandatory: course?.is_mandatory ?? true,
    teacher_name: course?.teacher_name ?? '',
    is_active: course?.is_active ?? true,
  };
}

/** The workload must be 25-30 hours per credit (the API default is 25 for CFU and 30 for ECTS when it is left empty). */
export function workloadValid(credits: number | null, hours: number | null): boolean {
  if (hours === null) {
    return true;
  }
  if (credits === null || credits < 1) {
    return false;
  }
  const perCredit = hours / credits;
  return perCredit >= 25 && perCredit <= 30;
}

export function isCourseDraftValid(draft: CourseDraft): boolean {
  return (
    draft.code.trim() !== '' &&
    draft.name.trim() !== '' &&
    draft.taf_or_category !== null &&
    draft.cfu_ects !== null &&
    draft.cfu_ects >= 1 &&
    draft.cfu_ects <= 60 &&
    workloadValid(draft.cfu_ects, draft.workload_hours)
  );
}

export function payloadOfCourse(programId: string, draft: CourseDraft): UniCoursePayload | null {
  if (!isCourseDraftValid(draft)) {
    return null;
  }
  return {
    degree_program_id: programId,
    code: draft.code.trim(),
    name: draft.name.trim(),
    ssd: blankToNull(draft.ssd),
    cfu_ects: draft.cfu_ects as number,
    workload_hours: draft.workload_hours,
    academic_year: draft.academic_year ?? 1,
    semester: draft.semester ?? 1,
    taf_or_category: draft.taf_or_category as UniCategory,
    is_mandatory: draft.is_mandatory,
    teacher_name: blankToNull(draft.teacher_name),
    is_active: draft.is_active,
  };
}

/** Modal form of a course of the catalog. */
@Component({
  selector: 'app-uni-course-form',
  imports: [
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSwitchModule,
    TranslatePipe,
    UniFeedbackComponent,
  ],
  styleUrl: './university.scss',
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="(course() === null ? 'UNI.UI.courses.create' : 'UNI.UI.courses.edit') | translate"
      [nzFooter]="footer"
      nzWidth="720px"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <app-uni-feedback [feedback]="feedback()"></app-uni-feedback>
        <div class="form-grid">
          <label class="field" for="uni-c-code">
            <span>{{ 'UNI.UI.field.code' | translate }}</span>
            <input
              nz-input
              id="uni-c-code"
              data-test="c-code"
              [ngModel]="draft().code"
              (ngModelChange)="patch({ code: $event })"
            />
          </label>
          <label class="field wide" for="uni-c-name">
            <span>{{ 'UNI.UI.field.name' | translate }}</span>
            <input
              nz-input
              id="uni-c-name"
              data-test="c-name"
              [ngModel]="draft().name"
              (ngModelChange)="patch({ name: $event })"
            />
          </label>
          <label class="field" for="uni-c-category">
            <span>{{ 'UNI.UI.field.category' | translate }}</span>
            <nz-select
              nzId="uni-c-category"
              data-test="c-category"
              [ngModel]="draft().taf_or_category"
              (ngModelChange)="patch({ taf_or_category: $event })"
            >
              @for (item of categories(); track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'UNI.V.CATEGORY.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="uni-c-credits">
            <span>{{ 'UNI.UI.field.credits' | translate }}</span>
            <input
              nz-input
              id="uni-c-credits"
              data-test="c-credits"
              type="number"
              min="1"
              max="60"
              [ngModel]="draft().cfu_ects"
              (ngModelChange)="patch({ cfu_ects: $event })"
            />
          </label>
          <label class="field" for="uni-c-hours">
            <span>{{ 'UNI.UI.field.workloadHours' | translate }}</span>
            <input
              nz-input
              id="uni-c-hours"
              type="number"
              min="1"
              [ngModel]="draft().workload_hours"
              (ngModelChange)="patch({ workload_hours: $event })"
            />
          </label>
          <label class="field" for="uni-c-ssd">
            <span>{{ 'UNI.UI.field.ssd' | translate }}</span>
            <input
              nz-input
              id="uni-c-ssd"
              [ngModel]="draft().ssd"
              (ngModelChange)="patch({ ssd: $event })"
            />
          </label>
          <label class="field" for="uni-c-year">
            <span>{{ 'UNI.UI.field.studyYear' | translate }}</span>
            <input
              nz-input
              id="uni-c-year"
              type="number"
              min="1"
              max="8"
              [ngModel]="draft().academic_year"
              (ngModelChange)="patch({ academic_year: $event })"
            />
          </label>
          <label class="field" for="uni-c-semester">
            <span>{{ 'UNI.UI.field.semester' | translate }}</span>
            <input
              nz-input
              id="uni-c-semester"
              type="number"
              min="1"
              max="2"
              [ngModel]="draft().semester"
              (ngModelChange)="patch({ semester: $event })"
            />
          </label>
          <label class="field" for="uni-c-teacher">
            <span>{{ 'UNI.UI.field.teacher' | translate }}</span>
            <input
              nz-input
              id="uni-c-teacher"
              [ngModel]="draft().teacher_name"
              (ngModelChange)="patch({ teacher_name: $event })"
            />
          </label>
          <label class="field" for="uni-c-mandatory">
            <span>{{ 'UNI.UI.field.mandatory' | translate }}</span>
            <nz-switch
              nzId="uni-c-mandatory"
              [ngModel]="draft().is_mandatory"
              (ngModelChange)="patch({ is_mandatory: $event })"
            ></nz-switch>
          </label>
        </div>
        @if (!workloadOk()) {
          <p class="hint" data-test="workload-hint">
            {{ 'UNI.UI.courses.workloadHint' | translate }}
          </p>
        }
      </ng-container>
    </nz-modal>

    <ng-template #footer>
      <button nz-button (click)="closed.emit()">{{ 'UNI.UI.action.cancel' | translate }}</button>
      <button
        nz-button
        nzType="primary"
        data-test="c-save"
        [disabled]="!valid()"
        [nzLoading]="saving()"
        (click)="submit()"
      >
        {{ 'UNI.UI.action.save' | translate }}
      </button>
    </ng-template>
  `,
})
export class UniCourseFormComponent {
  readonly open = input.required<boolean>();
  readonly program = input.required<UniProgram>();
  readonly course = input<UniCourse | null>(null);
  readonly saving = input(false);
  readonly feedback = input<UniFeedback | null>(null);
  readonly save = output<UniCoursePayload>();
  readonly closed = output<void>();

  protected readonly draft = linkedSignal<{ open: boolean; course: UniCourse | null }, CourseDraft>(
    {
      source: () => ({ open: this.open(), course: this.course() }),
      computation: (source) => draftOfCourse(source.course),
    },
  );
  protected readonly valid = computed(() => isCourseDraftValid(this.draft()));
  protected readonly workloadOk = computed(() =>
    workloadValid(this.draft().cfu_ects, this.draft().workload_hours),
  );
  protected readonly categories = computed(() => categoriesOf(this.program().jurisdiction));

  protected patch(partial: Partial<CourseDraft>): void {
    this.draft.set({ ...this.draft(), ...partial });
  }

  protected submit(): void {
    const payload = payloadOfCourse(this.program().id, this.draft());
    if (payload !== null) {
      this.save.emit(payload);
    }
  }
}
