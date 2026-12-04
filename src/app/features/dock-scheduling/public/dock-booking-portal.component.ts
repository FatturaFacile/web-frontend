import { Component, computed, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { DOCK_DRIVER_LANGUAGES, DockDriverLanguage, DockPortalSlot } from '@core';
import {
  downloadDataUri,
  normalizePlate,
  parseIsoDate,
  isoDate,
  svgToDataUri,
  timeOf,
} from '../dock-scheduling.util';
import { DockPortalStore, failureKey } from './dock-portal.store';
import { DockPublicI18n } from './dock-public-i18n';

/** Index of the steps of the portal: slot, driver details, access pass. */
export const PORTAL_STEPS = { slot: 0, details: 1, pass: 2 } as const;

/**
 * Carrier self-booking portal (`/public/dock-booking/:token`, no login, no application shell, mobile first): the carrier picks a day and a free
 * slot, gives plates, driver and phone, and receives the Yard Access Pass with the QR code to show at the gate. Every text comes from the public
 * dictionary of the API in the language of the carrier.
 */
@Component({
  selector: 'app-dock-booking-portal',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzStepsModule,
    NzTagModule,
    ReactiveFormsModule,
  ],
  providers: [DockPortalStore, DockPublicI18n],
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      background: var(--ff-color-bg-layout, #f5f7fa);
    }
    .page {
      max-width: 560px;
      margin: 0 auto;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    h1 {
      font-size: 20px;
      margin: 0;
    }
    .card {
      background: var(--ff-color-bg-container, #fff);
      border: 1px solid var(--ff-color-border, #d9d9d9);
      border-radius: 8px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .summary {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 4px 12px;
      margin: 0;
      font-size: 14px;
    }
    .summary dt {
      color: var(--ff-color-text-secondary, #595959);
    }
    .summary dd {
      margin: 0;
      font-weight: 600;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .field > span {
      font-size: 13px;
      color: var(--ff-color-text-secondary, #595959);
    }
    .slots {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
      gap: 8px;
    }
    .slot {
      min-height: 44px;
      border-radius: 8px;
      border: 1px solid var(--ff-color-border, #d9d9d9);
      background: transparent;
      color: inherit;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .slot.picked {
      background: var(--ant-primary-color, #1677ff);
      border-color: var(--ant-primary-color, #1677ff);
      color: #fff;
    }
    .slot:focus-visible {
      outline: 3px solid var(--ant-primary-color, #1677ff);
      outline-offset: 2px;
    }
    .dock-title {
      font-weight: 600;
      margin: 8px 0 4px;
    }
    .actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .actions button {
      min-height: 44px;
    }
    .pass {
      align-items: center;
      text-align: center;
    }
    .qr {
      width: min(260px, 70vw);
      height: auto;
      background: #fff;
      padding: 8px;
      border-radius: 8px;
    }
    .code {
      font-family: monospace;
      font-size: 20px;
      letter-spacing: 2px;
      font-weight: 700;
    }
    .instructions {
      text-align: left;
      margin: 0;
      padding-left: 20px;
    }
    @media print {
      .no-print {
        display: none !important;
      }
      :host {
        background: #fff;
      }
    }
  `,
  template: `
    <div class="page">
      <div class="top no-print">
        <h1 data-test="title">{{ i18n.t('DOCK_SCHEDULING.PORTAL.TITLE') }}</h1>
        <nz-select
          class="lang"
          data-test="language"
          [attr.aria-label]="i18n.t('DOCK_SCHEDULING.PORTAL.LANGUAGE')"
          [ngModel]="i18n.locale()"
          (ngModelChange)="changeLanguage($event)"
        >
          @for (code of languages; track code) {
            <nz-option [nzValue]="code" [nzLabel]="languageLabel(code)"></nz-option>
          }
        </nz-select>
      </div>

      @if (i18n.failed() && !i18n.ready()) {
        <nz-alert
          nzType="error"
          nzShowIcon
          data-test="dictionary-error"
          [nzMessage]="i18n.t('DOCK_SCHEDULING.PORTAL.ERR.generic')"
        ></nz-alert>
      }

      <nz-spin [nzSpinning]="store.loading()">
        @if (store.failure(); as failure) {
          <nz-alert
            nzType="error"
            nzShowIcon
            data-test="failure"
            [nzMessage]="i18n.t(failureText(failure))"
            [nzDescription]="
              failure === 'slot_unavailable'
                ? i18n.t('DOCK_SCHEDULING.PORTAL.ERR.slot_unavailable_hint')
                : null
            "
          ></nz-alert>
        }

        @if (store.booking(); as booking) {
          <section class="card" data-test="summary">
            <dl class="summary">
              <dt>{{ i18n.t('DOCK_SCHEDULING.PORTAL.REFERENCE') }}</dt>
              <dd>{{ booking.appointment.booking_reference }}</dd>
              <dt>{{ i18n.t('DOCK_SCHEDULING.PORTAL.WAREHOUSE') }}</dt>
              <dd>{{ booking.warehouse.name }} {{ booking.warehouse.address ?? '' }}</dd>
              @if (booking.appointment.reference_number) {
                <dt>{{ i18n.t('DOCK_SCHEDULING.PORTAL.ORDER') }}</dt>
                <dd>{{ booking.appointment.reference_number }}</dd>
              }
              <dt>{{ i18n.t('DOCK_SCHEDULING.PORTAL.PALLETS') }}</dt>
              <dd>{{ booking.appointment.pallet_count }}</dd>
              <dt>{{ i18n.t('DOCK_SCHEDULING.PORTAL.DURATION') }}</dt>
              <dd>
                {{
                  i18n.t('DOCK_SCHEDULING.PORTAL.MINUTES', {
                    minutes: booking.appointment.calculated_duration_minutes,
                  })
                }}
              </dd>
            </dl>
            @if (booking.appointment.requires_cold_chain) {
              <nz-tag nzColor="cyan">{{ i18n.t('DOCK_SCHEDULING.PORTAL.COLD_CHAIN') }}</nz-tag>
            }
          </section>

          @if (store.pass(); as pass) {
            <section class="card pass" data-test="pass">
              <h2>{{ i18n.t('DOCK_SCHEDULING.PORTAL.PASS_TITLE') }}</h2>
              @if (qr(); as source) {
                <img
                  class="qr"
                  data-test="qr"
                  [src]="source"
                  [alt]="i18n.t('DOCK_SCHEDULING.PORTAL.QR_ALT')"
                />
              }
              <span class="code" data-test="qr-code">{{ pass.qr_access_code }}</span>
              <dl class="summary">
                <dt>{{ i18n.t('DOCK_SCHEDULING.PORTAL.REFERENCE') }}</dt>
                <dd>{{ pass.booking_reference }}</dd>
                <dt>{{ i18n.t('DOCK_SCHEDULING.PORTAL.WAREHOUSE') }}</dt>
                <dd>{{ pass.warehouse.name }} {{ pass.warehouse.address ?? '' }}</dd>
                @if (pass.dock) {
                  <dt>{{ i18n.t('DOCK_SCHEDULING.PORTAL.DOCK') }}</dt>
                  <dd>{{ pass.dock.code }}</dd>
                }
                <dt>{{ i18n.t('DOCK_SCHEDULING.PORTAL.WHEN') }}</dt>
                <dd>
                  {{ day(pass.scheduled_start_at) }} {{ time(pass.scheduled_start_at) }}–{{
                    time(pass.scheduled_end_at)
                  }}
                </dd>
                <dt>{{ i18n.t('DOCK_SCHEDULING.PORTAL.TRACTOR_PLATE') }}</dt>
                <dd>{{ pass.tractor_plate ?? '' }} {{ pass.trailer_plate ?? '' }}</dd>
                <dt>{{ i18n.t('DOCK_SCHEDULING.PORTAL.DRIVER') }}</dt>
                <dd>{{ pass.driver_name ?? '' }}</dd>
              </dl>
              @if (pass.instructions.length > 0) {
                <ul class="instructions" data-test="instructions">
                  @for (line of pass.instructions; track $index) {
                    <li>{{ line }}</li>
                  }
                </ul>
              }
              <p>{{ i18n.t('DOCK_SCHEDULING.PORTAL.PASS_HINT') }}</p>
              <div class="actions no-print">
                <button
                  nz-button
                  nzType="primary"
                  type="button"
                  data-test="download"
                  (click)="download()"
                >
                  {{ i18n.t('DOCK_SCHEDULING.PORTAL.DOWNLOAD') }}
                </button>
                <button nz-button type="button" data-test="print" (click)="print()">
                  {{ i18n.t('DOCK_SCHEDULING.PORTAL.PRINT') }}
                </button>
              </div>
            </section>
          } @else {
            <nz-steps nzSize="small" class="no-print" [nzCurrent]="step()">
              <nz-step [nzTitle]="i18n.t('DOCK_SCHEDULING.PORTAL.STEP_SLOT')"></nz-step>
              <nz-step [nzTitle]="i18n.t('DOCK_SCHEDULING.PORTAL.STEP_DETAILS')"></nz-step>
              <nz-step [nzTitle]="i18n.t('DOCK_SCHEDULING.PORTAL.STEP_PASS')"></nz-step>
            </nz-steps>

            @if (step() === steps.slot) {
              <section class="card" data-test="slot-step">
                <label class="field">
                  <span>{{ i18n.t('DOCK_SCHEDULING.PORTAL.DATE') }}</span>
                  <nz-date-picker
                    data-test="date"
                    [nzAllowClear]="false"
                    [nzDisabledDate]="isPast"
                    [ngModel]="dateModel()"
                    (ngModelChange)="onDate($event)"
                  ></nz-date-picker>
                </label>
                @if (booking.appointment.scheduled_start_at) {
                  <p data-test="proposed">
                    {{ i18n.t('DOCK_SCHEDULING.PORTAL.PROPOSED_SLOT') }}:
                    <strong
                      >{{ day(booking.appointment.scheduled_start_at) }}
                      {{ time(booking.appointment.scheduled_start_at) }}</strong
                    >
                  </p>
                }
                <div data-test="slots">
                  @for (group of store.groups(); track group.dockId) {
                    <p class="dock-title">
                      {{ i18n.t('DOCK_SCHEDULING.PORTAL.DOCK') }} {{ group.dockCode }}
                    </p>
                    <div class="slots">
                      @for (slot of group.slots; track slot.start) {
                        <button
                          type="button"
                          class="slot"
                          data-test="slot"
                          [class.picked]="isPicked(slot)"
                          [attr.aria-pressed]="isPicked(slot)"
                          (click)="store.select(slot)"
                        >
                          {{ time(slot.start) }}
                        </button>
                      }
                    </div>
                  } @empty {
                    <p class="field" data-test="no-slots">
                      {{ i18n.t('DOCK_SCHEDULING.PORTAL.NO_SLOTS') }}
                    </p>
                  }
                </div>
                <div class="actions">
                  <button
                    nz-button
                    nzType="primary"
                    nzSize="large"
                    type="button"
                    data-test="next"
                    [disabled]="!canContinue()"
                    (click)="step.set(steps.details)"
                  >
                    {{ i18n.t('DOCK_SCHEDULING.PORTAL.NEXT') }}
                  </button>
                </div>
              </section>
            } @else {
              <form class="card" data-test="details-step" [formGroup]="form" (ngSubmit)="submit()">
                <label class="field">
                  <span>{{ i18n.t('DOCK_SCHEDULING.PORTAL.COMPANY') }}</span>
                  <input
                    nz-input
                    nzSize="large"
                    formControlName="carrier_company_name"
                    autocomplete="organization"
                  />
                </label>
                <label class="field">
                  <span>{{ i18n.t('DOCK_SCHEDULING.PORTAL.TRACTOR_PLATE') }} *</span>
                  <input
                    nz-input
                    nzSize="large"
                    formControlName="tractor_plate"
                    data-test="tractor-plate"
                    autocapitalize="characters"
                  />
                </label>
                <label class="field">
                  <span>{{ i18n.t('DOCK_SCHEDULING.PORTAL.TRAILER_PLATE') }}</span>
                  <input
                    nz-input
                    nzSize="large"
                    formControlName="trailer_plate"
                    autocapitalize="characters"
                  />
                </label>
                <label class="field">
                  <span>{{ i18n.t('DOCK_SCHEDULING.PORTAL.DRIVER') }} *</span>
                  <input
                    nz-input
                    nzSize="large"
                    formControlName="driver_name"
                    data-test="driver-name"
                    autocomplete="name"
                  />
                </label>
                <label class="field">
                  <span>{{ i18n.t('DOCK_SCHEDULING.PORTAL.PHONE') }} *</span>
                  <input
                    nz-input
                    nzSize="large"
                    type="tel"
                    formControlName="driver_phone"
                    data-test="driver-phone"
                    autocomplete="tel"
                  />
                </label>
                <label class="field">
                  <span>{{ i18n.t('DOCK_SCHEDULING.PORTAL.EMAIL') }}</span>
                  <input
                    nz-input
                    nzSize="large"
                    type="email"
                    formControlName="driver_email"
                    autocomplete="email"
                  />
                </label>
                <label class="field">
                  <span>{{ i18n.t('DOCK_SCHEDULING.PORTAL.DRIVER_LANGUAGE') }} *</span>
                  <nz-select
                    nzSize="large"
                    formControlName="driver_language"
                    data-test="driver-language"
                  >
                    @for (code of languages; track code) {
                      <nz-option [nzValue]="code" [nzLabel]="languageLabel(code)"></nz-option>
                    }
                  </nz-select>
                </label>
                <div class="actions">
                  <button
                    nz-button
                    nzSize="large"
                    type="button"
                    data-test="back"
                    (click)="step.set(steps.slot)"
                  >
                    {{ i18n.t('DOCK_SCHEDULING.PORTAL.BACK') }}
                  </button>
                  <button
                    nz-button
                    nzType="primary"
                    nzSize="large"
                    type="submit"
                    data-test="confirm"
                    [disabled]="form.invalid || store.submitting()"
                    [nzLoading]="store.submitting()"
                  >
                    {{ i18n.t('DOCK_SCHEDULING.PORTAL.CONFIRM') }}
                  </button>
                </div>
              </form>
            }
          }
        }
      </nz-spin>
    </div>
  `,
})
export class DockBookingPortalComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly store = inject(DockPortalStore);
  protected readonly i18n = inject(DockPublicI18n);

  protected readonly languages = DOCK_DRIVER_LANGUAGES;
  protected readonly steps = PORTAL_STEPS;
  protected readonly step = signal<number>(PORTAL_STEPS.slot);

  protected readonly form = this.fb.group({
    carrier_company_name: [''],
    tractor_plate: ['', Validators.required],
    trailer_plate: [''],
    driver_name: ['', Validators.required],
    driver_phone: ['', Validators.required],
    driver_email: ['', Validators.email],
    driver_language: this.fb.control<DockDriverLanguage>(this.i18n.locale(), Validators.required),
  });

  protected readonly dateModel = computed(() => parseIsoDate(this.store.date()));
  protected readonly canContinue = computed(
    () =>
      this.store.selected() !== null ||
      this.store.booking()?.appointment.scheduled_start_at != null,
  );

  protected readonly qr = computed<SafeUrl | string | null>(() => {
    const pass = this.store.pass();
    if (!pass) {
      return null;
    }
    if (pass.qr_data_uri) {
      return pass.qr_data_uri;
    }
    return pass.qr_svg ? this.sanitizer.bypassSecurityTrustUrl(svgToDataUri(pass.qr_svg)) : null;
  });

  protected readonly isPast = (date: Date): boolean => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return date.getTime() < today.getTime();
  };

  constructor() {
    // The booking arrives after the dictionary: prefill the form once with what the dispatcher already knows.
    effect(() => {
      const booking = this.store.booking();
      if (booking) {
        untracked(() => this.prefill(booking.appointment));
      }
    });
  }

  async ngOnInit(): Promise<void> {
    const token = this.route.snapshot.paramMap.get('token') ?? '';
    await this.i18n.load('portal', this.i18n.locale());
    await this.store.open(token, this.i18n.locale());
  }

  protected languageLabel(code: DockDriverLanguage): string {
    const name = this.i18n.t(`DOCK_SCHEDULING.PORTAL.LANG.${code}`);
    return `${code.toUpperCase()} · ${name}`;
  }

  protected failureText(failure: Parameters<typeof failureKey>[0]): string {
    return failureKey(failure);
  }

  protected time(iso: string | null): string {
    return timeOf(iso);
  }

  protected day(iso: string | null): string {
    return iso ? iso.slice(0, 10) : '';
  }

  protected isPicked(slot: DockPortalSlot): boolean {
    const picked = this.store.selected();
    return picked !== null && picked.start === slot.start && picked.dock_id === slot.dock_id;
  }

  protected async changeLanguage(code: DockDriverLanguage): Promise<void> {
    if (await this.i18n.setLocale(code)) {
      this.form.controls.driver_language.setValue(code);
      await this.store.reload(code);
    }
  }

  protected onDate(value: Date | null): void {
    if (value) {
      void this.store.setDate(isoDate(value), this.i18n.locale());
    }
  }

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      return;
    }
    const raw = this.form.getRawValue();
    const text = (value: string): string | null => (value.trim() === '' ? null : value.trim());
    const confirmed = await this.store.confirm(
      {
        tractor_plate: normalizePlate(raw.tractor_plate),
        trailer_plate: text(normalizePlate(raw.trailer_plate)),
        driver_name: raw.driver_name.trim(),
        driver_phone: raw.driver_phone.trim(),
        driver_email: text(raw.driver_email),
        driver_language: raw.driver_language,
        carrier_company_name: text(raw.carrier_company_name),
      },
      this.i18n.locale(),
    );
    if (confirmed) {
      this.step.set(PORTAL_STEPS.pass);
    } else if (this.store.failure() === 'slot_unavailable') {
      this.step.set(PORTAL_STEPS.slot);
    }
  }

  protected download(): void {
    const pass = this.store.pass();
    if (pass?.qr_data_uri) {
      downloadDataUri(`${pass.booking_reference}.png`, pass.qr_data_uri);
    } else if (pass?.qr_svg) {
      downloadDataUri(`${pass.booking_reference}.svg`, svgToDataUri(pass.qr_svg));
    }
  }

  protected print(): void {
    if (typeof window !== 'undefined') {
      window.print();
    }
  }

  private prefill(appointment: {
    carrier_company_name: string | null;
    tractor_plate: string | null;
    trailer_plate: string | null;
    driver_name: string | null;
    driver_phone: string | null;
    driver_email: string | null;
    driver_language: DockDriverLanguage | null;
  }): void {
    const form = this.form.controls;
    const fill = (
      control: { value: string; pristine: boolean; setValue: (value: string) => void },
      value: string | null,
    ): void => {
      if (value && control.pristine) {
        control.setValue(value);
      }
    };
    fill(form.carrier_company_name, appointment.carrier_company_name);
    fill(form.tractor_plate, appointment.tractor_plate);
    fill(form.trailer_plate, appointment.trailer_plate);
    fill(form.driver_name, appointment.driver_name);
    fill(form.driver_phone, appointment.driver_phone);
    fill(form.driver_email, appointment.driver_email);
  }
}
