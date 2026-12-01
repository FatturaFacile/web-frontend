import { Component, computed, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService, PermissionsService, PkgDeclaration, PkgExportFormat } from '@core';
import {
  AppMoneyPipe,
  DateFormatPipe,
  DecimalFormatPipe,
  downloadBlob,
  PageHeaderComponent,
  TranslatePipe,
} from '@shared';
import { DeclarationsStore, PackagingOptionsStore } from './packaging.stores';
import {
  DECLARATION_COUNTRIES,
  declarationPayloadOf,
  enumKey,
  exportFileName,
  formsOf,
  isDraftDeclaration,
  isoDate,
  monthName,
  PACKAGING_MODULE,
  periodCount,
  periodKindOf,
  periodRange,
  statusColor,
  tariffKey,
} from './packaging.util';

/** Export formats of a declaration. */
const EXPORT_FORMATS: readonly PkgExportFormat[] = ['csv', 'pdf', 'xml'];

/**
 * Periodic declarations to the consortia: CONAI Mod. 6.1 / 6.2 / 6.5 summary / 6.10 in Italy, SWICO / SENS / INOBAT / VetroSwiss reports in Switzerland.
 * The preview is computed by the API for the chosen period and is not stored until the draft is saved; a finalized declaration is exported as CSV, PDF or XML.
 */
@Component({
  selector: 'app-pkg-declarations',
  imports: [
    AppMoneyPipe,
    DateFormatPipe,
    DecimalFormatPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [DeclarationsStore],
  styleUrl: './packaging.scss',
  template: `
    <app-page-header
      [title]="'PKG.UI.declarations_page_title' | translate"
      [subtitle]="'PKG.UI.declarations_page_hint' | translate"
    >
      @if (canWrite) {
        <button
          nz-button
          nzType="primary"
          type="button"
          header-actions
          data-test="save-draft"
          [nzLoading]="store.saving()"
          [disabled]="payload() === null"
          (click)="saveDraft()"
        >
          {{ 'PKG.UI.save_draft' | translate }}
        </button>
      }
    </app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        [nzType]="notice.type"
        [nzMessage]="notice.text"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('PKG.UI.load_error' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <div class="field">
        <label for="pkg-d-country">{{ 'PKG.UI.f_country' | translate }}</label>
        <nz-select
          nzId="pkg-d-country"
          data-test="decl-country"
          [ngModel]="country()"
          (ngModelChange)="setCountry($event)"
        >
          @for (code of countries; track code) {
            <nz-option [nzValue]="code" [nzLabel]="code"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="pkg-d-form">{{ 'PKG.UI.f_form' | translate }}</label>
        <nz-select
          nzId="pkg-d-form"
          data-test="decl-form"
          [ngModel]="form()"
          (ngModelChange)="form.set($event ?? null)"
        >
          @for (code of forms(); track code) {
            <nz-option [nzValue]="code" [nzLabel]="formKey(code) | translate"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="pkg-d-period-type">{{ 'PKG.UI.f_period_type' | translate }}</label>
        <nz-select
          nzId="pkg-d-period-type"
          data-test="decl-period-type"
          [ngModel]="periodType()"
          (ngModelChange)="periodType.set($event ?? null)"
        >
          @for (type of options.options()?.periodTypes ?? []; track type) {
            <nz-option [nzValue]="type" [nzLabel]="periodKey(type) | translate"></nz-option>
          }
        </nz-select>
      </div>
      @if (kind() === 'custom') {
        <div class="field">
          <label for="pkg-d-from">{{ 'PKG.UI.from' | translate }}</label>
          <nz-date-picker
            nzId="pkg-d-from"
            [ngModel]="customStart()"
            (ngModelChange)="customStart.set($event)"
          ></nz-date-picker>
        </div>
        <div class="field">
          <label for="pkg-d-to">{{ 'PKG.UI.to' | translate }}</label>
          <nz-date-picker
            nzId="pkg-d-to"
            [ngModel]="customEnd()"
            (ngModelChange)="customEnd.set($event)"
          ></nz-date-picker>
        </div>
      } @else {
        <div class="field">
          <label for="pkg-d-year">{{ 'PKG.UI.f_year' | translate }}</label>
          <nz-input-number
            nzId="pkg-d-year"
            data-test="decl-year"
            [nzMin]="2000"
            [nzMax]="2100"
            [ngModel]="year()"
            (ngModelChange)="year.set($event ?? currentYear)"
          ></nz-input-number>
        </div>
        @if (periodIndexes().length > 1) {
          <div class="field">
            <label for="pkg-d-index">{{ 'PKG.UI.f_period' | translate }}</label>
            <nz-select
              nzId="pkg-d-index"
              data-test="decl-index"
              [ngModel]="index()"
              (ngModelChange)="index.set($event ?? 1)"
            >
              @for (item of periodIndexes(); track item.value) {
                <nz-option [nzValue]="item.value" [nzLabel]="item.label"></nz-option>
              }
            </nz-select>
          </div>
        }
      }
      <button
        nz-button
        type="button"
        data-test="preview"
        [disabled]="payload() === null"
        (click)="preview()"
      >
        {{ 'PKG.UI.preview' | translate }}
      </button>
    </div>

    <h4 class="section-title">{{ 'PKG.UI.preview_title' | translate }}</h4>
    <nz-spin [nzSpinning]="store.previewing()">
      @if (store.preview(); as draft) {
        <div class="stats" data-test="preview-totals">
          <nz-statistic
            [nzTitle]="'PKG.UI.total_weight_kg' | translate"
            [nzValue]="draft.total_weight_kg | appDecimal: 3"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'PKG.UI.total_units' | translate"
            [nzValue]="draft.total_units | appDecimal: 0"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'PKG.UI.total_exempt' | translate"
            [nzValue]="draft.exempt_amount | appMoney: draft.currency"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'PKG.UI.total_amount' | translate"
            [nzValue]="draft.total_amount | appMoney: draft.currency"
          ></nz-statistic>
        </div>
        <nz-table
          nzSize="small"
          data-test="preview-lines"
          [nzData]="draft.lines"
          [nzShowPagination]="false"
          [nzNoResult]="'PKG.UI.empty_preview' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'PKG.UI.col_tariff_code' | translate }}</th>
              <th>{{ 'PKG.UI.f_material' | translate }}</th>
              <th class="numeric">{{ 'PKG.UI.col_weight_kg' | translate }}</th>
              <th class="numeric">{{ 'PKG.UI.col_weight_tons' | translate }}</th>
              <th class="numeric">{{ 'PKG.UI.total_units' | translate }}</th>
              <th class="numeric">{{ 'PKG.UI.col_exempt_weight' | translate }}</th>
              <th class="numeric">{{ 'PKG.UI.col_net_weight' | translate }}</th>
              <th class="numeric">{{ 'PKG.UI.col_contribution' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (line of draft.lines; track $index) {
              <tr>
                <td>{{ tariffLabel(line.tariff_code) | translate }}</td>
                <td>{{ line.material ? (materialKey(line.material) | translate) : '' }}</td>
                <td class="numeric">{{ line.total_weight_kg | appDecimal: 3 }}</td>
                <td class="numeric">{{ line.total_weight_tons | appDecimal: 3 }}</td>
                <td class="numeric">{{ line.total_units | appDecimal: 0 }}</td>
                <td class="numeric">{{ line.exempt_weight_kg | appDecimal: 3 }}</td>
                <td class="numeric">{{ line.net_weight_kg | appDecimal: 3 }}</td>
                <td class="numeric">{{ line.contribution_amount | appMoney: draft.currency }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      } @else {
        <p class="hint" data-test="no-preview">{{ 'PKG.UI.empty_preview' | translate }}</p>
      }
    </nz-spin>

    <h4 class="section-title">{{ 'PKG.UI.saved_declarations' | translate }}</h4>
    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        data-test="declarations-table"
        [nzFrontPagination]="false"
        [nzData]="store.items()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzPageSize]="store.meta()?.per_page ?? 15"
        (nzPageIndexChange)="store.goToPage($event)"
        [nzNoResult]="'PKG.UI.empty_declarations' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'PKG.UI.f_form' | translate }}</th>
            <th>{{ 'PKG.UI.f_period' | translate }}</th>
            <th class="numeric">{{ 'PKG.UI.total_weight_kg' | translate }}</th>
            <th class="numeric">{{ 'PKG.UI.total_amount' | translate }}</th>
            <th>{{ 'PKG.UI.col_status' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (item of store.items(); track item.id) {
            <tr>
              <td>
                {{ item.country_iso }} - {{ formKey(item.consortium_or_form_code) | translate }}
              </td>
              <td>
                {{ item.period_start | appDate: 'regional' }} -
                {{ item.period_end | appDate: 'regional' }}
              </td>
              <td class="numeric">{{ item.total_weight_kg | appDecimal: 3 }}</td>
              <td class="numeric">{{ item.total_amount | appMoney: item.currency }}</td>
              <td>
                <nz-tag [nzColor]="color(item.status)">{{
                  statusKey(item.status) | translate
                }}</nz-tag>
              </td>
              <td>
                <div class="row-actions">
                  @if (canWrite && isDraft(item) && item.id !== null) {
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      data-test="finalize"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'PKG.UI.finalize_confirm' | translate"
                      [nzOkText]="'PKG.UI.finalize' | translate"
                      [nzCancelText]="'PKG.UI.cancel' | translate"
                      (nzOnConfirm)="finalize(item)"
                    >
                      {{ 'PKG.UI.finalize' | translate }}
                    </button>
                  }
                  @if (!isDraft(item) && item.id !== null) {
                    @for (format of formats; track format) {
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        [attr.data-test]="'export-' + format"
                        (click)="download(item, format)"
                      >
                        {{ 'PKG.UI.export_' + format | translate }}
                      </button>
                    }
                  }
                </div>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>
  `,
})
export class DeclarationsComponent implements OnInit {
  protected readonly store = inject(DeclarationsStore);
  protected readonly options = inject(PackagingOptionsStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly canWrite = inject(PermissionsService).canWrite(PACKAGING_MODULE);
  protected readonly countries = DECLARATION_COUNTRIES;
  protected readonly formats = EXPORT_FORMATS;
  protected readonly currentYear = new Date().getFullYear();

  protected readonly country = signal<string | null>(null);
  protected readonly form = signal<string | null>(null);
  protected readonly periodType = signal<string | null>(null);
  protected readonly year = signal<number>(this.currentYear);
  protected readonly index = signal<number>(1);
  protected readonly customStart = signal<Date | null>(null);
  protected readonly customEnd = signal<Date | null>(null);
  protected readonly feedback = signal<{ type: 'success' | 'error'; text: string } | null>(null);

  protected readonly forms = computed(() => formsOf(this.options.options(), this.country() ?? ''));
  protected readonly kind = computed(() => periodKindOf(this.periodType()));
  protected readonly periodIndexes = computed(() => {
    const kind = this.kind();
    const locale = this.i18n.locale();
    return Array.from({ length: periodCount(kind) }, (_unused, position) => {
      const value = position + 1;
      return {
        value,
        label:
          kind === 'month'
            ? monthName(value, locale)
            : this.i18n.translate(
                kind === 'quarter' ? 'PKG.UI.period_quarter' : 'PKG.UI.period_half',
                { n: value },
              ),
      };
    });
  });

  /** Body of the preview and of the saved draft; `null` until country, form and a complete period are chosen. */
  protected readonly payload = computed(() => {
    const country = this.country();
    const form = this.form();
    const periodType = this.periodType();
    if (country === null || form === null || periodType === null) {
      return null;
    }
    if (this.kind() === 'custom') {
      const start = this.customStart();
      const end = this.customEnd();
      return start === null || end === null || end < start
        ? null
        : declarationPayloadOf(country, form, periodType, isoDate(start), isoDate(end));
    }
    const range = periodRange(this.kind(), this.year(), this.index());
    return declarationPayloadOf(country, form, periodType, range.start, range.end);
  });

  protected readonly formKey = (value: string): string => enumKey('FORM', value);
  protected readonly periodKey = (value: string): string => enumKey('PERIOD', value);
  protected readonly statusKey = (value: string): string => enumKey('DECL_STATUS', value);
  protected readonly materialKey = (value: string): string => enumKey('MATERIAL', value);
  protected readonly tariffLabel = tariffKey;
  protected readonly color = statusColor;

  constructor() {
    // The country of the tenant is the default; the form follows the country.
    effect(() => {
      const options = this.options.options();
      untracked(() => {
        if (options !== null && this.country() === null) {
          this.country.set(
            DECLARATION_COUNTRIES.includes(options.country)
              ? options.country
              : DECLARATION_COUNTRIES[0],
          );
          this.periodType.set(options.periodTypes[0] ?? null);
        }
      });
    });
    effect(() => {
      const forms = this.forms();
      untracked(() => {
        if (!forms.includes(this.form() ?? '')) {
          this.form.set(forms[0] ?? null);
        }
      });
    });
    // Live preview: every complete selection is computed by the API.
    effect(() => {
      const payload = this.payload();
      untracked(() => {
        if (payload === null) {
          this.store.clearPreview();
        } else {
          void this.store.previewDeclaration(payload);
        }
      });
    });
  }

  ngOnInit(): void {
    void this.options.load();
    void this.store.load();
  }

  protected setCountry(value: string | null): void {
    this.country.set(value);
    this.form.set(null);
  }

  protected isDraft(item: PkgDeclaration): boolean {
    return isDraftDeclaration(item.status);
  }

  protected async preview(): Promise<void> {
    const payload = this.payload();
    if (payload !== null) {
      await this.store.previewDeclaration(payload);
    }
  }

  protected async saveDraft(): Promise<void> {
    const payload = this.payload();
    if (payload === null) {
      return;
    }
    const outcome = await this.store.saveDraft(payload);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', text: this.i18n.translate('PKG.UI.saved') }
        : {
            type: 'error',
            text: outcome.problem?.detail ?? this.i18n.translate('PKG.UI.save_error'),
          },
    );
  }

  protected async finalize(item: PkgDeclaration): Promise<void> {
    if (item.id === null) {
      return;
    }
    const outcome = await this.store.finalize(item.id);
    if (outcome.ok) {
      this.message.success(this.i18n.translate('PKG.UI.finalized'));
    } else {
      this.message.error(outcome.problem?.detail ?? this.i18n.translate('PKG.UI.save_error'));
    }
  }

  protected async download(item: PkgDeclaration, format: PkgExportFormat): Promise<void> {
    if (item.id === null) {
      return;
    }
    const { outcome, blob } = await this.store.exportFile(item.id, format);
    if (blob !== null) {
      downloadBlob(blob, exportFileName(item, format));
    } else if (!outcome.ok) {
      this.message.error(outcome.problem?.detail ?? this.i18n.translate('PKG.UI.save_error'));
    }
  }
}
