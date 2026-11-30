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
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  BE_COUNTRIES,
  BE_PRODUCT_KINDS,
  BeCountry,
  BeProductKind,
  BeSaleChannel,
  PermissionsService,
  TranslateService,
} from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { BEEKEEPING_STYLES } from './beekeeping.styles';
import {
  BEEKEEPING_TAX_MODULE,
  BeOutcome,
  regimesOf,
  taxFormOf,
  TaxFormValue,
  taxNoteKey,
  taxProfilePayloadOf,
} from './beekeeping.util';
import { TaxStore } from './tax.store';

/**
 * Agricultural tax (Mod 296): the producer profile of a country (Italy: Art. 34 DPR 633/72 special regime with the
 * compensation percentages of honey, beeswax, propolis, royal jelly and live bees, the Art. 34 comma 6 exemption, or the
 * ordinary regime; Switzerland: 2.6% on food, 8.1% on the rest) and a VAT quote of a sale.
 */
@Component({
  selector: 'app-bee-tax',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MoneyPipe,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
  ],
  providers: [TaxStore],
  styles: [BEEKEEPING_STYLES],
  template: `
    <app-page-header [title]="'PAGE_TITLE.BEEKEEPING_TAX' | translate"></app-page-header>

    <div class="toolbar">
      <label class="field" for="bee-tx-country">
        <span>{{ 'beekeeping.field.country' | translate }}</span>
        <nz-select
          nzId="bee-tx-country"
          [ngModel]="country()"
          (ngModelChange)="selectCountry($event)"
        >
          @for (item of countries; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'beekeeping.country.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
    </div>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }
    @if (feedback(); as failure) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="failure.errorKey ?? '' | translate"
        [nzDescription]="failure.detail ?? ''"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-card nzSize="small" [nzTitle]="'beekeeping.tax.profileTitle' | translate">
        <div class="grid">
          <label class="field" for="bee-tx-regime">
            <span>{{ 'beekeeping.field.regime' | translate }}</span>
            <nz-select
              nzId="bee-tx-regime"
              [ngModel]="form().regime"
              (ngModelChange)="patch({ regime: $event })"
            >
              @for (regime of regimes(); track regime) {
                <nz-option
                  [nzValue]="regime"
                  [nzLabel]="'beekeeping.taxRegime.' + regime | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          @if (country() === 'IT') {
            <label class="field" for="bee-tx-turnover">
              <span>{{ 'beekeeping.field.annualTurnover' | translate }}</span>
              <nz-input-number
                id="bee-tx-turnover"
                [nzMin]="0"
                [ngModel]="form().annual_turnover"
                (ngModelChange)="patch({ annual_turnover: $event })"
              />
            </label>
            @if (form().regime === 'special_agricultural') {
              @for (kind of compensationKinds(); track kind) {
                <label class="field" [attr.for]="'bee-tx-comp-' + kind">
                  <span>{{ 'beekeeping.productKind.' + kind | translate }} (%)</span>
                  <nz-input-number
                    [attr.id]="'bee-tx-comp-' + kind"
                    [nzMin]="0"
                    [nzMax]="30"
                    [nzStep]="0.1"
                    [ngModel]="overrideOf(kind)"
                    (ngModelChange)="setOverride(kind, $event)"
                  />
                </label>
              }
            }
          } @else {
            <p class="field wide">{{ 'beekeeping.tax.swissNote' | translate }}</p>
          }
        </div>
        @if (canConfigure) {
          <div class="actions">
            <button
              nz-button
              nzType="primary"
              type="button"
              [nzLoading]="store.saving()"
              (click)="save()"
            >
              {{ 'beekeeping.action.save' | translate }}
            </button>
          </div>
        }
      </nz-card>
    </nz-spin>

    <nz-card nzSize="small" [nzTitle]="'beekeeping.tax.quoteTitle' | translate" class="section">
      <div class="grid">
        <label class="field" for="bee-tq-kind">
          <span>{{ 'beekeeping.field.productKind' | translate }}</span>
          <nz-select nzId="bee-tq-kind" [ngModel]="kind()" (ngModelChange)="kind.set($event)">
            @for (item of kinds; track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'beekeeping.productKind.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="bee-tq-channel">
          <span>{{ 'beekeeping.field.saleChannel' | translate }}</span>
          <nz-select
            nzId="bee-tq-channel"
            [ngModel]="channel()"
            (ngModelChange)="channel.set($event)"
          >
            <nz-option
              nzValue="direct"
              [nzLabel]="'beekeeping.saleChannel.direct' | translate"
            ></nz-option>
            <nz-option
              nzValue="wholesale"
              [nzLabel]="'beekeeping.saleChannel.wholesale' | translate"
            ></nz-option>
          </nz-select>
        </label>
        <label class="field" for="bee-tq-net">
          <span>{{ 'beekeeping.field.netAmount' | translate }}</span>
          <nz-input-number
            id="bee-tq-net"
            [nzMin]="0"
            [nzStep]="10"
            [ngModel]="net()"
            (ngModelChange)="net.set($event)"
          />
        </label>
      </div>
      <div class="actions">
        <button
          nz-button
          nzType="primary"
          type="button"
          [disabled]="net() === null"
          [nzLoading]="store.saving()"
          (click)="quote()"
        >
          {{ 'beekeeping.tax.quote' | translate }}
        </button>
      </div>
      @if (store.quote(); as result) {
        <div class="summary section">
          <div class="stat">
            <span class="stat-label">{{ 'beekeeping.tax.rate' | translate }}</span
            ><strong class="stat-value">{{ result.rate }}%</strong>
          </div>
          <div class="stat">
            <span class="stat-label">{{ 'beekeeping.field.netAmount' | translate }}</span
            ><strong class="stat-value">{{ result.net | money: currency() }}</strong>
          </div>
          <div class="stat">
            <span class="stat-label">{{ 'beekeeping.tax.vat' | translate }}</span
            ><strong class="stat-value">{{ result.vat | money: currency() }}</strong>
          </div>
          <div class="stat">
            <span class="stat-label">{{ 'beekeeping.tax.gross' | translate }}</span
            ><strong class="stat-value">{{ result.gross | money: currency() }}</strong>
          </div>
        </div>
        <p>
          @for (note of result.notes; track note) {
            <nz-tag [nzColor]="note === 'it_exemption_threshold_exceeded' ? 'red' : 'blue'">{{
              noteKey(note) | translate
            }}</nz-tag>
          }
          <nz-tag>{{
            (result.input_vat_deductible
              ? 'beekeeping.tax.inputDeductible'
              : 'beekeeping.tax.inputNotDeductible'
            ) | translate
          }}</nz-tag>
        </p>
      }
    </nz-card>
  `,
})
export class TaxComponent implements OnInit {
  readonly store = inject(TaxStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  readonly canConfigure = inject(PermissionsService).canWrite(BEEKEEPING_TAX_MODULE);

  readonly countries = BE_COUNTRIES;
  readonly kinds = BE_PRODUCT_KINDS;
  readonly noteKey = taxNoteKey;
  readonly country = signal<BeCountry>('IT');
  readonly form = signal<TaxFormValue>({
    country: 'IT',
    regime: 'special_agricultural',
    annual_turnover: null,
    overrides: {},
  });
  readonly feedback = signal<BeOutcome | null>(null);
  readonly kind = signal<BeProductKind>('honey');
  readonly channel = signal<BeSaleChannel>('direct');
  readonly net = signal<number | null>(null);

  readonly regimes = computed(() => regimesOf(this.country()));
  readonly currency = computed(() => (this.country() === 'CH' ? 'CHF' : 'EUR'));
  /** The products with a compensation percentage (everything but the non food items). */
  readonly compensationKinds = computed(() =>
    Object.keys(this.store.profile()?.compensation_defaults ?? {}),
  );

  ngOnInit(): void {
    void this.load('IT');
  }

  private async load(country: BeCountry): Promise<void> {
    await this.store.loadProfile(country);
    const profile = this.store.profile();
    if (profile !== null) {
      this.form.set(taxFormOf(profile));
    }
  }

  selectCountry(country: BeCountry): void {
    this.country.set(country);
    void this.load(country);
  }

  patch(change: Partial<TaxFormValue>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  overrideOf(kind: string): number | null {
    return this.form().overrides[kind] ?? this.store.profile()?.compensation_defaults[kind] ?? null;
  }

  setOverride(kind: string, value: number | null): void {
    this.form.update((form) => ({ ...form, overrides: { ...form.overrides, [kind]: value } }));
  }

  async save(): Promise<void> {
    const result = await this.store.saveProfile(taxProfilePayloadOf(this.form()));
    this.feedback.set(result.ok ? null : result);
    if (result.ok) {
      this.message.success(this.i18n.instant('beekeeping.message.saved'));
    }
  }

  async quote(): Promise<void> {
    const net = this.net();
    if (net === null) {
      return;
    }
    const result = await this.store.requestQuote({
      country: this.country(),
      product_kind: this.kind(),
      sale_channel: this.channel(),
      net_amount: net,
    });
    this.feedback.set(result.ok ? null : result);
  }
}
