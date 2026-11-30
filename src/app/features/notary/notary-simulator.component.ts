import { CurrencyPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NtDossierPayload, NtJurisdiction, NtPropertyScenario } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NotaryLookupStore, NotarySimulatorStore } from './notary.stores';
import {
  blankQuoteDraft,
  canQuote,
  isRealEstate,
  isValueless,
  needsScenario,
  NtFeedback,
  QuoteDraft,
  quotePayloadOf,
  feedbackOf,
  toNumber,
} from './notary.util';

/** Pause after the last change of an input before the quote is asked again. */
export const QUOTE_DEBOUNCE_MS = 300;

/** Scenarios offered for a real estate deed (the fixed registration ones are chosen by the kind of deed). */
export const REAL_ESTATE_SCENARIOS: readonly NtPropertyScenario[] = [
  'prima_casa',
  'seconda_casa',
  'agricultural_land',
  'agricultural_land_other',
  'vat_sale',
];

/** Payload of the dossier opened from the simulator inputs. */
export function dossierPayloadOf(
  draft: QuoteDraft,
  notaryName: string,
  notaryCode: string,
): NtDossierPayload {
  const real = isRealEstate(draft.category);

  return {
    jurisdiction: draft.jurisdiction,
    canton: draft.jurisdiction === 'CH' ? draft.canton : null,
    category: draft.category,
    property_scenario: needsScenario(draft.jurisdiction, draft.category) ? draft.scenario : null,
    notary_name: notaryName.trim(),
    notary_code: notaryCode.trim(),
    client_is_withholding_agent: draft.jurisdiction === 'IT' && draft.client_is_withholding_agent,
    declared_value: isValueless(draft.category) ? 0 : toNumber(draft.price),
    mortgage_amount: draft.jurisdiction === 'IT' ? toNumber(draft.mortgage_amount) : 0,
    previous_home_tax_paid:
      draft.jurisdiction === 'IT' && draft.scenario === 'prima_casa'
        ? toNumber(draft.previous_home_tax_paid)
        : 0,
    prezzo_valore: draft.jurisdiction === 'IT' && real && draft.prezzo_valore,
    acquisition_price: draft.jurisdiction === 'CH' && real ? toNumber(draft.acquisition_price) : null,
    investments: draft.jurisdiction === 'CH' && real ? toNumber(draft.investments) : null,
    holding_years: draft.jurisdiction === 'CH' && real ? toNumber(draft.holding_years) : null,
  };
}

/**
 * Notarial tax and fee simulator (Simulatore Imposte Atto & Preventivo): the inputs of an Italian (first home / second home, prezzo-valore, cadastral
 * income, mortgage, repurchase credit) or Swiss (canton, price, capital gain) deed give at once the itemised taxes advanced under art. 15, the Cassa and
 * archive tax, the studio fees, the VAT, the withholding tax and the grand total; one click turns them into a quote or a deed dossier.
 */
@Component({
  selector: 'app-notary-simulator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [NotarySimulatorStore],
  styleUrl: './notary.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.NOTARY_SIMULATOR' | translate"
      [subtitle]="'NOTARY.UI.simulator.subtitle' | translate"
    ></app-page-header>

    @if (feedback(); as message) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        [nzType]="message.type"
        nzShowIcon
        [nzMessage]="message.text ?? (message.key | translate)"
      ></nz-alert>
    }

    <div class="simulator">
      <nz-card [nzTitle]="'NOTARY.UI.simulator.inputs' | translate">
        <div class="form-grid">
          <label class="field" for="nt-jurisdiction">
            <span>{{ 'NOTARY.UI.field.jurisdiction' | translate }}</span>
            <nz-select
              nzId="nt-jurisdiction"
              [ngModel]="draft().jurisdiction"
              (ngModelChange)="setJurisdiction($event)"
            >
              @for (jurisdiction of jurisdictions(); track jurisdiction) {
                <nz-option
                  [nzValue]="jurisdiction"
                  [nzLabel]="'NOTARY.V.' + jurisdiction | translate"
                ></nz-option>
              }
            </nz-select>
          </label>

          <label class="field" for="nt-category">
            <span>{{ 'NOTARY.UI.field.category' | translate }}</span>
            <nz-select
              nzId="nt-category"
              [ngModel]="draft().category"
              (ngModelChange)="set('category', $event)"
            >
              @for (category of categories(); track category) {
                <nz-option
                  [nzValue]="category"
                  [nzLabel]="'NOTARY.V.' + category | translate"
                ></nz-option>
              }
            </nz-select>
          </label>

          @if (draft().jurisdiction === 'CH') {
            <label class="field" for="nt-canton">
              <span>{{ 'NOTARY.UI.field.canton' | translate }}</span>
              <nz-select
                nzId="nt-canton"
                [ngModel]="draft().canton"
                (ngModelChange)="set('canton', $event)"
              >
                @for (canton of cantons(); track canton) {
                  <nz-option
                    [nzValue]="canton"
                    [nzLabel]="canton + ' · ' + ('NOTARY.V.' + canton | translate)"
                  ></nz-option>
                }
              </nz-select>
            </label>
          }

          @if (showScenario()) {
            <label class="field" for="nt-scenario">
              <span>{{ 'NOTARY.UI.field.scenario' | translate }}</span>
              <nz-select
                nzId="nt-scenario"
                [ngModel]="draft().scenario"
                (ngModelChange)="set('scenario', $event)"
              >
                @for (scenario of scenarios; track scenario) {
                  <nz-option
                    [nzValue]="scenario"
                    [nzLabel]="'NOTARY.V.' + scenario | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
          }

          @if (!valueless()) {
            <label class="field" for="nt-price">
              <span>{{ 'NOTARY.UI.field.price' | translate }}</span>
              <nz-input-number
                nzId="nt-price"
                [nzMin]="0"
                [nzStep]="1000"
                [ngModel]="draft().price"
                (ngModelChange)="set('price', $event)"
              ></nz-input-number>
            </label>
          }

          @if (draft().jurisdiction === 'IT') {
            @if (showScenario()) {
              <label class="field" for="nt-pv">
                <span>{{ 'NOTARY.UI.field.prezzoValore' | translate }}</span>
                <nz-switch
                  nzId="nt-pv"
                  [ngModel]="draft().prezzo_valore"
                  (ngModelChange)="set('prezzo_valore', $event)"
                ></nz-switch>
              </label>
              <label class="field" for="nt-income">
                <span>{{ 'NOTARY.UI.field.cadastralIncome' | translate }}</span>
                <nz-input-number
                  nzId="nt-income"
                  [nzMin]="0"
                  [ngModel]="draft().cadastral_income"
                  (ngModelChange)="set('cadastral_income', $event)"
                ></nz-input-number>
              </label>
              <label class="field" for="nt-cadastral-category">
                <span>{{ 'NOTARY.UI.field.cadastralCategory' | translate }}</span>
                <input
                  nz-input
                  id="nt-cadastral-category"
                  maxlength="10"
                  [ngModel]="draft().cadastral_category"
                  (ngModelChange)="set('cadastral_category', $event)"
                />
              </label>
              <label class="field" for="nt-appurtenance-income">
                <span>{{ 'NOTARY.UI.field.appurtenanceIncome' | translate }}</span>
                <nz-input-number
                  nzId="nt-appurtenance-income"
                  [nzMin]="0"
                  [ngModel]="draft().appurtenance_income"
                  (ngModelChange)="set('appurtenance_income', $event)"
                ></nz-input-number>
              </label>
              <label class="field" for="nt-appurtenance-category">
                <span>{{ 'NOTARY.UI.field.appurtenanceCategory' | translate }}</span>
                <nz-select
                  nzId="nt-appurtenance-category"
                  [ngModel]="draft().appurtenance_category"
                  (ngModelChange)="set('appurtenance_category', $event)"
                >
                  @for (category of appurtenanceCategories(); track category) {
                    <nz-option [nzValue]="category" [nzLabel]="category"></nz-option>
                  }
                </nz-select>
              </label>
              @if (draft().scenario === 'prima_casa') {
                <label class="field" for="nt-previous-tax">
                  <span>{{ 'NOTARY.UI.field.previousHomeTax' | translate }}</span>
                  <nz-input-number
                    nzId="nt-previous-tax"
                    [nzMin]="0"
                    [ngModel]="draft().previous_home_tax_paid"
                    (ngModelChange)="set('previous_home_tax_paid', $event)"
                  ></nz-input-number>
                </label>
              }
            }
            <label class="field" for="nt-mortgage">
              <span>{{ 'NOTARY.UI.field.mortgageAmount' | translate }}</span>
              <nz-input-number
                nzId="nt-mortgage"
                [nzMin]="0"
                [nzStep]="1000"
                [ngModel]="draft().mortgage_amount"
                (ngModelChange)="set('mortgage_amount', $event)"
              ></nz-input-number>
            </label>
            <label class="field" for="nt-withholding">
              <span>{{ 'NOTARY.UI.field.withholdingAgent' | translate }}</span>
              <nz-switch
                nzId="nt-withholding"
                [ngModel]="draft().client_is_withholding_agent"
                (ngModelChange)="set('client_is_withholding_agent', $event)"
              ></nz-switch>
            </label>
          } @else if (realEstate()) {
            <label class="field" for="nt-acquisition">
              <span>{{ 'NOTARY.UI.field.acquisitionPrice' | translate }}</span>
              <nz-input-number
                nzId="nt-acquisition"
                [nzMin]="0"
                [ngModel]="draft().acquisition_price"
                (ngModelChange)="set('acquisition_price', $event)"
              ></nz-input-number>
            </label>
            <label class="field" for="nt-investments">
              <span>{{ 'NOTARY.UI.field.investments' | translate }}</span>
              <nz-input-number
                nzId="nt-investments"
                [nzMin]="0"
                [ngModel]="draft().investments"
                (ngModelChange)="set('investments', $event)"
              ></nz-input-number>
            </label>
            <label class="field" for="nt-holding">
              <span>{{ 'NOTARY.UI.field.holdingYears' | translate }}</span>
              <nz-input-number
                nzId="nt-holding"
                [nzMin]="0"
                [nzMax]="100"
                [ngModel]="draft().holding_years"
                (ngModelChange)="set('holding_years', $event)"
              ></nz-input-number>
            </label>
          }
        </div>

        <p class="hint">{{ 'NOTARY.UI.simulator.referenceNote' | translate }}</p>

        <h4 class="section-title">{{ 'NOTARY.UI.simulator.convert' | translate }}</h4>
        <div class="form-grid">
          <label class="field" for="nt-notary-name">
            <span>{{ 'NOTARY.UI.field.notaryName' | translate }}</span>
            <input
              nz-input
              id="nt-notary-name"
              maxlength="160"
              [ngModel]="notaryName()"
              (ngModelChange)="notaryName.set($event)"
            />
          </label>
          <label class="field" for="nt-notary-code">
            <span>{{ 'NOTARY.UI.field.notaryCode' | translate }}</span>
            <input
              nz-input
              id="nt-notary-code"
              maxlength="40"
              [ngModel]="notaryCode()"
              (ngModelChange)="notaryCode.set($event)"
            />
          </label>
        </div>
        <div class="row-actions">
          <button
            nz-button
            nzType="primary"
            data-test="to-quote"
            [disabled]="!canConvert()"
            (click)="convert(true)"
          >
            {{ 'NOTARY.UI.simulator.toQuote' | translate }}
          </button>
          <button nz-button data-test="to-dossier" [disabled]="!canConvert()" (click)="convert(false)">
            {{ 'NOTARY.UI.simulator.toDossier' | translate }}
          </button>
        </div>
      </nz-card>

      <nz-card [nzTitle]="'NOTARY.UI.simulator.breakdown' | translate">
        @if (store.error(); as error) {
          <nz-alert
            data-test="quote-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="error.message ?? ('NOTARY.UI.error.unknown' | translate)"
          ></nz-alert>
        }
        <nz-spin [nzSpinning]="store.loading()">
          @if (store.quote(); as quote) {
            <nz-table nzSize="small" [nzData]="quote.anticipated" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th colspan="2">{{ 'NOTARY.UI.simulator.anticipated' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (line of quote.anticipated; track line.code) {
                  <tr data-test="anticipated-row">
                    <td>{{ 'NOTARY.TAX.' + line.code | translate }}</td>
                    <td class="amount">{{ amount(line.amount) | currency: quote.currency }}</td>
                  </tr>
                }
                <tr class="total-row" data-test="anticipated-total">
                  <td>{{ 'NOTARY.UI.simulator.anticipatedTotal' | translate }}</td>
                  <td class="amount">
                    {{ amount(quote.anticipated_total) | currency: quote.currency }}
                  </td>
                </tr>
              </tbody>
            </nz-table>

            <nz-table nzSize="small" [nzData]="[quote]" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th colspan="2">{{ 'NOTARY.UI.simulator.professional' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{{ 'NOTARY.UI.simulator.repertoryFee' | translate }}</td>
                  <td class="amount">
                    {{ amount(quote.professional.fee) | currency: quote.currency }}
                  </td>
                </tr>
                @if (amount(quote.professional.cassa) > 0) {
                  <tr>
                    <td>{{ 'NOTARY.UI.simulator.cassa' | translate }}</td>
                    <td class="amount">
                      {{ amount(quote.professional.cassa) | currency: quote.currency }}
                    </td>
                  </tr>
                }
                <tr>
                  <td>
                    {{ 'NOTARY.UI.simulator.vat' | translate }}
                    ({{ quote.professional.vat_rate }} %)
                  </td>
                  <td class="amount" data-test="vat">
                    {{ amount(quote.professional.vat) | currency: quote.currency }}
                  </td>
                </tr>
                <tr class="total-row" data-test="grand-total">
                  <td>{{ 'NOTARY.UI.simulator.grandTotal' | translate }}</td>
                  <td class="amount">{{ amount(quote.grand_total) | currency: quote.currency }}</td>
                </tr>
                @if (amount(quote.withholding) > 0) {
                  <tr data-test="withholding">
                    <td>{{ 'NOTARY.UI.simulator.withholding' | translate }}</td>
                    <td class="amount">
                      −{{ amount(quote.withholding) | currency: quote.currency }}
                    </td>
                  </tr>
                  <tr class="total-row" data-test="payable-total">
                    <td>{{ 'NOTARY.UI.simulator.payable' | translate }}</td>
                    <td class="amount">
                      {{ amount(quote.payable_total) | currency: quote.currency }}
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>

            <p class="hint" data-test="details">
              @if (quote.jurisdiction === 'IT') {
                {{ 'NOTARY.UI.simulator.taxableBase' | translate }}:
                {{ amount(detail(quote.details, 'taxable_base')) | currency: quote.currency }} ·
                {{ 'NOTARY.UI.simulator.cadastralValue' | translate }}:
                {{ amount(detail(quote.details, 'cadastral_value')) | currency: quote.currency }}
                (×{{ detail(quote.details, 'cadastral_multiplier') }})
              } @else {
                {{ 'NOTARY.UI.simulator.gain' | translate }}:
                {{ amount(detail(quote.details, 'gain')) | currency: quote.currency }} ·
                {{ 'NOTARY.UI.simulator.gainRate' | translate }}:
                {{ detail(quote.details, 'gain_tax_rate') }} %
              }
            </p>
          } @else if (!store.loading()) {
            <p class="hint" data-test="no-quote">{{ 'NOTARY.UI.simulator.empty' | translate }}</p>
          }
        </nz-spin>
      </nz-card>
    </div>
  `,
})
export class NotarySimulatorComponent implements OnInit {
  protected readonly store = inject(NotarySimulatorStore);
  private readonly lookup = inject(NotaryLookupStore);
  private readonly router = inject(Router);

  protected readonly scenarios = REAL_ESTATE_SCENARIOS;
  protected readonly draft = signal<QuoteDraft>(blankQuoteDraft());
  protected readonly notaryName = signal('');
  protected readonly notaryCode = signal('');
  protected readonly feedback = signal<NtFeedback | null>(null);

  protected readonly jurisdictions = computed<NtJurisdiction[]>(
    () => this.lookup.catalogs()?.jurisdictions ?? ['IT', 'CH'],
  );
  protected readonly categories = computed(() => this.lookup.catalogs()?.deed_categories ?? []);
  protected readonly cantons = computed(() => this.lookup.catalogs()?.cantons ?? []);
  protected readonly appurtenanceCategories = computed(
    () => this.lookup.catalogs()?.appurtenance_categories ?? ['C/2', 'C/6', 'C/7'],
  );
  protected readonly realEstate = computed(() => isRealEstate(this.draft().category));
  protected readonly valueless = computed(() => isValueless(this.draft().category));
  protected readonly showScenario = computed(() =>
    needsScenario(this.draft().jurisdiction, this.draft().category),
  );
  protected readonly canConvert = computed(
    () => canQuote(this.draft()) && this.notaryName().trim() !== '' && this.notaryCode().trim() !== '',
  );

  constructor() {
    // The quote follows the inputs: the last change wins and the API is asked after a short pause.
    effect((onCleanup) => {
      const draft = this.draft();

      if (!canQuote(draft)) {
        this.store.clear();
        return;
      }

      const payload = quotePayloadOf(draft);
      const timer = setTimeout(() => void this.store.requestQuote(payload), QUOTE_DEBOUNCE_MS);
      onCleanup(() => clearTimeout(timer));
    });
  }

  ngOnInit(): Promise<void> {
    return this.lookup.load();
  }

  protected set<K extends keyof QuoteDraft>(key: K, value: QuoteDraft[K]): void {
    this.draft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected setJurisdiction(jurisdiction: NtJurisdiction): void {
    this.draft.update((draft) => ({
      ...draft,
      jurisdiction,
      canton: jurisdiction === 'CH' ? (draft.canton ?? 'TI') : null,
    }));
  }

  protected amount(value: string | number | null | undefined): number {
    return toNumber(value);
  }

  protected detail(details: Record<string, unknown>, key: string): string {
    const value = details[key];
    return typeof value === 'string' || typeof value === 'number' ? `${value}` : '0';
  }

  /** Opens a dossier from the inputs (and the quote of its fees) and shows it. */
  protected async convert(withQuote: boolean): Promise<void> {
    const payload = dossierPayloadOf(this.draft(), this.notaryName(), this.notaryCode());
    const { outcome, dossierId } = await this.store.convert(payload, withQuote);
    this.feedback.set(
      feedbackOf(
        outcome,
        withQuote ? 'NOTARY.UI.msg.quoteCreated' : 'NOTARY.UI.msg.dossierCreated',
      ),
    );

    if (outcome.ok && dossierId) {
      await this.router.navigate(['/notary/dossiers', dossierId]);
    }
  }
}
