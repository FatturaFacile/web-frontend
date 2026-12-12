import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { WTS_BAY_TYPES, WtsBayType, WtsSlot } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WtsBookingStore, WtsLookupStore } from './workshop-tire-shop.stores';
import {
  feedbackOf,
  normalizePlate,
  startOfDay,
  T,
  WtsFeedback,
  ymd,
} from './workshop-tire-shop.util';
import { WtsFeedbackComponent } from './wts-feedback.component';

/**
 * Booking widget for the customer of the workshop: the plate (prefilled and checked from the link of a reminder), the kind of work, the day, the
 * free times, and a note when the stored tires will be ready for the appointment. A link that is forged or expired is refused by the API.
 */
@Component({
  selector: 'app-wts-booking',
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    PageHeaderComponent,
    TranslatePipe,
    WtsFeedbackComponent,
  ],
  providers: [WtsBookingStore],
  styleUrl: './workshop-tire-shop.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.WTS_BOOKING' | translate"></app-page-header>
    <app-wts-feedback [feedback]="feedback()"></app-wts-feedback>
    @if (linkInvalid()) {
      <nz-alert
        class="feedback"
        nzShowIcon
        nzType="error"
        data-test="link-invalid"
        [nzMessage]="T + '.booking.linkInvalid' | translate"
      ></nz-alert>
    }

    <nz-card class="booking-card">
      @if (store.result(); as result) {
        <nz-alert
          nzShowIcon
          nzType="success"
          data-test="booked"
          [nzMessage]="
            T + '.booking.success' | translate: { date: dateText(result.order.scheduled_start) }
          "
        ></nz-alert>
        @if (result.tire_readiness.has_deposit) {
          <nz-alert
            class="gap"
            nzShowIcon
            nzType="info"
            data-test="result-tire-ready"
            [nzMessage]="T + '.booking.tireReady' | translate"
          ></nz-alert>
        }
        <div class="actions gap">
          <button nz-button type="button" data-test="book-again" (click)="reset()">
            {{ T + '.btn.book' | translate }}
          </button>
        </div>
      } @else {
        <div class="form-grid">
          <label class="field">
            <span>{{ T + '.booking.plate' | translate }}</span>
            <input
              nz-input
              data-test="b-plate"
              [readonly]="hasToken()"
              [ngModel]="plate()"
              (ngModelChange)="plate.set($event)"
            />
          </label>
          <label class="field">
            <span>{{ T + '.booking.selectType' | translate }}</span>
            <nz-select [ngModel]="bayType()" (ngModelChange)="setType($event)" data-test="b-type">
              @for (type of bayTypes; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="T + '.enum.BAY_TYPE.' + type | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ T + '.booking.selectDate' | translate }}</span>
            <nz-date-picker
              [ngModel]="day()"
              (ngModelChange)="day.set($event)"
              data-test="b-date"
            ></nz-date-picker>
          </label>
          <label class="field">
            <span>{{ T + '.booking.duration' | translate }}</span>
            <nz-input-number
              [nzMin]="5"
              [nzMax]="720"
              [nzStep]="5"
              [ngModel]="duration()"
              (ngModelChange)="duration.set($event ?? 30)"
              data-test="b-duration"
            ></nz-input-number>
          </label>
        </div>
        <div class="actions gap">
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="b-search"
            [nzLoading]="store.loading()"
            [disabled]="!canSearch()"
            (click)="search()"
          >
            {{ T + '.btn.search' | translate }}
          </button>
        </div>

        @if (store.slots(); as slots) {
          @if (slots.tire_readiness?.has_deposit) {
            <nz-alert
              class="gap"
              nzShowIcon
              nzType="info"
              data-test="slots-tire-ready"
              [nzMessage]="T + '.booking.tireReady' | translate"
            ></nz-alert>
          }
          <h4 class="section-title">{{ T + '.booking.slots' | translate }}</h4>
          <nz-spin [nzSpinning]="store.loading()">
            <div class="slots" data-test="slots">
              @for (slot of slots.slots; track slot.start) {
                <button
                  nz-button
                  type="button"
                  [nzType]="chosen()?.start === slot.start ? 'primary' : 'default'"
                  [attr.data-slot]="slot.start"
                  (click)="chosen.set(slot)"
                >
                  {{ slot.start | date: 'shortTime' }}
                </button>
              } @empty {
                <p class="hint" data-test="no-slots">{{ T + '.booking.noSlots' | translate }}</p>
              }
            </div>
          </nz-spin>
          @if (chosen(); as slot) {
            <div class="actions gap">
              <button
                nz-button
                nzType="primary"
                type="button"
                data-test="b-confirm"
                [nzLoading]="store.booking()"
                (click)="confirm(slot)"
              >
                {{ T + '.booking.confirm' | translate }}
              </button>
            </div>
          }
        }
      }
    </nz-card>
  `,
})
export class WtsBookingComponent implements OnInit {
  protected readonly store = inject(WtsBookingStore);
  private readonly lookup = inject(WtsLookupStore);
  private readonly route = inject(ActivatedRoute);

  protected readonly T = T;
  protected readonly bayTypes = WTS_BAY_TYPES;

  protected readonly plate = signal('');
  protected readonly token = signal<string | null>(null);
  protected readonly bayType = signal<WtsBayType>('tire_change');
  protected readonly day = signal<Date | null>(startOfDay(new Date()));
  protected readonly duration = signal(45);
  protected readonly chosen = signal<WtsSlot | null>(null);
  protected readonly feedback = signal<WtsFeedback | null>(null);
  protected readonly linkInvalid = signal(false);

  protected readonly hasToken = computed(() => this.token() !== null);
  protected readonly canSearch = computed(
    () => normalizePlate(this.plate()) !== '' && this.day() !== null,
  );

  async ngOnInit(): Promise<void> {
    const query = this.route.snapshot.queryParamMap;
    this.plate.set(query.get('plate') ?? '');
    this.token.set(query.get('token'));
    await this.lookup.load();
    this.duration.set(this.defaultDuration(this.bayType()));
  }

  private defaultDuration(type: WtsBayType): number {
    return this.lookup.booking().default_duration_minutes[type] ?? 60;
  }

  protected setType(type: WtsBayType): void {
    this.bayType.set(type);
    this.duration.set(this.defaultDuration(type));
    this.chosen.set(null);
  }

  protected dateText(iso: string | null): string {
    return iso ? new Date(iso).toLocaleString() : '';
  }

  protected async search(): Promise<void> {
    const day = this.day();
    if (!day) {
      return;
    }
    this.chosen.set(null);
    const outcome = await this.store.loadSlots({
      date: ymd(day),
      bay_type: this.bayType(),
      duration_minutes: this.duration(),
      plate: normalizePlate(this.plate()),
    });
    this.feedback.set(outcome.ok ? null : feedbackOf(outcome, ''));
  }

  protected async confirm(slot: WtsSlot): Promise<void> {
    const bay = slot.bays[0];
    const token = this.token();
    const outcome = await this.store.book({
      plate: normalizePlate(this.plate()),
      ...(token ? { link_token: token } : {}),
      bay_type: this.bayType(),
      start: slot.start,
      duration_minutes: this.duration(),
      bay_id: bay?.id,
    });
    this.linkInvalid.set(outcome.code === 'booking_link_invalid');
    if (!outcome.ok) {
      // A slot that was taken in the meantime: show the fresh list and keep the refusal on screen.
      await this.search();
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }

  protected reset(): void {
    this.store.reset();
    this.chosen.set(null);
    this.feedback.set(null);
  }
}
