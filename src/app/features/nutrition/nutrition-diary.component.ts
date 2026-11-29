import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { NuAdherenceStatus, NuDiaryEntry, NuDiaryFilters, NuMealSlot, NuRecord } from '@core';
import { TranslatePipe } from '@shared';
import {
  NutritionFeedbackComponent,
  NutritionFoodNamePipe,
  NutritionPhotoComponent,
} from './nutrition-shared.components';
import { NutritionLookupStore, NutritionDiaryStore } from './nutrition.stores';
import {
  adherenceColor,
  blankToNull,
  feedbackOf,
  groupByDay,
  levelDots,
  NuFeedback,
  waterPercent,
} from './nutrition.util';

/**
 * Tab 3, the patient food diary and adherence feed: the entries the patient logged in the app grouped by day, with the adherence status, hunger and
 * satiety, the water against the hydration target, the photos (fetched with the credentials of the session), the practitioner reply and the review.
 */
@Component({
  selector: 'app-nutrition-diary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NutritionFeedbackComponent,
    NutritionFoodNamePipe,
    NutritionPhotoComponent,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzModalModule,
    NzPaginationModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTagModule,
    NzTimelineModule,
    TranslatePipe,
  ],
  providers: [NutritionDiaryStore],
  styleUrl: './nutrition.scss',
  template: `
    <app-nutrition-feedback [feedback]="feedback()"></app-nutrition-feedback>
    @if (store.error(); as error) {
      <app-nutrition-feedback
        [feedback]="{ type: 'error', key: '', outcome: error }"
      ></app-nutrition-feedback>
    }

    @if (store.summary(); as summary) {
      <div class="cards" data-test="summary">
        <nz-card size="small" [nzTitle]="'NUTRITION.DIARY.adherence' | translate">
          @if (summary.adherence_pct !== null) {
            <nz-progress
              nzType="circle"
              [nzPercent]="summary.adherence_pct"
              [nzWidth]="80"
              data-test="adherence-progress"
            ></nz-progress>
          } @else {
            <span class="hint">—</span>
          }
          <div class="tag-row">
            @for (status of statuses(); track status) {
              <nz-tag [nzColor]="statusColor(status)" [attr.data-test]="'count-' + status">
                {{ 'NUTRITION.V.ADHERENCE_STATUS.' + status | translate }}:
                {{ summary.by_status[status] ?? 0 }}
              </nz-tag>
            }
          </div>
        </nz-card>
        <nz-card size="small" [nzTitle]="'NUTRITION.DIARY.summary' | translate">
          <dl class="facts">
            <div>
              <dt>{{ 'NUTRITION.DIARY.entries' | translate }}</dt>
              <dd data-test="summary-entries">{{ summary.entries }}</dd>
            </div>
            <div>
              <dt>{{ 'NUTRITION.DIARY.unreviewed' | translate }}</dt>
              <dd data-test="summary-unreviewed">{{ summary.unreviewed }}</dd>
            </div>
            <div>
              <dt>{{ 'NUTRITION.DIARY.avgWater' | translate }}</dt>
              <dd>{{ summary.avg_daily_water_ml | number: '1.0-0' }} ml</dd>
            </div>
            <div>
              <dt>{{ 'NUTRITION.DIARY.avgHunger' | translate }}</dt>
              <dd>
                {{
                  summary.avg_hunger === null
                    ? '—'
                    : (summary.avg_hunger | number: '1.0-1') + ' / 5'
                }}
              </dd>
            </div>
            <div>
              <dt>{{ 'NUTRITION.DIARY.avgSatiety' | translate }}</dt>
              <dd>
                {{
                  summary.avg_satiety === null
                    ? '—'
                    : (summary.avg_satiety | number: '1.0-1') + ' / 5'
                }}
              </dd>
            </div>
          </dl>
        </nz-card>
      </div>
    }

    <div class="toolbar">
      <label class="field inline" for="nu-diary-unreviewed">
        <nz-switch
          nzId="nu-diary-unreviewed"
          [ngModel]="unreviewed()"
          (ngModelChange)="unreviewed.set($event); search()"
        ></nz-switch>
        <span>{{ 'NUTRITION.DIARY.onlyUnreviewed' | translate }}</span>
      </label>
      <label class="field" for="nu-diary-slot">
        <span>{{ 'NUTRITION.FIELD.mealSlot' | translate }}</span>
        <nz-select
          nzId="nu-diary-slot"
          nzAllowClear
          [nzPlaceHolder]="'NUTRITION.FILTER.all' | translate"
          [ngModel]="slot()"
          (ngModelChange)="slot.set($event ?? null); search()"
        >
          @for (item of slots(); track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'NUTRITION.V.MEAL_SLOT.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="nu-diary-status">
        <span>{{ 'NUTRITION.FIELD.adherenceStatus' | translate }}</span>
        <nz-select
          nzId="nu-diary-status"
          nzAllowClear
          [nzPlaceHolder]="'NUTRITION.FILTER.all' | translate"
          [ngModel]="status()"
          (ngModelChange)="status.set($event ?? null); search()"
        >
          @for (item of statuses(); track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'NUTRITION.V.ADHERENCE_STATUS.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="nu-diary-from">
        <span>{{ 'NUTRITION.FILTER.from' | translate }}</span>
        <input
          nz-input
          id="nu-diary-from"
          type="date"
          [ngModel]="from()"
          (ngModelChange)="from.set($event); search()"
        />
      </label>
      <label class="field" for="nu-diary-to">
        <span>{{ 'NUTRITION.FILTER.to' | translate }}</span>
        <input
          nz-input
          id="nu-diary-to"
          type="date"
          [ngModel]="to()"
          (ngModelChange)="to.set($event); search()"
        />
      </label>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @for (day of days(); track day.date) {
        <section [attr.data-test]="'day-' + day.date">
          <h3 class="section-title">
            {{ day.date | date: 'fullDate' }}
            @if (hydrationTarget() !== null) {
              <span class="hint"
                >{{ 'NUTRITION.DIARY.water' | translate }}: {{ waterOf(day.entries) }} /
                {{ hydrationTarget() }} ml</span
              >
            }
          </h3>
          @if (waterPct(day.entries); as pct) {
            <nz-progress
              [nzPercent]="pct"
              nzSize="small"
              [attr.data-test]="'water-' + day.date"
            ></nz-progress>
          }
          <nz-timeline>
            @for (entry of day.entries; track entry.id) {
              <nz-timeline-item [nzColor]="entry.reviewed_at ? 'green' : 'blue'">
                <nz-card size="small" class="entry-card" [attr.data-test]="'entry-' + entry.id">
                  <div class="meta">
                    <strong>{{ entry.logged_at | date: 'shortTime' }}</strong>
                    <nz-tag>{{ 'NUTRITION.V.MEAL_SLOT.' + entry.meal_slot | translate }}</nz-tag>
                    <nz-tag [nzColor]="statusColor(entry.adherence_status)">{{
                      'NUTRITION.V.ADHERENCE_STATUS.' + entry.adherence_status | translate
                    }}</nz-tag>
                    @if (!entry.reviewed_at) {
                      <nz-tag nzColor="blue" data-test="unreviewed-tag">{{
                        'NUTRITION.DIARY.toReview' | translate
                      }}</nz-tag>
                    }
                    @if (entry.estimated_kcal !== null) {
                      <span class="hint">{{ entry.estimated_kcal | number: '1.0-0' }} kcal</span>
                    }
                  </div>

                  @if (entry.actual_foods.length > 0) {
                    <ul class="plain-list">
                      @for (food of entry.actual_foods; track $index) {
                        <li>
                          {{ food.name | foodName }}
                          @if (food.grams) {
                            · {{ food.grams }} g
                          }
                        </li>
                      }
                    </ul>
                  }

                  <div class="meta">
                    <span>
                      {{ 'NUTRITION.DIARY.hunger' | translate }}
                      <span class="levels" aria-hidden="true">
                        @for (on of dots(entry.hunger_level_1_5); track $index) {
                          <span class="dot" [class.on]="on"></span>
                        }
                      </span>
                      <span data-test="hunger">{{
                        entry.hunger_level_1_5 === null ? '—' : entry.hunger_level_1_5 + ' / 5'
                      }}</span>
                    </span>
                    <span>
                      {{ 'NUTRITION.DIARY.satiety' | translate }}
                      <span class="levels" aria-hidden="true">
                        @for (on of dots(entry.satiety_level_1_5); track $index) {
                          <span class="dot" [class.on]="on"></span>
                        }
                      </span>
                      <span data-test="satiety">{{
                        entry.satiety_level_1_5 === null ? '—' : entry.satiety_level_1_5 + ' / 5'
                      }}</span>
                    </span>
                    <span
                      >{{ 'NUTRITION.DIARY.water' | translate }}:
                      {{ entry.water_intake_ml }} ml</span
                    >
                    @if (entry.mood_energy_tag) {
                      <nz-tag>{{ entry.mood_energy_tag }}</nz-tag>
                    }
                  </div>

                  @if (entry.photo_count > 0) {
                    <div class="photo-strip">
                      @for (index of photoIndexes(entry); track index) {
                        <button
                          type="button"
                          class="thumb"
                          [attr.data-test]="'thumb-' + entry.id + '-' + index"
                          [attr.aria-label]="'NUTRITION.DIARY.openPhoto' | translate"
                          (click)="openPhoto(entry, index)"
                        >
                          <app-nutrition-photo
                            [entryId]="entry.id"
                            [index]="index"
                            [alt]="'NUTRITION.DIARY.photoAlt' | translate"
                          ></app-nutrition-photo>
                        </button>
                      }
                    </div>
                  }

                  @if (entry.patient_comment) {
                    <p>
                      <em>{{ entry.patient_comment }}</em>
                    </p>
                  }

                  @if (entry.practitioner_feedback) {
                    <div class="feedback-box" data-test="feedback-box">
                      <strong>{{ 'NUTRITION.DIARY.yourReply' | translate }}</strong>
                      <div>{{ entry.practitioner_feedback }}</div>
                    </div>
                  }

                  @if (!entry.reviewed_at) {
                    <label class="field" [for]="'nu-reply-' + entry.id">
                      <span>{{ 'NUTRITION.DIARY.reply' | translate }}</span>
                      <textarea
                        nz-input
                        [id]="'nu-reply-' + entry.id"
                        rows="2"
                        maxlength="2000"
                        [ngModel]="reply(entry.id)"
                        (ngModelChange)="setReply(entry.id, $event)"
                      ></textarea>
                    </label>
                    <div class="row-actions">
                      <button
                        nz-button
                        nzType="primary"
                        nzSize="small"
                        [attr.data-test]="'review-' + entry.id"
                        [nzLoading]="store.busy()"
                        (click)="review(entry)"
                      >
                        {{ 'NUTRITION.DIARY.markReviewed' | translate }}
                      </button>
                    </div>
                  } @else {
                    <span class="hint">{{
                      'NUTRITION.DIARY.reviewedAt'
                        | translate: { date: (entry.reviewed_at | date: 'medium') ?? '' }
                    }}</span>
                  }
                </nz-card>
              </nz-timeline-item>
            }
          </nz-timeline>
        </section>
      } @empty {
        <p class="hint" data-test="no-entries">{{ 'NUTRITION.EMPTY.diary' | translate }}</p>
      }
      @if ((store.meta()?.total ?? 0) > (store.meta()?.per_page ?? 25)) {
        <nz-pagination
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageSize]="store.meta()?.per_page ?? 25"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          (nzPageIndexChange)="page($event)"
        ></nz-pagination>
      }
    </nz-spin>

    <nz-modal
      [nzVisible]="photo() !== null"
      [nzTitle]="'NUTRITION.DIARY.photo' | translate"
      [nzFooter]="null"
      [nzWidth]="720"
      (nzOnCancel)="photo.set(null)"
    >
      <ng-container *nzModalContent>
        @if (photo(); as current) {
          <div class="photo-modal-image">
            <app-nutrition-photo
              [entryId]="current.id"
              [index]="current.index"
              [alt]="'NUTRITION.DIARY.photoAlt' | translate"
            ></app-nutrition-photo>
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class NutritionDiaryComponent implements OnInit {
  protected readonly store = inject(NutritionDiaryStore);
  private readonly lookup = inject(NutritionLookupStore);

  readonly record = input.required<NuRecord>();
  protected readonly feedback = signal<NuFeedback | null>(null);
  protected readonly unreviewed = signal(false);
  protected readonly slot = signal<NuMealSlot | null>(null);
  protected readonly status = signal<NuAdherenceStatus | null>(null);
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly photo = signal<{ id: string; index: number } | null>(null);
  protected readonly replies = signal<Record<string, string>>({});

  protected readonly slots = computed(() => this.lookup.catalogs()?.meal_slots ?? []);
  protected readonly statuses = computed(() => this.lookup.catalogs()?.adherence_statuses ?? []);
  protected readonly days = computed(() => groupByDay(this.store.entries()));
  protected readonly hydrationTarget = computed(() => this.store.hydrationTarget());

  async ngOnInit(): Promise<void> {
    await Promise.all([this.lookup.load(), this.store.load(this.record().id, {})]);
  }

  protected search(): Promise<void> {
    const filters: NuDiaryFilters = {
      ...(this.unreviewed() ? { unreviewed: true } : {}),
      ...(this.slot() ? { meal_slot: this.slot() as NuMealSlot } : {}),
      ...(this.status() ? { adherence_status: this.status() as NuAdherenceStatus } : {}),
      ...(blankToNull(this.from()) ? { from: this.from() } : {}),
      ...(blankToNull(this.to()) ? { to: this.to() } : {}),
    };
    return this.store.load(this.record().id, filters);
  }

  protected page(page: number): Promise<void> {
    return this.store.load(this.record().id, { ...this.store.filters(), page });
  }

  protected reply(id: string): string {
    return this.replies()[id] ?? '';
  }

  protected setReply(id: string, text: string): void {
    this.replies.update((current) => ({ ...current, [id]: text }));
  }

  protected async review(entry: NuDiaryEntry): Promise<void> {
    const outcome = await this.store.review(
      this.record().id,
      entry.id,
      blankToNull(this.reply(entry.id)),
    );
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.diaryReviewed'));
  }

  protected openPhoto(entry: NuDiaryEntry, index: number): void {
    this.photo.set({ id: entry.id, index });
  }

  protected photoIndexes(entry: NuDiaryEntry): number[] {
    return Array.from({ length: entry.photo_count }, (_, index) => index);
  }

  protected statusColor(status: NuAdherenceStatus): string {
    return adherenceColor(status);
  }

  protected dots(level: number | null): boolean[] {
    return levelDots(level);
  }

  /** Water drunk over the entries of a day. */
  protected waterOf(entries: readonly NuDiaryEntry[]): number {
    return entries.reduce((sum, entry) => sum + entry.water_intake_ml, 0);
  }

  protected waterPct(entries: readonly NuDiaryEntry[]): number | null {
    return waterPercent(this.waterOf(entries), this.hydrationTarget());
  }
}
