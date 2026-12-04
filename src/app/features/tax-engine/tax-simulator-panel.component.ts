import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { I18nService, TaxEngineApiService, TE_LOCALES, TeDetermination } from '@core';
import { TranslatePipe } from '@shared';
import { TaxEngineDictionaryStore } from './tax-engine.stores';
import {
  attempt,
  CATEGORY_COLORS,
  determinationPayload,
  errorText,
  fromIsoDate,
  passedShare,
  TeOutcome,
  TeSimulatorForm,
} from './tax-engine.util';

/**
 * "Why was this VAT code applied?": the visual tax rule simulator. The panel takes the facts of a line (countries, buyer, product group, invoice date
 * and service period), asks the engine and shows the decision trace step by step: the rules that were skipped and why, the rule that matched, the
 * resolved code, rate, SDI Natura / AFC cipher, the threshold status and the mandatory wording in the language of the request and of the document.
 * It runs standalone (page) or inside the drawer opened from an order or invoice line, which passes the facts of the line in `prefill`.
 */
@Component({
  selector: 'app-tax-simulator-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzStepsModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    NzTimelineModule,
    RouterLink,
    TranslatePipe,
  ],
  styleUrl: './tax-engine.scss',
  template: `
    <nz-card [nzTitle]="'TAXENG.SIM.facts' | translate" class="te-card">
      <div class="te-form-grid" data-test="simulator-form">
        <label class="te-field">
          <span>{{ 'TAXENG.SIM.seller' | translate }}</span>
          <nz-select
            data-test="seller-country"
            [ngModel]="form().seller_country"
            (ngModelChange)="patch({ seller_country: $event })"
          >
            @for (option of sellerCountries(); track option.value) {
              <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
            }
          </nz-select>
        </label>
        <label class="te-field">
          <span>{{ 'TAXENG.SIM.shipFrom' | translate }}</span>
          <nz-select
            data-test="ship-from-country"
            [ngModel]="form().ship_from_country"
            (ngModelChange)="patch({ ship_from_country: $event })"
          >
            @for (option of sellerCountries(); track option.value) {
              <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
            }
          </nz-select>
        </label>
        <label class="te-field">
          <span>{{ 'TAXENG.SIM.shipTo' | translate }}</span>
          <nz-select
            data-test="ship-to-country"
            nzShowSearch
            [ngModel]="form().ship_to_country"
            (ngModelChange)="patch({ ship_to_country: $event })"
          >
            @for (option of countries(); track option.value) {
              <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
            }
          </nz-select>
        </label>
        <label class="te-field">
          <span>{{ 'TAXENG.SIM.buyer' | translate }}</span>
          <nz-select
            data-test="buyer-type"
            [ngModel]="form().buyer_type"
            (ngModelChange)="patch({ buyer_type: $event })"
          >
            @for (option of buyerTypes(); track option.value) {
              <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
            }
          </nz-select>
        </label>
        <label class="te-field">
          <span>{{ 'TAXENG.SIM.product' | translate }}</span>
          <nz-select
            data-test="product-group"
            [ngModel]="form().product_tax_group"
            (ngModelChange)="patch({ product_tax_group: $event })"
          >
            @for (option of productGroups(); track option.value) {
              <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
            }
          </nz-select>
        </label>
        <label class="te-field">
          <span>{{ 'TAXENG.SIM.amount' | translate }}</span>
          <nz-input-number
            data-test="net-amount"
            [nzMin]="0"
            [nzStep]="100"
            [ngModel]="form().net_amount"
            (ngModelChange)="patch({ net_amount: $event ?? 0 })"
          ></nz-input-number>
        </label>
        <label class="te-field">
          <span>{{ 'TAXENG.SIM.currency' | translate }}</span>
          <input
            nz-input
            data-test="currency"
            maxlength="3"
            [ngModel]="form().currency"
            (ngModelChange)="patch({ currency: $event })"
          />
        </label>
        <label class="te-field">
          <span>{{ 'TAXENG.SIM.invoiceDate' | translate }}</span>
          <nz-date-picker
            data-test="invoice-date"
            [ngModel]="form().invoice_date"
            (ngModelChange)="patch({ invoice_date: $event })"
          ></nz-date-picker>
        </label>
        <label class="te-field">
          <span>{{ 'TAXENG.SIM.serviceStart' | translate }}</span>
          <nz-date-picker
            data-test="service-start"
            [ngModel]="form().service_start"
            (ngModelChange)="patch({ service_start: $event })"
          ></nz-date-picker>
        </label>
        <label class="te-field">
          <span>{{ 'TAXENG.SIM.serviceEnd' | translate }}</span>
          <nz-date-picker
            data-test="service-end"
            [ngModel]="form().service_end"
            (ngModelChange)="patch({ service_end: $event })"
          ></nz-date-picker>
        </label>
        <label class="te-field">
          <span>{{ 'TAXENG.SIM.documentLanguage' | translate }}</span>
          <nz-select
            data-test="document-locale"
            [ngModel]="form().document_locale"
            (ngModelChange)="patch({ document_locale: $event })"
          >
            @for (locale of locales; track locale) {
              <nz-option [nzValue]="locale" [nzLabel]="'TAXENG.LOCALE.' + locale | translate"></nz-option>
            }
          </nz-select>
        </label>
        @if (form().buyer_type === 'B2B_ValidViesOrUid') {
          <label class="te-field te-field--inline">
            <nz-switch
              data-test="vies-valid"
              [ngModel]="form().vies_valid"
              (ngModelChange)="patch({ vies_valid: $event })"
            ></nz-switch>
            <span>{{ 'TAXENG.SIM.viesValid' | translate }}</span>
          </label>
        }
      </div>
      <div class="te-actions">
        <button nz-button nzType="primary" data-test="run" [nzLoading]="loading()" (click)="run()">
          {{ 'TAXENG.SIM.run' | translate }}
        </button>
      </div>
    </nz-card>

    @if (errorMessage(); as message) {
      <nz-alert
        class="te-feedback"
        data-test="simulator-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="message"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="loading()">
      @if (result(); as r) {
        <nz-card [nzTitle]="'TAXENG.SIM.steps' | translate" class="te-card" data-test="result">
          <nz-steps [nzCurrent]="2" nzSize="small">
            <nz-step [nzTitle]="'TAXENG.SIM.stepFacts' | translate"></nz-step>
            <nz-step
              [nzTitle]="'TAXENG.SIM.stepRule' | translate"
              [nzDescription]="r.matched_rule.name"
            ></nz-step>
            <nz-step
              [nzTitle]="'TAXENG.SIM.stepTreatment' | translate"
              [nzDescription]="r.vat_code.code"
            ></nz-step>
          </nz-steps>

          <nz-alert
            class="te-feedback"
            data-test="explanation"
            nzType="info"
            nzShowIcon
            [nzMessage]="r.matched_rule.name"
            [nzDescription]="r.matched_rule.explanation"
          ></nz-alert>

          <div class="te-badges">
            <nz-tag [nzColor]="categoryColor(r.vat_code.tax_category)" data-test="vat-code">{{
              r.vat_code.code
            }}</nz-tag>
            <span class="te-badge-label">{{ r.vat_code.name }}</span>
            @if (r.pro_rata.lines[0]; as first) {
              <nz-tag nzColor="geekblue" data-test="rate">{{ first.rate_percent }} %</nz-tag>
            }
            @if (r.sdi_natura_code_it) {
              <nz-tag nzColor="orange" data-test="natura"
                >{{ 'TAXENG.SIM.natura' | translate }} {{ r.sdi_natura_code_it }}</nz-tag
              >
            }
            @if (r.estv_form_code_ch) {
              <nz-tag nzColor="red" data-test="estv"
                >{{ 'TAXENG.SIM.estv' | translate }} {{ r.estv_form_code_ch }}</nz-tag
              >
            }
            @if (r.matched_rule.regime !== 'none') {
              <nz-tag nzColor="volcano" data-test="regime">{{
                dictionary.labelOf('regimes', r.matched_rule.regime)
              }}</nz-tag>
            }
            @for (flag of r.flags; track flag) {
              <nz-tag>{{ 'TAXENG.FLAG.' + flag | translate }}</nz-tag>
            }
          </div>

          @for (warning of r.warnings; track warning.code) {
            <nz-alert
              class="te-feedback"
              nzType="warning"
              nzShowIcon
              [nzMessage]="warning.message"
            ></nz-alert>
          }
          @for (note of r.notes; track note.code) {
            <nz-alert class="te-feedback" nzType="info" [nzMessage]="note.message"></nz-alert>
          }

          <div class="te-thresholds" data-test="thresholds">
            <span
              >{{ 'TAXENG.SIM.ossVolume' | translate }}:
              <strong>{{ r.thresholds.eu_b2c_volume_eur | number: '1.2-2' }} EUR</strong> /
              {{ r.thresholds.oss_threshold_eur | number: '1.0-0' }}</span
            >
            <nz-tag [nzColor]="r.thresholds.oss_threshold_exceeded ? 'red' : 'green'">{{
              (r.thresholds.oss_threshold_exceeded ? 'TAXENG.SIM.exceeded' : 'TAXENG.SIM.below')
                | translate
            }}</nz-tag>
            <span
              >{{ 'TAXENG.SIM.mailOrderVolume' | translate }}:
              <strong>{{ r.thresholds.ch_mail_order_volume_chf | number: '1.2-2' }} CHF</strong> /
              {{ r.thresholds.mail_order_threshold_chf | number: '1.0-0' }}</span
            >
            <nz-tag [nzColor]="r.thresholds.mail_order_threshold_exceeded ? 'red' : 'green'">{{
              (r.thresholds.mail_order_threshold_exceeded
                ? 'TAXENG.SIM.exceeded'
                : 'TAXENG.SIM.below') | translate
            }}</nz-tag>
          </div>

          <h4>{{ 'TAXENG.SIM.wording' | translate }}</h4>
          <div class="te-wording" data-test="wording">
            <p>
              <nz-tag>{{ 'TAXENG.LOCALE.' + r.mandatory_invoice_legal_wording.requested.locale | translate }}</nz-tag>
              {{ r.mandatory_invoice_legal_wording.requested.text ?? ('TAXENG.SIM.noWording' | translate) }}
            </p>
            @if (r.mandatory_invoice_legal_wording.document.locale !== r.mandatory_invoice_legal_wording.requested.locale) {
              <p>
                <nz-tag>{{ 'TAXENG.LOCALE.' + r.mandatory_invoice_legal_wording.document.locale | translate }}</nz-tag>
                {{ r.mandatory_invoice_legal_wording.document.text ?? ('TAXENG.SIM.noWording' | translate) }}
              </p>
            }
          </div>

          <h4>{{ 'TAXENG.SIM.lines' | translate }}</h4>
          <nz-table #linesTable [nzData]="r.line_items" nzSize="small" [nzShowPagination]="false" data-test="lines">
            <thead>
              <tr>
                <th>{{ 'TAXENG.COL.period' | translate }}</th>
                <th>{{ 'TAXENG.COL.days' | translate }}</th>
                <th>{{ 'TAXENG.COL.rate' | translate }}</th>
                <th class="te-num">{{ 'TAXENG.COL.net' | translate }}</th>
                <th class="te-num">{{ 'TAXENG.COL.vat' | translate }}</th>
                <th class="te-num">{{ 'TAXENG.COL.gross' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of linesTable.data; track line.period_start) {
                <tr>
                  <td>{{ line.period_start }} - {{ line.period_end }}</td>
                  <td>{{ line.days }}</td>
                  <td>{{ line.rate_percent }} %</td>
                  <td class="te-num">{{ line.net_amount | number: '1.2-2' }}</td>
                  <td class="te-num">{{ line.vat_amount | number: '1.2-2' }}</td>
                  <td class="te-num">{{ line.gross_amount | number: '1.2-2' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (r.is_pro_rata_split) {
            <a
              nz-button
              nzType="link"
              data-test="open-wizard"
              routerLink="/tax-engine/pro-rata"
              [queryParams]="wizardParams(r)"
              >{{ 'TAXENG.SIM.openWizard' | translate }}</a
            >
          }
        </nz-card>

        <nz-card [nzTitle]="'TAXENG.SIM.trace' | translate" class="te-card" data-test="trace">
          <nz-timeline>
            @for (step of r.decision_trace; track step.rule_id) {
              <nz-timeline-item [nzColor]="step.matched ? 'green' : 'gray'">
                <div class="te-trace-head">
                  <strong>{{ step.priority }} · {{ step.rule_name }}</strong>
                  <nz-tag [nzColor]="step.matched ? 'green' : 'default'">{{
                    (step.matched ? 'TAXENG.SIM.matched' : 'TAXENG.SIM.skipped') | translate
                  }}</nz-tag>
                  @if (!step.matched) {
                    <span class="te-muted">{{ share(step) }} %</span>
                  }
                </div>
                <div class="te-criteria">
                  @for (criterion of step.criteria; track criterion.criterion) {
                    <nz-tag
                      [nzColor]="criterion.passed ? 'green' : 'red'"
                      [attr.data-passed]="criterion.passed"
                    >
                      {{ 'TAXENG.CRITERION.' + criterion.criterion | translate }}:
                      {{ criterion.actual }}
                      @if (!criterion.passed) {
                        ({{ 'TAXENG.SIM.expected' | translate }} {{ criterion.expected }})
                      }
                    </nz-tag>
                  }
                </div>
              </nz-timeline-item>
            }
          </nz-timeline>
        </nz-card>
      }
    </nz-spin>
  `,
})
export class TaxSimulatorPanelComponent implements OnInit {
  private readonly api = inject(TaxEngineApiService);
  private readonly i18n = inject(I18nService);
  protected readonly dictionary = inject(TaxEngineDictionaryStore);

  /** Facts of a document line the simulator starts from (the drawer passes them). */
  readonly prefill = input<Partial<TeSimulatorForm> | null>(null);
  /** Run the simulation right away (the drawer does, with the facts of the line). */
  readonly autoRun = input(false);
  readonly determined = output<TeDetermination>();

  protected readonly locales = TE_LOCALES;
  protected readonly form = signal<TeSimulatorForm>(defaultForm());
  protected readonly result = signal<TeDetermination | null>(null);
  protected readonly loading = signal(false);
  private readonly failure = signal<TeOutcome | null>(null);

  protected readonly countries = computed(() => this.dictionary.catalogs()?.countries ?? []);
  /** Sellers the engine has strategies for. */
  protected readonly sellerCountries = computed(() =>
    this.countries().filter((option) => option.value === 'CH' || option.value === 'IT' || this.dictionary.euMembers().includes(option.value)),
  );
  protected readonly buyerTypes = computed(() => this.dictionary.catalogs()?.buyer_types ?? []);
  protected readonly productGroups = computed(() => this.dictionary.catalogs()?.product_groups ?? []);
  protected readonly errorMessage = computed(() => {
    const failure = this.failure();
    return failure ? errorText(failure, (key, params) => this.i18n.translate(key, params)) : null;
  });

  constructor() {
    effect(() => {
      const prefill = this.prefill();
      if (prefill) {
        this.form.update((current) => ({ ...current, ...prefill }));
        if (this.autoRun()) {
          void this.run();
        }
      }
    });
  }

  ngOnInit(): void {
    void this.dictionary.load();
  }

  protected patch(changes: Partial<TeSimulatorForm>): void {
    this.form.update((current) => ({ ...current, ...changes }));
  }

  protected categoryColor(category: keyof typeof CATEGORY_COLORS): string {
    return CATEGORY_COLORS[category];
  }

  protected share(step: { criteria: { passed: boolean }[] }): number {
    return passedShare(step.criteria);
  }

  protected wizardParams(result: TeDetermination): Record<string, string> {
    const first = result.pro_rata.lines[0];
    const last = result.pro_rata.lines[result.pro_rata.lines.length - 1];
    return {
      vat_code: result.rate_vat_code.code,
      from: first.period_start,
      to: last.period_end,
      net: result.totals.net_amount,
      currency: result.totals.currency,
    };
  }

  async run(): Promise<void> {
    this.loading.set(true);
    this.failure.set(null);
    const outcome = await attempt(async () => {
      const response = await firstValueFrom(this.api.determine(determinationPayload(this.form())));
      this.result.set(response.data);
      this.determined.emit(response.data);
    });
    if (!outcome.ok) {
      this.result.set(null);
      this.failure.set(outcome);
    }
    this.loading.set(false);
  }
}

/** The facts the simulator starts with: an Italian seller, a German private customer, a standard good, today. */
export function defaultForm(): TeSimulatorForm {
  return {
    seller_country: 'IT',
    ship_from_country: 'IT',
    ship_to_country: 'DE',
    buyer_type: 'B2C_PrivateConsumer',
    product_tax_group: 'StandardGoods',
    net_amount: 1000,
    currency: 'EUR',
    invoice_date: new Date(),
    service_start: null,
    service_end: null,
    vies_valid: false,
    allocation_method: 'day_count',
    document_locale: 'it',
  };
}

/** Facts of a line given as ISO dates (the drawer and the deep links pass strings). */
export function formFromLine(line: {
  seller_country?: string;
  ship_to_country?: string;
  buyer_type?: TeSimulatorForm['buyer_type'];
  product_tax_group?: TeSimulatorForm['product_tax_group'];
  net_amount?: number;
  currency?: string;
  invoice_date?: string;
  service_start?: string;
  service_end?: string;
}): Partial<TeSimulatorForm> {
  return {
    ...(line.seller_country ? { seller_country: line.seller_country, ship_from_country: line.seller_country } : {}),
    ...(line.ship_to_country ? { ship_to_country: line.ship_to_country } : {}),
    ...(line.buyer_type ? { buyer_type: line.buyer_type } : {}),
    ...(line.product_tax_group ? { product_tax_group: line.product_tax_group } : {}),
    ...(line.net_amount !== undefined ? { net_amount: line.net_amount } : {}),
    ...(line.currency ? { currency: line.currency } : {}),
    ...(line.invoice_date ? { invoice_date: fromIsoDate(line.invoice_date) } : {}),
    ...(line.service_start ? { service_start: fromIsoDate(line.service_start) } : {}),
    ...(line.service_end ? { service_end: fromIsoDate(line.service_end) } : {}),
  };
}
