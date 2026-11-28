import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzQRCodeModule } from 'ng-zorro-antd/qr-code';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { FormsModule } from '@angular/forms';
import { SupportedLanguage, TranslateService } from '@core';
import { SignaturePadComponent, TranslatePipe } from '@shared';
import { recommendSize } from './adventure-parks.util';
import { WaiverStore } from './waiver.store';

const LANGUAGES: readonly SupportedLanguage[] = ['it', 'en', 'de', 'fr'];

/** Index of the steps of the wizard: participants, safety rules, signature, confirmation. */
export const WAIVER_STEPS = { participants: 0, rules: 1, signature: 2, confirmation: 3 } as const;

/**
 * The public, mobile-first pre-check-in of a ticket (`/adventure-parks/waiver/:token`, no login, no application shell): the
 * signer and the minors with height and weight (the size follows from the table of the park), the safety rules to read and
 * accept, the handwritten signature and the QR code to show at the dressing desk. The legal text is served by the API in the
 * language picked here; every other text comes from the seeded dictionary.
 */
@Component({
  selector: 'app-ap-waiver-wizard',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    SignaturePadComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzQRCodeModule,
    NzSelectModule,
    NzSpinModule,
    NzStepsModule,
    NzTagModule,
  ],
  providers: [WaiverStore],
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      background: #f5f7fa;
    }
    .page {
      max-width: 640px;
      margin: 0 auto;
      padding: 16px;
    }
    .top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    h1 {
      font-size: 22px;
      margin: 0;
    }
    .card {
      background: #fff;
      border-radius: 12px;
      padding: 20px;
      margin-top: 16px;
      box-shadow: 0 1px 4px rgb(0 0 0 / 8%);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 13px;
    }
    .person {
      border-top: 1px solid #f0f0f0;
      padding-top: 12px;
      margin-top: 12px;
    }
    .rules {
      padding-left: 20px;
    }
    .accept {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 44px;
    }
    .accept input {
      width: 20px;
      height: 20px;
    }
    .nav {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      margin-top: 16px;
    }
    .qr {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }
    .steps {
      margin-top: 16px;
    }
  `,
  template: `
    <main class="page">
      <header class="top">
        <h1>{{ 'PAGE_TITLE.ADVENTURE_PARKS_WAIVER' | translate }}</h1>
        <nz-select
          nzSize="large"
          [ngModel]="language()"
          [attr.aria-label]="'adventureParks.waiver.language' | translate"
          data-test="language"
          (ngModelChange)="setLanguage($event)"
        >
          @for (code of languages; track code) {
            <nz-option [nzValue]="code" [nzLabel]="code.toUpperCase()"></nz-option>
          }
        </nz-select>
      </header>

      <nz-spin [nzSpinning]="store.loading()">
        @if (store.loadErrorKey(); as key) {
          <nz-alert
            class="card"
            nzType="error"
            nzShowIcon
            data-test="load-error"
            [nzMessage]="'adventureParks.waiver.invalidLink' | translate"
            [nzDescription]="key | translate"
          ></nz-alert>
        } @else if (store.waiver(); as waiver) {
          <nz-steps class="steps" nzSize="small" [nzCurrent]="step()" data-test="steps">
            <nz-step [nzTitle]="'adventureParks.waiver.step.participants' | translate"></nz-step>
            <nz-step [nzTitle]="'adventureParks.waiver.step.rules' | translate"></nz-step>
            <nz-step [nzTitle]="'adventureParks.waiver.step.signature' | translate"></nz-step>
            <nz-step [nzTitle]="'adventureParks.waiver.step.confirmation' | translate"></nz-step>
          </nz-steps>

          @switch (step()) {
            @case (0) {
              <section class="card" data-test="step-participants">
                <p class="muted">
                  {{
                    'adventureParks.waiver.intro'
                      | translate
                        : {
                            code: waiver.ticket.booking_code,
                            date: waiver.ticket.slot_date,
                            time: waiver.ticket.start_time,
                            headcount: waiver.ticket.headcount,
                          }
                  }}
                </p>
                <h2>{{ 'adventureParks.waiver.signer' | translate }}</h2>
                <div [formGroup]="signer" class="grid">
                  <label class="field" for="ap-signer-name">
                    <span>{{ 'adventureParks.field.fullName' | translate }}</span>
                    <input
                      id="ap-signer-name"
                      nz-input
                      formControlName="full_name"
                      autocomplete="name"
                    />
                  </label>
                  <label class="field" for="ap-signer-cf">
                    <span>{{ 'adventureParks.field.fiscalCode' | translate }}</span>
                    <input
                      id="ap-signer-cf"
                      nz-input
                      formControlName="fiscal_code"
                      autocapitalize="characters"
                    />
                  </label>
                  <label class="field" for="ap-signer-phone">
                    <span>{{ 'adventureParks.field.phone' | translate }}</span>
                    <input
                      id="ap-signer-phone"
                      nz-input
                      type="tel"
                      formControlName="phone"
                      autocomplete="tel"
                    />
                  </label>
                  <label class="field" for="ap-signer-email">
                    <span>{{ 'adventureParks.field.email' | translate }}</span>
                    <input
                      id="ap-signer-email"
                      nz-input
                      type="email"
                      formControlName="email"
                      autocomplete="email"
                    />
                  </label>
                  <label class="field" for="ap-signer-birth">
                    <span>{{ 'adventureParks.field.birthDate' | translate }}</span>
                    <input id="ap-signer-birth" nz-input type="date" formControlName="birth_date" />
                  </label>
                  <label class="field" for="ap-signer-height">
                    <span>{{ 'adventureParks.field.heightCm' | translate }}</span>
                    <input
                      id="ap-signer-height"
                      nz-input
                      type="number"
                      inputmode="numeric"
                      formControlName="height_cm"
                    />
                  </label>
                  <label class="field" for="ap-signer-weight">
                    <span>{{ 'adventureParks.field.weightKg' | translate }}</span>
                    <input
                      id="ap-signer-weight"
                      nz-input
                      type="number"
                      inputmode="numeric"
                      formControlName="weight_kg"
                    />
                  </label>
                  <div class="field">
                    <span>{{ 'adventureParks.field.size' | translate }}</span>
                    @if (signerSize(); as size) {
                      <nz-tag nzColor="blue" data-test="signer-size">{{
                        'adventureParks.size.' + size | translate
                      }}</nz-tag>
                    } @else {
                      <span class="muted">{{
                        'adventureParks.waiver.sizePending' | translate
                      }}</span>
                    }
                  </div>
                </div>

                @for (minor of minors.controls; track $index; let i = $index) {
                  <div class="person" [formGroup]="minor" [attr.data-test]="'minor-' + i">
                    <h2>{{ 'adventureParks.waiver.minor' | translate: { n: i + 1 } }}</h2>
                    <div class="grid">
                      <label class="field" [for]="'ap-minor-name-' + i">
                        <span>{{ 'adventureParks.field.fullName' | translate }}</span>
                        <input [id]="'ap-minor-name-' + i" nz-input formControlName="full_name" />
                      </label>
                      <label class="field" [for]="'ap-minor-birth-' + i">
                        <span>{{ 'adventureParks.field.birthDate' | translate }}</span>
                        <input
                          [id]="'ap-minor-birth-' + i"
                          nz-input
                          type="date"
                          formControlName="birth_date"
                        />
                      </label>
                      <label class="field" [for]="'ap-minor-height-' + i">
                        <span>{{ 'adventureParks.field.heightCm' | translate }}</span>
                        <input
                          [id]="'ap-minor-height-' + i"
                          nz-input
                          type="number"
                          inputmode="numeric"
                          formControlName="height_cm"
                        />
                      </label>
                      <label class="field" [for]="'ap-minor-weight-' + i">
                        <span>{{ 'adventureParks.field.weightKg' | translate }}</span>
                        <input
                          [id]="'ap-minor-weight-' + i"
                          nz-input
                          type="number"
                          inputmode="numeric"
                          formControlName="weight_kg"
                        />
                      </label>
                      <div class="field">
                        <span>{{ 'adventureParks.field.size' | translate }}</span>
                        @if (minorSize(i); as size) {
                          <nz-tag nzColor="blue" [attr.data-test]="'minor-size-' + i">{{
                            'adventureParks.size.' + size | translate
                          }}</nz-tag>
                        } @else {
                          <span class="muted">{{
                            'adventureParks.waiver.sizePending' | translate
                          }}</span>
                        }
                      </div>
                    </div>
                  </div>
                }

                <div class="nav">
                  <span></span>
                  <button
                    nz-button
                    nzType="primary"
                    nzSize="large"
                    type="button"
                    data-test="next"
                    [disabled]="!participantsValid()"
                    (click)="go(1)"
                  >
                    {{ 'adventureParks.action.next' | translate }}
                  </button>
                </div>
              </section>
            }
            @case (1) {
              <section class="card" data-test="step-rules">
                <h2>{{ waiver.waiver.template.title }}</h2>
                @for (paragraph of waiver.waiver.template.body_html_paragraphs; track $index) {
                  <p [innerHTML]="paragraph"></p>
                }
                <h3>{{ 'adventureParks.waiver.rulesTitle' | translate }}</h3>
                <ol class="rules" data-test="rules">
                  @for (rule of waiver.waiver.template.rules; track $index) {
                    <li>{{ rule }}</li>
                  }
                </ol>
                <label class="accept" for="ap-waiver-accept" data-test="accept">
                  <input
                    id="ap-waiver-accept"
                    type="checkbox"
                    [checked]="accepted()"
                    (change)="accepted.set($any($event.target).checked)"
                  />
                  {{ 'adventureParks.waiver.accept' | translate }}
                </label>
                <div class="nav">
                  <button nz-button nzSize="large" type="button" (click)="go(0)">
                    {{ 'adventureParks.action.back' | translate }}
                  </button>
                  <button
                    nz-button
                    nzType="primary"
                    nzSize="large"
                    type="button"
                    data-test="next"
                    [disabled]="!accepted()"
                    (click)="go(2)"
                  >
                    {{ 'adventureParks.action.next' | translate }}
                  </button>
                </div>
              </section>
            }
            @case (2) {
              <section class="card" data-test="step-signature">
                <p>{{ 'adventureParks.waiver.signHint' | translate }}</p>
                <app-signature-pad (signatureChange)="signature.set($event)"></app-signature-pad>
                @if (signError(); as key) {
                  <nz-alert
                    nzType="error"
                    nzShowIcon
                    data-test="sign-error"
                    [nzMessage]="key | translate"
                  ></nz-alert>
                }
                <div class="nav">
                  <button nz-button nzSize="large" type="button" (click)="go(1)">
                    {{ 'adventureParks.action.back' | translate }}
                  </button>
                  <button
                    nz-button
                    nzType="primary"
                    nzSize="large"
                    type="button"
                    data-test="sign"
                    [disabled]="signature() === null"
                    [nzLoading]="store.saving()"
                    (click)="submit()"
                  >
                    {{ 'adventureParks.waiver.sign' | translate }}
                  </button>
                </div>
              </section>
            }
            @default {
              <section class="card qr" data-test="step-confirmation">
                <nz-alert
                  nzType="success"
                  nzShowIcon
                  [nzMessage]="'adventureParks.waiver.signedTitle' | translate"
                  [nzDescription]="'adventureParks.waiver.signedHint' | translate"
                ></nz-alert>
                @if (store.qrPayload(); as payload) {
                  <nz-qrcode
                    data-test="qr"
                    nzType="svg"
                    [nzValue]="payload"
                    [nzSize]="220"
                  ></nz-qrcode>
                }
                <strong>{{ waiver.ticket.booking_code }}</strong>
              </section>
            }
          }
        }
      </nz-spin>
    </main>
  `,
})
export class WaiverWizardComponent {
  protected readonly store = inject(WaiverStore);
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly languages = LANGUAGES;
  protected readonly language = this.i18n.currentLanguage;
  protected readonly step = signal<number>(WAIVER_STEPS.participants);
  protected readonly accepted = signal(false);
  protected readonly signature = signal<string | null>(null);
  protected readonly signError = signal<string | null>(null);

  protected readonly signer = this.fb.group({
    full_name: ['', Validators.required],
    fiscal_code: ['', [Validators.required, Validators.minLength(11)]],
    phone: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    birth_date: [''],
    height_cm: new FormControl<number | null>(null, [
      Validators.required,
      Validators.min(50),
      Validators.max(250),
    ]),
    weight_kg: new FormControl<number | null>(null, [
      Validators.required,
      Validators.min(5),
      Validators.max(250),
    ]),
  });
  protected readonly minors = new FormArray<FormGroup>([]);
  protected readonly form = this.fb.group({ signer: this.signer, minors: this.minors });

  private readonly signerValues = toSignal(this.signer.valueChanges, {
    initialValue: this.signer.getRawValue(),
  });
  private readonly formStatus = toSignal(this.form.statusChanges, {
    initialValue: this.form.status,
  });
  private readonly minorValues = toSignal(this.minors.valueChanges, {
    initialValue: [] as unknown[],
  });

  protected readonly signerSize = computed(() => {
    const value = this.signerValues();
    return recommendSize(
      this.store.waiver()?.size_table ?? [],
      Number(value.height_cm) || null,
      Number(value.weight_kg) || null,
    );
  });

  protected readonly participantsValid = computed(() => {
    this.formStatus();
    this.minorValues();
    return this.form.valid;
  });

  constructor() {
    const token = this.route.snapshot.paramMap.get('token') ?? '';
    const requested = this.route.snapshot.queryParamMap.get('locale');
    if (requested !== null && (LANGUAGES as readonly string[]).includes(requested)) {
      void this.i18n.setLanguage(requested as SupportedLanguage);
    }
    void this.store.load(token, this.i18n.currentLanguage());

    // One form group per minor: the headcount of the ticket is 1 (the signer) plus the minors.
    effect(() => {
      const waiver = this.store.waiver();
      if (waiver === null) {
        return;
      }
      const wanted = Math.max(waiver.ticket.headcount - 1, 0);
      while (this.minors.length < wanted) {
        this.minors.push(this.newMinor());
      }
      if (waiver.signed || this.store.signed()) {
        this.step.set(WAIVER_STEPS.confirmation);
      }
    });
  }

  protected minorSize(index: number) {
    this.minorValues();
    const value = this.minors.at(index)?.getRawValue() as
      | {
          height_cm: number | null;
          weight_kg: number | null;
        }
      | undefined;
    return recommendSize(
      this.store.waiver()?.size_table ?? [],
      Number(value?.height_cm) || null,
      Number(value?.weight_kg) || null,
    );
  }

  protected setLanguage(language: SupportedLanguage): void {
    void this.i18n.setLanguage(language);
    void this.store.load(this.store.token(), language);
  }

  protected go(step: number): void {
    this.step.set(step);
  }

  protected async submit(): Promise<void> {
    const signature = this.signature();
    if (signature === null || !this.form.valid) {
      return;
    }
    this.signError.set(null);
    const signer = this.signer.getRawValue();
    const outcome = await this.store.sign({
      signer: {
        full_name: signer.full_name.trim(),
        fiscal_code: signer.fiscal_code.trim().toUpperCase(),
        phone: signer.phone.trim(),
        email: signer.email.trim(),
        birth_date: signer.birth_date === '' ? null : signer.birth_date,
        height_cm: Number(signer.height_cm),
        weight_kg: Number(signer.weight_kg),
      },
      minors: this.minors.controls.map((group) => {
        const minor = group.getRawValue() as {
          full_name: string;
          birth_date: string;
          height_cm: number | null;
          weight_kg: number | null;
        };
        return {
          full_name: minor.full_name.trim(),
          birth_date: minor.birth_date,
          height_cm: Number(minor.height_cm),
          weight_kg: Number(minor.weight_kg),
        };
      }),
      signature_data: signature,
      accepted_rules: this.accepted(),
      locale: this.i18n.currentLanguage(),
    });
    if (outcome.ok) {
      this.step.set(WAIVER_STEPS.confirmation);
    } else {
      this.signError.set(outcome.errorKey);
    }
  }

  private newMinor(): FormGroup {
    return this.fb.group({
      full_name: ['', Validators.required],
      birth_date: ['', Validators.required],
      height_cm: new FormControl<number | null>(null, [
        Validators.required,
        Validators.min(50),
        Validators.max(250),
      ]),
      weight_kg: new FormControl<number | null>(null, [
        Validators.required,
        Validators.min(5),
        Validators.max(250),
      ]),
    });
  }
}
