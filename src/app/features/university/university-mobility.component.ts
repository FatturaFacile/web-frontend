import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  UNI_ECTS_GRADES,
  UNI_MOBILITY_PROGRAMMES,
  UniEctsGrade,
  UniMobility,
  UniMobilityPayload,
  UniMobilityProgramme,
  UniTor,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { UniCareerPickerComponent } from './university-career-picker.component';
import { UniFeedbackComponent } from './university-feedback.component';
import { UniMobilityStore, UniPersonaStore } from './university.stores';
import {
  academicYearOf,
  academicYearOptions,
  blankToNull,
  feedbackOf,
  isAcademicYear,
  UniFeedback,
} from './university.util';

export interface HostCourseDraft {
  code: string;
  name: string;
  ects: number | null;
  home_course_id: string | null;
}

export interface MobilityDraft {
  programme: UniMobilityProgramme;
  host_institution_name: string;
  host_country: string;
  academic_year: string;
  semester: number;
  start_date: string;
  end_date: string;
  courses: HostCourseDraft[];
}

export function newMobilityDraft(now: Date = new Date()): MobilityDraft {
  return {
    programme: 'ERASMUS_PLUS',
    host_institution_name: '',
    host_country: '',
    academic_year: academicYearOf(now),
    semester: 1,
    start_date: '',
    end_date: '',
    courses: [{ code: '', name: '', ects: null, home_course_id: null }],
  };
}

/** The learning agreement of a valid draft: every host course is mapped to a home course and has unique codes. */
export function payloadOfMobility(draft: MobilityDraft): UniMobilityPayload | null {
  const codes = draft.courses.map((course) => course.code.trim());
  if (
    draft.host_institution_name.trim() === '' ||
    draft.host_country.trim().length !== 2 ||
    !isAcademicYear(draft.academic_year) ||
    draft.courses.length === 0 ||
    new Set(codes).size !== codes.length ||
    (draft.start_date !== '' && draft.end_date !== '' && draft.end_date < draft.start_date)
  ) {
    return null;
  }
  for (const course of draft.courses) {
    if (
      course.code.trim() === '' ||
      course.name.trim() === '' ||
      course.ects === null ||
      course.ects <= 0 ||
      course.home_course_id === null
    ) {
      return null;
    }
  }
  return {
    programme: draft.programme,
    host_institution_name: draft.host_institution_name.trim(),
    host_country: draft.host_country.trim().toUpperCase(),
    academic_year: draft.academic_year,
    semester: draft.semester,
    ola: {
      start_date: blankToNull(draft.start_date),
      end_date: blankToNull(draft.end_date),
      host_courses: draft.courses.map((course) => ({
        code: course.code.trim(),
        name: course.name.trim(),
        ects: course.ects as number,
      })),
      mappings: draft.courses.map((course) => ({
        host_code: course.code.trim(),
        home_course_id: course.home_course_id as string,
      })),
    },
  };
}

export interface TorRow {
  host_code: string;
  ects: number | null;
  ects_grade: UniEctsGrade | null;
}

/** The transcript of records of the host: one row per host course of the agreement. */
export function torOf(
  rows: readonly TorRow[],
  names: Readonly<Record<string, string>>,
): UniTor | null {
  if (
    rows.length === 0 ||
    rows.some((row) => row.ects === null || row.ects <= 0 || row.ects_grade === null)
  ) {
    return null;
  }
  return {
    courses: rows.map((row) => ({
      host_code: row.host_code,
      name: names[row.host_code] ?? null,
      ects: row.ects as number,
      ects_grade: row.ects_grade as UniEctsGrade,
    })),
  };
}

export function torRowsOf(agreement: UniMobility): TorRow[] {
  return agreement.ola_learning_agreement_json.host_courses.map((course) => ({
    host_code: course.code,
    ects: course.ects,
    ects_grade: null,
  }));
}

/** Erasmus+ and SEMP mobility: the learning agreement (OLA) workflow, the host transcript of records and the ECTS grade conversion. */
@Component({
  selector: 'app-uni-mobility',
  imports: [
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    UniCareerPickerComponent,
    UniFeedbackComponent,
  ],
  providers: [UniMobilityStore],
  styleUrl: './university.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.UNIVERSITY_MOBILITY' | translate"
      [subtitle]="'UNI.UI.mobility.subtitle' | translate"
    ></app-page-header>
    <div class="toolbar">
      <app-uni-career-picker></app-uni-career-picker>
      <span class="spacer"></span>
      @if (persona.careerId() !== null) {
        <button nz-button nzType="primary" data-test="new-mobility" (click)="openForm()">
          {{ 'UNI.UI.mobility.propose' | translate }}
        </button>
      }
    </div>
    <app-uni-feedback [feedback]="feedback()" (dismissed)="feedback.set(null)"></app-uni-feedback>

    <nz-table
      #table
      nzSize="small"
      data-test="agreements"
      [nzFrontPagination]="false"
      [nzData]="store.items()"
      [nzLoading]="store.loading()"
    >
      <thead>
        <tr>
          <th>{{ 'UNI.UI.field.programme' | translate }}</th>
          <th>{{ 'UNI.UI.mobility.host' | translate }}</th>
          <th>{{ 'UNI.UI.field.academicYear' | translate }}</th>
          <th>{{ 'UNI.UI.field.status' | translate }}</th>
          <th>{{ 'UNI.UI.field.actions' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (agreement of table.data; track agreement.id) {
          <tr [attr.data-test]="'agreement-' + agreement.id">
            <td>{{ 'UNI.V.MOBILITY_PROGRAMME.' + agreement.programme | translate }}</td>
            <td>{{ agreement.host_institution_name }} ({{ agreement.host_country }})</td>
            <td>{{ agreement.academic_year }} / {{ agreement.semester }}</td>
            <td>
              <nz-tag>{{ 'UNI.V.MOBILITY_STATUS.' + agreement.status | translate }}</nz-tag>
              @if (agreement.rejection_reason !== null) {
                <span class="hint">{{ agreement.rejection_reason }}</span>
              }
            </td>
            <td>
              <div class="row-actions">
                @if (agreement.status === 'draft' || agreement.status === 'rejected') {
                  <button
                    nz-button
                    nzSize="small"
                    [attr.data-test]="'submit-' + agreement.id"
                    (click)="submit(agreement)"
                  >
                    {{ 'UNI.UI.action.submit' | translate }}
                  </button>
                }
                @if (persona.registrar() && agreement.status === 'submitted') {
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    [attr.data-test]="'approve-' + agreement.id"
                    (click)="approve(agreement)"
                  >
                    {{ 'UNI.UI.action.approve' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    [attr.data-test]="'reject-' + agreement.id"
                    (click)="askReject(agreement)"
                  >
                    {{ 'UNI.UI.action.reject' | translate }}
                  </button>
                }
                @if (
                  persona.registrar() &&
                  (agreement.status === 'approved' || agreement.status === 'ongoing')
                ) {
                  <button
                    nz-button
                    nzSize="small"
                    [attr.data-test]="'tor-' + agreement.id"
                    (click)="openTor(agreement)"
                  >
                    {{ 'UNI.UI.mobility.tor' | translate }}
                  </button>
                }
                @if (persona.registrar() && agreement.status === 'ongoing') {
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    [attr.data-test]="'recognize-' + agreement.id"
                    (click)="recognize(agreement)"
                  >
                    {{ 'UNI.UI.mobility.recognize' | translate }}
                  </button>
                }
              </div>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    @if (store.recognition(); as result) {
      <h3 class="section-title">{{ 'UNI.UI.mobility.result' | translate }}</h3>
      <nz-table
        nzSize="small"
        data-test="recognition"
        [nzFrontPagination]="false"
        [nzData]="result.recognized"
      >
        <thead>
          <tr>
            <th>{{ 'UNI.UI.mobility.hostCourse' | translate }}</th>
            <th>{{ 'UNI.UI.mobility.homeCourse' | translate }}</th>
            <th>{{ 'UNI.UI.mobility.ectsGrade' | translate }}</th>
            <th class="num">{{ 'UNI.UI.field.grade' | translate }}</th>
            <th class="num">{{ 'UNI.UI.field.credits' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of result.recognized; track row.host_code) {
            <tr>
              <td>{{ row.host_code }}</td>
              <td>{{ row.home_code }}</td>
              <td>{{ 'UNI.V.ECTS_GRADE.' + row.ects_grade | translate }}</td>
              <td class="num">{{ row.grade }}</td>
              <td class="num">{{ row.credits }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
      @for (row of result.skipped; track row.host_code) {
        <p class="hint" data-test="skipped">
          {{ row.host_code }}: {{ 'UNI.UI.mobility.skipped.' + row.reason | translate }}
        </p>
      }
    }

    <nz-modal
      [nzVisible]="formOpen()"
      [nzTitle]="'UNI.UI.mobility.propose' | translate"
      [nzFooter]="formFooter"
      nzWidth="900px"
      (nzOnCancel)="formOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <app-uni-feedback [feedback]="formFeedback()"></app-uni-feedback>
        <div class="form-grid">
          <label class="field" for="uni-m-programme">
            <span>{{ 'UNI.UI.field.programme' | translate }}</span>
            <nz-select
              nzId="uni-m-programme"
              data-test="m-programme"
              [ngModel]="draft().programme"
              (ngModelChange)="patch({ programme: $event })"
            >
              @for (item of programmes; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'UNI.V.MOBILITY_PROGRAMME.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field wide" for="uni-m-host"
            ><span>{{ 'UNI.UI.mobility.host' | translate }}</span
            ><input
              nz-input
              id="uni-m-host"
              data-test="m-host"
              [ngModel]="draft().host_institution_name"
              (ngModelChange)="patch({ host_institution_name: $event })"
          /></label>
          <label class="field" for="uni-m-country"
            ><span>{{ 'UNI.UI.field.country' | translate }}</span
            ><input
              nz-input
              id="uni-m-country"
              maxlength="2"
              data-test="m-country"
              [ngModel]="draft().host_country"
              (ngModelChange)="patch({ host_country: $event })"
          /></label>
          <label class="field" for="uni-m-year">
            <span>{{ 'UNI.UI.field.academicYear' | translate }}</span>
            <nz-select
              nzId="uni-m-year"
              [ngModel]="draft().academic_year"
              (ngModelChange)="patch({ academic_year: $event })"
            >
              @for (item of years; track item) {
                <nz-option [nzValue]="item" [nzLabel]="item"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="uni-m-semester"
            ><span>{{ 'UNI.UI.field.semester' | translate }}</span
            ><input
              nz-input
              id="uni-m-semester"
              type="number"
              min="1"
              max="2"
              [ngModel]="draft().semester"
              (ngModelChange)="patch({ semester: $event })"
          /></label>
          <label class="field" for="uni-m-start"
            ><span>{{ 'UNI.UI.mobility.start' | translate }}</span
            ><input
              nz-input
              id="uni-m-start"
              type="date"
              [ngModel]="draft().start_date"
              (ngModelChange)="patch({ start_date: $event })"
          /></label>
          <label class="field" for="uni-m-end"
            ><span>{{ 'UNI.UI.mobility.end' | translate }}</span
            ><input
              nz-input
              id="uni-m-end"
              type="date"
              [ngModel]="draft().end_date"
              (ngModelChange)="patch({ end_date: $event })"
          /></label>
        </div>
        <h4 class="section-title">{{ 'UNI.UI.mobility.ola' | translate }}</h4>
        <p class="hint">{{ 'UNI.UI.mobility.olaHint' | translate }}</p>
        @for (course of draft().courses; track $index) {
          <div class="toolbar" [attr.data-test]="'ola-row-' + $index">
            <label class="field" [for]="'uni-o-code-' + $index"
              ><span>{{ 'UNI.UI.mobility.hostCode' | translate }}</span
              ><input
                nz-input
                [id]="'uni-o-code-' + $index"
                [attr.data-test]="'o-code-' + $index"
                [ngModel]="course.code"
                (ngModelChange)="patchCourse($index, { code: $event })"
            /></label>
            <label class="field" [for]="'uni-o-name-' + $index"
              ><span>{{ 'UNI.UI.field.name' | translate }}</span
              ><input
                nz-input
                [id]="'uni-o-name-' + $index"
                [ngModel]="course.name"
                (ngModelChange)="patchCourse($index, { name: $event })"
            /></label>
            <label class="field" [for]="'uni-o-ects-' + $index"
              ><span>ECTS</span
              ><input
                nz-input
                [id]="'uni-o-ects-' + $index"
                type="number"
                min="0.5"
                step="0.5"
                [ngModel]="course.ects"
                (ngModelChange)="patchCourse($index, { ects: $event })"
            /></label>
            <label class="field" [for]="'uni-o-home-' + $index">
              <span>{{ 'UNI.UI.mobility.homeCourse' | translate }}</span>
              <nz-select
                [nzId]="'uni-o-home-' + $index"
                nzShowSearch
                [ngModel]="course.home_course_id"
                (ngModelChange)="patchCourse($index, { home_course_id: $event })"
              >
                @for (home of store.courses(); track home.id) {
                  <nz-option
                    [nzValue]="home.id"
                    [nzLabel]="home.code + ' · ' + home.name"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <button
              nz-button
              nzDanger
              type="button"
              [disabled]="draft().courses.length === 1"
              (click)="removeCourse($index)"
            >
              {{ 'UNI.UI.action.remove' | translate }}
            </button>
          </div>
        }
        <button nz-button type="button" data-test="add-host-course" (click)="addCourse()">
          {{ 'UNI.UI.mobility.addCourse' | translate }}
        </button>
      </ng-container>
    </nz-modal>
    <ng-template #formFooter>
      <button nz-button (click)="formOpen.set(false)">
        {{ 'UNI.UI.action.cancel' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="m-save"
        [disabled]="payload() === null"
        (click)="propose()"
      >
        {{ 'UNI.UI.action.save' | translate }}
      </button>
    </ng-template>

    <nz-modal
      [nzVisible]="torTarget() !== null"
      [nzTitle]="'UNI.UI.mobility.tor' | translate"
      [nzFooter]="torFooter"
      nzWidth="700px"
      (nzOnCancel)="torTarget.set(null)"
    >
      <ng-container *nzModalContent>
        <app-uni-feedback [feedback]="formFeedback()"></app-uni-feedback>
        <p class="hint">{{ 'UNI.UI.mobility.torHint' | translate }}</p>
        @for (row of torRows(); track row.host_code; let index = $index) {
          <div class="toolbar">
            <span class="field"
              ><span>{{ 'UNI.UI.mobility.hostCode' | translate }}</span
              ><strong>{{ row.host_code }}</strong></span
            >
            <label class="field" [for]="'uni-t-ects-' + index"
              ><span>ECTS</span
              ><input
                nz-input
                [id]="'uni-t-ects-' + index"
                type="number"
                min="0.5"
                step="0.5"
                [ngModel]="row.ects"
                (ngModelChange)="patchTor(index, { ects: $event })"
            /></label>
            <label class="field" [for]="'uni-t-grade-' + index">
              <span>{{ 'UNI.UI.mobility.ectsGrade' | translate }}</span>
              <nz-select
                [nzId]="'uni-t-grade-' + index"
                [attr.data-test]="'tor-grade-' + index"
                [ngModel]="row.ects_grade"
                (ngModelChange)="patchTor(index, { ects_grade: $event })"
              >
                @for (grade of ectsGrades; track grade) {
                  <nz-option
                    [nzValue]="grade"
                    [nzLabel]="'UNI.V.ECTS_GRADE.' + grade | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
          </div>
        }
      </ng-container>
    </nz-modal>
    <ng-template #torFooter>
      <button nz-button (click)="torTarget.set(null)">
        {{ 'UNI.UI.action.cancel' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="tor-save"
        [disabled]="tor() === null"
        (click)="saveTor()"
      >
        {{ 'UNI.UI.action.save' | translate }}
      </button>
    </ng-template>

    <nz-modal
      [nzVisible]="rejecting() !== null"
      [nzTitle]="'UNI.UI.plans.rejectTitle' | translate"
      [nzFooter]="rejectFooter"
      (nzOnCancel)="rejecting.set(null)"
    >
      <ng-container *nzModalContent>
        <label class="field" for="uni-mob-reason"
          ><span>{{ 'UNI.UI.field.reason' | translate }}</span
          ><textarea
            nz-input
            id="uni-mob-reason"
            rows="3"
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
export class UniMobilityComponent {
  protected readonly store = inject(UniMobilityStore);
  protected readonly persona = inject(UniPersonaStore);
  protected readonly programmes = UNI_MOBILITY_PROGRAMMES;
  protected readonly ectsGrades = UNI_ECTS_GRADES;
  protected readonly years = academicYearOptions();
  protected readonly feedback = signal<UniFeedback | null>(null);
  protected readonly formFeedback = signal<UniFeedback | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly draft = signal<MobilityDraft>(newMobilityDraft());
  protected readonly payload = computed(() => payloadOfMobility(this.draft()));
  protected readonly torTarget = signal<UniMobility | null>(null);
  protected readonly torRows = signal<TorRow[]>([]);
  protected readonly tor = computed(() => {
    const names: Record<string, string> = {};
    for (const course of this.torTarget()?.ola_learning_agreement_json.host_courses ?? []) {
      names[course.code] = course.name;
    }
    return torOf(this.torRows(), names);
  });
  protected readonly rejecting = signal<UniMobility | null>(null);
  protected readonly reason = signal('');

  constructor() {
    void this.persona.load();
    effect(() => {
      const careerId = this.persona.careerId();
      const loaded = this.persona.loaded();
      if (loaded) {
        untracked(() => void this.store.load(careerId));
      }
    });
  }

  protected patch(partial: Partial<MobilityDraft>): void {
    this.draft.set({ ...this.draft(), ...partial });
  }

  protected patchCourse(index: number, partial: Partial<HostCourseDraft>): void {
    this.patch({
      courses: this.draft().courses.map((course, position) =>
        position === index ? { ...course, ...partial } : course,
      ),
    });
  }

  protected addCourse(): void {
    this.patch({
      courses: [...this.draft().courses, { code: '', name: '', ects: null, home_course_id: null }],
    });
  }

  protected removeCourse(index: number): void {
    this.patch({ courses: this.draft().courses.filter((_, position) => position !== index) });
  }

  protected openForm(): void {
    this.draft.set(newMobilityDraft());
    this.formFeedback.set(null);
    this.formOpen.set(true);
  }

  protected async propose(): Promise<void> {
    const careerId = this.persona.careerId();
    const payload = this.payload();
    if (careerId === null || payload === null) {
      return;
    }
    const outcome = await this.store.propose(careerId, payload);
    this.formFeedback.set(outcome.ok ? null : feedbackOf(outcome, ''));
    if (outcome.ok) {
      this.formOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'UNI.MSG.mobility_saved'));
    }
  }

  protected async submit(agreement: UniMobility): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.submit(agreement.id), 'UNI.MSG.mobility_submitted'),
    );
  }

  protected async approve(agreement: UniMobility): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.approve(agreement.id), 'UNI.MSG.mobility_approved'),
    );
  }

  protected askReject(agreement: UniMobility): void {
    this.reason.set('');
    this.rejecting.set(agreement);
  }

  protected async reject(): Promise<void> {
    const agreement = this.rejecting();
    if (agreement !== null) {
      this.feedback.set(
        feedbackOf(
          await this.store.reject(agreement.id, this.reason().trim()),
          'UNI.MSG.mobility_rejected',
        ),
      );
      this.rejecting.set(null);
    }
  }

  protected openTor(agreement: UniMobility): void {
    this.torRows.set(torRowsOf(agreement));
    this.formFeedback.set(null);
    this.torTarget.set(agreement);
  }

  protected patchTor(index: number, partial: Partial<TorRow>): void {
    this.torRows.update((rows) =>
      rows.map((row, position) => (position === index ? { ...row, ...partial } : row)),
    );
  }

  protected async saveTor(): Promise<void> {
    const agreement = this.torTarget();
    const tor = this.tor();
    if (agreement === null || tor === null) {
      return;
    }
    const outcome = await this.store.ingestTor(agreement.id, tor);
    this.formFeedback.set(outcome.ok ? null : feedbackOf(outcome, ''));
    if (outcome.ok) {
      this.torTarget.set(null);
      this.feedback.set(feedbackOf(outcome, 'UNI.MSG.tor_saved'));
    }
  }

  protected async recognize(agreement: UniMobility): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.recognize(agreement.id), 'UNI.MSG.mobility_recognized'),
    );
  }
}
