import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  SsDiscipline,
  SsItemType,
  SsPublicAddonSelection,
  SupportedLanguage,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { SkiPublicBookingStore, SsPublicMode } from './ski-school.stores';
import { centsToAmount, errorKey, SsOutcome } from './ski-school.util';

/** Index of the steps of the stepper: discipline and language, date and time or course level, instructor, add-ons and details, confirmation. */
export const BOOKING_STEPS = {
  discipline: 0,
  when: 1,
  instructor: 2,
  addons: 3,
  confirmation: 4,
} as const;

const LANGUAGES: readonly SupportedLanguage[] = ['it', 'en', 'de', 'fr'];

/**
 * The public, multilingual booking stepper of a school (`/ski-school/book/:slug`, no login, no application shell): the tourist picks the
 * discipline and the spoken language, then either a day with the free slots (private lesson) or a weekly course of a technical level, an
 * optional requested instructor, optional rental / avalanche kit / skipass add-ons, and confirms. Prices come from the API; the portal never
 * sends one. Every text comes from the seeded dictionary.
 */
@Component({
  selector: 'app-ski-school-public-booking',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzInputModule,
    NzInputNumberModule,
    NzRadioModule,
    NzSelectModule,
    NzSpinModule,
    NzStepsModule,
    NzTagModule,
    TranslatePipe,
  ],
  providers: [SkiPublicBookingStore],
  styleUrl: './ski-school.scss',
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      padding: 16px;
      background: #f5f7fa;
    }
    .actions {
      display: flex;
      gap: 8px;
      margin-top: 16px;
    }
  `,
  template: `
    <div class="stepper-card">
      <div class="toolbar">
        <h2>{{ 'PAGE_TITLE.SKI_SCHOOL_BOOKING' | translate }}</h2>
        <span class="spacer"></span>
        <nz-select
          data-test="language"
          [ngModel]="language()"
          (ngModelChange)="setLanguage($event)"
          [attr.aria-label]="'skiSchool.public.language' | translate"
        >
          @for (code of languages; track code) {
            <nz-option [nzValue]="code" [nzLabel]="code.toUpperCase()"></nz-option>
          }
        </nz-select>
      </div>

      @if (store.notFound()) {
        <nz-alert
          data-test="not-found"
          nzType="error"
          nzShowIcon
          [nzMessage]="'skiSchool.public.notFound' | translate"
        ></nz-alert>
      } @else if (store.catalogue(); as catalogue) {
        <nz-steps [nzCurrent]="step()" nzSize="small">
          <nz-step [nzTitle]="'skiSchool.public.step.discipline' | translate"></nz-step>
          <nz-step
            [nzTitle]="
              (mode() === 'lesson'
                ? 'skiSchool.public.step.dateTime'
                : 'skiSchool.public.step.course'
              ) | translate
            "
          ></nz-step>
          <nz-step [nzTitle]="'skiSchool.public.step.instructor' | translate"></nz-step>
          <nz-step [nzTitle]="'skiSchool.public.step.addons' | translate"></nz-step>
          <nz-step [nzTitle]="'skiSchool.public.step.confirmation' | translate"></nz-step>
        </nz-steps>

        <nz-card class="section-title">
          @if (failure(); as key) {
            <nz-alert
              class="feedback"
              data-test="booking-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="key.key | translate: key.params"
            ></nz-alert>
          }
          @if (store.error(); as key) {
            <nz-alert
              class="feedback"
              nzType="error"
              nzShowIcon
              [nzMessage]="key | translate"
            ></nz-alert>
          }

          @switch (step()) {
            @case (0) {
              <nz-radio-group
                data-test="mode"
                [ngModel]="mode()"
                (ngModelChange)="mode.set($event)"
              >
                <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                <label nz-radio-button nzValue="lesson">{{
                  'skiSchool.public.mode.lesson' | translate
                }}</label>
                <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                <label nz-radio-button nzValue="course">{{
                  'skiSchool.public.mode.course' | translate
                }}</label>
              </nz-radio-group>
              <div class="form-grid section-title">
                <label class="field" for="pb-discipline">
                  <span>{{ 'skiSchool.field.discipline' | translate }}</span>
                  <nz-select
                    nzId="pb-discipline"
                    [ngModel]="discipline()"
                    (ngModelChange)="discipline.set($event)"
                  >
                    @for (item of catalogue.disciplines; track item) {
                      <nz-option
                        [nzValue]="item"
                        [nzLabel]="'skiSchool.discipline.' + item | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field" for="pb-language">
                  <span>{{ 'skiSchool.field.language' | translate }}</span>
                  <nz-select
                    nzId="pb-language"
                    [ngModel]="spoken()"
                    (ngModelChange)="spoken.set($event)"
                  >
                    @for (item of catalogue.languages; track item) {
                      <nz-option [nzValue]="item" [nzLabel]="item"></nz-option>
                    }
                  </nz-select>
                </label>
              </div>
            }
            @case (1) {
              @if (mode() === 'lesson') {
                <div class="form-grid">
                  <label class="field" for="pb-date">
                    <span>{{ 'skiSchool.field.date' | translate }}</span>
                    <input
                      nz-input
                      id="pb-date"
                      type="date"
                      [ngModel]="date()"
                      (ngModelChange)="date.set($event)"
                    />
                  </label>
                  <label class="field" for="pb-slot">
                    <span>{{ 'skiSchool.field.slotMinutes' | translate }}</span>
                    <nz-select
                      nzId="pb-slot"
                      [ngModel]="slotMinutes()"
                      (ngModelChange)="slotMinutes.set($event)"
                    >
                      @for (minutes of catalogue.slot_minutes; track minutes) {
                        <nz-option [nzValue]="minutes" [nzLabel]="minutes + '′'"></nz-option>
                      }
                    </nz-select>
                  </label>
                  <label class="field" for="pb-count">
                    <span>{{ 'skiSchool.field.slotCount' | translate }}</span>
                    <nz-input-number
                      nzId="pb-count"
                      [nzMin]="1"
                      [nzMax]="catalogue.max_slots_per_lesson"
                      [ngModel]="slotCount()"
                      (ngModelChange)="slotCount.set($event)"
                    ></nz-input-number>
                  </label>
                </div>
                <p>
                  <button
                    nz-button
                    data-test="load-slots"
                    [disabled]="date() === ''"
                    (click)="loadSlots()"
                  >
                    {{ 'skiSchool.public.showSlots' | translate }}
                  </button>
                </p>
                <nz-spin [nzSpinning]="store.loading()">
                  <div class="slot-grid" data-test="slots">
                    @for (slot of store.availability()?.slots ?? []; track slot.start) {
                      <button
                        nz-button
                        [nzType]="slot.start === startTime() ? 'primary' : 'default'"
                        (click)="startTime.set(slot.start)"
                      >
                        {{ slot.start }}
                      </button>
                    } @empty {
                      @if (store.availability()) {
                        <p class="hint">{{ 'skiSchool.public.noSlots' | translate }}</p>
                      }
                    }
                  </div>
                </nz-spin>
              } @else {
                <div class="form-grid">
                  <label class="field" for="pb-level">
                    <span>{{ 'skiSchool.field.level' | translate }}</span>
                    <nz-select
                      nzId="pb-level"
                      nzAllowClear
                      [ngModel]="levelId()"
                      (ngModelChange)="levelId.set($event ?? null)"
                    >
                      @for (level of catalogue.levels; track level.id) {
                        <nz-option
                          [nzValue]="level.id"
                          [nzLabel]="level.label_key | translate"
                        ></nz-option>
                      }
                    </nz-select>
                  </label>
                </div>
                <p>
                  <button nz-button data-test="load-courses" (click)="loadCourses()">
                    {{ 'skiSchool.public.showCourses' | translate }}
                  </button>
                </p>
                <nz-spin [nzSpinning]="store.loading()">
                  @for (course of store.courses(); track course.id) {
                    <nz-card
                      class="course-card"
                      [class.selected]="course.id === courseId()"
                      data-test="course-card"
                      (click)="courseId.set(course.id)"
                    >
                      <nz-tag [nzColor]="course.level_color ?? 'blue'">{{
                        course.level_label_key ?? course.code | translate
                      }}</nz-tag>
                      {{ course.week_start }} – {{ course.end_date }} ·
                      {{ course.daily_start_time }} ·
                      {{ 'skiSchool.public.freePlaces' | translate: { count: course.free_places } }}
                      · {{ course.price_net }} {{ catalogue.currency }}
                    </nz-card>
                  } @empty {
                    <p class="hint">{{ 'skiSchool.public.noCourses' | translate }}</p>
                  }
                </nz-spin>
              }
            }
            @case (2) {
              @if (mode() === 'lesson') {
                <p class="hint">{{ 'skiSchool.public.instructorHint' | translate }}</p>
                <nz-select
                  data-test="requested"
                  nzAllowClear
                  class="wide"
                  [ngModel]="requestedId()"
                  (ngModelChange)="requestedId.set($event ?? null)"
                  [nzPlaceHolder]="'skiSchool.public.anyInstructor' | translate"
                >
                  @for (
                    instructor of store.availability()?.instructors ?? [];
                    track instructor.id
                  ) {
                    <nz-option
                      [nzValue]="instructor.id"
                      [nzLabel]="instructor.display_name"
                    ></nz-option>
                  }
                </nz-select>
              } @else {
                <p class="hint">{{ 'skiSchool.public.courseInstructorHint' | translate }}</p>
              }
            }
            @case (3) {
              <h4>{{ 'skiSchool.public.addons' | translate }}</h4>
              @for (addon of catalogue.addons; track addon.item_type) {
                @if (addon.item_type !== 'OTHER') {
                  <div class="addon-row" data-test="addon-row">
                    <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                    <label
                      nz-checkbox
                      [ngModel]="isSelected(addon.item_type)"
                      (ngModelChange)="toggleAddon(addon.item_type, $event)"
                    >
                      {{ 'skiSchool.itemType.' + addon.item_type | translate }}
                    </label>
                    <span
                      >{{ addon.unit_price_net | number: '1.2-2' }} {{ catalogue.currency }}</span
                    >
                    <nz-input-number
                      [nzMin]="1"
                      [nzMax]="14"
                      [nzDisabled]="!isSelected(addon.item_type)"
                      [ngModel]="daysOf(addon.item_type)"
                      (ngModelChange)="setDays(addon.item_type, $event)"
                    ></nz-input-number>
                    <span class="hint">{{ 'skiSchool.public.days' | translate }}</span>
                  </div>
                }
              }
              <h4 class="section-title">{{ 'skiSchool.public.yourDetails' | translate }}</h4>
              <div class="form-grid">
                <label class="field" for="pb-name">
                  <span>{{
                    (mode() === 'lesson'
                      ? 'skiSchool.field.customerName'
                      : 'skiSchool.field.studentName'
                    ) | translate
                  }}</span>
                  <input
                    nz-input
                    id="pb-name"
                    [ngModel]="name()"
                    (ngModelChange)="name.set($event)"
                  />
                </label>
                <label class="field" for="pb-email">
                  <span>{{ 'skiSchool.field.customerEmail' | translate }}</span>
                  <input
                    nz-input
                    id="pb-email"
                    type="email"
                    [ngModel]="email()"
                    (ngModelChange)="email.set($event)"
                  />
                </label>
                <label class="field" for="pb-phone">
                  <span>{{ 'skiSchool.field.customerPhone' | translate }}</span>
                  <input
                    nz-input
                    id="pb-phone"
                    [ngModel]="phone()"
                    (ngModelChange)="phone.set($event)"
                  />
                </label>
                @if (mode() === 'course') {
                  <label class="field" for="pb-emergency-name">
                    <span>{{ 'skiSchool.field.emergencyContactName' | translate }}</span>
                    <input
                      nz-input
                      id="pb-emergency-name"
                      [ngModel]="emergencyName()"
                      (ngModelChange)="emergencyName.set($event)"
                    />
                  </label>
                  <label class="field" for="pb-emergency-phone">
                    <span>{{ 'skiSchool.field.emergencyContactPhone' | translate }}</span>
                    <input
                      nz-input
                      id="pb-emergency-phone"
                      [ngModel]="emergencyPhone()"
                      (ngModelChange)="emergencyPhone.set($event)"
                    />
                  </label>
                }
              </div>
              @if (catalogue.vat_legal_reference; as reference) {
                <p class="hint" data-test="vat-note">
                  {{ 'skiSchool.public.vatNote' | translate: { reference: reference } }}
                </p>
              }
            }
            @case (4) {
              @if (store.confirmation(); as confirmation) {
                <nz-alert
                  data-test="confirmation"
                  nzType="success"
                  nzShowIcon
                  [nzMessage]="'skiSchool.public.confirmed' | translate"
                  [nzDescription]="
                    'skiSchool.public.reference' | translate: { reference: confirmation.reference }
                  "
                ></nz-alert>
                <p class="section-title">
                  {{ 'skiSchool.label.invoiceTotals' | translate: totals(confirmation.totals) }}
                  @if (confirmation.meeting_point) {
                    · {{ 'skiSchool.field.meetingPoint' | translate }}:
                    {{ confirmation.meeting_point }}
                  }
                </p>
                @if (confirmation.status === 'REQUESTED') {
                  <p class="hint">{{ 'skiSchool.public.pendingAssignment' | translate }}</p>
                }
              }
            }
          }

          <div class="actions">
            @if (step() > 0 && step() < 4) {
              <button nz-button data-test="back" (click)="back()">
                {{ 'skiSchool.action.back' | translate }}
              </button>
            }
            @if (step() < 3) {
              <button
                nz-button
                nzType="primary"
                data-test="next"
                [disabled]="!canContinue()"
                (click)="next()"
              >
                {{ 'skiSchool.action.next' | translate }}
              </button>
            }
            @if (step() === 3) {
              <button
                nz-button
                nzType="primary"
                data-test="confirm"
                [disabled]="!canConfirm()"
                (click)="confirm()"
              >
                {{ 'skiSchool.action.confirmBooking' | translate }}
              </button>
            }
            @if (step() === 4) {
              <button nz-button data-test="restart" (click)="restart()">
                {{ 'skiSchool.public.bookAnother' | translate }}
              </button>
            }
          </div>
        </nz-card>
      } @else {
        <nz-spin></nz-spin>
      }
    </div>
  `,
})
export class SkiSchoolPublicBookingComponent {
  protected readonly store = inject(SkiPublicBookingStore);
  private readonly i18n = inject(TranslateService);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.paramMap);

  protected readonly languages = LANGUAGES;
  protected readonly language = this.i18n.currentLanguage;

  protected readonly step = signal<number>(BOOKING_STEPS.discipline);
  protected readonly mode = signal<SsPublicMode>('lesson');
  protected readonly discipline = signal<SsDiscipline | null>(null);
  protected readonly spoken = signal<string>('EN');
  protected readonly date = signal('');
  protected readonly slotMinutes = signal(30);
  protected readonly slotCount = signal(1);
  protected readonly startTime = signal<string | null>(null);
  protected readonly levelId = signal<string | null>(null);
  protected readonly courseId = signal<string | null>(null);
  protected readonly requestedId = signal<string | null>(null);
  protected readonly addons = signal<Record<string, number>>({});
  protected readonly name = signal('');
  protected readonly email = signal('');
  protected readonly phone = signal('');
  protected readonly emergencyName = signal('');
  protected readonly emergencyPhone = signal('');
  protected readonly failure = signal<{ key: string; params: Record<string, string> } | null>(null);

  protected readonly canContinue = computed(() => {
    switch (this.step()) {
      case BOOKING_STEPS.discipline:
        return this.discipline() !== null && this.spoken() !== '';
      case BOOKING_STEPS.when:
        return this.mode() === 'lesson' ? this.startTime() !== null : this.courseId() !== null;
      default:
        return true;
    }
  });

  protected readonly canConfirm = computed(() => {
    const email = this.email().trim();
    const base = this.name().trim() !== '' && email.includes('@');
    return this.mode() === 'lesson'
      ? base
      : base && this.emergencyName().trim() !== '' && this.emergencyPhone().trim() !== '';
  });

  constructor() {
    effect(() => {
      const slug = this.params()?.get('slug');
      if (slug) {
        void this.store.init(slug);
      }
    });
  }

  protected setLanguage(language: SupportedLanguage): void {
    void this.i18n.setLanguage(language);
  }

  protected isSelected(type: SsItemType): boolean {
    return type in this.addons();
  }

  protected daysOf(type: SsItemType): number {
    return this.addons()[type] ?? 1;
  }

  protected toggleAddon(type: SsItemType, selected: boolean): void {
    this.addons.update((current) => {
      const next = { ...current };
      if (selected) {
        next[type] = 1;
      } else {
        delete next[type];
      }
      return next;
    });
  }

  protected setDays(type: SsItemType, days: number): void {
    this.addons.update((current) =>
      type in current ? { ...current, [type]: Math.max(1, days) } : current,
    );
  }

  protected selections(): SsPublicAddonSelection[] {
    return Object.entries(this.addons()).map(([item_type, days]) => ({
      item_type: item_type as SsItemType,
      quantity: 1,
      days,
    }));
  }

  protected totals(totals: {
    net_cents: number;
    vat_cents: number;
    gross_cents: number;
  }): Record<string, string> {
    return {
      net: centsToAmount(totals.net_cents).toFixed(2),
      vat: centsToAmount(totals.vat_cents).toFixed(2),
      gross: centsToAmount(totals.gross_cents).toFixed(2),
    };
  }

  protected loadSlots(): Promise<void> {
    this.startTime.set(null);
    return this.store.loadAvailability(
      this.date(),
      this.discipline() ?? '',
      this.spoken(),
      this.slotMinutes(),
      this.slotCount(),
    );
  }

  protected loadCourses(): Promise<void> {
    this.courseId.set(null);
    return this.store.loadCourses(this.discipline() ?? '', this.spoken(), this.levelId());
  }

  protected async next(): Promise<void> {
    this.failure.set(null);
    this.step.update((step) => Math.min(step + 1, BOOKING_STEPS.addons));
  }

  protected back(): void {
    this.failure.set(null);
    this.step.update((step) => Math.max(step - 1, BOOKING_STEPS.discipline));
  }

  protected async confirm(): Promise<void> {
    this.failure.set(null);
    const items = this.selections();
    const outcome: SsOutcome =
      this.mode() === 'lesson'
        ? await this.store.bookLesson({
            discipline: this.discipline() as SsDiscipline,
            language_code: this.spoken(),
            lesson_date: this.date(),
            start_time: this.startTime() as string,
            slot_minutes: this.slotMinutes(),
            slot_count: this.slotCount(),
            customer_name: this.name().trim(),
            customer_email: this.email().trim(),
            customer_phone: this.phone() === '' ? null : this.phone(),
            requested_instructor_id: this.requestedId(),
            items,
          })
        : await this.store.enroll(this.courseId() as string, {
            student_name: this.name().trim(),
            guardian_email: this.email().trim(),
            guardian_name: null,
            emergency_contact_name: this.emergencyName().trim(),
            emergency_contact_phone: this.emergencyPhone().trim(),
            items,
          });

    if (outcome.ok) {
      this.step.set(BOOKING_STEPS.confirmation);
    } else {
      this.failure.set({ key: outcome.errorKey ?? errorKey(null), params: outcome.params });
    }
  }

  protected restart(): void {
    this.store.reset();
    this.startTime.set(null);
    this.courseId.set(null);
    this.requestedId.set(null);
    this.addons.set({});
    this.step.set(BOOKING_STEPS.discipline);
  }
}
