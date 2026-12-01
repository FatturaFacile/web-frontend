import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  UNI_SESSION_STATUSES,
  UniBooking,
  UniCommissionMember,
  UniExamSession,
  UniSessionPayload,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { UniFeedbackComponent } from './university-feedback.component';
import { UniExamsStore } from './university.stores';
import {
  academicYearOf,
  blankToNull,
  decisionsComplete,
  feedbackOf,
  GradeDraft,
  gradeEntriesOf,
  gradeBounds,
  isAcademicYear,
  scaleOfCategory,
  toLocalInput,
  UniFeedback,
} from './university.util';

export interface SessionDraft {
  course_module_id: string | null;
  academic_year: string;
  session_name: string;
  exam_date: string;
  room: string;
  commission_president_id: string;
  members: UniCommissionMember[];
  decision_window_days: number | null;
}

export function draftOfSession(
  session: UniExamSession | null,
  now: Date = new Date(),
): SessionDraft {
  return {
    course_module_id: session?.course_module_id ?? null,
    academic_year: session?.academic_year ?? academicYearOf(now),
    session_name: session?.session_name ?? '',
    exam_date: toLocalInput(session?.exam_date),
    room: session?.room ?? '',
    commission_president_id: session?.commission_president_id ?? '',
    members: (session?.commission_members_json ?? []).map((member) => ({ ...member })),
    decision_window_days: session?.decision_window_days ?? null,
  };
}

export function payloadOfSession(draft: SessionDraft): UniSessionPayload | null {
  if (
    draft.course_module_id === null ||
    draft.session_name.trim() === '' ||
    draft.exam_date === '' ||
    !isAcademicYear(draft.academic_year) ||
    draft.members.some((member) => member.name.trim() === '') ||
    (draft.decision_window_days !== null &&
      (draft.decision_window_days < 1 || draft.decision_window_days > 60))
  ) {
    return null;
  }
  const president = blankToNull(draft.commission_president_id);
  if (president !== null && !/^[0-9a-f-]{36}$/i.test(president)) {
    return null;
  }
  return {
    course_module_id: draft.course_module_id,
    academic_year: draft.academic_year,
    session_name: draft.session_name.trim(),
    exam_date: new Date(draft.exam_date).toISOString(),
    room: blankToNull(draft.room),
    commission_president_id: president,
    commission_members: draft.members.map((member) => ({
      name: member.name.trim(),
      role: blankToNull(member.role ?? ''),
      user_id: null,
    })),
    decision_window_days: draft.decision_window_days,
  };
}

/** Teacher console: exam sessions, grade entry (18-30L or 1.0-6.0), publication, the student decisions and the FEQ signature of the minutes. */
@Component({
  selector: 'app-uni-exams',
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    UniFeedbackComponent,
  ],
  providers: [UniExamsStore],
  styleUrl: './university.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.UNIVERSITY_EXAMS' | translate"
      [subtitle]="'UNI.UI.exams.subtitle' | translate"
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
      <label class="field" for="uni-ex-status">
        <span>{{ 'UNI.UI.field.status' | translate }}</span>
        <nz-select
          nzId="uni-ex-status"
          nzAllowClear
          [nzPlaceHolder]="'UNI.UI.filter.all' | translate"
          [ngModel]="statusFilter()"
          (ngModelChange)="onStatus($event)"
        >
          @for (item of statuses; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'UNI.V.SESSION_STATUS.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      <button nz-button nzType="primary" data-test="new-session" (click)="openForm(null)">
        {{ 'UNI.UI.exams.create' | translate }}
      </button>
    </div>

    <nz-table
      #table
      nzSize="small"
      data-test="sessions"
      [nzFrontPagination]="false"
      [nzData]="store.items()"
      [nzLoading]="store.loading()"
    >
      <thead>
        <tr>
          <th>{{ 'UNI.UI.field.course' | translate }}</th>
          <th>{{ 'UNI.UI.exams.sessionName' | translate }}</th>
          <th>{{ 'UNI.UI.field.date' | translate }}</th>
          <th>{{ 'UNI.UI.field.room' | translate }}</th>
          <th>{{ 'UNI.UI.field.status' | translate }}</th>
          <th>{{ 'UNI.UI.field.actions' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (session of table.data; track session.id) {
          <tr [attr.data-test]="'session-' + session.id">
            <td>{{ session.course?.code }} {{ session.course?.name }}</td>
            <td>{{ session.session_name }}</td>
            <td>{{ session.exam_date | date: 'short' }}</td>
            <td>{{ session.room ?? '—' }}</td>
            <td>
              <nz-tag>{{ 'UNI.V.SESSION_STATUS.' + session.status | translate }}</nz-tag>
            </td>
            <td>
              <div class="row-actions">
                <button
                  nz-button
                  nzSize="small"
                  nzType="primary"
                  [attr.data-test]="'open-' + session.id"
                  (click)="open(session)"
                >
                  {{ 'UNI.UI.exams.console' | translate }}
                </button>
                @if (session.status === 'open_booking' || session.status === 'closed_booking') {
                  <button nz-button nzSize="small" (click)="openForm(session)">
                    {{ 'UNI.UI.action.edit' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    nz-popconfirm
                    [nzPopconfirmTitle]="'UNI.UI.action.confirmDelete' | translate"
                    (nzOnConfirm)="remove(session)"
                  >
                    {{ 'UNI.UI.action.delete' | translate }}
                  </button>
                }
                @if (session.status === 'open_booking') {
                  <button nz-button nzSize="small" (click)="closeBooking(session)">
                    {{ 'UNI.UI.exams.closeBooking' | translate }}
                  </button>
                }
              </div>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    @if (store.active(); as session) {
      <nz-card
        class="feedback"
        data-test="console"
        [nzTitle]="session.session_name + ' · ' + (session.course?.name ?? '')"
      >
        <p class="hint">
          {{ 'UNI.UI.exams.scaleHint' | translate: { min: bounds().pass, max: bounds().max } }}
        </p>
        <nz-table
          #bookings
          nzSize="small"
          data-test="bookings"
          [nzFrontPagination]="false"
          [nzData]="store.bookings()"
        >
          <thead>
            <tr>
              <th>{{ 'UNI.UI.field.matricola' | translate }}</th>
              <th>{{ 'UNI.UI.field.student' | translate }}</th>
              <th>{{ 'UNI.UI.field.grade' | translate }}</th>
              <th>{{ 'UNI.UI.exams.laude' | translate }}</th>
              <th>{{ 'UNI.UI.exams.absent' | translate }}</th>
              <th>{{ 'UNI.UI.field.status' | translate }}</th>
              <th>{{ 'UNI.UI.exams.decision' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (booking of bookings.data; track booking.id) {
              <tr [attr.data-test]="'booking-' + booking.id">
                <td>{{ booking.student?.matricola_number ?? '—' }}</td>
                <td>{{ booking.student?.last_name }} {{ booking.student?.first_name }}</td>
                <td>
                  @if (gradable(session)) {
                    <input
                      nz-input
                      type="number"
                      step="any"
                      class="grade-input"
                      [attr.data-test]="'grade-' + booking.id"
                      [attr.aria-label]="'UNI.UI.field.grade' | translate"
                      [min]="bounds().min"
                      [max]="bounds().max"
                      [ngModel]="draftOf(booking).grade"
                      (ngModelChange)="setGrade(booking, $event)"
                    />
                    @if (invalid(booking)) {
                      <span class="hint" role="alert" [attr.data-test]="'invalid-' + booking.id">{{
                        'UNI.UI.exams.invalidGrade' | translate
                      }}</span>
                    }
                  } @else {
                    {{ booking.grade_label ?? '—' }}
                  }
                </td>
                <td>
                  @if (gradable(session) && scale() === 'IT_30_110') {
                    <label
                      nz-checkbox
                      [attr.for]="'uni-laude-' + booking.id"
                      [nzId]="'uni-laude-' + booking.id"
                      [attr.data-test]="'laude-' + booking.id"
                      [ngModel]="draftOf(booking).cum_laude"
                      (ngModelChange)="setLaude(booking, $event)"
                      >30L</label
                    >
                  } @else if (booking.cum_laude) {
                    <nz-tag nzColor="gold">30L</nz-tag>
                  }
                </td>
                <td>
                  @if (gradable(session)) {
                    <label
                      nz-checkbox
                      [attr.for]="'uni-absent-' + booking.id"
                      [nzId]="'uni-absent-' + booking.id"
                      [attr.data-test]="'absent-' + booking.id"
                      [ngModel]="draftOf(booking).absent"
                      (ngModelChange)="setAbsent(booking, $event)"
                      >{{ 'UNI.UI.exams.absent' | translate }}</label
                    >
                  }
                </td>
                <td>
                  <nz-tag>{{
                    'UNI.V.BOOKING_STATUS.' + booking.booking_status | translate
                  }}</nz-tag>
                </td>
                <td>
                  @if (booking.is_passed === true) {
                    <nz-tag [nzColor]="booking.student_decision === 'rejected' ? 'red' : 'green'">{{
                      'UNI.V.STUDENT_DECISION.' + booking.student_decision | translate
                    }}</nz-tag>
                    @if (
                      booking.student_decision === 'pending' &&
                      booking.decision_deadline_at !== null
                    ) {
                      <span class="hint">{{ booking.decision_deadline_at | date: 'short' }}</span>
                    }
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>

        <div class="row-actions">
          @if (gradable(session)) {
            <button
              nz-button
              data-test="save-grades"
              [disabled]="entries() === null"
              [nzLoading]="working()"
              (click)="saveGrades(session)"
            >
              {{ 'UNI.UI.exams.saveGrades' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              data-test="publish"
              [disabled]="!allGraded()"
              [nzLoading]="working()"
              (click)="publish(session)"
            >
              {{ 'UNI.UI.exams.publish' | translate }}
            </button>
          }
          @if (session.status === 'grades_published') {
            <button nz-button data-test="silent-consent" (click)="silentConsent(session)">
              {{ 'UNI.UI.exams.silentConsent' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              data-test="sign"
              [disabled]="!canSign()"
              (click)="openSign()"
            >
              {{ 'UNI.UI.exams.signAndSeal' | translate }}
            </button>
          }
          @if (session.status === 'minutes_closed_feq') {
            <button nz-button data-test="verify" (click)="verify(session)">
              {{ 'UNI.UI.exams.verifySeal' | translate }}
            </button>
            @if (store.sealValid() !== null) {
              <nz-tag data-test="seal-result" [nzColor]="store.sealValid() ? 'green' : 'red'">{{
                (store.sealValid() ? 'UNI.UI.exams.sealValid' : 'UNI.UI.exams.sealInvalid')
                  | translate
              }}</nz-tag>
            }
            <span class="hint">SHA-256 {{ session.feq_signature_hash }}</span>
          }
        </div>
      </nz-card>
    }

    <nz-modal
      [nzVisible]="formOpen()"
      [nzTitle]="(editing() === null ? 'UNI.UI.exams.create' : 'UNI.UI.exams.edit') | translate"
      [nzFooter]="formFooter"
      nzWidth="760px"
      (nzOnCancel)="formOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <app-uni-feedback [feedback]="formFeedback()"></app-uni-feedback>
        <div class="form-grid">
          <label class="field wide" for="uni-s-course">
            <span>{{ 'UNI.UI.field.course' | translate }}</span>
            <nz-select
              nzId="uni-s-course"
              nzShowSearch
              data-test="s-course"
              [ngModel]="draft().course_module_id"
              (ngModelChange)="patch({ course_module_id: $event })"
            >
              @for (course of store.courses(); track course.id) {
                <nz-option
                  [nzValue]="course.id"
                  [nzLabel]="course.code + ' · ' + course.name"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="uni-s-name"
            ><span>{{ 'UNI.UI.exams.sessionName' | translate }}</span
            ><input
              nz-input
              id="uni-s-name"
              data-test="s-name"
              [ngModel]="draft().session_name"
              (ngModelChange)="patch({ session_name: $event })"
          /></label>
          <label class="field" for="uni-s-year"
            ><span>{{ 'UNI.UI.field.academicYear' | translate }}</span
            ><input
              nz-input
              id="uni-s-year"
              [ngModel]="draft().academic_year"
              (ngModelChange)="patch({ academic_year: $event })"
          /></label>
          <label class="field" for="uni-s-date"
            ><span>{{ 'UNI.UI.field.date' | translate }}</span
            ><input
              nz-input
              id="uni-s-date"
              data-test="s-date"
              type="datetime-local"
              [ngModel]="draft().exam_date"
              (ngModelChange)="patch({ exam_date: $event })"
          /></label>
          <label class="field" for="uni-s-room"
            ><span>{{ 'UNI.UI.field.room' | translate }}</span
            ><input
              nz-input
              id="uni-s-room"
              [ngModel]="draft().room"
              (ngModelChange)="patch({ room: $event })"
          /></label>
          <label class="field" for="uni-s-window"
            ><span>{{ 'UNI.UI.exams.decisionWindow' | translate }}</span
            ><input
              nz-input
              id="uni-s-window"
              type="number"
              min="1"
              max="60"
              [ngModel]="draft().decision_window_days"
              (ngModelChange)="patch({ decision_window_days: $event })"
          /></label>
          <label class="field" for="uni-s-president"
            ><span>{{ 'UNI.UI.exams.presidentId' | translate }}</span
            ><input
              nz-input
              id="uni-s-president"
              [ngModel]="draft().commission_president_id"
              (ngModelChange)="patch({ commission_president_id: $event })"
          /></label>
        </div>
        <h4 class="section-title">{{ 'UNI.UI.exams.commission' | translate }}</h4>
        @for (member of draft().members; track $index) {
          <div class="toolbar">
            <label class="field" [for]="'uni-m-name-' + $index"
              ><span>{{ 'UNI.UI.field.name' | translate }}</span
              ><input
                nz-input
                [id]="'uni-m-name-' + $index"
                [ngModel]="member.name"
                (ngModelChange)="patchMember($index, { name: $event })"
            /></label>
            <label class="field" [for]="'uni-m-role-' + $index"
              ><span>{{ 'UNI.UI.field.role' | translate }}</span
              ><input
                nz-input
                [id]="'uni-m-role-' + $index"
                [ngModel]="member.role"
                (ngModelChange)="patchMember($index, { role: $event })"
            /></label>
            <button nz-button nzDanger type="button" (click)="removeMember($index)">
              {{ 'UNI.UI.action.remove' | translate }}
            </button>
          </div>
        }
        <button nz-button type="button" data-test="add-member" (click)="addMember()">
          {{ 'UNI.UI.exams.addMember' | translate }}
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
        data-test="s-save"
        [disabled]="payload() === null"
        [nzLoading]="working()"
        (click)="saveSession()"
      >
        {{ 'UNI.UI.action.save' | translate }}
      </button>
    </ng-template>

    <nz-modal
      [nzVisible]="signOpen()"
      [nzTitle]="'UNI.UI.exams.signTitle' | translate"
      [nzFooter]="signFooter"
      (nzOnCancel)="signOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <nz-alert
          class="feedback"
          nzType="warning"
          nzShowIcon
          [nzMessage]="'UNI.UI.exams.signWarning' | translate"
        ></nz-alert>
        <app-uni-feedback [feedback]="formFeedback()"></app-uni-feedback>
        <div class="stack">
          <label class="field" for="uni-sg-name"
            ><span>{{ 'UNI.UI.exams.signerName' | translate }}</span
            ><input
              nz-input
              id="uni-sg-name"
              data-test="sg-name"
              [ngModel]="signer().signer_name"
              (ngModelChange)="patchSigner({ signer_name: $event })"
          /></label>
          <label class="field" for="uni-sg-serial"
            ><span>{{ 'UNI.UI.exams.certificateSerial' | translate }}</span
            ><input
              nz-input
              id="uni-sg-serial"
              data-test="sg-serial"
              [ngModel]="signer().certificate_serial"
              (ngModelChange)="patchSigner({ certificate_serial: $event })"
          /></label>
          <label class="field" for="uni-sg-issuer"
            ><span>{{ 'UNI.UI.exams.certificateIssuer' | translate }}</span
            ><input
              nz-input
              id="uni-sg-issuer"
              data-test="sg-issuer"
              [ngModel]="signer().certificate_issuer"
              (ngModelChange)="patchSigner({ certificate_issuer: $event })"
          /></label>
          <label
            nz-checkbox
            for="uni-sg-confirm"
            nzId="uni-sg-confirm"
            data-test="sg-confirm"
            [ngModel]="signer().confirm"
            (ngModelChange)="patchSigner({ confirm: $event })"
            >{{ 'UNI.UI.exams.signConfirm' | translate }}</label
          >
        </div>
      </ng-container>
    </nz-modal>
    <ng-template #signFooter>
      <button nz-button (click)="signOpen.set(false)">
        {{ 'UNI.UI.action.cancel' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="sg-confirm-button"
        [disabled]="!signerValid()"
        [nzLoading]="working()"
        (click)="sign()"
      >
        {{ 'UNI.UI.exams.signAndSeal' | translate }}
      </button>
    </ng-template>
  `,
})
export class UniExamsComponent implements OnInit {
  protected readonly store = inject(UniExamsStore);
  protected readonly statuses = UNI_SESSION_STATUSES;
  protected readonly feedback = signal<UniFeedback | null>(null);
  protected readonly formFeedback = signal<UniFeedback | null>(null);
  protected readonly working = signal(false);
  protected readonly statusFilter = signal<string | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly signOpen = signal(false);
  protected readonly editing = signal<UniExamSession | null>(null);
  protected readonly draft = signal<SessionDraft>(draftOfSession(null));
  protected readonly grades = signal<Record<string, GradeDraft>>({});
  protected readonly signer = signal({
    signer_name: '',
    certificate_serial: '',
    certificate_issuer: '',
    confirm: false,
  });
  protected readonly payload = computed(() => payloadOfSession(this.draft()));
  protected readonly scale = computed(() =>
    scaleOfCategory(this.store.active()?.course?.taf_or_category ?? 'CORE'),
  );
  protected readonly bounds = computed(() => gradeBounds(this.scale()));
  protected readonly entries = computed(() => gradeEntriesOf(this.scale(), this.grades()));
  protected readonly canSign = computed(() => decisionsComplete(this.store.bookings()));
  protected readonly signerValid = computed(() => {
    const value = this.signer();
    return (
      value.signer_name.trim() !== '' &&
      value.certificate_serial.trim() !== '' &&
      value.certificate_issuer.trim() !== '' &&
      value.confirm
    );
  });

  ngOnInit(): void {
    void this.store.load();
    void this.store.loadCourses();
  }

  protected gradable(session: UniExamSession): boolean {
    return session.status === 'open_booking' || session.status === 'closed_booking';
  }

  protected allGraded(): boolean {
    const bookings = this.store
      .bookings()
      .filter((booking) => booking.booking_status !== 'cancelled');
    return bookings.length > 0 && bookings.every((booking) => booking.booking_status === 'graded');
  }

  protected draftOf(booking: UniBooking): GradeDraft {
    return (
      this.grades()[booking.id] ?? {
        grade: booking.raw_grade,
        cum_laude: booking.cum_laude,
        absent: booking.booking_status === 'graded' && booking.raw_grade === null,
      }
    );
  }

  protected invalid(booking: UniBooking): boolean {
    const draft = this.grades()[booking.id];
    return (
      draft !== undefined &&
      !draft.absent &&
      draft.grade !== null &&
      gradeEntriesOf(this.scale(), { [booking.id]: draft }) === null
    );
  }

  private setDraft(booking: UniBooking, partial: Partial<GradeDraft>): void {
    this.grades.update((grades) => ({
      ...grades,
      [booking.id]: { ...this.draftOf(booking), ...partial },
    }));
  }

  protected setGrade(booking: UniBooking, grade: number | null): void {
    this.setDraft(booking, { grade, absent: false });
  }

  protected setLaude(booking: UniBooking, cum_laude: boolean): void {
    this.setDraft(booking, { cum_laude });
  }

  protected setAbsent(booking: UniBooking, absent: boolean): void {
    this.setDraft(booking, { absent, grade: absent ? null : this.draftOf(booking).grade });
  }

  protected onStatus(value: string | null): void {
    this.statusFilter.set(value);
    void this.store.load({ status: value, page: 1 });
  }

  protected async open(session: UniExamSession): Promise<void> {
    this.grades.set({});
    const outcome = await this.store.open(session);
    this.feedback.set(outcome.ok ? null : feedbackOf(outcome, ''));
  }

  protected openForm(session: UniExamSession | null): void {
    this.editing.set(session);
    this.draft.set(draftOfSession(session));
    this.formFeedback.set(null);
    this.formOpen.set(true);
  }

  protected patch(partial: Partial<SessionDraft>): void {
    this.draft.set({ ...this.draft(), ...partial });
  }

  protected addMember(): void {
    this.patch({ members: [...this.draft().members, { name: '', role: '' }] });
  }

  protected removeMember(index: number): void {
    this.patch({ members: this.draft().members.filter((_, position) => position !== index) });
  }

  protected patchMember(index: number, partial: Partial<UniCommissionMember>): void {
    this.patch({
      members: this.draft().members.map((member, position) =>
        position === index ? { ...member, ...partial } : member,
      ),
    });
  }

  protected async saveSession(): Promise<void> {
    const payload = this.payload();
    if (payload === null) {
      return;
    }
    this.working.set(true);
    const outcome = await this.store.saveSession(this.editing()?.id ?? null, payload);
    this.working.set(false);
    this.formFeedback.set(outcome.ok ? null : feedbackOf(outcome, ''));
    if (outcome.ok) {
      this.formOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'UNI.MSG.session_saved'));
    }
  }

  protected async remove(session: UniExamSession): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.deleteSession(session.id), 'UNI.MSG.session_deleted'),
    );
  }

  protected async closeBooking(session: UniExamSession): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.closeBooking(session.id), 'UNI.MSG.booking_closed'),
    );
  }

  protected async saveGrades(session: UniExamSession): Promise<void> {
    const entries = this.entries();
    if (entries === null) {
      return;
    }
    this.working.set(true);
    const outcome = await this.store.enterGrades(session.id, entries);
    this.working.set(false);
    if (outcome.ok) {
      this.grades.set({});
    }
    this.feedback.set(feedbackOf(outcome, 'UNI.MSG.grades_saved'));
  }

  protected async publish(session: UniExamSession): Promise<void> {
    this.working.set(true);
    this.feedback.set(feedbackOf(await this.store.publish(session.id), 'UNI.MSG.grades_published'));
    this.working.set(false);
  }

  protected async silentConsent(session: UniExamSession): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.silentConsent(session.id), 'UNI.MSG.silent_consent_applied'),
    );
  }

  protected openSign(): void {
    this.signer.set({
      signer_name: '',
      certificate_serial: '',
      certificate_issuer: '',
      confirm: false,
    });
    this.formFeedback.set(null);
    this.signOpen.set(true);
  }

  protected patchSigner(
    partial: Partial<{
      signer_name: string;
      certificate_serial: string;
      certificate_issuer: string;
      confirm: boolean;
    }>,
  ): void {
    this.signer.set({ ...this.signer(), ...partial });
  }

  protected async sign(): Promise<void> {
    const session = this.store.active();
    if (session === null || !this.signerValid()) {
      return;
    }
    this.working.set(true);
    const outcome = await this.store.sign(session.id, this.signer());
    this.working.set(false);
    this.formFeedback.set(outcome.ok ? null : feedbackOf(outcome, ''));
    if (outcome.ok) {
      this.signOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'UNI.MSG.minutes_closed'));
    }
  }

  protected async verify(session: UniExamSession): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.verifySeal(session.id), 'UNI.MSG.loaded'));
  }
}
