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
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  SS_COURSE_STATUSES,
  SsCourse,
  SsCoursePayload,
  SsCourseStatus,
  SsDiscipline,
  SsEnrollment,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SkiSchoolContactSelectComponent } from './ski-school-contact-select.component';
import { SkiSchoolPackageComponent } from './ski-school-package.component';
import { SkiCoursesStore, SkiLookupStore } from './ski-school.stores';
import {
  addDays,
  attendanceRate,
  buildMoves,
  capacityViolations,
  feedbackOf,
  freePlacesAfter,
  mondayOf,
  SsFeedback,
} from './ski-school.util';

interface CourseForm {
  discipline: SsDiscipline | null;
  level_id: string | null;
  instructor_id: string | null;
  language_code: string;
  week_start: string;
  end_date: string;
  daily_start_time: string;
  duration_minutes: number;
  capacity: number;
  min_participants: number;
  meeting_point: string;
  price_net: number | null;
}

/**
 * Weekly group courses by technical level (Swiss Snow League, FISI / AMSI): the course list, the level board where students are moved
 * between the groups after the Monday on-snow evaluation (batch transfer, capacity of every group checked before sending, attendance kept),
 * the enrolment of students with emergency contact, daily attendance, the package and invoice of an enrolment and the printable bibs.
 */
@Component({
  selector: 'app-ski-school-courses',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    SkiSchoolContactSelectComponent,
    SkiSchoolPackageComponent,
    TranslatePipe,
  ],
  providers: [SkiCoursesStore],
  styleUrl: './ski-school.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.SKI_SCHOOL_COURSES' | translate"
      [subtitle]="'skiSchool.section.coursesSubtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.key | translate: f.params"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="sc-week">
        <span>{{ 'skiSchool.filter.week' | translate }}</span>
        <input
          nz-input
          id="sc-week"
          type="date"
          [ngModel]="store.weekStart()"
          (ngModelChange)="changeWeek($event)"
        />
      </label>
      <label class="field" for="sc-discipline">
        <span>{{ 'skiSchool.filter.discipline' | translate }}</span>
        <nz-select
          nzId="sc-discipline"
          nzAllowClear
          [(ngModel)]="disciplineFilter"
          (ngModelChange)="reload()"
        >
          @for (discipline of disciplines(); track discipline) {
            <nz-option
              [nzValue]="discipline"
              [nzLabel]="'skiSchool.discipline.' + discipline | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      <button nz-button nzType="primary" data-test="new-course" (click)="openForm(null)">
        {{ 'skiSchool.action.newCourse' | translate }}
      </button>
    </div>

    <nz-tabs>
      <nz-tab [nzTitle]="'skiSchool.tab.levelBoard' | translate">
        <nz-spin [nzSpinning]="store.loading()">
          @if (violations().length > 0) {
            <nz-alert
              class="feedback"
              data-test="capacity-warning"
              nzType="warning"
              nzShowIcon
              [nzMessage]="
                'skiSchool.alert.capacityExceeded' | translate: { groups: violationNames() }
              "
            ></nz-alert>
          }
          <div class="level-board" data-test="level-board">
            @for (group of groups(); track group.id) {
              <div
                class="level-group"
                [class.over]="isOver(group)"
                [style.border-top-color]="group.level?.color ?? '#999'"
                data-test="level-group"
              >
                <strong>{{
                  group.level
                    ? ('skiSchool.level.' + group.level.system + '.' + group.level.code | translate)
                    : group.code
                }}</strong>
                <div class="hint">
                  {{ group.code }} · {{ 'skiSchool.discipline.' + group.discipline | translate }} ·
                  {{ group.language_code }} ·
                  {{ group.instructor_name ?? ('skiSchool.label.unassigned' | translate) }}
                </div>
                <div>
                  <nz-tag [nzColor]="isOver(group) ? 'red' : 'green'">
                    {{ places(group) }} / {{ group.capacity }}
                  </nz-tag>
                  <button nz-button nzSize="small" (click)="openCourse(group.id)">
                    {{ 'skiSchool.action.open' | translate }}
                  </button>
                </div>
                @for (student of group.enrollments; track student.id) {
                  <div class="student-row" data-test="student-row">
                    <span>#{{ student.bib_number }}</span>
                    <span>
                      {{ student.student_name }}
                      <nz-select
                        nzSize="small"
                        nzAllowClear
                        class="move-select"
                        [nzPlaceHolder]="'skiSchool.label.moveTo' | translate"
                        [ngModel]="selection()[student.id] ?? null"
                        (ngModelChange)="select(student.id, $event)"
                      >
                        @for (target of groups(); track target.id) {
                          @if (target.id !== group.id) {
                            <nz-option
                              [nzValue]="target.id"
                              [nzLabel]="targetLabel(target)"
                            ></nz-option>
                          }
                        }
                      </nz-select>
                    </span>
                  </div>
                } @empty {
                  <p class="hint">{{ 'skiSchool.label.noStudents' | translate }}</p>
                }
              </div>
            } @empty {
              <p class="hint">{{ 'skiSchool.label.noGroups' | translate }}</p>
            }
          </div>
          <div class="toolbar section-title">
            <label class="field" for="sc-reason">
              <span>{{ 'skiSchool.field.transferReason' | translate }}</span>
              <input nz-input id="sc-reason" [(ngModel)]="reason" />
            </label>
            <button
              nz-button
              nzType="primary"
              data-test="transfer"
              [disabled]="moves().length === 0 || violations().length > 0"
              (click)="transfer()"
            >
              {{ 'skiSchool.action.transfer' | translate: { count: moves().length } }}
            </button>
            <button nz-button [disabled]="moves().length === 0" (click)="selection.set({})">
              {{ 'skiSchool.action.clearSelection' | translate }}
            </button>
          </div>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'skiSchool.tab.courses' | translate">
        <nz-table #table [nzData]="store.items()" [nzShowPagination]="false" nzSize="small">
          <thead>
            <tr>
              <th>{{ 'skiSchool.column.code' | translate }}</th>
              <th>{{ 'skiSchool.column.level' | translate }}</th>
              <th>{{ 'skiSchool.column.discipline' | translate }}</th>
              <th>{{ 'skiSchool.column.period' | translate }}</th>
              <th>{{ 'skiSchool.column.instructor' | translate }}</th>
              <th>{{ 'skiSchool.column.places' | translate }}</th>
              <th>{{ 'skiSchool.column.status' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (course of table.data; track course.id) {
              <tr data-test="course-row">
                <td>{{ course.code }}</td>
                <td>
                  @if (course.level; as level) {
                    <nz-tag [nzColor]="level.color">{{
                      'skiSchool.level.' + level.system + '.' + level.code | translate
                    }}</nz-tag>
                  }
                </td>
                <td>
                  {{ 'skiSchool.discipline.' + course.discipline | translate }} ·
                  {{ course.language_code }}
                </td>
                <td>
                  {{ course.week_start }} – {{ course.end_date }} {{ course.daily_start_time }}
                </td>
                <td>{{ course.instructor_name ?? '—' }}</td>
                <td>{{ course.enrolled }} / {{ course.capacity }}</td>
                <td>{{ 'skiSchool.courseStatus.' + course.status | translate }}</td>
                <td>
                  <button nz-button nzSize="small" (click)="openCourse(course.id)">
                    {{ 'skiSchool.action.open' | translate }}
                  </button>
                  <button nz-button nzSize="small" (click)="openForm(course)">
                    {{ 'skiSchool.action.edit' | translate }}
                  </button>
                  <button nz-button nzSize="small" data-test="print-bibs" (click)="bibs(course)">
                    {{ 'skiSchool.action.printBibs' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>

    <nz-modal
      [nzVisible]="formOpen()"
      [nzTitle]="'skiSchool.section.courseForm' | translate"
      [nzOkText]="'skiSchool.action.save' | translate"
      [nzCancelText]="'skiSchool.action.cancel' | translate"
      [nzOkDisabled]="!canSave()"
      nzWidth="720px"
      (nzOnOk)="save()"
      (nzOnCancel)="formOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as f) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.key | translate: f.params"
          ></nz-alert>
        }
        <div class="form-grid">
          <label class="field" for="cf-discipline">
            <span>{{ 'skiSchool.field.discipline' | translate }}</span>
            <nz-select nzId="cf-discipline" [(ngModel)]="form.discipline">
              @for (discipline of disciplines(); track discipline) {
                <nz-option
                  [nzValue]="discipline"
                  [nzLabel]="'skiSchool.discipline.' + discipline | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="cf-level">
            <span>{{ 'skiSchool.field.level' | translate }}</span>
            <nz-select nzId="cf-level" [(ngModel)]="form.level_id">
              @for (level of levels(); track level.id) {
                <nz-option [nzValue]="level.id" [nzLabel]="level.label_key | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="cf-instructor">
            <span>{{ 'skiSchool.field.instructor' | translate }}</span>
            <nz-select nzId="cf-instructor" nzAllowClear [(ngModel)]="form.instructor_id">
              @for (instructor of lookup.instructors(); track instructor.id) {
                <nz-option [nzValue]="instructor.id" [nzLabel]="instructor.full_name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="cf-language">
            <span>{{ 'skiSchool.field.language' | translate }}</span>
            <nz-select nzId="cf-language" [(ngModel)]="form.language_code">
              @for (language of languages(); track language) {
                <nz-option [nzValue]="language" [nzLabel]="language"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="cf-start">
            <span>{{ 'skiSchool.field.weekStart' | translate }}</span>
            <input nz-input id="cf-start" type="date" [(ngModel)]="form.week_start" />
          </label>
          <label class="field" for="cf-end">
            <span>{{ 'skiSchool.field.endDate' | translate }}</span>
            <input nz-input id="cf-end" type="date" [(ngModel)]="form.end_date" />
          </label>
          <label class="field" for="cf-time">
            <span>{{ 'skiSchool.field.dailyStartTime' | translate }}</span>
            <input nz-input id="cf-time" type="time" [(ngModel)]="form.daily_start_time" />
          </label>
          <label class="field" for="cf-duration">
            <span>{{ 'skiSchool.field.durationMinutes' | translate }}</span>
            <nz-input-number
              nzId="cf-duration"
              [nzMin]="30"
              [nzMax]="480"
              [(ngModel)]="form.duration_minutes"
            ></nz-input-number>
          </label>
          <label class="field" for="cf-capacity">
            <span>{{ 'skiSchool.field.capacity' | translate }}</span>
            <nz-input-number
              nzId="cf-capacity"
              [nzMin]="1"
              [nzMax]="60"
              [(ngModel)]="form.capacity"
            ></nz-input-number>
          </label>
          <label class="field" for="cf-min">
            <span>{{ 'skiSchool.field.minParticipants' | translate }}</span>
            <nz-input-number
              nzId="cf-min"
              [nzMin]="1"
              [nzMax]="60"
              [(ngModel)]="form.min_participants"
            ></nz-input-number>
          </label>
          <label class="field" for="cf-price">
            <span>{{ 'skiSchool.field.priceNet' | translate }}</span>
            <nz-input-number
              nzId="cf-price"
              [nzMin]="0"
              [(ngModel)]="form.price_net"
            ></nz-input-number>
          </label>
          <label class="field" for="cf-meeting">
            <span>{{ 'skiSchool.field.meetingPoint' | translate }}</span>
            <input nz-input id="cf-meeting" [(ngModel)]="form.meeting_point" />
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="store.detail() !== null"
      [nzTitle]="'skiSchool.section.course' | translate"
      [nzFooter]="null"
      nzWidth="900px"
      (nzOnCancel)="store.close()"
    >
      <ng-container *nzModalContent>
        @if (store.detail(); as course) {
          @if (dialogError(); as f) {
            <nz-alert
              class="feedback"
              nzType="error"
              nzShowIcon
              [nzMessage]="f.key | translate: f.params"
            ></nz-alert>
          }
          <p>
            <strong>{{ course.code }}</strong>
            <nz-tag>{{ 'skiSchool.courseStatus.' + course.status | translate }}</nz-tag>
            {{ course.week_start }} – {{ course.end_date }} · {{ course.enrolled }} /
            {{ course.capacity }}
          </p>
          <p>
            @for (status of statuses; track status) {
              @if (status !== course.status) {
                <button
                  nz-button
                  nzSize="small"
                  [attr.data-test]="'status-' + status"
                  (click)="setStatus(course, status)"
                >
                  {{ 'skiSchool.courseStatus.' + status | translate }}
                </button>
              }
            }
            <button nz-button nzSize="small" (click)="bibs(course)">
              {{ 'skiSchool.action.printBibs' | translate }}
            </button>
          </p>

          <h4 class="section-title">{{ 'skiSchool.section.attendance' | translate }}</h4>
          <div class="toolbar">
            <label class="field" for="ca-date">
              <span>{{ 'skiSchool.field.date' | translate }}</span>
              <input nz-input id="ca-date" type="date" [(ngModel)]="attendanceDate" />
            </label>
            <button nz-button data-test="save-attendance" (click)="saveAttendance(course)">
              {{ 'skiSchool.action.saveAttendance' | translate }}
            </button>
          </div>
          @for (student of course.enrollments; track student.id) {
            <div class="student-row">
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label
                nz-checkbox
                [ngModel]="presence()[student.id] ?? false"
                (ngModelChange)="setPresence(student.id, $event)"
              ></label>
              <span>
                #{{ student.bib_number }} {{ student.student_name }}
                <small class="hint"
                  >{{ 'skiSchool.label.attendanceRate' | translate }}:
                  {{ rate(student) | number: '1.0-0' }}%</small
                >
                <button nz-button nzSize="small" (click)="packageFor.set(student.id)">
                  {{ 'skiSchool.action.package' | translate }}
                </button>
                <button nz-button nzSize="small" nzDanger (click)="withdraw(course, student)">
                  {{ 'skiSchool.action.withdraw' | translate }}
                </button>
              </span>
            </div>
            @if (packageFor() === student.id) {
              <app-ski-school-package
                kind="enrollment"
                [ownerId]="student.id"
                [items]="student.package_items"
                [vatRegime]="course.vat_regime"
                [invoiced]="student.invoice_id !== null"
                [contactId]="contactId()"
                (changed)="refresh(course.id)"
              >
                <app-ski-school-contact-select
                  [(value)]="contactId"
                ></app-ski-school-contact-select>
              </app-ski-school-package>
            }
          }

          <h4 class="section-title">{{ 'skiSchool.section.enroll' | translate }}</h4>
          <div class="form-grid">
            <label class="field" for="ce-name">
              <span>{{ 'skiSchool.field.studentName' | translate }}</span>
              <input nz-input id="ce-name" [(ngModel)]="enrol.student_name" />
            </label>
            <label class="field" for="ce-birth">
              <span>{{ 'skiSchool.field.birthDate' | translate }}</span>
              <input nz-input id="ce-birth" type="date" [(ngModel)]="enrol.birth_date" />
            </label>
            <label class="field" for="ce-guardian">
              <span>{{ 'skiSchool.field.guardianName' | translate }}</span>
              <input nz-input id="ce-guardian" [(ngModel)]="enrol.guardian_name" />
            </label>
            <label class="field" for="ce-emergency-name">
              <span>{{ 'skiSchool.field.emergencyContactName' | translate }}</span>
              <input nz-input id="ce-emergency-name" [(ngModel)]="enrol.emergency_contact_name" />
            </label>
            <label class="field" for="ce-emergency-phone">
              <span>{{ 'skiSchool.field.emergencyContactPhone' | translate }}</span>
              <input nz-input id="ce-emergency-phone" [(ngModel)]="enrol.emergency_contact_phone" />
            </label>
          </div>
          <p>
            <button
              nz-button
              nzType="primary"
              data-test="enroll"
              [disabled]="!canEnroll()"
              (click)="enroll(course)"
            >
              {{ 'skiSchool.action.enroll' | translate }}
            </button>
          </p>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: ['.move-select{min-width:140px;margin-left:8px}'],
})
export class SkiSchoolCoursesComponent implements OnInit {
  protected readonly store = inject(SkiCoursesStore);
  protected readonly lookup = inject(SkiLookupStore);

  protected readonly statuses = SS_COURSE_STATUSES;
  protected readonly disciplines = computed(() => this.lookup.reference()?.disciplines ?? []);
  protected readonly languages = computed(
    () => this.lookup.reference()?.languages ?? ['IT', 'DE', 'FR', 'EN'],
  );
  protected readonly levels = computed(() => this.lookup.reference()?.levels ?? []);

  protected readonly groups = computed<SsCourse[]>(() => this.store.board()?.groups ?? []);
  /** Student id -> the group the secretariat chose after the evaluation. */
  protected readonly selection = signal<Record<string, string | null>>({});
  protected readonly moves = computed(() => buildMoves(this.selection(), this.groups()));
  protected readonly violations = computed(() => capacityViolations(this.groups(), this.moves()));
  protected readonly violationNames = computed(() =>
    this.violations()
      .map((group) => group.code)
      .join(', '),
  );

  protected readonly feedback = signal<SsFeedback | null>(null);
  protected readonly dialogError = signal<SsFeedback | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly packageFor = signal<string | null>(null);
  protected readonly contactId = signal<string | null>(null);
  protected readonly presence = signal<Record<string, boolean>>({});

  protected disciplineFilter: string | null = null;
  protected reason = '';
  protected editing: SsCourse | null = null;
  protected form: CourseForm = this.blankForm();
  protected attendanceDate = '';
  protected enrol = this.blankEnrol();

  async ngOnInit(): Promise<void> {
    await this.lookup.load();
    await this.reload();
  }

  protected async reload(): Promise<void> {
    await Promise.all([
      this.store.loadBoard(this.store.weekStart(), this.disciplineFilter),
      this.store.load({
        week_start: this.store.weekStart(),
        discipline: this.disciplineFilter ?? undefined,
      }),
    ]);
    this.selection.set({});
  }

  protected changeWeek(date: string): Promise<void> {
    if (date === '') {
      return Promise.resolve();
    }
    return this.store.loadBoard(mondayOf(date), this.disciplineFilter).then(() => {
      this.selection.set({});
      return this.store.load({
        week_start: mondayOf(date),
        discipline: this.disciplineFilter ?? undefined,
      });
    });
  }

  private blankForm(): CourseForm {
    return {
      discipline: null,
      level_id: null,
      instructor_id: null,
      language_code: 'IT',
      week_start: this.store.weekStart(),
      end_date: addDays(this.store.weekStart(), 5),
      daily_start_time: '10:00',
      duration_minutes: 120,
      capacity: 8,
      min_participants: 3,
      meeting_point: '',
      price_net: null,
    };
  }

  private blankEnrol() {
    return {
      student_name: '',
      birth_date: '',
      guardian_name: '',
      emergency_contact_name: '',
      emergency_contact_phone: '',
    };
  }

  // --- Level board ---

  protected select(studentId: string, target: string | null): void {
    this.selection.update((current) => ({ ...current, [studentId]: target }));
  }

  protected places(group: SsCourse): number {
    return group.capacity - freePlacesAfter(group, this.moves(), this.groups());
  }

  protected isOver(group: SsCourse): boolean {
    return this.violations().some((candidate) => candidate.id === group.id);
  }

  protected targetLabel(group: SsCourse): string {
    return `${group.level?.code ?? group.code} (${freePlacesAfter(group, this.moves(), this.groups())})`;
  }

  protected async transfer(): Promise<void> {
    const outcome = await this.store.transfer(
      this.moves(),
      this.reason === '' ? null : this.reason,
    );
    this.feedback.set(feedbackOf(outcome, 'skiSchool.message.studentsTransferred'));
    if (outcome.ok) {
      this.reason = '';
    }
    await this.reload();
  }

  // --- Courses ---

  protected openForm(course: SsCourse | null): void {
    this.editing = course;
    this.dialogError.set(null);
    this.form =
      course === null
        ? this.blankForm()
        : {
            discipline: course.discipline,
            level_id: course.level_id,
            instructor_id: course.instructor_id,
            language_code: course.language_code,
            week_start: course.week_start,
            end_date: course.end_date,
            daily_start_time: course.daily_start_time,
            duration_minutes: course.duration_minutes,
            capacity: course.capacity,
            min_participants: course.min_participants,
            meeting_point: course.meeting_point ?? '',
            price_net: Number(course.price_net),
          };
    this.formOpen.set(true);
  }

  protected canSave(): boolean {
    return (
      this.form.discipline !== null &&
      this.form.level_id !== null &&
      this.form.week_start !== '' &&
      this.form.daily_start_time !== ''
    );
  }

  protected async save(): Promise<void> {
    const form = this.form;
    const payload: SsCoursePayload = {
      discipline: form.discipline as SsDiscipline,
      level_id: form.level_id as string,
      instructor_id: form.instructor_id,
      language_code: form.language_code,
      week_start: form.week_start,
      end_date: form.end_date === '' ? null : form.end_date,
      daily_start_time: form.daily_start_time,
      duration_minutes: form.duration_minutes,
      capacity: form.capacity,
      min_participants: form.min_participants,
      meeting_point: form.meeting_point === '' ? null : form.meeting_point,
      price_net: form.price_net,
    };
    const outcome = await this.store.save(payload, this.editing?.id ?? null);
    if (!outcome.ok) {
      this.dialogError.set(feedbackOf(outcome, ''));
      return;
    }
    this.formOpen.set(false);
    this.feedback.set(feedbackOf(outcome, 'skiSchool.message.courseSaved'));
    await this.reload();
  }

  protected async openCourse(id: string): Promise<void> {
    this.dialogError.set(null);
    this.packageFor.set(null);
    this.enrol = this.blankEnrol();
    await this.store.open(id);
    const course = this.store.detail();
    this.attendanceDate = course?.week_start ?? '';
    this.presence.set(
      Object.fromEntries((course?.enrollments ?? []).map((student) => [student.id, true])),
    );
  }

  protected async refresh(id: string): Promise<void> {
    await this.store.open(id);
    await this.reload();
  }

  protected async setStatus(course: SsCourse, status: SsCourseStatus): Promise<void> {
    const outcome = await this.store.setStatus(course.id, status);
    this.dialogError.set(outcome.ok ? null : feedbackOf(outcome, ''));
    this.feedback.set(
      outcome.ok ? feedbackOf(outcome, 'skiSchool.message.courseStatusChanged') : null,
    );
    await this.refresh(course.id);
  }

  protected async bibs(course: SsCourse): Promise<void> {
    const outcome = await this.store.printBibs(course);
    if (!outcome.ok) {
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }

  protected setPresence(id: string, present: boolean): void {
    this.presence.update((current) => ({ ...current, [id]: present }));
  }

  protected rate(student: SsEnrollment): number {
    return attendanceRate(student);
  }

  protected async saveAttendance(course: SsCourse): Promise<void> {
    const entries = course.enrollments.map((student) => ({
      enrollment_id: student.id,
      present: this.presence()[student.id] ?? false,
    }));
    const outcome = await this.store.recordAttendance(course.id, this.attendanceDate, entries);
    this.dialogError.set(outcome.ok ? null : feedbackOf(outcome, ''));
    this.feedback.set(outcome.ok ? feedbackOf(outcome, 'skiSchool.message.attendanceSaved') : null);
    await this.refresh(course.id);
  }

  protected canEnroll(): boolean {
    const enrol = this.enrol;
    return (
      enrol.student_name.trim() !== '' &&
      enrol.emergency_contact_name.trim() !== '' &&
      enrol.emergency_contact_phone.trim() !== ''
    );
  }

  protected async enroll(course: SsCourse): Promise<void> {
    const enrol = this.enrol;
    const outcome = await this.store.enroll(course.id, {
      student_name: enrol.student_name.trim(),
      birth_date: enrol.birth_date === '' ? null : enrol.birth_date,
      guardian_name: enrol.guardian_name === '' ? null : enrol.guardian_name,
      emergency_contact_name: enrol.emergency_contact_name.trim(),
      emergency_contact_phone: enrol.emergency_contact_phone.trim(),
    });
    this.dialogError.set(outcome.ok ? null : feedbackOf(outcome, ''));
    this.feedback.set(outcome.ok ? feedbackOf(outcome, 'skiSchool.message.studentEnrolled') : null);
    if (outcome.ok) {
      this.enrol = this.blankEnrol();
    }
    await this.refresh(course.id);
  }

  protected async withdraw(course: SsCourse, student: SsEnrollment): Promise<void> {
    const outcome = await this.store.withdraw(student.id);
    this.dialogError.set(outcome.ok ? null : feedbackOf(outcome, ''));
    this.feedback.set(
      outcome.ok ? feedbackOf(outcome, 'skiSchool.message.studentWithdrawn') : null,
    );
    await this.refresh(course.id);
  }
}
