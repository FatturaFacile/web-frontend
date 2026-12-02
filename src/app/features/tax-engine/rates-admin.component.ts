import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService, TeRateInterval, TeVatCode } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { RatesAdminStore, TaxEngineDictionaryStore } from './tax-engine.stores';
import {
  blankToNull,
  CATEGORY_COLORS,
  errorText,
  fromIsoDate,
  overlapsAny,
  toIsoDate,
} from './tax-engine.util';

interface IntervalDraft {
  code: TeVatCode;
  intervalId: string | undefined;
  from: Date | null;
  to: Date | null;
  rate: number;
  estv: string | null;
  natura: string | null;
  closePrevious: boolean;
}

/**
 * Administration of the time-versioned VAT / MWST codes and of the decision matrix. The code table (CH and EU-27) filters by country, category, a date
 * and a text; a row expands to the validity intervals of the code, where an interval is added, changed or deleted. The global reference rows are
 * read-only: changing one makes a company copy that overrides it. The second tab is the inspector of the prioritised decision matrix.
 */
@Component({
  selector: 'app-rates-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [RatesAdminStore],
  styleUrl: './tax-engine.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.TAX_ENGINE_RATES' | translate"
      [subtitle]="'TAXENG.RATES.subtitle' | translate"
    ></app-page-header>

    @if (loadMessage(); as message) {
      <nz-alert class="te-feedback" data-test="load-error" nzType="error" nzShowIcon [nzMessage]="message"></nz-alert>
    }
    @if (store.feedback(); as note) {
      <nz-alert
        class="te-feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="note.type"
        [nzMessage]="feedbackText()"
        (nzOnClose)="store.dismissFeedback()"
      ></nz-alert>
    }

    <nz-tabs>
      <nz-tab [nzTitle]="'TAXENG.RATES.tabRates' | translate">
        <div class="te-toolbar" data-test="filters">
          <nz-select
            data-test="filter-country"
            nzAllowClear
            [nzPlaceHolder]="'TAXENG.RATES.country' | translate"
            [ngModel]="country()"
            (ngModelChange)="country.set($event); applyFilters()"
          >
            <nz-option nzValue="EU-27" [nzLabel]="'TAXENG.RATES.eu27' | translate"></nz-option>
            @for (option of countries(); track option.value) {
              <nz-option [nzValue]="option.value" [nzLabel]="option.value + ' - ' + option.label"></nz-option>
            }
          </nz-select>
          <nz-select
            data-test="filter-category"
            nzAllowClear
            [nzPlaceHolder]="'TAXENG.RATES.category' | translate"
            [ngModel]="category()"
            (ngModelChange)="category.set($event); applyFilters()"
          >
            @for (option of categories(); track option.value) {
              <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
            }
          </nz-select>
          <nz-date-picker
            data-test="filter-date"
            [nzPlaceHolder]="'TAXENG.RATES.onDate' | translate"
            [ngModel]="onDate()"
            (ngModelChange)="onDate.set($event); applyFilters()"
          ></nz-date-picker>
          <input
            nz-input
            data-test="filter-search"
            [placeholder]="'TAXENG.RATES.search' | translate"
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
            (keydown.enter)="applyFilters()"
          />
        </div>
        <nz-spin [nzSpinning]="store.loading()">
          <nz-table #codeTable [nzData]="store.codes()" nzSize="small" [nzPageSize]="20" data-test="code-table">
            <thead>
              <tr>
                <th nzWidth="48px"></th>
                <th>{{ 'TAXENG.COL.code' | translate }}</th>
                <th>{{ 'TAXENG.COL.name' | translate }}</th>
                <th>{{ 'TAXENG.COL.country' | translate }}</th>
                <th>{{ 'TAXENG.COL.category' | translate }}</th>
                <th>{{ 'TAXENG.COL.rate' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (row of codeTable.data; track row.id) {
                <tr>
                  <td [nzExpand]="expanded().has(row.id)" (nzExpandChange)="toggle(row.id)"></td>
                  <td>
                    <strong>{{ row.code }}</strong>
                    @if (!row.is_global) {
                      <nz-tag nzColor="purple">{{ 'TAXENG.RATES.companyCopy' | translate }}</nz-tag>
                    }
                  </td>
                  <td>{{ row.name }}</td>
                  <td>{{ row.country_jurisdiction }}</td>
                  <td>
                    <nz-tag [nzColor]="categoryColor(row.tax_category)">{{ dictionary.labelOf('tax_categories', row.tax_category) }}</nz-tag>
                  </td>
                  <td>{{ currentRate(row) }}</td>
                  <td>
                    <button nz-button nzSize="small" data-test="add-interval" (click)="openDraft(row)">
                      {{ 'TAXENG.RATES.addInterval' | translate }}
                    </button>
                  </td>
                </tr>
                <tr [nzExpand]="expanded().has(row.id)">
                  <nz-table [nzData]="row.intervals" nzSize="small" [nzShowPagination]="false" data-test="interval-table">
                    <thead>
                      <tr>
                        <th>{{ 'TAXENG.RATES.validFrom' | translate }}</th>
                        <th>{{ 'TAXENG.RATES.validTo' | translate }}</th>
                        <th>{{ 'TAXENG.COL.rate' | translate }}</th>
                        <th>{{ 'TAXENG.COL.estv' | translate }}</th>
                        <th>{{ 'TAXENG.COL.natura' | translate }}</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (interval of row.intervals; track interval.id) {
                        <tr>
                          <td>{{ interval.valid_from_date }}</td>
                          <td>{{ interval.valid_to_date ?? ('TAXENG.RATES.current' | translate) }}</td>
                          <td>{{ interval.percentage_rate }} %</td>
                          <td>{{ interval.estv_form_code_ch ?? '-' }}</td>
                          <td>{{ interval.sdi_natura_code_it ?? '-' }}</td>
                          <td>
                            <button nz-button nzSize="small" data-test="edit-interval" (click)="openDraft(row, interval)">
                              {{ 'TAXENG.RATES.edit' | translate }}
                            </button>
                            @if (!row.is_global) {
                              <button
                                nz-button
                                nzSize="small"
                                nzDanger
                                nz-popconfirm
                                data-test="delete-interval"
                                [nzPopconfirmTitle]="'TAXENG.RATES.confirmDelete' | translate"
                                (nzOnConfirm)="store.deleteInterval(interval.id)"
                              >
                                {{ 'TAXENG.RATES.delete' | translate }}
                              </button>
                            }
                          </td>
                        </tr>
                      }
                    </tbody>
                  </nz-table>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'TAXENG.RATES.tabMatrix' | translate" (nzClick)="loadRules()">
        <nz-table #ruleTable [nzData]="store.rules()" nzSize="small" [nzPageSize]="25" data-test="rule-table">
          <thead>
            <tr>
              <th nzWidth="48px"></th>
              <th>{{ 'TAXENG.COL.priority' | translate }}</th>
              <th>{{ 'TAXENG.COL.rule' | translate }}</th>
              <th>{{ 'TAXENG.SIM.seller' | translate }}</th>
              <th>{{ 'TAXENG.SIM.shipTo' | translate }}</th>
              <th>{{ 'TAXENG.SIM.buyer' | translate }}</th>
              <th>{{ 'TAXENG.SIM.product' | translate }}</th>
              <th>{{ 'TAXENG.COL.conditions' | translate }}</th>
              <th>{{ 'TAXENG.COL.code' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (rule of ruleTable.data; track rule.id) {
              <tr>
                <td [nzExpand]="expandedRules().has(rule.id)" (nzExpandChange)="toggleRule(rule.id)"></td>
                <td>{{ rule.priority_order }}</td>
                <td>{{ rule.rule_name }}</td>
                <td>{{ rule.seller_fiscal_country }}</td>
                <td>{{ rule.ship_to_country }}</td>
                <td>{{ rule.buyer_type ? dictionary.labelOf('buyer_types', rule.buyer_type) : '*' }}</td>
                <td>{{ rule.product_tax_group ? dictionary.labelOf('product_groups', rule.product_tax_group) : '*' }}</td>
                <td>
                  @if (rule.requires_oss_threshold_exceeded !== null) {
                    <nz-tag>{{ 'TAXENG.CRITERION.oss_threshold_exceeded' | translate }}: {{ rule.requires_oss_threshold_exceeded }}</nz-tag>
                  }
                  @if (rule.requires_ch_mail_order_threshold_exceeded !== null) {
                    <nz-tag>{{ 'TAXENG.CRITERION.ch_mail_order_threshold_exceeded' | translate }}: {{ rule.requires_ch_mail_order_threshold_exceeded }}</nz-tag>
                  }
                  @if (rule.requires_valid_vies !== null) {
                    <nz-tag>{{ 'TAXENG.CRITERION.valid_vies' | translate }}: {{ rule.requires_valid_vies }}</nz-tag>
                  }
                  @if (rule.max_consignment_value_eur !== null) {
                    <nz-tag>{{ 'TAXENG.CRITERION.consignment_value_eur' | translate }} &le; {{ rule.max_consignment_value_eur }}</nz-tag>
                  }
                </td>
                <td>{{ rule.resolved_vat_code ?? ('TAXENG.RATES.' + rule.rate_resolution | translate) }}</td>
              </tr>
              <tr [nzExpand]="expandedRules().has(rule.id)">
                <p class="te-muted">{{ rule.explanation_template }}</p>
                @for (flag of rule.handling_flags; track flag) {
                  <nz-tag>{{ 'TAXENG.FLAG.' + flag | translate }}</nz-tag>
                }
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>

    <nz-modal
      [nzVisible]="draft() !== null"
      [nzTitle]="'TAXENG.RATES.intervalTitle' | translate"
      [nzOkText]="'TAXENG.RATES.save' | translate"
      [nzCancelText]="'TAXENG.RATES.cancel' | translate"
      [nzOkDisabled]="!draftValid()"
      (nzOnOk)="saveDraft()"
      (nzOnCancel)="draft.set(null)"
    >
      <ng-container *nzModalContent>
        @if (draft(); as d) {
          <div class="te-form-grid" data-test="interval-form">
            <p class="te-span">{{ d.code.code }} - {{ d.code.name }}</p>
            @if (d.code.is_global) {
              <nz-alert class="te-span" nzType="info" nzShowIcon [nzMessage]="'TAXENG.RATES.forkHint' | translate"></nz-alert>
            }
            <label class="te-field">
              <span>{{ 'TAXENG.RATES.validFrom' | translate }}</span>
              <nz-date-picker data-test="interval-from" [ngModel]="d.from" (ngModelChange)="patch({ from: $event })"></nz-date-picker>
            </label>
            <label class="te-field">
              <span>{{ 'TAXENG.RATES.validTo' | translate }}</span>
              <nz-date-picker data-test="interval-to" nzAllowClear [ngModel]="d.to" (ngModelChange)="patch({ to: $event })"></nz-date-picker>
            </label>
            <label class="te-field">
              <span>{{ 'TAXENG.COL.rate' | translate }} (%)</span>
              <nz-input-number data-test="interval-rate" [nzMin]="0" [nzMax]="100" [nzStep]="0.1" [nzPrecision]="3" [ngModel]="d.rate" (ngModelChange)="patch({ rate: $event ?? 0 })"></nz-input-number>
            </label>
            <label class="te-field">
              <span>{{ 'TAXENG.COL.estv' | translate }}</span>
              <nz-select nzAllowClear [ngModel]="d.estv" (ngModelChange)="patch({ estv: $event })">
                @for (option of estvCodes(); track option.value) {
                  <nz-option [nzValue]="option.value" [nzLabel]="option.value"></nz-option>
                }
              </nz-select>
            </label>
            <label class="te-field">
              <span>{{ 'TAXENG.COL.natura' | translate }}</span>
              <nz-select nzAllowClear [ngModel]="d.natura" (ngModelChange)="patch({ natura: $event })">
                @for (option of naturaCodes(); track option.value) {
                  <nz-option [nzValue]="option.value" [nzLabel]="option.value"></nz-option>
                }
              </nz-select>
            </label>
            <label class="te-field te-field--inline">
              <nz-switch data-test="close-previous" [ngModel]="d.closePrevious" (ngModelChange)="patch({ closePrevious: $event })"></nz-switch>
              <span>{{ 'TAXENG.RATES.closePrevious' | translate }}</span>
            </label>
            @if (overlap()) {
              <nz-alert class="te-span" data-test="overlap" nzType="warning" nzShowIcon [nzMessage]="'TAXENG.RATES.overlap' | translate"></nz-alert>
            }
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class RatesAdminComponent implements OnInit {
  protected readonly store = inject(RatesAdminStore);
  protected readonly dictionary = inject(TaxEngineDictionaryStore);
  private readonly i18n = inject(I18nService);

  protected readonly country = signal<string | null>(null);
  protected readonly category = signal<string | null>(null);
  protected readonly onDate = signal<Date | null>(null);
  protected readonly search = signal('');
  protected readonly expanded = signal<ReadonlySet<string>>(new Set());
  protected readonly expandedRules = signal<ReadonlySet<string>>(new Set());
  protected readonly draft = signal<IntervalDraft | null>(null);

  protected readonly countries = computed(() => this.dictionary.catalogs()?.countries ?? []);
  protected readonly categories = computed(() => this.dictionary.catalogs()?.tax_categories ?? []);
  protected readonly estvCodes = computed(() => this.dictionary.catalogs()?.estv_codes ?? []);
  protected readonly naturaCodes = computed(() => this.dictionary.catalogs()?.natura_codes ?? []);
  protected readonly loadMessage = computed(() => {
    const failure = this.store.loadError();
    return failure ? errorText(failure, (key, params) => this.i18n.translate(key, params)) : null;
  });
  protected readonly feedbackText = computed(() => {
    const note = this.store.feedback();
    if (!note) {
      return '';
    }
    return note.outcome.ok
      ? this.i18n.translate(note.key)
      : errorText(note.outcome, (key, params) => this.i18n.translate(key, params));
  });
  protected readonly draftValid = computed(() => {
    const d = this.draft();
    return d !== null && d.from !== null && (d.to === null || d.to >= d.from) && !this.overlap();
  });
  /** An interval that overlaps another one is refused, unless the switch closes the predecessor that is still open. */
  protected readonly overlap = computed(() => {
    const d = this.draft();
    if (d === null || d.from === null || d.closePrevious) {
      return false;
    }
    return overlapsAny(d.code.intervals, toIsoDate(d.from), d.to ? toIsoDate(d.to) : null, d.intervalId);
  });

  ngOnInit(): void {
    void this.dictionary.load();
    void this.store.loadCodes();
  }

  protected categoryColor(category: keyof typeof CATEGORY_COLORS): string {
    return CATEGORY_COLORS[category];
  }

  protected currentRate(code: TeVatCode): string {
    const current = code.intervals.find((interval) => interval.valid_to_date === null) ?? code.intervals[code.intervals.length - 1];
    return current ? `${current.percentage_rate} %` : '-';
  }

  protected applyFilters(): void {
    void this.store.setFilters({
      country: this.country() ?? undefined,
      category: this.category() ?? undefined,
      on_date: this.onDate() ? toIsoDate(this.onDate() as Date) : undefined,
      search: blankToNull(this.search()) ?? undefined,
    });
  }

  protected toggle(id: string): void {
    this.expanded.update((current) => toggled(current, id));
  }

  protected toggleRule(id: string): void {
    this.expandedRules.update((current) => toggled(current, id));
  }

  protected loadRules(): void {
    if (this.store.rules().length === 0) {
      void this.store.loadRules();
    }
  }

  protected openDraft(code: TeVatCode, interval?: TeRateInterval): void {
    this.draft.set({
      code,
      intervalId: interval?.id,
      from: fromIsoDate(interval?.valid_from_date),
      to: fromIsoDate(interval?.valid_to_date),
      rate: Number.parseFloat(interval?.percentage_rate ?? '0'),
      estv: interval?.estv_form_code_ch ?? null,
      natura: interval?.sdi_natura_code_it ?? null,
      closePrevious: interval === undefined,
    });
  }

  protected patch(changes: Partial<Omit<IntervalDraft, 'code' | 'intervalId'>>): void {
    this.draft.update((current) => (current ? { ...current, ...changes } : current));
  }

  protected async saveDraft(): Promise<void> {
    const d = this.draft();
    if (d === null || d.from === null) {
      return;
    }
    const outcome = await this.store.saveInterval(
      d.code.id,
      {
        valid_from_date: toIsoDate(d.from),
        valid_to_date: d.to ? toIsoDate(d.to) : null,
        percentage_rate: d.rate.toFixed(3),
        estv_form_code_ch: d.estv,
        sdi_natura_code_it: d.natura,
        close_previous: d.closePrevious,
      },
      d.intervalId,
    );
    if (outcome.ok) {
      this.draft.set(null);
    }
  }
}

function toggled(current: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(current);
  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }
  return next;
}
