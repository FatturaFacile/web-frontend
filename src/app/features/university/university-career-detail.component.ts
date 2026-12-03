import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCollapseModule } from 'ng-zorro-antd/collapse';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import {
  UniCareerEvent,
  UniEnrollmentStatus,
  UniProgram,
  UniTransferInItem,
  UNI_ENROLLMENT_STATUSES,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { UniFeedbackComponent } from './university-feedback.component';
import { UniCareersStore } from './university.stores';
import {
  academicYearOptions,
  blankToNull,
  feedbackOf,
  formatNumber,
  isValidGrade,
  UniFeedback,
  UniOutcome,
} from './university.util';

export interface TransferItemDraft {
  course_module_id: string | null;
  credits: number | null;
  grade: number | null;
  cum_laude: boolean;
}

/** The items of an incoming transfer: a course is required, a mark is optional but must exist on the scale of the program. */
export function transferItemsPayload(
  items: readonly TransferItemDraft[],
  scale: 'IT_30_110' | 'CH_1_6',
): UniTransferInItem[] | null {
  const payload: UniTransferInItem[] = [];
  for (const item of items) {
    if (
      item.course_module_id === null ||
      (item.grade !== null && !isValidGrade(scale, item.grade, item.cum_laude))
    ) {
      return null;
    }
    payload.push({
      course_module_id: item.course_module_id,
      credits: item.credits,
      grade: item.grade,
      cum_laude: item.cum_laude,
    });
  }
  return payload.length === 0 ? null : payload;
}

/** Colour of the timeline dot of a career event. */
export function eventColor(event: Pick<UniCareerEvent, 'event_type'>): string {
  switch (event.event_type) {
    case 'graduation':
    case 'matriculation':
      return 'green';
    case 'suspension':
    case 'withdrawal':
    case 'outgoing_transfer':
      return 'red';
    case 'incoming_transfer':
    case 'course_switch':
      return 'blue';
    default:
      return 'gray';
  }
}

/** One career: the summary, the audit timeline and the life cycle actions (status, renewal, transfers, course switch). */
@Component({
  selector: 'app-uni-career-detail',
  imports: [
    DatePipe,
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzCollapseModule,
    NzInputModule,
    NzSelectModule,
    NzStatisticModule,
    NzTagModule,
    NzTimelineModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
    UniFeedbackComponent,
  ],
  providers: [UniCareersStore],
  styleUrl: './university.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.UNIVERSITY_CAREER' | translate"
      [subtitle]="subtitle()"
    ></app-page-header>
    <a nz-button nzType="link" routerLink="/university/careers">{{
      'UNI.UI.action.back' | translate
    }}</a>
    <app-uni-feedback [feedback]="feedback()" (dismissed)="feedback.set(null)"></app-uni-feedback>

    @if (store.detail(); as detail) {
      <nz-card class="feedback" data-test="summary">
        <div class="kpi-grid">
          <nz-statistic
            [nzTitle]="'UNI.UI.field.status' | translate"
            [nzValueTemplate]="statusTag"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'UNI.UI.career.credits' | translate"
            [nzValue]="
              detail.career.earned_credits_cfu_ects +
              ' / ' +
              detail.program.required_credits_cfu_ects
            "
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'UNI.UI.career.arithmeticGpa' | translate"
            [nzValue]="format(detail.career.arithmetic_gpa)"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'UNI.UI.career.weightedGpa' | translate"
            [nzValue]="format(detail.career.weighted_gpa)"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'UNI.UI.career.projectedBase' | translate"
            [nzValue]="format(detail.career.projected_graduation_base)"
          ></nz-statistic>
        </div>
        <ng-template #statusTag
          ><nz-tag>{{
            'UNI.V.ENROLLMENT.' + detail.career.enrollment_status | translate
          }}</nz-tag></ng-template
        >
        <p>
          {{ 'UNI.UI.field.program' | translate }}: {{ detail.program.code }} ·
          {{ detail.program.name }} ({{
            'UNI.V.JURISDICTION.' + detail.program.jurisdiction | translate
          }})
        </p>
      </nz-card>

      <div class="two-columns">
        <nz-card [nzTitle]="'UNI.UI.career.timeline' | translate">
          <nz-timeline data-test="timeline">
            @for (event of store.events(); track event.id) {
              <nz-timeline-item [nzColor]="color(event)">
                <strong>{{ 'UNI.V.CAREER_EVENT.' + event.event_type | translate }}</strong>
                · {{ event.event_date | date: 'mediumDate' }}
                @if (event.from_status !== null || event.to_status !== null) {
                  <div class="hint">
                    {{
                      event.from_status === null
                        ? '—'
                        : ('UNI.V.ENROLLMENT.' + event.from_status | translate)
                    }}
                    →
                    {{
                      event.to_status === null
                        ? '—'
                        : ('UNI.V.ENROLLMENT.' + event.to_status | translate)
                    }}
                  </div>
                }
                @if (event.validated_credits !== null) {
                  <div>
                    {{
                      'UNI.UI.career.validatedCredits'
                        | translate: { credits: event.validated_credits }
                    }}
                  </div>
                }
                @if (event.counterpart_institution !== null) {
                  <div>{{ event.counterpart_institution }}</div>
                }
                @if (event.notes !== null) {
                  <div class="hint">{{ event.notes }}</div>
                }
              </nz-timeline-item>
            }
          </nz-timeline>
        </nz-card>

        <nz-card [nzTitle]="'UNI.UI.career.actions' | translate">
          <nz-collapse>
            <nz-collapse-panel [nzHeader]="'UNI.UI.career.changeStatus' | translate">
              <div class="stack">
                <label class="field" for="uni-s-status">
                  <span>{{ 'UNI.UI.field.status' | translate }}</span>
                  <nz-select
                    nzId="uni-s-status"
                    data-test="status-select"
                    [ngModel]="status()"
                    (ngModelChange)="status.set($event)"
                  >
                    @for (item of statuses; track item) {
                      <nz-option
                        [nzValue]="item"
                        [nzLabel]="'UNI.V.ENROLLMENT.' + item | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field" for="uni-s-notes"
                  ><span>{{ 'UNI.UI.field.notes' | translate }}</span
                  ><input
                    nz-input
                    id="uni-s-notes"
                    [ngModel]="notes()"
                    (ngModelChange)="notes.set($event)"
                /></label>
                <button
                  nz-button
                  nzType="primary"
                  data-test="status-apply"
                  [disabled]="status() === null"
                  (click)="changeStatus(detail.career.id)"
                >
                  {{ 'UNI.UI.action.apply' | translate }}
                </button>
              </div>
            </nz-collapse-panel>
            <nz-collapse-panel [nzHeader]="'UNI.UI.career.renew' | translate">
              <div class="stack">
                <label class="field" for="uni-r-year">
                  <span>{{ 'UNI.UI.field.academicYear' | translate }}</span>
                  <nz-select
                    nzId="uni-r-year"
                    [ngModel]="year()"
                    (ngModelChange)="year.set($event)"
                  >
                    @for (item of years; track item) {
                      <nz-option [nzValue]="item" [nzLabel]="item"></nz-option>
                    }
                  </nz-select>
                </label>
                <button
                  nz-button
                  nzType="primary"
                  data-test="renew"
                  (click)="renew(detail.career.id)"
                >
                  {{ 'UNI.UI.career.renew' | translate }}
                </button>
              </div>
            </nz-collapse-panel>
            <nz-collapse-panel [nzHeader]="'UNI.UI.career.transferIn' | translate">
              <div class="stack">
                <label class="field" for="uni-t-institution"
                  ><span>{{ 'UNI.UI.field.institution' | translate }}</span
                  ><input
                    nz-input
                    id="uni-t-institution"
                    data-test="t-institution"
                    [ngModel]="institution()"
                    (ngModelChange)="institution.set($event)"
                /></label>
                @for (item of items(); track $index) {
                  <div class="toolbar">
                    <label class="field" [for]="'uni-t-course-' + $index">
                      <span>{{ 'UNI.UI.field.course' | translate }}</span>
                      <nz-select
                        [nzId]="'uni-t-course-' + $index"
                        nzShowSearch
                        [ngModel]="item.course_module_id"
                        (ngModelChange)="patchItem($index, { course_module_id: $event })"
                      >
                        @for (course of store.courses(); track course.id) {
                          <nz-option
                            [nzValue]="course.id"
                            [nzLabel]="course.code + ' · ' + course.name"
                          ></nz-option>
                        }
                      </nz-select>
                    </label>
                    <label class="field" [for]="'uni-t-credits-' + $index"
                      ><span>{{ 'UNI.UI.field.credits' | translate }}</span
                      ><input
                        nz-input
                        [id]="'uni-t-credits-' + $index"
                        type="number"
                        min="1"
                        [ngModel]="item.credits"
                        (ngModelChange)="patchItem($index, { credits: $event })"
                    /></label>
                    <label class="field" [for]="'uni-t-grade-' + $index"
                      ><span>{{ 'UNI.UI.field.grade' | translate }}</span
                      ><input
                        nz-input
                        [id]="'uni-t-grade-' + $index"
                        type="number"
                        step="any"
                        [ngModel]="item.grade"
                        (ngModelChange)="patchItem($index, { grade: $event })"
                    /></label>
                    <button nz-button nzDanger type="button" (click)="removeItem($index)">
                      {{ 'UNI.UI.action.remove' | translate }}
                    </button>
                  </div>
                }
                <div class="row-actions">
                  <button nz-button type="button" data-test="t-add" (click)="addItem()">
                    {{ 'UNI.UI.career.addCourse' | translate }}
                  </button>
                  <button
                    nz-button
                    nzType="primary"
                    data-test="t-apply"
                    [disabled]="!transferReady(detail.program)"
                    (click)="transferIn(detail.career.id, detail.program)"
                  >
                    {{ 'UNI.UI.career.validateCredits' | translate }}
                  </button>
                </div>
              </div>
            </nz-collapse-panel>
            <nz-collapse-panel [nzHeader]="'UNI.UI.career.transferOut' | translate">
              <div class="stack">
                <label class="field" for="uni-o-institution"
                  ><span>{{ 'UNI.UI.field.institution' | translate }}</span
                  ><input
                    nz-input
                    id="uni-o-institution"
                    data-test="o-institution"
                    [ngModel]="outInstitution()"
                    (ngModelChange)="outInstitution.set($event)"
                /></label>
                <button
                  nz-button
                  nzDanger
                  data-test="o-apply"
                  [disabled]="outInstitution().trim() === ''"
                  (click)="transferOut(detail.career.id)"
                >
                  {{ 'UNI.UI.career.transferOut' | translate }}
                </button>
              </div>
            </nz-collapse-panel>
            <nz-collapse-panel [nzHeader]="'UNI.UI.career.switchProgram' | translate">
              <div class="stack">
                <label class="field" for="uni-sw-program">
                  <span>{{ 'UNI.UI.field.program' | translate }}</span>
                  <nz-select
                    nzId="uni-sw-program"
                    data-test="switch-program"
                    [ngModel]="switchTo()"
                    (ngModelChange)="switchTo.set($event)"
                  >
                    @for (program of otherPrograms(detail.program.id); track program.id) {
                      <nz-option
                        [nzValue]="program.id"
                        [nzLabel]="
                          program.code +
                          ' · ' +
                          program.name +
                          ' (' +
                          program.academic_year_cohort +
                          ')'
                        "
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                <p class="hint">{{ 'UNI.UI.career.switchHint' | translate }}</p>
                <button
                  nz-button
                  nzType="primary"
                  data-test="switch-apply"
                  [disabled]="switchTo() === null"
                  (click)="switchProgram(detail.career.id)"
                >
                  {{ 'UNI.UI.career.switchProgram' | translate }}
                </button>
              </div>
            </nz-collapse-panel>
          </nz-collapse>
        </nz-card>
      </div>
    }
  `,
})
export class UniCareerDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly id = (): string => this.route.snapshot.paramMap.get('id') ?? '';
  protected readonly store = inject(UniCareersStore);
  protected readonly statuses = UNI_ENROLLMENT_STATUSES;
  protected readonly years = academicYearOptions();
  protected readonly feedback = signal<UniFeedback | null>(null);
  protected readonly status = signal<UniEnrollmentStatus | null>(null);
  protected readonly notes = signal('');
  protected readonly year = signal(this.years[1]);
  protected readonly institution = signal('');
  protected readonly outInstitution = signal('');
  protected readonly switchTo = signal<string | null>(null);
  protected readonly items = signal<TransferItemDraft[]>([]);
  protected readonly subtitle = computed(() => {
    const career = this.store.detail()?.career;
    return career === undefined
      ? ''
      : `${career.last_name} ${career.first_name} · ${career.matricola_number ?? ''}`;
  });

  ngOnInit(): void {
    void this.store.loadPrograms();
    void this.store
      .loadDetail(this.id())
      .then((outcome) => this.feedback.set(outcome.ok ? null : feedbackOf(outcome, '')));
  }

  protected format(value: number | null): string {
    return formatNumber(value, 3);
  }

  protected color(event: UniCareerEvent): string {
    return eventColor(event);
  }

  protected otherPrograms(currentId: string): UniProgram[] {
    return this.store.programs().filter((program) => program.id !== currentId);
  }

  protected addItem(): void {
    this.items.update((items) => [
      ...items,
      { course_module_id: null, credits: null, grade: null, cum_laude: false },
    ]);
  }

  protected removeItem(index: number): void {
    this.items.update((items) => items.filter((_, position) => position !== index));
  }

  protected patchItem(index: number, partial: Partial<TransferItemDraft>): void {
    this.items.update((items) =>
      items.map((item, position) => (position === index ? { ...item, ...partial } : item)),
    );
  }

  protected transferReady(program: UniProgram): boolean {
    return (
      this.institution().trim() !== '' &&
      transferItemsPayload(this.items(), program.degree_scale) !== null
    );
  }

  private async run(work: () => Promise<UniOutcome>, success: string): Promise<void> {
    this.feedback.set(feedbackOf(await work(), success));
  }

  protected changeStatus(id: string): Promise<void> {
    return this.run(
      () =>
        this.store.changeStatus(
          id,
          this.status() as UniEnrollmentStatus,
          blankToNull(this.notes()),
        ),
      'UNI.MSG.status_changed',
    );
  }

  protected renew(id: string): Promise<void> {
    return this.run(() => this.store.renew(id, this.year()), 'UNI.MSG.renewed');
  }

  protected transferIn(id: string, program: UniProgram): Promise<void> {
    const items = transferItemsPayload(this.items(), program.degree_scale);
    return items === null
      ? Promise.resolve()
      : this.run(
          () => this.store.transferIn(id, this.institution().trim(), items, null),
          'UNI.MSG.transfer_recorded',
        );
  }

  protected transferOut(id: string): Promise<void> {
    return this.run(
      () => this.store.transferOut(id, this.outInstitution().trim(), null),
      'UNI.MSG.transfer_recorded',
    );
  }

  protected switchProgram(id: string): Promise<void> {
    return this.run(
      () => this.store.switchProgram(id, this.switchTo() as string, []),
      'UNI.MSG.program_switched',
    );
  }
}
