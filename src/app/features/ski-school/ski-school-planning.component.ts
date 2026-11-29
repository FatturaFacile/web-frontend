import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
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
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  SsBoardFilters,
  SsBoardInstructor,
  SsBoardLesson,
  SsBookLessonPayload,
  SsDiscipline,
  SsRotationQuery,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SkiSchoolContactSelectComponent } from './ski-school-contact-select.component';
import { SkiSchoolPackageComponent } from './ski-school-package.component';
import { SkiLookupStore, SkiPlanningStore } from './ski-school.stores';
import {
  addDays,
  conflictingLesson,
  endTime,
  feedbackOf,
  filterBoardInstructors,
  gridSpan,
  isOverloaded,
  lessonStatusColor,
  loadPercent,
  preselectedInstructorId,
  SsFeedback,
} from './ski-school.util';

interface BookForm {
  discipline: SsDiscipline | null;
  language: string;
  date: string;
  start: string;
  slotMinutes: number;
  slotCount: number;
  participants: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  requestedInstructorId: string | null;
  instructorId: string | null;
  autoAssign: boolean;
}

/**
 * High-density planning board of a day: one row per instructor, one column per 30 or 55 minute slot. The secretariat filters instantly by
 * discipline, spoken language, availability for a slot and requested instructor; a click on a free slot books a lesson there; unassigned
 * lessons wait in the strip above and are assigned in the quick assign dialog, which shows the fair rotation ranking (lowest hours in the
 * week first, the requested instructor on top) and the reason why an instructor cannot take the slot.
 */
@Component({
  selector: 'app-ski-school-planning',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    NgTemplateOutlet,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzRadioModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTagModule,
    PageHeaderComponent,
    SkiSchoolContactSelectComponent,
    SkiSchoolPackageComponent,
    TranslatePipe,
  ],
  providers: [SkiPlanningStore],
  styleUrl: './ski-school.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.SKI_SCHOOL_PLANNING' | translate"
      [subtitle]="'skiSchool.section.planningSubtitle' | translate"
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
      <button nz-button (click)="shiftDay(-1)">‹</button>
      <label class="field" for="sp-date">
        <span>{{ 'skiSchool.filter.date' | translate }}</span>
        <input
          nz-input
          id="sp-date"
          type="date"
          [ngModel]="store.date()"
          (ngModelChange)="changeDate($event)"
        />
      </label>
      <button nz-button (click)="shiftDay(1)">›</button>
      <nz-radio-group
        data-test="slot-toggle"
        [ngModel]="store.slotMinutes()"
        (ngModelChange)="changeSlot($event)"
      >
        @for (minutes of slotOptions(); track minutes) {
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label nz-radio-button [nzValue]="minutes">{{ minutes }}′</label>
        }
      </nz-radio-group>
      <label class="field" for="sp-discipline">
        <span>{{ 'skiSchool.filter.discipline' | translate }}</span>
        <nz-select
          nzId="sp-discipline"
          nzAllowClear
          [ngModel]="filters().discipline ?? null"
          (ngModelChange)="setFilter({ discipline: $event ?? undefined })"
        >
          @for (discipline of disciplines(); track discipline) {
            <nz-option
              [nzValue]="discipline"
              [nzLabel]="'skiSchool.discipline.' + discipline | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <div class="field">
        <span>{{ 'skiSchool.filter.language' | translate }}</span>
        <span class="lang-badges">
          @for (language of languages(); track language) {
            <nz-tag
              nzMode="checkable"
              data-test="language-badge"
              [nzChecked]="filters().language === language"
              (nzCheckedChange)="setFilter({ language: $event ? language : undefined })"
              >{{ language }}</nz-tag
            >
          }
        </span>
      </div>
      <label class="field" for="sp-requested">
        <span>{{ 'skiSchool.filter.requestedInstructor' | translate }}</span>
        <nz-select
          nzId="sp-requested"
          nzAllowClear
          nzShowSearch
          [ngModel]="filters().instructor_id ?? null"
          (ngModelChange)="setFilter({ instructor_id: $event ?? undefined })"
        >
          @for (instructor of lookup.instructors(); track instructor.id) {
            <nz-option [nzValue]="instructor.id" [nzLabel]="instructor.full_name"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="sp-slot-start">
        <span>{{ 'skiSchool.filter.availableAt' | translate }}</span>
        <nz-select
          nzId="sp-slot-start"
          nzAllowClear
          [ngModel]="filters().slot_start ?? null"
          (ngModelChange)="
            setFilter({
              slot_start: $event ?? undefined,
              only_available: $event ? true : undefined,
            })
          "
        >
          @for (slot of store.board()?.slots ?? []; track slot.start) {
            <nz-option [nzValue]="slot.start" [nzLabel]="slot.start"></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      <button nz-button nzType="primary" data-test="new-lesson" (click)="openBook(null, null)">
        {{ 'skiSchool.action.newLesson' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.board(); as board) {
        @if (board.unassigned.length > 0) {
          <h4>{{ 'skiSchool.section.unassigned' | translate }} ({{ board.unassigned.length }})</h4>
          <div class="unassigned-strip" data-test="unassigned-strip">
            @for (lesson of board.unassigned; track lesson.id) {
              <nz-tag nzColor="orange" class="clickable" (click)="openLesson(lesson)">
                {{ lesson.start_time }} · {{ lesson.customer_name }} ·
                {{ 'skiSchool.discipline.' + lesson.discipline | translate }} ·
                {{ lesson.language_code }}
              </nz-tag>
            }
          </div>
        }

        <div class="board" data-test="board" [style.--slots]="board.slots.length">
          <div class="board-row board-head">
            <div class="board-name">{{ 'skiSchool.column.instructor' | translate }}</div>
            @for (slot of board.slots; track slot.start) {
              <div class="board-slot" style="grid-row: 1; cursor: default">{{ slot.start }}</div>
            }
          </div>
          @for (instructor of rows(); track instructor.id) {
            <div class="board-row" data-test="board-row">
              <div class="board-name">
                <strong>{{ instructor.name }}</strong>
                <span class="lang-badges">
                  @for (language of instructor.languages; track language) {
                    <nz-tag nzColor="blue">{{ language }}</nz-tag>
                  }
                </span>
                <small [class.over]="overloaded(instructor)">
                  {{ instructor.hours_in_week | number: '1.0-1' }}h{{
                    instructor.max_weekly_hours ? ' / ' + instructor.max_weekly_hours + 'h' : ''
                  }}
                </small>
              </div>
              @for (slot of board.slots; track slot.start; let index = $index) {
                <button
                  type="button"
                  class="board-slot"
                  style="grid-row: 1"
                  [class.busy]="!instructor.free_slots.includes(slot.start)"
                  [style.grid-column]="index + 2"
                  [attr.data-test]="'slot-' + instructor.id + '-' + slot.start"
                  (click)="slotClicked(instructor, slot.start)"
                >
                  <span class="sr-only">{{ slot.start }}</span>
                </button>
              }
              @for (course of instructor.courses; track course.id) {
                <div
                  class="board-block course"
                  style="grid-row: 1"
                  [style.grid-column]="span(course.start_time, course.end_time)"
                >
                  {{ course.code }}
                </div>
              }
              @for (blackout of instructor.blackouts; track blackout.id) {
                <div
                  class="board-block blackout"
                  style="grid-row: 1"
                  [style.grid-column]="span(blackout.start_time, blackout.end_time)"
                >
                  {{ 'skiSchool.availabilityKind.' + blackout.kind | translate }}
                </div>
              }
              @for (lesson of instructor.lessons; track lesson.id) {
                <button
                  type="button"
                  class="board-block lesson"
                  style="grid-row: 1"
                  data-test="board-lesson"
                  [class.completed]="lesson.status === 'COMPLETED'"
                  [style.grid-column]="span(lesson.start_time, lesson.end_time)"
                  (click)="openLesson(lesson)"
                >
                  {{ lesson.customer_name }} · {{ lesson.language_code }}
                </button>
              }
            </div>
          } @empty {
            <p class="hint" style="padding: 16px">
              {{ 'skiSchool.label.noInstructors' | translate }}
            </p>
          }
        </div>
      }
    </nz-spin>

    <!-- Fair rotation ranking: shared by the booking and the quick assign dialogs -->
    <ng-template #ranking>
      @if (store.rotationLoading()) {
        <nz-spin></nz-spin>
      }
      @for (row of store.rotation(); track row.instructor_id) {
        <div class="rank-row" [class.rejected]="!row.eligible" data-test="rank-row">
          <strong>{{ row.rank ?? '–' }}</strong>
          <span>
            @if (assignFor() !== null) {
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label
                nz-radio
                [ngModel]="selectedInstructor()"
                [nzValue]="row.instructor_id"
                [nzDisabled]="!row.eligible"
                (ngModelChange)="selectedInstructor.set($event)"
              >
                {{ row.name }}
              </label>
            }
            @if (row.is_requested) {
              <nz-tag nzColor="gold">{{ 'skiSchool.label.requested' | translate }}</nz-tag>
            }
            @for (reason of row.reasons; track reason) {
              <nz-tag nzColor="red">{{ 'skiSchool.reason.' + reason | translate }}</nz-tag>
            }
          </span>
          <span>
            <span class="load-bar"><i [style.width.%]="percent(row)"></i></span>
            <small>{{ row.hours_in_period | number: '1.0-2' }}h</small>
          </span>
          @if (row.rank === 1) {
            <nz-tag nzColor="green">{{ 'skiSchool.label.suggested' | translate }}</nz-tag>
          }
        </div>
      }
    </ng-template>

    <!-- Booking dialog -->
    <nz-modal
      [nzVisible]="bookOpen()"
      [nzTitle]="'skiSchool.section.bookLesson' | translate"
      [nzOkText]="'skiSchool.action.book' | translate"
      [nzCancelText]="'skiSchool.action.cancel' | translate"
      [nzOkDisabled]="!canBook()"
      nzWidth="760px"
      (nzOnOk)="book()"
      (nzOnCancel)="bookOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as f) {
          <nz-alert
            class="feedback"
            data-test="dialog-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.key | translate: f.params"
          ></nz-alert>
        }
        <div class="form-grid">
          <label class="field" for="sb-discipline">
            <span>{{ 'skiSchool.field.discipline' | translate }}</span>
            <nz-select nzId="sb-discipline" [(ngModel)]="bookForm.discipline">
              @for (discipline of disciplines(); track discipline) {
                <nz-option
                  [nzValue]="discipline"
                  [nzLabel]="'skiSchool.discipline.' + discipline | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="sb-language">
            <span>{{ 'skiSchool.field.language' | translate }}</span>
            <nz-select nzId="sb-language" [(ngModel)]="bookForm.language">
              @for (language of languages(); track language) {
                <nz-option [nzValue]="language" [nzLabel]="language"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="sb-date">
            <span>{{ 'skiSchool.field.date' | translate }}</span>
            <input nz-input id="sb-date" type="date" [(ngModel)]="bookForm.date" />
          </label>
          <label class="field" for="sb-start">
            <span>{{ 'skiSchool.field.startTime' | translate }}</span>
            <input nz-input id="sb-start" type="time" [(ngModel)]="bookForm.start" />
          </label>
          <label class="field" for="sb-slot">
            <span>{{ 'skiSchool.field.slotMinutes' | translate }}</span>
            <nz-select nzId="sb-slot" [(ngModel)]="bookForm.slotMinutes">
              @for (minutes of slotOptions(); track minutes) {
                <nz-option [nzValue]="minutes" [nzLabel]="minutes + '′'"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="sb-count">
            <span>{{ 'skiSchool.field.slotCount' | translate }}</span>
            <nz-input-number
              nzId="sb-count"
              [nzMin]="1"
              [nzMax]="maxSlots()"
              [(ngModel)]="bookForm.slotCount"
            ></nz-input-number>
          </label>
          <label class="field" for="sb-name">
            <span>{{ 'skiSchool.field.customerName' | translate }}</span>
            <input nz-input id="sb-name" [(ngModel)]="bookForm.customerName" />
          </label>
          <label class="field" for="sb-email">
            <span>{{ 'skiSchool.field.customerEmail' | translate }}</span>
            <input nz-input id="sb-email" [(ngModel)]="bookForm.customerEmail" />
          </label>
          <label class="field" for="sb-phone">
            <span>{{ 'skiSchool.field.customerPhone' | translate }}</span>
            <input nz-input id="sb-phone" [(ngModel)]="bookForm.customerPhone" />
          </label>
          <label class="field" for="sb-participants">
            <span>{{ 'skiSchool.field.participants' | translate }}</span>
            <nz-input-number
              nzId="sb-participants"
              [nzMin]="1"
              [nzMax]="30"
              [(ngModel)]="bookForm.participants"
            ></nz-input-number>
          </label>
          <label class="field" for="sb-requested">
            <span>{{ 'skiSchool.field.requestedInstructor' | translate }}</span>
            <nz-select
              nzId="sb-requested"
              nzAllowClear
              nzShowSearch
              [(ngModel)]="bookForm.requestedInstructorId"
            >
              @for (instructor of lookup.instructors(); track instructor.id) {
                <nz-option [nzValue]="instructor.id" [nzLabel]="instructor.full_name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="sb-auto">
            <span>{{ 'skiSchool.field.autoAssign' | translate }}</span>
            <nz-switch nzId="sb-auto" [(ngModel)]="bookForm.autoAssign"></nz-switch>
          </label>
        </div>
        <p>
          <button
            nz-button
            data-test="check-rotation"
            [disabled]="!canBook()"
            (click)="checkRotation()"
          >
            {{ 'skiSchool.action.showRanking' | translate }}
          </button>
        </p>
        <ng-container [ngTemplateOutlet]="ranking"></ng-container>
      </ng-container>
    </nz-modal>

    <!-- Lesson dialog: details, assignment, completion, package and invoice -->
    <nz-modal
      [nzVisible]="store.lesson() !== null"
      [nzTitle]="'skiSchool.section.lesson' | translate"
      [nzFooter]="null"
      nzWidth="820px"
      (nzOnCancel)="store.closeLesson()"
    >
      <ng-container *nzModalContent>
        @if (store.lesson(); as lesson) {
          @if (dialogError(); as f) {
            <nz-alert
              class="feedback"
              nzType="error"
              nzShowIcon
              [nzMessage]="f.key | translate: f.params"
            ></nz-alert>
          }
          <p>
            <strong>{{ lesson.reference }}</strong>
            <nz-tag [nzColor]="statusColor(lesson.status)">{{
              'skiSchool.lessonStatus.' + lesson.status | translate
            }}</nz-tag>
            <nz-tag>{{
              'skiSchool.assignmentMethod.' + lesson.assignment_method | translate
            }}</nz-tag>
            @if (lesson.is_nominated) {
              <nz-tag nzColor="gold">{{ 'skiSchool.label.requested' | translate }}</nz-tag>
            }
          </p>
          <p>
            {{ lesson.lesson_date }} {{ lesson.start_time }}–{{ lesson.end_time }} ·
            {{ 'skiSchool.discipline.' + lesson.discipline | translate }} ·
            {{ lesson.language_code }} · {{ lesson.customer_name }} ({{ lesson.participants }}) ·
            {{ lesson.instructor_name ?? ('skiSchool.label.unassigned' | translate) }}
          </p>
          <p class="hint">
            {{ 'skiSchool.label.lessonPrice' | translate }}: {{ lesson.price_net }}
          </p>

          @if (lesson.status === 'REQUESTED' || lesson.status === 'CONFIRMED') {
            <p>
              <button
                nz-button
                nzType="primary"
                data-test="open-assign"
                (click)="openAssign(lesson.id)"
              >
                {{ 'skiSchool.action.assign' | translate }}
              </button>
              @if (lesson.instructor_id) {
                <button nz-button data-test="complete-lesson" (click)="complete(lesson.id)">
                  {{ 'skiSchool.action.complete' | translate }}
                </button>
              }
              <button nz-button nzDanger (click)="cancel(lesson.id, false)">
                {{ 'skiSchool.action.cancelLesson' | translate }}
              </button>
              <button nz-button nzDanger (click)="cancel(lesson.id, true)">
                {{ 'skiSchool.action.noShow' | translate }}
              </button>
            </p>
            <div class="form-grid">
              <label class="field" for="sr-date">
                <span>{{ 'skiSchool.field.date' | translate }}</span>
                <input nz-input id="sr-date" type="date" [(ngModel)]="moveDate" />
              </label>
              <label class="field" for="sr-start">
                <span>{{ 'skiSchool.field.startTime' | translate }}</span>
                <input nz-input id="sr-start" type="time" [(ngModel)]="moveStart" />
              </label>
              <label class="field" for="sr-ins">
                <span>{{ 'skiSchool.field.instructor' | translate }}</span>
                <nz-select nzId="sr-ins" nzAllowClear [(ngModel)]="moveInstructor">
                  @for (instructor of lookup.instructors(); track instructor.id) {
                    <nz-option
                      [nzValue]="instructor.id"
                      [nzLabel]="instructor.full_name"
                    ></nz-option>
                  }
                </nz-select>
              </label>
            </div>
            <p>
              <button nz-button data-test="reschedule" (click)="reschedule(lesson.id)">
                {{ 'skiSchool.action.reschedule' | translate }}
              </button>
            </p>
          }

          @if (lesson.status !== 'CANCELLED' && lesson.status !== 'NO_SHOW') {
            <h4 class="section-title">{{ 'skiSchool.section.package' | translate }}</h4>
            <app-ski-school-package
              kind="lesson"
              [ownerId]="lesson.id"
              [items]="lesson.package_items"
              [vatRegime]="lesson.vat_regime"
              [invoiced]="lesson.invoice_id !== null"
              [contactId]="contactId()"
              (changed)="reopen(lesson.id)"
            >
              <app-ski-school-contact-select [(value)]="contactId"></app-ski-school-contact-select>
            </app-ski-school-package>
          }
        }
      </ng-container>
    </nz-modal>

    <!-- Quick assign: fair rotation ranking -->
    <nz-modal
      [nzVisible]="assignFor() !== null"
      [nzTitle]="'skiSchool.section.quickAssign' | translate"
      [nzOkText]="'skiSchool.action.assign' | translate"
      [nzCancelText]="'skiSchool.action.cancel' | translate"
      nzWidth="680px"
      (nzOnOk)="confirmAssign(false)"
      (nzOnCancel)="assignFor.set(null)"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as f) {
          <nz-alert
            class="feedback"
            data-test="assign-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.key | translate: f.params"
          ></nz-alert>
        }
        <p class="hint">{{ 'skiSchool.label.rotationHint' | translate }}</p>
        <ng-container [ngTemplateOutlet]="ranking"></ng-container>
        <p>
          <button nz-button data-test="assign-auto" (click)="confirmAssign(true)">
            {{ 'skiSchool.action.assignRotation' | translate }}
          </button>
        </p>
      </ng-container>
    </nz-modal>
  `,
  styles: ['.clickable{cursor:pointer}.over{color:#f5222d}'],
})
export class SkiSchoolPlanningComponent implements OnInit {
  protected readonly store = inject(SkiPlanningStore);
  protected readonly lookup = inject(SkiLookupStore);

  protected readonly filters = signal<SsBoardFilters>({});
  protected readonly rows = computed<SsBoardInstructor[]>(() =>
    filterBoardInstructors(this.store.board(), this.filters()),
  );
  protected readonly disciplines = computed(() => this.lookup.reference()?.disciplines ?? []);
  protected readonly languages = computed(
    () => this.lookup.reference()?.languages ?? ['IT', 'DE', 'FR', 'EN'],
  );
  protected readonly slotOptions = computed(
    () => this.lookup.reference()?.slot_minutes ?? [30, 55],
  );
  protected readonly maxSlots = computed(() => this.lookup.reference()?.max_slots_per_lesson ?? 8);

  protected readonly feedback = signal<SsFeedback | null>(null);
  protected readonly dialogError = signal<SsFeedback | null>(null);
  protected readonly bookOpen = signal(false);
  protected readonly assignFor = signal<string | null>(null);
  protected readonly selectedInstructor = signal<string | null>(null);
  protected readonly contactId = signal<string | null>(null);

  protected bookForm: BookForm = this.blankBook(null, null);
  protected moveDate = '';
  protected moveStart = '';
  protected moveInstructor: string | null = null;

  async ngOnInit(): Promise<void> {
    await this.lookup.load();
    await this.store.load();
  }

  private blankBook(instructorId: string | null, start: string | null): BookForm {
    return {
      discipline: null,
      language: 'IT',
      date: this.store.date(),
      start: start ?? '09:00',
      slotMinutes: this.store.slotMinutes(),
      slotCount: 1,
      participants: 1,
      customerName: '',
      customerEmail: '',
      customerPhone: '',
      requestedInstructorId: null,
      instructorId,
      autoAssign: instructorId === null,
    };
  }

  protected setFilter(change: Partial<SsBoardFilters>): void {
    this.filters.update((current) => ({ ...current, ...change }));
  }

  protected changeDate(date: string): Promise<void> {
    return this.store.load(date);
  }

  protected shiftDay(days: number): Promise<void> {
    return this.store.load(addDays(this.store.date(), days));
  }

  protected changeSlot(minutes: number): Promise<void> {
    return this.store.load(this.store.date(), minutes);
  }

  protected span(start: string, end: string): string {
    const board = this.store.board();
    const { column, span } = gridSpan(
      start,
      end,
      board?.day_start ?? '08:00',
      board?.slot_minutes ?? 30,
    );
    return `${column + 1} / span ${span}`;
  }

  protected overloaded(instructor: SsBoardInstructor): boolean {
    return isOverloaded(instructor);
  }

  protected statusColor(status: SsBoardLesson['status']): string {
    return lessonStatusColor(status);
  }

  protected percent(row: Parameters<typeof loadPercent>[0]): number {
    return loadPercent(row, this.store.rotation());
  }

  protected slotClicked(instructor: SsBoardInstructor, start: string): void {
    if (instructor.free_slots.includes(start)) {
      this.openBook(instructor.id, start);
    }
  }

  protected openBook(instructorId: string | null, start: string | null): void {
    this.bookForm = this.blankBook(instructorId, start);
    this.dialogError.set(null);
    this.selectedInstructor.set(null);
    this.bookOpen.set(true);
  }

  protected canBook(): boolean {
    const form = this.bookForm;
    return (
      form.discipline !== null &&
      form.customerName.trim() !== '' &&
      form.date !== '' &&
      form.start !== ''
    );
  }

  private rotationQuery(): SsRotationQuery {
    const form = this.bookForm;
    return {
      date: form.date,
      start_time: form.start,
      slot_minutes: form.slotMinutes,
      slot_count: form.slotCount,
      discipline: form.discipline ?? '',
      language: form.language,
      requested_instructor_id: form.requestedInstructorId,
    };
  }

  protected checkRotation(): Promise<void> {
    return this.store.loadRotation(this.rotationQuery());
  }

  protected async book(): Promise<void> {
    const form = this.bookForm;
    const payload: SsBookLessonPayload = {
      discipline: form.discipline as SsDiscipline,
      language_code: form.language,
      lesson_date: form.date,
      start_time: form.start,
      slot_minutes: form.slotMinutes,
      slot_count: form.slotCount,
      participants: form.participants,
      customer_name: form.customerName.trim(),
      customer_email: form.customerEmail === '' ? null : form.customerEmail,
      customer_phone: form.customerPhone === '' ? null : form.customerPhone,
      requested_instructor_id: form.requestedInstructorId,
      instructor_id: form.instructorId,
      auto_assign: form.autoAssign,
    };
    const outcome = await this.store.book(payload);
    if (!outcome.ok) {
      this.dialogError.set(feedbackOf(outcome, ''));
      return;
    }
    this.bookOpen.set(false);
    this.feedback.set(feedbackOf(outcome, 'skiSchool.message.lessonBooked'));
    await this.store.load();
  }

  protected async openLesson(lesson: Pick<SsBoardLesson, 'id'>): Promise<void> {
    this.dialogError.set(null);
    this.contactId.set(null);
    await this.store.openLesson(lesson.id);
    const open = this.store.lesson();
    this.moveDate = open?.lesson_date ?? '';
    this.moveStart = open?.start_time ?? '';
    this.moveInstructor = open?.instructor_id ?? null;
    this.contactId.set(open?.customer_contact_id ?? null);
  }

  protected async reopen(id: string): Promise<void> {
    await this.store.openLesson(id);
    await this.store.load();
  }

  protected async openAssign(lessonId: string): Promise<void> {
    const lesson = this.store.lesson();
    if (lesson === null) {
      return;
    }
    this.dialogError.set(null);
    this.assignFor.set(lessonId);
    await this.store.loadRotation({
      date: lesson.lesson_date,
      start_time: lesson.start_time,
      slot_minutes: lesson.slot_minutes,
      slot_count: lesson.slot_count,
      discipline: lesson.discipline,
      language: lesson.language_code,
      requested_instructor_id: lesson.requested_instructor_id,
      ignore_lesson_id: lesson.id,
    });
    this.selectedInstructor.set(
      preselectedInstructorId(this.store.rotation(), lesson.requested_instructor_id),
    );
  }

  /** The chosen instructor, or (rotation = true) the one the fair rotation picks on the server. */
  protected async confirmAssign(rotation: boolean): Promise<void> {
    const id = this.assignFor();
    if (id === null) {
      return;
    }
    const outcome = await this.store.assign(id, rotation ? null : this.selectedInstructor());
    if (!outcome.ok) {
      this.dialogError.set(feedbackOf(outcome, ''));
      return;
    }
    this.assignFor.set(null);
    this.feedback.set(feedbackOf(outcome, 'skiSchool.message.lessonAssigned'));
    await this.reopen(id);
  }

  protected async complete(id: string): Promise<void> {
    const outcome = await this.store.complete(id);
    this.report(outcome, 'skiSchool.message.lessonCompleted');
    await this.reopen(id);
  }

  protected async cancel(id: string, noShow: boolean): Promise<void> {
    const outcome = await this.store.cancel(id, noShow);
    this.report(outcome, 'skiSchool.message.lessonCancelled');
    if (outcome.ok) {
      this.store.closeLesson();
    }
    await this.store.load();
  }

  protected async reschedule(id: string): Promise<void> {
    const lesson = this.store.lesson();
    const start = this.moveStart === '' ? undefined : this.moveStart;
    if (lesson !== null && start !== undefined) {
      const board = this.store.board();
      const holder = board?.instructors.find((candidate) => candidate.id === this.moveInstructor);
      const conflict = holder
        ? conflictingLesson(
            holder,
            start,
            endTime(start, lesson.slot_minutes, lesson.slot_count),
            id,
          )
        : null;
      if (conflict !== null) {
        this.dialogError.set({
          type: 'error',
          key: 'skiSchool.error.instructor_conflict',
          params: { instructor: holder?.name ?? '', reason: 'lesson_conflict' },
        });
        return;
      }
    }
    const outcome = await this.store.reschedule(id, {
      lesson_date: this.moveDate === '' ? undefined : this.moveDate,
      start_time: start,
      instructor_id: this.moveInstructor,
    });
    this.report(outcome, 'skiSchool.message.lessonRescheduled');
    await this.reopen(id);
  }

  private report(outcome: Parameters<typeof feedbackOf>[0], successKey: string): void {
    this.dialogError.set(outcome.ok ? null : feedbackOf(outcome, ''));
    this.feedback.set(outcome.ok ? feedbackOf(outcome, successKey) : null);
  }
}
