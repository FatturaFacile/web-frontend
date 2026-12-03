import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSliderModule } from 'ng-zorro-antd/slider';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService, UniBoardRow, UniBooking, UniCourse, UniGradeScale } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { UniCareerPickerComponent } from './university-career-picker.component';
import { UniFeedbackComponent } from './university-feedback.component';
import { UniBookletStore, UniPersonaStore } from './university.stores';
import {
  buildSimulationPayload,
  canBook,
  daysToDecide,
  decisionOpen,
  eligibilityViews,
  feedbackOf,
  formatNumber,
  gradeBounds,
  newSimulationDraft,
  SIMULATION_DEBOUNCE_MS,
  SimulationDraft,
  simulationDelta,
  UniFeedback,
  isValidGrade,
} from './university.util';

/** The questions of the anonymous ANVUR teaching evaluation (answers 1-5). */
export const SURVEY_QUESTIONS = ['q1', 'q2', 'q3', 'q4', 'q5'] as const;

export function surveyComplete(answers: Readonly<Record<string, number | null>>): boolean {
  return SURVEY_QUESTIONS.every((question) => {
    const value = answers[question];
    return (
      value !== null && value !== undefined && Number.isInteger(value) && value >= 1 && value <= 5
    );
  });
}

/** Student view: the exam booking board with the four live eligibility checks, grades, the electronic booklet and the what-if simulator. */
@Component({
  selector: 'app-uni-booklet',
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzInputModule,
    NzModalModule,
    NzSliderModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    UniCareerPickerComponent,
    UniFeedbackComponent,
  ],
  providers: [UniBookletStore],
  styleUrl: './university.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.UNIVERSITY_BOOKLET' | translate"
      [subtitle]="'UNI.UI.booklet.subtitle' | translate"
    ></app-page-header>
    <app-uni-career-picker></app-uni-career-picker>
    <app-uni-feedback [feedback]="feedback()" (dismissed)="feedback.set(null)"></app-uni-feedback>

    @if (persona.careerId() === null && persona.loaded()) {
      <p class="hint" data-test="no-career">{{ 'UNI.UI.home.noCareer' | translate }}</p>
    }

    @if (persona.careerId() !== null) {
      @if ((store.fees()?.overdue_installments ?? 0) > 0) {
        <nz-alert
          class="feedback"
          data-test="overdue-block"
          nzType="error"
          nzShowIcon
          [nzMessage]="
            'UNI.UI.tuition.blocked' | translate: { count: store.fees()?.overdue_installments ?? 0 }
          "
        ></nz-alert>
      }

      @if (store.transcript(); as transcript) {
        <div class="kpi-grid" data-test="gpa">
          <nz-card
            ><nz-statistic
              [nzTitle]="'UNI.UI.career.credits' | translate"
              [nzValue]="transcript.career.earned_credits_cfu_ects"
            ></nz-statistic
          ></nz-card>
          <nz-card
            ><nz-statistic
              [nzTitle]="'UNI.UI.career.arithmeticGpa' | translate"
              [nzValue]="format(transcript.career.arithmetic_gpa)"
            ></nz-statistic
          ></nz-card>
          <nz-card
            ><nz-statistic
              [nzTitle]="'UNI.UI.career.weightedGpa' | translate"
              [nzValue]="format(transcript.career.weighted_gpa)"
            ></nz-statistic
          ></nz-card>
          <nz-card
            ><nz-statistic
              [nzTitle]="'UNI.UI.career.projectedBase' | translate"
              [nzValue]="format(transcript.career.projected_graduation_base)"
            ></nz-statistic
          ></nz-card>
        </div>
      }

      <h3 class="section-title">{{ 'UNI.UI.booklet.board' | translate }}</h3>
      @for (row of store.board(); track row.session.id) {
        <nz-card
          class="feedback"
          [attr.data-test]="'board-' + row.session.id"
          [nzTitle]="(row.session.course?.code ?? '') + ' · ' + (row.session.course?.name ?? '')"
          [nzExtra]="extra"
        >
          <ng-template #extra>
            <span>{{ row.session.exam_date | date: 'medium' }} · {{ row.session.room ?? '' }}</span>
          </ng-template>
          @if (row.eligibility.already_passed) {
            <nz-tag nzColor="green">{{ 'UNI.UI.booklet.alreadyPassed' | translate }}</nz-tag>
          }
          <ul class="check-list" [attr.data-test]="'checks-' + row.session.id">
            @for (view of views(row); track view.check) {
              <li [attr.data-test]="'check-' + view.check">
                <nz-tag [nzColor]="view.passed ? 'green' : 'red'">{{
                  (view.passed ? 'UNI.UI.eligibility.ok' : 'UNI.UI.eligibility.ko') | translate
                }}</nz-tag>
                <strong>{{ view.titleKey | translate }}</strong>
                @if (view.reasonKey !== null) {
                  <span>{{ view.reasonKey | translate: view.params }}</span>
                }
                @if (view.check === 'anvur_survey' && !view.passed && row.session.course) {
                  <button
                    nz-button
                    nzSize="small"
                    [attr.data-test]="'survey-' + row.session.id"
                    (click)="openSurvey(row.session.course, row.session.academic_year)"
                  >
                    {{ 'UNI.UI.booklet.fillSurvey' | translate }}
                  </button>
                }
              </li>
            }
          </ul>
          <div class="row-actions">
            @if (row.booking !== null && row.booking.booking_status !== 'cancelled') {
              <nz-tag nzColor="blue">{{
                'UNI.V.BOOKING_STATUS.' + row.booking.booking_status | translate
              }}</nz-tag>
              @if (row.booking.booking_status === 'booked') {
                <button
                  nz-button
                  nzSize="small"
                  [attr.data-test]="'cancel-' + row.session.id"
                  (click)="cancel(row.booking)"
                >
                  {{ 'UNI.UI.booklet.cancelBooking' | translate }}
                </button>
              }
            } @else {
              <button
                nz-button
                nzType="primary"
                [attr.data-test]="'book-' + row.session.id"
                [disabled]="!bookable(row)"
                (click)="book(row)"
              >
                {{ 'UNI.UI.booklet.book' | translate }}
              </button>
            }
          </div>
        </nz-card>
      } @empty {
        <p class="hint">{{ 'UNI.UI.booklet.noSessions' | translate }}</p>
      }

      <h3 class="section-title">{{ 'UNI.UI.booklet.myBookings' | translate }}</h3>
      <nz-table
        nzSize="small"
        data-test="bookings"
        [nzFrontPagination]="false"
        [nzData]="store.bookings()"
      >
        <thead>
          <tr>
            <th>{{ 'UNI.UI.field.course' | translate }}</th>
            <th>{{ 'UNI.UI.field.date' | translate }}</th>
            <th>{{ 'UNI.UI.field.grade' | translate }}</th>
            <th>{{ 'UNI.UI.field.status' | translate }}</th>
            <th>{{ 'UNI.UI.exams.decision' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (booking of store.bookings(); track booking.id) {
            <tr [attr.data-test]="'my-booking-' + booking.id">
              <td>{{ booking.session?.course?.code }} {{ booking.session?.course?.name }}</td>
              <td>{{ booking.session?.exam_date | date: 'short' }}</td>
              <td>{{ booking.grade_label ?? '—' }}</td>
              <td>
                <nz-tag>{{ 'UNI.V.BOOKING_STATUS.' + booking.booking_status | translate }}</nz-tag>
              </td>
              <td>
                @if (open(booking)) {
                  <div class="row-actions">
                    <button
                      nz-button
                      nzSize="small"
                      nzType="primary"
                      [attr.data-test]="'accept-' + booking.id"
                      (click)="decide(booking, 'accepted')"
                    >
                      {{ 'UNI.UI.booklet.accept' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      [attr.data-test]="'reject-' + booking.id"
                      (click)="decide(booking, 'rejected')"
                    >
                      {{ 'UNI.UI.booklet.reject' | translate }}
                    </button>
                    <span class="hint">{{
                      'UNI.UI.booklet.daysLeft' | translate: { days: days(booking) }
                    }}</span>
                  </div>
                } @else if (booking.is_passed === true) {
                  <nz-tag>{{
                    'UNI.V.STUDENT_DECISION.' + booking.student_decision | translate
                  }}</nz-tag>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      <h3 class="section-title">{{ 'UNI.UI.booklet.booklet' | translate }}</h3>
      <nz-table
        #records
        nzSize="small"
        data-test="booklet"
        [nzFrontPagination]="false"
        [nzData]="store.transcript()?.records ?? []"
      >
        <thead>
          <tr>
            <th>{{ 'UNI.UI.field.course' | translate }}</th>
            <th class="num">{{ 'UNI.UI.field.credits' | translate }}</th>
            <th>{{ 'UNI.UI.field.grade' | translate }}</th>
            <th>{{ 'UNI.UI.field.date' | translate }}</th>
            <th>{{ 'UNI.UI.field.origin' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (record of records.data; track record.id) {
            <tr>
              <td>{{ record.course?.code }} {{ record.course?.name }}</td>
              <td class="num">{{ record.credits_cfu_ects }}</td>
              <td>
                {{
                  record.grade_display === 'PASS'
                    ? ('UNI.GRADE.PASS' | translate)
                    : record.grade_display
                }}
              </td>
              <td>{{ record.recorded_date | date: 'mediumDate' }}</td>
              <td>{{ 'UNI.V.TRANSCRIPT_ORIGIN.' + record.origin | translate }}</td>
            </tr>
          }
        </tbody>
      </nz-table>

      <h3 class="section-title">{{ 'UNI.UI.sim.title' | translate }}</h3>
      <nz-card data-test="simulator">
        <p class="hint">{{ 'UNI.UI.sim.intro' | translate }}</p>
        @for (draft of drafts(); track $index) {
          <div class="toolbar" [attr.data-test]="'sim-row-' + $index">
            <label class="field" [for]="'uni-sim-cfu-' + $index">
              <span>{{ 'UNI.UI.field.credits' | translate }}</span>
              <input
                nz-input
                [id]="'uni-sim-cfu-' + $index"
                type="number"
                min="1"
                max="60"
                [attr.data-test]="'sim-cfu-' + $index"
                [ngModel]="draft.cfu_ects"
                (ngModelChange)="patchDraft($index, { cfu_ects: $event })"
              />
            </label>
            <label class="field" [for]="'uni-sim-grade-' + $index" style="min-width: 260px">
              <span
                >{{ 'UNI.UI.sim.expectedGrade' | translate }}:
                <strong>{{ draft.expected_grade }}</strong></span
              >
              <nz-slider
                [nzMin]="sliderMin()"
                [nzMax]="bounds().max"
                [nzStep]="bounds().step"
                [ngModel]="draft.expected_grade"
                (ngModelChange)="patchDraft($index, { expected_grade: $event })"
              ></nz-slider>
            </label>
            @if (scale() === 'IT_30_110') {
              <label
                nz-checkbox
                [attr.for]="'uni-sim-laude-' + $index"
                [nzId]="'uni-sim-laude-' + $index"
                [attr.data-test]="'sim-laude-' + $index"
                [ngModel]="draft.cum_laude"
                [nzDisabled]="draft.expected_grade !== 30"
                (ngModelChange)="patchDraft($index, { cum_laude: $event })"
                >30L</label
              >
            }
            <button nz-button nzDanger type="button" (click)="removeDraft($index)">
              {{ 'UNI.UI.action.remove' | translate }}
            </button>
          </div>
        }
        <button nz-button type="button" data-test="sim-add" (click)="addDraft()">
          {{ 'UNI.UI.sim.addExam' | translate }}
        </button>

        @if (store.simulation(); as sim) {
          <nz-table
            nzSize="small"
            class="feedback"
            data-test="sim-result"
            [nzFrontPagination]="false"
            [nzShowPagination]="false"
            [nzData]="[sim]"
          >
            <thead>
              <tr>
                <th></th>
                <th class="num">{{ 'UNI.UI.sim.current' | translate }}</th>
                <th class="num">{{ 'UNI.UI.sim.projected' | translate }}</th>
                <th class="num">{{ 'UNI.UI.sim.delta' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{{ 'UNI.UI.career.weightedGpa' | translate }}</td>
                <td class="num">{{ format(sim.current.weighted_gpa) }}</td>
                <td class="num simulator-value" data-test="sim-weighted">
                  {{ format(sim.projected.weighted_gpa) }}
                </td>
                <td
                  class="num"
                  [class.delta-up]="(delta(sim).weighted ?? 0) > 0"
                  [class.delta-down]="(delta(sim).weighted ?? 0) < 0"
                >
                  {{ signed(delta(sim).weighted) }}
                </td>
              </tr>
              <tr>
                <td>{{ 'UNI.UI.career.arithmeticGpa' | translate }}</td>
                <td class="num">{{ format(sim.current.arithmetic_gpa) }}</td>
                <td class="num">{{ format(sim.projected.arithmetic_gpa) }}</td>
                <td class="num">{{ signed(delta(sim).arithmetic) }}</td>
              </tr>
              <tr>
                <td>
                  {{ 'UNI.UI.career.projectedBase' | translate }} ({{
                    'UNI.V.GRADE_SCALE.' + sim.scale | translate
                  }})
                </td>
                <td class="num">{{ format(sim.current.graduation_base) }}</td>
                <td class="num simulator-value" data-test="sim-base">
                  {{ format(sim.projected.graduation_base) }}
                </td>
                <td
                  class="num"
                  [class.delta-up]="(delta(sim).base ?? 0) > 0"
                  [class.delta-down]="(delta(sim).base ?? 0) < 0"
                >
                  {{ signed(delta(sim).base) }}
                </td>
              </tr>
              <tr>
                <td>{{ 'UNI.UI.sim.finalEstimate' | translate }}</td>
                <td class="num">{{ sim.current.final_estimate?.display ?? '—' }}</td>
                <td class="num simulator-value" data-test="sim-final">
                  {{ sim.projected.final_estimate?.display ?? '—' }}
                </td>
                <td></td>
              </tr>
              <tr>
                <td>{{ 'UNI.UI.career.credits' | translate }}</td>
                <td class="num">{{ sim.current.credits }}</td>
                <td class="num">{{ sim.projected.credits }}</td>
                <td class="num">
                  {{ 'UNI.UI.sim.missing' | translate: { credits: sim.credits_missing } }}
                </td>
              </tr>
            </tbody>
          </nz-table>
          @if (sim.ignored_indexes.length > 0) {
            <p class="hint" data-test="sim-ignored">
              {{ 'UNI.UI.sim.ignored' | translate: { count: sim.ignored_indexes.length } }}
            </p>
          }
        }
      </nz-card>
    }

    <nz-modal
      [nzVisible]="surveyCourse() !== null"
      [nzTitle]="'UNI.UI.survey.title' | translate"
      [nzFooter]="surveyFooter"
      (nzOnCancel)="surveyCourse.set(null)"
    >
      <ng-container *nzModalContent>
        <p class="hint">{{ 'UNI.UI.survey.anonymous' | translate }}</p>
        @for (question of questions; track question) {
          <label class="field" [for]="'uni-sv-' + question">
            <span>{{ 'UNI.UI.survey.' + question | translate }}</span>
            <input
              nz-input
              [id]="'uni-sv-' + question"
              type="number"
              min="1"
              max="5"
              [attr.data-test]="'sv-' + question"
              [ngModel]="answers()[question]"
              (ngModelChange)="setAnswer(question, $event)"
            />
          </label>
        }
        <label class="field" for="uni-sv-comment">
          <span>{{ 'UNI.UI.survey.comment' | translate }}</span>
          <textarea
            nz-input
            id="uni-sv-comment"
            rows="3"
            [ngModel]="comment()"
            (ngModelChange)="comment.set($event)"
          ></textarea>
        </label>
      </ng-container>
    </nz-modal>
    <ng-template #surveyFooter>
      <button nz-button (click)="surveyCourse.set(null)">
        {{ 'UNI.UI.action.cancel' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="sv-submit"
        [disabled]="!surveyReady()"
        (click)="submitSurvey()"
      >
        {{ 'UNI.UI.survey.submit' | translate }}
      </button>
    </ng-template>
  `,
})
export class UniBookletComponent {
  protected readonly store = inject(UniBookletStore);
  protected readonly persona = inject(UniPersonaStore);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly questions = SURVEY_QUESTIONS;
  protected readonly feedback = signal<UniFeedback | null>(null);
  protected readonly drafts = signal<SimulationDraft[]>([]);
  protected readonly surveyCourse = signal<{ course: UniCourse; year: string } | null>(null);
  protected readonly answers = signal<Record<string, number | null>>({});
  protected readonly comment = signal('');
  protected readonly scale = computed<UniGradeScale>(() => this.store.scale() ?? 'IT_30_110');
  protected readonly bounds = computed(() => gradeBounds(this.scale()));
  protected readonly sliderMin = computed(() => (this.scale() === 'IT_30_110' ? 18 : 4));
  protected readonly surveyReady = computed(() => surveyComplete(this.answers()));
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    void this.persona.load();
    effect(() => {
      const careerId = this.persona.careerId();
      if (careerId !== null) {
        untracked(() => {
          this.drafts.set([]);
          void this.store
            .load(careerId)
            .then((outcome) => this.feedback.set(outcome.ok ? null : feedbackOf(outcome, '')));
          void this.store.simulate(careerId, []);
        });
      }
    });
    this.destroyRef.onDestroy(() => {
      if (this.timer !== null) {
        clearTimeout(this.timer);
      }
    });
  }

  protected views = (row: UniBoardRow) => eligibilityViews(row.eligibility);

  protected bookable(row: UniBoardRow): boolean {
    return canBook(row);
  }

  protected open(booking: UniBooking): boolean {
    return decisionOpen(booking);
  }

  protected days(booking: UniBooking): number {
    return daysToDecide(booking);
  }

  protected format(value: number | null): string {
    return formatNumber(value, 3, this.i18n.currentLanguage());
  }

  protected signed(value: number | null): string {
    return value === null
      ? '—'
      : `${value > 0 ? '+' : ''}${formatNumber(value, 3, this.i18n.currentLanguage())}`;
  }

  protected delta = simulationDelta;

  // --- Board actions ---

  protected async book(row: UniBoardRow): Promise<void> {
    const careerId = this.persona.careerId();
    if (careerId !== null) {
      this.feedback.set(
        feedbackOf(await this.store.book(careerId, row.session.id), 'UNI.MSG.booked'),
      );
    }
  }

  protected async cancel(booking: UniBooking): Promise<void> {
    const careerId = this.persona.careerId();
    if (careerId !== null) {
      this.feedback.set(
        feedbackOf(await this.store.cancel(careerId, booking.id), 'UNI.MSG.booking_cancelled'),
      );
    }
  }

  protected async decide(booking: UniBooking, decision: 'accepted' | 'rejected'): Promise<void> {
    const careerId = this.persona.careerId();
    if (careerId !== null) {
      this.feedback.set(
        feedbackOf(
          await this.store.decide(careerId, booking.id, decision),
          'UNI.MSG.decision_saved',
        ),
      );
    }
  }

  // --- ANVUR survey ---

  protected openSurvey(course: UniCourse, year: string): void {
    this.answers.set({});
    this.comment.set('');
    this.surveyCourse.set({ course, year });
  }

  protected setAnswer(question: string, value: number | null): void {
    this.answers.update((answers) => ({ ...answers, [question]: value }));
  }

  protected async submitSurvey(): Promise<void> {
    const careerId = this.persona.careerId();
    const target = this.surveyCourse();
    if (careerId === null || target === null || !this.surveyReady()) {
      return;
    }
    const answers: Record<string, string | number> = {};
    for (const question of SURVEY_QUESTIONS) {
      answers[question] = this.answers()[question] as number;
    }
    if (this.comment().trim() !== '') {
      answers['comment'] = this.comment().trim();
    }
    const outcome = await this.store.completeSurvey(careerId, {
      course_module_id: target.course.id,
      academic_year: target.year,
      answers,
    });
    this.feedback.set(feedbackOf(outcome, 'UNI.MSG.survey_completed'));
    if (outcome.ok) {
      this.surveyCourse.set(null);
    }
  }

  // --- What-if simulator ---

  protected addDraft(): void {
    this.drafts.update((drafts) => [...drafts, newSimulationDraft(this.scale())]);
    this.scheduleSimulation();
  }

  protected removeDraft(index: number): void {
    this.drafts.update((drafts) => drafts.filter((_, position) => position !== index));
    this.scheduleSimulation();
  }

  protected patchDraft(index: number, partial: Partial<SimulationDraft>): void {
    this.drafts.update((drafts) =>
      drafts.map((draft, position) => {
        if (position !== index) {
          return draft;
        }
        const next = { ...draft, ...partial };
        return next.cum_laude && !isValidGrade(this.scale(), next.expected_grade, true)
          ? { ...next, cum_laude: false }
          : next;
      }),
    );
    this.scheduleSimulation();
  }

  /** Recomputes a moment after the last change, so dragging a slider makes a few requests, not one per pixel. */
  private scheduleSimulation(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => {
      const careerId = this.persona.careerId();
      if (careerId !== null) {
        void this.store.simulate(careerId, buildSimulationPayload(this.scale(), this.drafts()));
      }
    }, SIMULATION_DEBOUNCE_MS);
  }
}
