import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import {
  EQ_JURISDICTIONS,
  EQ_PASSPORT_AUTHORITIES,
  EQ_SEXES,
  EqDossierDetail,
  EqDossierPayload,
  EqFeedingPlan,
  EqJurisdiction,
  EqPassportAuthority,
  EqSex,
  EqSilhouette,
  EqSupplement,
} from '@core';
import { TranslatePipe } from '@shared';
import { EquineContactSelectComponent } from './equine-contact-select.component';
import { EquineSilhouetteComponent } from './equine-silhouette.component';
import { blankToNull, isValidMicrochip, isValidUeln, normalizeSilhouette } from './equine.util';

type DateKey =
  | 'last_fei_flu_vaccination_date'
  | 'next_fei_flu_due_date'
  | 'last_ehv_vaccination_date'
  | 'next_ehv_due_date'
  | 'last_coggins_test_date'
  | 'next_coggins_due_date'
  | 'next_deworming_due_date'
  | 'next_dentistry_due_date'
  | 'next_farrier_due_date';

/** Editable copy of the identity, passport, deadline and feeding fields of a dossier. */
export interface IdentityDraft extends Record<DateKey, string> {
  name: string;
  sex: EqSex | null;
  birth_date: string;
  breed: string;
  coat_color: string;
  jurisdiction: EqJurisdiction;
  ueln_code: string;
  microchip_code: string;
  passport_number: string;
  passport_authority: EqPassportAuthority | null;
  owner_customer_id: string | null;
  silhouette: EqSilhouette;
  hay_kg: number | null;
  oats_kg: number | null;
  electrolytes: string;
  supplements: EqSupplement[];
  schedule: EqFeedingPlan['schedule'];
}

export function draftOf(dossier: EqDossierDetail | null): IdentityDraft {
  const plan = dossier?.feeding_plan ?? null;
  return {
    name: dossier?.name ?? '',
    sex: dossier?.sex ?? null,
    birth_date: dossier?.birth_date ?? '',
    breed: dossier?.breed ?? '',
    coat_color: dossier?.coat_color ?? '',
    jurisdiction: dossier?.jurisdiction ?? 'IT',
    ueln_code: dossier?.ueln_code ?? '',
    microchip_code: dossier?.microchip_code ?? '',
    passport_number: dossier?.passport_number ?? '',
    passport_authority: dossier?.passport_authority ?? null,
    owner_customer_id: null,
    silhouette: normalizeSilhouette(dossier?.fei_silhouette_markings),
    last_fei_flu_vaccination_date: dossier?.last_fei_flu_vaccination_date ?? '',
    next_fei_flu_due_date: dossier?.next_fei_flu_due_date ?? '',
    last_ehv_vaccination_date: dossier?.last_ehv_vaccination_date ?? '',
    next_ehv_due_date: dossier?.next_ehv_due_date ?? '',
    last_coggins_test_date: dossier?.last_coggins_test_date ?? '',
    next_coggins_due_date: dossier?.next_coggins_due_date ?? '',
    next_deworming_due_date: dossier?.next_deworming_due_date ?? '',
    next_dentistry_due_date: dossier?.next_dentistry_due_date ?? '',
    next_farrier_due_date: dossier?.next_farrier_due_date ?? '',
    hay_kg: plan?.hay_kg ?? null,
    oats_kg: plan?.oats_kg ?? null,
    electrolytes: plan?.electrolytes ?? '',
    supplements: plan?.supplements ?? [],
    schedule: plan?.schedule ?? { morning: [], noon: [], evening: [] },
  };
}

/** The payload of the dossier endpoints: blank text becomes null and the silhouette carries the coat colour. */
export function payloadOfDraft(draft: IdentityDraft, includeOwner: boolean): EqDossierPayload {
  return {
    name: draft.name.trim(),
    sex: draft.sex,
    birth_date: blankToNull(draft.birth_date),
    breed: blankToNull(draft.breed),
    coat_color: blankToNull(draft.coat_color),
    jurisdiction: draft.jurisdiction,
    ueln_code: blankToNull(draft.ueln_code),
    microchip_code: blankToNull(draft.microchip_code),
    passport_number: blankToNull(draft.passport_number),
    passport_authority: draft.passport_authority,
    ...(includeOwner ? { owner_customer_id: draft.owner_customer_id } : {}),
    fei_silhouette_markings: { ...draft.silhouette, coat_color: blankToNull(draft.coat_color) },
    last_fei_flu_vaccination_date: blankToNull(draft.last_fei_flu_vaccination_date),
    next_fei_flu_due_date: blankToNull(draft.next_fei_flu_due_date),
    last_ehv_vaccination_date: blankToNull(draft.last_ehv_vaccination_date),
    next_ehv_due_date: blankToNull(draft.next_ehv_due_date),
    last_coggins_test_date: blankToNull(draft.last_coggins_test_date),
    next_coggins_due_date: blankToNull(draft.next_coggins_due_date),
    next_deworming_due_date: blankToNull(draft.next_deworming_due_date),
    next_dentistry_due_date: blankToNull(draft.next_dentistry_due_date),
    next_farrier_due_date: blankToNull(draft.next_farrier_due_date),
    feeding_plan: {
      hay_kg: draft.hay_kg,
      oats_kg: draft.oats_kg,
      supplements: draft.supplements.filter((item) => item.name.trim() !== ''),
      electrolytes: blankToNull(draft.electrolytes),
      schedule: draft.schedule,
    },
  };
}

/**
 * Identity and passport form of a dossier: name, sex, breed, jurisdiction, UELN (15 characters), microchip (15 digits), passport
 * and authority, the vaccination and care deadlines, the feeding plan and the interactive FEI silhouette. The food chain status is
 * not edited here: it has its own locked workflow on the dossier.
 */
@Component({
  selector: 'app-equine-identity-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EquineContactSelectComponent,
    EquineSilhouetteComponent,
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    TranslatePipe,
  ],
  styleUrl: './equine.scss',
  template: `
    <form data-test="identity-form" (ngSubmit)="submit()">
      <h4 class="section-title">{{ 'EQUINE.UI.section.identity' | translate }}</h4>
      <div class="form-grid">
        <label class="field" for="eq-name">
          <span>{{ 'EQUINE.UI.field.name' | translate }} *</span>
          <input
            nz-input
            id="eq-name"
            name="name"
            [ngModel]="draft().name"
            (ngModelChange)="patch('name', $event)"
          />
        </label>
        <label class="field" for="eq-sex">
          <span>{{ 'EQUINE.UI.field.sex' | translate }}</span>
          <nz-select
            nzId="eq-sex"
            nzAllowClear
            [ngModel]="draft().sex"
            [ngModelOptions]="{ standalone: true }"
            (ngModelChange)="patch('sex', $event ?? null)"
          >
            @for (sex of sexes; track sex) {
              <nz-option [nzValue]="sex" [nzLabel]="'EQUINE.V.' + sex | translate"></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="eq-birth-date">
          <span>{{ 'EQUINE.UI.field.birthDate' | translate }}</span>
          <input
            nz-input
            id="eq-birth-date"
            name="birth_date"
            type="date"
            [ngModel]="draft().birth_date"
            (ngModelChange)="patch('birth_date', $event)"
          />
        </label>
        <label class="field" for="eq-breed">
          <span>{{ 'EQUINE.UI.field.breed' | translate }}</span>
          <input
            nz-input
            id="eq-breed"
            name="breed"
            [ngModel]="draft().breed"
            (ngModelChange)="patch('breed', $event)"
          />
        </label>
        <label class="field" for="eq-coat">
          <span>{{ 'EQUINE.UI.field.coatColor' | translate }}</span>
          <input
            nz-input
            id="eq-coat"
            name="coat_color"
            [ngModel]="draft().coat_color"
            (ngModelChange)="patch('coat_color', $event)"
          />
        </label>
        <label class="field" for="eq-jurisdiction">
          <span>{{ 'EQUINE.UI.field.jurisdiction' | translate }}</span>
          <nz-select
            nzId="eq-jurisdiction"
            [ngModel]="draft().jurisdiction"
            [ngModelOptions]="{ standalone: true }"
            (ngModelChange)="patch('jurisdiction', $event)"
          >
            @for (jurisdiction of jurisdictions; track jurisdiction) {
              <nz-option
                [nzValue]="jurisdiction"
                [nzLabel]="'EQUINE.V.' + jurisdiction | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        @if (showOwner()) {
          <label class="field" for="eq-owner">
            <span>{{ 'EQUINE.UI.field.owner' | translate }}</span>
            <app-equine-contact-select
              inputId="eq-owner"
              [value]="draft().owner_customer_id"
              (valueChange)="patch('owner_customer_id', $event)"
            ></app-equine-contact-select>
          </label>
        }
      </div>

      <h4 class="section-title">{{ 'EQUINE.UI.section.passport' | translate }}</h4>
      <div class="form-grid">
        <label class="field" for="eq-ueln">
          <span>UELN</span>
          <input
            nz-input
            id="eq-ueln"
            name="ueln_code"
            maxlength="15"
            [ngModel]="draft().ueln_code"
            (ngModelChange)="patch('ueln_code', ($event ?? '').toUpperCase())"
          />
          @if (!uelnValid()) {
            <small class="error" data-test="ueln-error">{{
              'EQUINE.UI.validation.ueln' | translate
            }}</small>
          }
        </label>
        <label class="field" for="eq-microchip">
          <span>{{ 'EQUINE.UI.field.microchip' | translate }}</span>
          <input
            nz-input
            id="eq-microchip"
            name="microchip_code"
            maxlength="15"
            [ngModel]="draft().microchip_code"
            (ngModelChange)="patch('microchip_code', $event)"
          />
          @if (!microchipValid()) {
            <small class="error" data-test="microchip-error">{{
              'EQUINE.UI.validation.microchip' | translate
            }}</small>
          }
        </label>
        <label class="field" for="eq-passport">
          <span>{{ 'EQUINE.UI.field.passportNumber' | translate }}</span>
          <input
            nz-input
            id="eq-passport"
            name="passport_number"
            [ngModel]="draft().passport_number"
            (ngModelChange)="patch('passport_number', $event)"
          />
        </label>
        <label class="field" for="eq-authority">
          <span>{{ 'EQUINE.UI.field.passportAuthority' | translate }}</span>
          <nz-select
            nzId="eq-authority"
            nzAllowClear
            [ngModel]="draft().passport_authority"
            [ngModelOptions]="{ standalone: true }"
            (ngModelChange)="patch('passport_authority', $event ?? null)"
          >
            @for (authority of authorities; track authority) {
              <nz-option
                [nzValue]="authority"
                [nzLabel]="'EQUINE.V.' + authority | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
      </div>

      <h4 class="section-title">{{ 'EQUINE.UI.section.deadlines' | translate }}</h4>
      <div class="form-grid">
        @for (field of dateFields; track field.key) {
          <label class="field" [attr.for]="'eq-' + field.key">
            <span>{{ field.label | translate }}</span>
            <input
              nz-input
              type="date"
              [id]="'eq-' + field.key"
              [name]="field.key"
              [ngModel]="draft()[field.key]"
              (ngModelChange)="patch(field.key, $event)"
            />
          </label>
        }
      </div>

      <h4 class="section-title">{{ 'EQUINE.UI.section.feeding' | translate }}</h4>
      <div class="form-grid">
        <label class="field" for="eq-hay">
          <span>{{ 'EQUINE.UI.field.hayKg' | translate }}</span>
          <nz-input-number
            nzId="eq-hay"
            [nzMin]="0"
            [nzStep]="0.5"
            [ngModel]="draft().hay_kg"
            [ngModelOptions]="{ standalone: true }"
            (ngModelChange)="patch('hay_kg', $event)"
          ></nz-input-number>
        </label>
        <label class="field" for="eq-oats">
          <span>{{ 'EQUINE.UI.field.oatsKg' | translate }}</span>
          <nz-input-number
            nzId="eq-oats"
            [nzMin]="0"
            [nzStep]="0.5"
            [ngModel]="draft().oats_kg"
            [ngModelOptions]="{ standalone: true }"
            (ngModelChange)="patch('oats_kg', $event)"
          ></nz-input-number>
        </label>
        <label class="field" for="eq-electrolytes">
          <span>{{ 'EQUINE.UI.field.electrolytes' | translate }}</span>
          <input
            nz-input
            id="eq-electrolytes"
            name="electrolytes"
            [ngModel]="draft().electrolytes"
            (ngModelChange)="patch('electrolytes', $event)"
          />
        </label>
      </div>
      @for (item of draft().supplements; track $index; let i = $index) {
        <div class="toolbar" data-test="supplement-row">
          <label class="field">
            <span>{{ 'EQUINE.UI.field.supplement' | translate }}</span>
            <input
              nz-input
              [name]="'supplement-name-' + i"
              [ngModel]="item.name"
              (ngModelChange)="patchSupplement(i, { name: $event })"
            />
          </label>
          <label class="field">
            <span>{{ 'EQUINE.UI.field.quantity' | translate }}</span>
            <nz-input-number
              [nzMin]="0"
              [ngModel]="item.quantity"
              [ngModelOptions]="{ standalone: true }"
              (ngModelChange)="patchSupplement(i, { quantity: $event })"
            ></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'EQUINE.UI.field.unit' | translate }}</span>
            <input
              nz-input
              [name]="'supplement-unit-' + i"
              [ngModel]="item.unit"
              (ngModelChange)="patchSupplement(i, { unit: $event })"
            />
          </label>
          <button nz-button type="button" nzSize="small" nzDanger (click)="removeSupplement(i)">
            {{ 'EQUINE.UI.action.remove' | translate }}
          </button>
        </div>
      }
      <button nz-button type="button" data-test="add-supplement" (click)="addSupplement()">
        {{ 'EQUINE.UI.action.addSupplement' | translate }}
      </button>

      <h4 class="section-title">{{ 'EQUINE.UI.section.silhouette' | translate }}</h4>
      <app-equine-silhouette
        [value]="draft().silhouette"
        (valueChange)="patch('silhouette', $event ?? draft().silhouette)"
      ></app-equine-silhouette>

      <div class="toolbar section-title">
        <span class="spacer"></span>
        <button
          nz-button
          nzType="primary"
          type="submit"
          data-test="save-identity"
          [disabled]="!canSave()"
          [nzLoading]="saving()"
        >
          {{ 'EQUINE.UI.action.save' | translate }}
        </button>
      </div>
    </form>
  `,
})
export class EquineIdentityFormComponent {
  /** The dossier being edited, null to create one. */
  readonly dossier = input<EqDossierDetail | null>(null);
  readonly saving = input(false);
  readonly save = output<EqDossierPayload>();

  protected readonly sexes = EQ_SEXES;
  protected readonly jurisdictions = EQ_JURISDICTIONS;
  protected readonly authorities = EQ_PASSPORT_AUTHORITIES;
  protected readonly dateFields: readonly { key: DateKey; label: string }[] = [
    { key: 'last_fei_flu_vaccination_date', label: 'EQUINE.UI.field.lastFeiFlu' },
    { key: 'next_fei_flu_due_date', label: 'EQUINE.UI.field.nextFeiFlu' },
    { key: 'last_ehv_vaccination_date', label: 'EQUINE.UI.field.lastEhv' },
    { key: 'next_ehv_due_date', label: 'EQUINE.UI.field.nextEhv' },
    { key: 'last_coggins_test_date', label: 'EQUINE.UI.field.lastCoggins' },
    { key: 'next_coggins_due_date', label: 'EQUINE.UI.field.nextCoggins' },
    { key: 'next_deworming_due_date', label: 'EQUINE.UI.field.nextDeworming' },
    { key: 'next_dentistry_due_date', label: 'EQUINE.UI.field.nextDentistry' },
    { key: 'next_farrier_due_date', label: 'EQUINE.UI.field.nextFarrier' },
  ];

  /** The editable copy, rebuilt whenever a different dossier (or a fresh save of it) arrives. */
  protected readonly draft = linkedSignal<IdentityDraft>(() => draftOf(this.dossier()));

  protected readonly showOwner = computed(() => this.dossier() === null);
  protected readonly uelnValid = computed(() => isValidUeln(this.draft().ueln_code));
  protected readonly microchipValid = computed(() => isValidMicrochip(this.draft().microchip_code));
  protected readonly canSave = computed(
    () =>
      this.draft().name.trim() !== '' &&
      this.uelnValid() &&
      this.microchipValid() &&
      !this.saving(),
  );

  protected patch<K extends keyof IdentityDraft>(key: K, value: IdentityDraft[K]): void {
    this.draft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected patchSupplement(index: number, change: Partial<EqSupplement>): void {
    this.patch(
      'supplements',
      this.draft().supplements.map((item, position) =>
        position === index ? { ...item, ...change } : item,
      ),
    );
  }

  protected addSupplement(): void {
    this.patch('supplements', [
      ...this.draft().supplements,
      { name: '', quantity: null, unit: '' },
    ]);
  }

  protected removeSupplement(index: number): void {
    this.patch(
      'supplements',
      this.draft().supplements.filter((_, position) => position !== index),
    );
  }

  protected submit(): void {
    if (this.canSave()) {
      this.save.emit(payloadOfDraft(this.draft(), this.showOwner()));
    }
  }
}
