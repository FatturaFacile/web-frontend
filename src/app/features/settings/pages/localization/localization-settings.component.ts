import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import {
  DateFormatPattern,
  formatRegionalDate,
  formatRegionalMoney,
  I18nService,
  LocalizationApiService,
  LocalizationSettings,
  PermissionsService,
  SupportedLocale,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';

const STRAIGHT_APOSTROPHE = String.fromCharCode(0x27);

/** Sentinel of the selects meaning "the regional default" (the API stores null). */
const REGIONAL_DEFAULT = 'default';

const DECIMAL_SEPARATORS = ['.', ','] as const;
const THOUSANDS_SEPARATORS = [STRAIGHT_APOSTROPHE, '.', ',', ' ', ''] as const;
const DATE_FORMATS: readonly DateFormatPattern[] = ['dd.MM.yyyy', 'dd/MM/yyyy', 'yyyy-MM-dd'];

/**
 * Localization settings (settings/localization): the languages the company works in, its default language and the
 * overrides of the regional number and date formats, with a live preview.
 */
@Component({
  selector: 'app-localization-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzButtonModule, NzCardModule, NzCheckboxModule, NzSelectModule, NzSpinModule, PageHeaderComponent, TranslatePipe],
  template: `
    <app-page-header
      [title]="'settings.localization.title' | translate"
      [subtitle]="'settings.localization.subtitle' | translate"
    ></app-page-header>

    <nz-spin [nzSpinning]="loading()">
      <nz-card [nzTitle]="'settings.localization.languages' | translate">
        <div class="locales" role="group" [attr.aria-label]="'settings.localization.active_locales' | translate">
          @for (option of availableLocales(); track option.code) {
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label
              nz-checkbox
              [ngModel]="activeLocales().includes(option.code)"
              (ngModelChange)="toggleLocale(option.code, $event)"
              [nzDisabled]="!canWrite()"
            >
              {{ 'common.locale.' + toKey(option.code) | translate }}
            </label>
          }
        </div>

        <label class="label" for="localization-default">{{ 'settings.localization.default_locale' | translate }}</label>
        <nz-select
          nzId="localization-default"
          class="field"
          [ngModel]="defaultLocale()"
          (ngModelChange)="defaultLocale.set($event)"
          [nzDisabled]="!canWrite()"
        >
          @for (code of activeLocales(); track code) {
            <nz-option [nzValue]="code" [nzLabel]="'common.locale.' + toKey(code) | translate"></nz-option>
          }
        </nz-select>
      </nz-card>

      <nz-card class="formats" [nzTitle]="'settings.localization.formats' | translate">
        <p class="hint">{{ 'settings.localization.formats_hint' | translate }}</p>

        <label class="label" for="localization-decimal">{{ 'settings.localization.decimal_separator' | translate }}</label>
        <nz-select nzId="localization-decimal" class="field" [ngModel]="decimal()" (ngModelChange)="decimal.set($event)" [nzDisabled]="!canWrite()">
          <nz-option [nzValue]="regionalDefault" [nzLabel]="'settings.localization.regional_default' | translate"></nz-option>
          @for (separator of decimalSeparators; track separator) {
            <nz-option [nzValue]="separator" [nzLabel]="separator"></nz-option>
          }
        </nz-select>

        <label class="label" for="localization-thousands">{{ 'settings.localization.thousands_separator' | translate }}</label>
        <nz-select nzId="localization-thousands" class="field" [ngModel]="thousands()" (ngModelChange)="thousands.set($event)" [nzDisabled]="!canWrite()">
          <nz-option [nzValue]="regionalDefault" [nzLabel]="'settings.localization.regional_default' | translate"></nz-option>
          @for (separator of thousandsSeparators; track separator) {
            <nz-option [nzValue]="separator" [nzLabel]="separatorLabel(separator)"></nz-option>
          }
        </nz-select>

        <label class="label" for="localization-date">{{ 'settings.localization.date_format' | translate }}</label>
        <nz-select nzId="localization-date" class="field" [ngModel]="dateFormat()" (ngModelChange)="dateFormat.set($event)" [nzDisabled]="!canWrite()">
          <nz-option [nzValue]="regionalDefault" [nzLabel]="'settings.localization.regional_default' | translate"></nz-option>
          @for (pattern of dateFormats; track pattern) {
            <nz-option [nzValue]="pattern" [nzLabel]="pattern"></nz-option>
          }
        </nz-select>

        <p class="preview" data-testid="format-preview">
          {{ 'settings.localization.preview' | translate }}: <strong>{{ previewAmount() }}</strong> · <strong>{{ previewDate() }}</strong>
        </p>
      </nz-card>

      @if (canWrite()) {
        <button nz-button nzType="primary" type="button" data-testid="save-settings" [nzLoading]="saving()" [disabled]="!valid()" (click)="save()">
          {{ 'settings.localization.save' | translate }}
        </button>
      }
    </nz-spin>
  `,
  styles: `
    .locales {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      margin-bottom: 16px;
    }
    .label {
      display: block;
      margin: 12px 0 4px;
    }
    .field {
      width: 280px;
    }
    .formats {
      margin: 16px 0;
    }
    .preview {
      margin-top: 16px;
    }
  `,
})
export class LocalizationSettingsComponent implements OnInit {
  private readonly api = inject(LocalizationApiService);
  private readonly i18n = inject(I18nService);
  private readonly message = inject(NzMessageService);
  private readonly permissions = inject(PermissionsService);

  protected readonly regionalDefault = REGIONAL_DEFAULT;
  protected readonly decimalSeparators = DECIMAL_SEPARATORS;
  protected readonly thousandsSeparators = THOUSANDS_SEPARATORS;
  protected readonly dateFormats = DATE_FORMATS;

  protected readonly canWrite = computed(() => this.permissions.canWrite('system'));
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);

  protected readonly availableLocales = signal<LocalizationSettings['available_locales']>([]);
  protected readonly activeLocales = signal<SupportedLocale[]>([]);
  protected readonly defaultLocale = signal<SupportedLocale>('en');
  protected readonly decimal = signal<string>(REGIONAL_DEFAULT);
  protected readonly thousands = signal<string>(REGIONAL_DEFAULT);
  protected readonly dateFormat = signal<string>(REGIONAL_DEFAULT);

  protected readonly valid = computed(
    () => this.activeLocales().length > 0 && this.activeLocales().includes(this.defaultLocale()),
  );

  /** `1'234.50` as printed in the default locale with the chosen separators. */
  protected readonly previewAmount = computed(() =>
    formatRegionalMoney('1234.5', this.defaultLocale() === 'it-IT' ? 'EUR' : 'CHF', this.defaultLocale(), this.overrides()),
  );

  protected readonly previewDate = computed(() => formatRegionalDate(new Date(2026, 11, 31), this.defaultLocale(), this.overrides()));

  private readonly overrides = computed(() => ({
    decimalSeparator: this.decimal() === REGIONAL_DEFAULT ? null : this.decimal(),
    thousandsSeparator: this.thousands() === REGIONAL_DEFAULT ? null : this.thousands(),
    dateFormat: this.dateFormat() === REGIONAL_DEFAULT ? null : this.dateFormat(),
  }));

  ngOnInit(): void {
    this.loading.set(true);
    this.api.getSettings().subscribe({
      next: (res) => {
        this.apply(res.data);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.message.error(this.i18n.translate('settings.localization.load_failed'));
      },
    });
  }

  protected toKey(locale: string): string {
    return locale.replace('-', '_');
  }

  protected separatorLabel(separator: string): string {
    return separator === '' ? this.i18n.translate('settings.localization.no_separator') : separator === ' ' ? this.i18n.translate('settings.localization.space') : separator;
  }

  protected toggleLocale(code: SupportedLocale, checked: boolean): void {
    this.activeLocales.update((current) => (checked ? [...new Set([...current, code])] : current.filter((entry) => entry !== code)));
    if (!this.activeLocales().includes(this.defaultLocale())) {
      this.defaultLocale.set(this.activeLocales()[0] ?? this.defaultLocale());
    }
  }

  protected save(): void {
    if (!this.valid()) {
      return;
    }
    const overrides = this.overrides();
    const hasNumberOverride = overrides.decimalSeparator !== null || overrides.thousandsSeparator !== null;
    this.saving.set(true);
    this.api
      .updateSettings({
        active_locales: this.activeLocales(),
        default_locale: this.defaultLocale(),
        number_format: hasNumberOverride
          ? {
              decimal_separator: overrides.decimalSeparator ?? this.regionalDecimal(),
              thousands_separator: overrides.thousandsSeparator ?? this.regionalThousands(),
            }
          : null,
        date_format: overrides.dateFormat as DateFormatPattern | null,
      })
      .subscribe({
        next: (res) => {
          this.apply(res.data);
          this.saving.set(false);
          this.message.success(this.i18n.translate('settings.localization.saved'));
        },
        error: () => {
          this.saving.set(false);
          this.message.error(this.i18n.translate('settings.localization.save_failed'));
        },
      });
  }

  /** Regional separator of the default locale: the half of a partial override that was left on "regional default". */
  private regionalDecimal(): string {
    return this.defaultLocale() === 'it-IT' ? ',' : '.';
  }

  private regionalThousands(): string {
    const locale = this.defaultLocale();
    return locale === 'it-IT' ? '.' : locale === 'en' ? ',' : STRAIGHT_APOSTROPHE;
  }

  private apply(settings: LocalizationSettings): void {
    this.availableLocales.set(settings.available_locales);
    this.activeLocales.set(settings.active_locales);
    this.defaultLocale.set(settings.default_locale);
    this.decimal.set(settings.number_format?.decimal_separator ?? REGIONAL_DEFAULT);
    this.thousands.set(settings.number_format?.thousands_separator ?? REGIONAL_DEFAULT);
    this.dateFormat.set(settings.date_format ?? REGIONAL_DEFAULT);
    // The pipes follow the saved overrides straight away.
    this.i18n.setFormatOverrides({
      decimalSeparator: settings.number_format?.decimal_separator ?? null,
      thousandsSeparator: settings.number_format?.thousands_separator ?? null,
      dateFormat: settings.date_format,
    });
  }
}
