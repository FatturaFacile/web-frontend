import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NtCanton, NtDossierDetail, NtDossierPayload, NtPropertyScenario } from '@core';
import { TranslatePipe } from '@shared';
import { NotaryContactSelectComponent } from './notary-contact-select.component';
import { NotaryDossierStore, NotaryLookupStore } from './notary.stores';
import {
  blankToNull,
  feedbackOf,
  isRealEstate,
  needsCanton,
  needsScenario,
  NtFeedback,
  toNumber,
} from './notary.util';

/** Editable copy of the data of a dossier. */
export interface DossierDraft {
  canton: NtCanton | null;
  property_scenario: NtPropertyScenario | null;
  notary_name: string;
  notary_code: string;
  client_contact_id: string | null;
  client_is_withholding_agent: boolean;
  declared_value: number | null;
  mortgage_amount: number | null;
  previous_home_tax_paid: number | null;
  prezzo_valore: boolean;
  acquisition_price: number | null;
  investments: number | null;
  holding_years: number | null;
  notes: string;
}

export function draftOfDossier(dossier: NtDossierDetail): DossierDraft {
  return {
    canton: dossier.canton,
    property_scenario: dossier.property_scenario,
    notary_name: dossier.notary_name,
    notary_code: dossier.notary_code,
    client_contact_id: dossier.client_contact_id,
    client_is_withholding_agent: dossier.client_is_withholding_agent,
    declared_value: toNumber(dossier.declared_value),
    mortgage_amount: toNumber(dossier.mortgage_amount),
    previous_home_tax_paid: toNumber(dossier.previous_home_tax_paid),
    prezzo_valore: dossier.prezzo_valore,
    acquisition_price: dossier.acquisition_price === null ? null : toNumber(dossier.acquisition_price),
    investments: dossier.investments === null ? null : toNumber(dossier.investments),
    holding_years: dossier.holding_years,
    notes: dossier.notes ?? '',
  };
}

/** Payload of the change: a signed deed accepts only the notes. */
export function payloadOfDossierDraft(
  dossier: NtDossierDetail,
  draft: DossierDraft,
  frozen: boolean,
): Partial<NtDossierPayload> {
  const notes = blankToNull(draft.notes);

  // The API refuses any other field once the deed is signed.
  if (frozen) {
    return { notes };
  }

  const swiss = needsCanton(dossier.jurisdiction);

  return {
    jurisdiction: dossier.jurisdiction,
    category: dossier.category,
    canton: swiss ? draft.canton : null,
    property_scenario: needsScenario(dossier.jurisdiction, dossier.category)
      ? draft.property_scenario
      : null,
    notary_name: draft.notary_name.trim(),
    notary_code: draft.notary_code.trim(),
    client_contact_id: draft.client_contact_id,
    client_is_withholding_agent: !swiss && draft.client_is_withholding_agent,
    declared_value: toNumber(draft.declared_value),
    mortgage_amount: swiss ? 0 : toNumber(draft.mortgage_amount),
    previous_home_tax_paid: toNumber(draft.previous_home_tax_paid),
    prezzo_valore: !swiss && draft.prezzo_valore,
    acquisition_price: swiss && draft.acquisition_price !== null ? toNumber(draft.acquisition_price) : null,
    investments: swiss && draft.investments !== null ? toNumber(draft.investments) : null,
    holding_years: swiss && draft.holding_years !== null ? toNumber(draft.holding_years) : null,
    notes,
  };
}

/** General data of the dossier: notary, client, value and the tax scenario. A signed deed keeps only the notes editable. */
@Component({
  selector: 'app-notary-data-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NotaryContactSelectComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    TranslatePipe,
  ],
  styleUrl: './notary.scss',
  template: `
    <nz-card [nzTitle]="'NOTARY.UI.tab.general' | translate">
      @if (feedback(); as message) {
        <nz-alert
          class="feedback"
          data-test="data-feedback"
          [nzType]="message.type"
          nzShowIcon
          [nzMessage]="message.text ?? (message.key | translate)"
        ></nz-alert>
      }
      @if (frozen()) {
        <nz-alert
          class="feedback"
          data-test="frozen"
          nzType="info"
          nzShowIcon
          [nzMessage]="'NOTARY.UI.dossier.frozen' | translate"
        ></nz-alert>
      }

      <div class="form-grid">
        <label class="field" for="nt-d-notary-name">
          <span>{{ 'NOTARY.UI.field.notaryName' | translate }}</span>
          <input
            nz-input
            id="nt-d-notary-name"
            maxlength="160"
            [disabled]="frozen()"
            [ngModel]="draft().notary_name"
            (ngModelChange)="patch({ notary_name: $event })"
          />
        </label>
        <label class="field" for="nt-d-notary-code">
          <span>{{ 'NOTARY.UI.field.notaryCode' | translate }}</span>
          <input
            nz-input
            id="nt-d-notary-code"
            maxlength="40"
            [disabled]="frozen()"
            [ngModel]="draft().notary_code"
            (ngModelChange)="patch({ notary_code: $event })"
          />
        </label>
        <label class="field" for="nt-d-client">
          <span>{{ 'NOTARY.UI.field.client' | translate }}</span>
          <app-notary-contact-select
            inputId="nt-d-client"
            [value]="draft().client_contact_id"
            (valueChange)="patch({ client_contact_id: $event })"
          ></app-notary-contact-select>
        </label>
        @if (dossier().jurisdiction === 'CH') {
          <label class="field" for="nt-d-canton">
            <span>{{ 'NOTARY.UI.field.canton' | translate }}</span>
            <nz-select
              nzId="nt-d-canton"
              [nzDisabled]="frozen()"
              [ngModel]="draft().canton"
              (ngModelChange)="patch({ canton: $event })"
            >
              @for (item of cantons(); track item) {
                <nz-option [nzValue]="item" [nzLabel]="'NOTARY.V.' + item | translate"></nz-option>
              }
            </nz-select>
          </label>
        }
        @if (showScenario()) {
          <label class="field" for="nt-d-scenario">
            <span>{{ 'NOTARY.UI.field.scenario' | translate }}</span>
            <nz-select
              nzId="nt-d-scenario"
              [nzDisabled]="frozen()"
              [ngModel]="draft().property_scenario"
              (ngModelChange)="patch({ property_scenario: $event })"
            >
              @for (item of scenarios(); track item) {
                <nz-option [nzValue]="item" [nzLabel]="'NOTARY.V.' + item | translate"></nz-option>
              }
            </nz-select>
          </label>
        }
        <label class="field" for="nt-d-value">
          <span>{{ 'NOTARY.UI.field.declaredValue' | translate }}</span>
          <nz-input-number
            nzId="nt-d-value"
            [nzMin]="0"
            [nzDisabled]="frozen()"
            [ngModel]="draft().declared_value"
            (ngModelChange)="patch({ declared_value: $event })"
          ></nz-input-number>
        </label>
        @if (dossier().jurisdiction === 'IT') {
          <label class="field" for="nt-d-mortgage">
            <span>{{ 'NOTARY.UI.field.mortgageAmount' | translate }}</span>
            <nz-input-number
              nzId="nt-d-mortgage"
              [nzMin]="0"
              [nzDisabled]="frozen()"
              [ngModel]="draft().mortgage_amount"
              (ngModelChange)="patch({ mortgage_amount: $event })"
            ></nz-input-number>
          </label>
          @if (draft().property_scenario === 'prima_casa') {
            <label class="field" for="nt-d-previous-tax">
              <span>{{ 'NOTARY.UI.field.previousHomeTax' | translate }}</span>
              <nz-input-number
                nzId="nt-d-previous-tax"
                [nzMin]="0"
                [nzDisabled]="frozen()"
                [ngModel]="draft().previous_home_tax_paid"
                (ngModelChange)="patch({ previous_home_tax_paid: $event })"
              ></nz-input-number>
            </label>
          }
          @if (showScenario()) {
            <label class="field" for="nt-d-pv">
              <span>{{ 'NOTARY.UI.field.prezzoValore' | translate }}</span>
              <nz-switch
                nzId="nt-d-pv"
                [nzDisabled]="frozen()"
                [ngModel]="draft().prezzo_valore"
                (ngModelChange)="patch({ prezzo_valore: $event })"
              ></nz-switch>
            </label>
          }
          <label class="field" for="nt-d-withholding">
            <span>{{ 'NOTARY.UI.field.withholdingAgent' | translate }}</span>
            <nz-switch
              nzId="nt-d-withholding"
              [nzDisabled]="frozen()"
              [ngModel]="draft().client_is_withholding_agent"
              (ngModelChange)="patch({ client_is_withholding_agent: $event })"
            ></nz-switch>
          </label>
        } @else if (realEstate()) {
          <label class="field" for="nt-d-acquisition">
            <span>{{ 'NOTARY.UI.field.acquisitionPrice' | translate }}</span>
            <nz-input-number
              nzId="nt-d-acquisition"
              [nzMin]="0"
              [nzDisabled]="frozen()"
              [ngModel]="draft().acquisition_price"
              (ngModelChange)="patch({ acquisition_price: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="nt-d-investments">
            <span>{{ 'NOTARY.UI.field.investments' | translate }}</span>
            <nz-input-number
              nzId="nt-d-investments"
              [nzMin]="0"
              [nzDisabled]="frozen()"
              [ngModel]="draft().investments"
              (ngModelChange)="patch({ investments: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="nt-d-holding">
            <span>{{ 'NOTARY.UI.field.holdingYears' | translate }}</span>
            <nz-input-number
              nzId="nt-d-holding"
              [nzMin]="0"
              [nzMax]="100"
              [nzDisabled]="frozen()"
              [ngModel]="draft().holding_years"
              (ngModelChange)="patch({ holding_years: $event })"
            ></nz-input-number>
          </label>
        }
      </div>
      <label class="field" for="nt-d-notes">
        <span>{{ 'NOTARY.UI.field.notes' | translate }}</span>
        <textarea
          nz-input
          id="nt-d-notes"
          rows="3"
          maxlength="5000"
          [ngModel]="draft().notes"
          (ngModelChange)="patch({ notes: $event })"
        ></textarea>
      </label>
      <div class="row-actions">
        <button
          nz-button
          nzType="primary"
          data-test="save-data"
          [nzLoading]="store.busy()"
          [disabled]="!valid()"
          (click)="save()"
        >
          {{ 'NOTARY.UI.action.save' | translate }}
        </button>
      </div>
    </nz-card>
  `,
})
export class NotaryDataFormComponent {
  protected readonly store = inject(NotaryDossierStore);
  private readonly lookup = inject(NotaryLookupStore);

  protected readonly dossier = computed(() => this.store.dossier() as NtDossierDetail);
  protected readonly frozen = this.store.stipulated;
  protected readonly draft = signal<DossierDraft>(draftOfDossier(this.store.dossier() as NtDossierDetail));
  protected readonly feedback = signal<NtFeedback | null>(null);

  protected readonly cantons = computed(() => this.lookup.catalogs()?.cantons ?? []);
  protected readonly scenarios = computed(() =>
    (this.lookup.catalogs()?.property_scenarios ?? []).filter(
      (scenario) => scenario !== 'fixed_deed' && scenario !== 'fixed_deed_low',
    ),
  );
  protected readonly realEstate = computed(() => isRealEstate(this.dossier().category));
  protected readonly showScenario = computed(() =>
    needsScenario(this.dossier().jurisdiction, this.dossier().category),
  );
  protected readonly valid = computed(
    () =>
      this.frozen() ||
      (this.draft().notary_name.trim() !== '' &&
        this.draft().notary_code.trim() !== '' &&
        (!needsCanton(this.dossier().jurisdiction) || !!this.draft().canton) &&
        (!this.showScenario() || !!this.draft().property_scenario)),
  );

  constructor() {
    // The form follows the dossier the API answers (a transition or a stipulation changes it).
    effect(() => {
      const dossier = this.store.dossier();
      if (dossier) {
        this.draft.set(draftOfDossier(dossier));
      }
    });
  }

  protected patch(change: Partial<DossierDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  protected async save(): Promise<void> {
    const outcome = await this.store.saveDossier(
      payloadOfDossierDraft(this.dossier(), this.draft(), this.frozen()),
    );
    this.feedback.set(feedbackOf(outcome, 'NOTARY.UI.msg.saved'));
  }
}
