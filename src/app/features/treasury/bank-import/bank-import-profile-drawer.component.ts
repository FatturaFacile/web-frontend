import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { firstValueFrom } from 'rxjs';
import {
  BankImportApiService,
  BSI_AMOUNT_MODES,
  BSI_ENCODINGS,
  BSI_FEE_MODES,
  BSI_FILE_FORMATS,
  BSI_PROVIDER_TYPES,
  BSI_STATEMENT_FIELDS,
  BsiFileFormat,
  BsiParserConfig,
  BsiProfile,
  BsiProviderType,
  I18nService,
} from '@core';
import { TranslatePipe } from '@shared';
import { BankImportEnumPipe, BankImportProblemComponent } from './bank-import-shared.components';
import { BankImportLookup } from './bank-import.stores';
import {
  applyNumberFormat,
  attempt,
  profileDescription,
  BSI_DELIMITER_KEYS,
  BsiDelimiterKey,
  BsiOutcome,
  cleanParserConfig,
  delimiterKeyOf,
  delimiterValueOf,
  MappingTexts,
  mappingsOfTexts,
  mappingTextsOf,
  numberFormatIdOf,
  signValuesOf,
  signValuesText,
  withDefaults,
} from './bank-import.util';

const CUSTOM_NUMBER_FORMAT = 'custom';

interface ProfileForm {
  code: string;
  name: string;
  description: string;
  provider_type: BsiProviderType;
  file_format: BsiFileFormat;
  bank_account_id: string | null;
  is_active: boolean;
}

function blankForm(): ProfileForm {
  return {
    code: '',
    name: '',
    description: '',
    provider_type: 'bank',
    file_format: 'csv',
    bank_account_id: null,
    is_active: true,
  };
}

/**
 * Create, edit or view (system presets) an import profile: identity, provider and format, and every reader setting of
 * its parser config including the column mappings (one input per statement field).
 */
@Component({
  selector: 'app-bank-import-profile-drawer',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    TranslatePipe,
    BankImportEnumPipe,
    BankImportProblemComponent,
  ],
  template: `
    <nz-drawer
      [nzVisible]="visible()"
      [nzWidth]="760"
      [nzTitle]="title() | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (readOnly()) {
          <nz-alert
            class="block"
            nzShowIcon
            nzType="info"
            data-test="profile-readonly"
            [nzMessage]="'BANK_IMPORT.HINT.PRESET_READONLY' | translate"
          ></nz-alert>
        }
        <app-bank-import-problem [problem]="problem()" />

        <h3>{{ 'BANK_IMPORT.TITLE.PROFILE_IDENTITY' | translate }}</h3>
        <div class="grid">
          <div class="field">
            <label for="bi-pf-code">{{ 'BANK_IMPORT.F.PROFILE_CODE' | translate }}</label>
            <input
              nz-input
              id="bi-pf-code"
              class="mono"
              [disabled]="readOnly()"
              [ngModel]="form().code"
              (ngModelChange)="patch({ code: $event })"
            />
          </div>
          <div class="field">
            <label for="bi-pf-name">{{ 'BANK_IMPORT.F.PROFILE_NAME' | translate }}</label>
            <input
              nz-input
              id="bi-pf-name"
              [disabled]="readOnly()"
              [ngModel]="form().name"
              (ngModelChange)="patch({ name: $event })"
            />
          </div>
          <div class="field wide">
            <label for="bi-pf-description">{{ 'BANK_IMPORT.F.DESCRIPTION' | translate }}</label>
            <textarea
              nz-input
              id="bi-pf-description"
              rows="2"
              [disabled]="readOnly()"
              [ngModel]="form().description"
              (ngModelChange)="patch({ description: $event })"
            ></textarea>
          </div>
          <div class="field">
            <label for="bi-pf-provider">{{ 'BANK_IMPORT.F.PROVIDER_TYPE' | translate }}</label>
            <nz-select
              nzId="bi-pf-provider"
              [nzDisabled]="readOnly()"
              [ngModel]="form().provider_type"
              (ngModelChange)="patch({ provider_type: $event })"
            >
              @for (provider of providerTypes; track provider) {
                <nz-option
                  [nzValue]="provider"
                  [nzLabel]="provider | biEnum: 'PROVIDER_TYPE'"
                ></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="bi-pf-format">{{ 'BANK_IMPORT.F.FILE_FORMAT' | translate }}</label>
            <nz-select
              nzId="bi-pf-format"
              [nzDisabled]="readOnly()"
              [ngModel]="form().file_format"
              (ngModelChange)="patch({ file_format: $event })"
            >
              @for (format of fileFormats; track format) {
                <nz-option
                  [nzValue]="format"
                  [nzLabel]="format | biEnum: 'FILE_FORMAT'"
                ></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="bi-pf-account">{{ 'BANK_IMPORT.F.BANK_ACCOUNT' | translate }}</label>
            <nz-select
              nzId="bi-pf-account"
              nzAllowClear
              nzShowSearch
              [nzDisabled]="readOnly()"
              [nzPlaceHolder]="'BANK_IMPORT.PLACEHOLDER.ANY_ACCOUNT' | translate"
              [ngModel]="form().bank_account_id"
              (ngModelChange)="patch({ bank_account_id: $event ?? null })"
            >
              @for (account of lookup.bankAccounts(); track account.id) {
                <nz-option
                  [nzValue]="account.id"
                  [nzLabel]="account.bank_name + ' ' + account.iban"
                ></nz-option>
              }
            </nz-select>
          </div>
          <div class="field switch">
            <nz-switch
              nzId="bi-pf-active"
              [nzDisabled]="readOnly()"
              [ngModel]="form().is_active"
              (ngModelChange)="patch({ is_active: $event })"
            />
            <label for="bi-pf-active">{{ 'BANK_IMPORT.F.ACTIVE' | translate }}</label>
          </div>
        </div>

        @if (tabular()) {
          <h3>{{ 'BANK_IMPORT.TITLE.READER_SETTINGS' | translate }}</h3>
          <div class="grid" data-test="parser-config">
            <div class="field">
              <label for="bi-pf-delimiter">{{ 'BANK_IMPORT.F.DELIMITER' | translate }}</label>
              <nz-select
                nzId="bi-pf-delimiter"
                [nzDisabled]="readOnly()"
                [ngModel]="delimiterKey()"
                (ngModelChange)="patchConfig({ delimiter: delimiterValue($event) })"
              >
                @for (key of delimiterKeys; track key) {
                  <nz-option [nzValue]="key" [nzLabel]="key | biEnum: 'DELIMITER'"></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="bi-pf-encoding">{{ 'BANK_IMPORT.F.ENCODING' | translate }}</label>
              <nz-select
                nzId="bi-pf-encoding"
                [nzDisabled]="readOnly()"
                [ngModel]="config().encoding ?? 'auto'"
                (ngModelChange)="patchConfig({ encoding: $event })"
              >
                @for (encoding of encodings; track encoding) {
                  <nz-option
                    [nzValue]="encoding"
                    [nzLabel]="encoding | biEnum: 'ENCODING'"
                  ></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="bi-pf-enclosure">{{ 'BANK_IMPORT.F.ENCLOSURE' | translate }}</label>
              <input
                nz-input
                id="bi-pf-enclosure"
                maxlength="1"
                [disabled]="readOnly()"
                [ngModel]="config().enclosure"
                (ngModelChange)="patchConfig({ enclosure: $event })"
              />
            </div>
            <div class="field">
              <label for="bi-pf-escape">{{ 'BANK_IMPORT.F.ESCAPE' | translate }}</label>
              <input
                nz-input
                id="bi-pf-escape"
                maxlength="1"
                [disabled]="readOnly()"
                [ngModel]="config().escape"
                (ngModelChange)="patchConfig({ escape: $event })"
              />
            </div>
            <div class="field">
              <label for="bi-pf-header">{{ 'BANK_IMPORT.F.HEADER_ROW_INDEX' | translate }}</label>
              <nz-input-number
                nzId="bi-pf-header"
                [nzMin]="-1"
                [nzDisabled]="readOnly()"
                [ngModel]="config().header_row_index ?? 0"
                (ngModelChange)="patchConfig({ header_row_index: $event ?? 0 })"
              />
            </div>
            <div class="field">
              <label for="bi-pf-footer">{{ 'BANK_IMPORT.F.SKIP_FOOTER_ROWS' | translate }}</label>
              <nz-input-number
                nzId="bi-pf-footer"
                [nzMin]="0"
                [nzDisabled]="readOnly()"
                [ngModel]="config().skip_footer_rows ?? 0"
                (ngModelChange)="patchConfig({ skip_footer_rows: $event ?? 0 })"
              />
            </div>
            <div class="field">
              <label for="bi-pf-sheet">{{ 'BANK_IMPORT.F.SHEET_INDEX' | translate }}</label>
              <nz-input-number
                nzId="bi-pf-sheet"
                [nzMin]="0"
                [nzDisabled]="readOnly()"
                [ngModel]="config().sheet_index ?? 0"
                (ngModelChange)="patchConfig({ sheet_index: $event ?? 0 })"
              />
            </div>
            <div class="field">
              <label for="bi-pf-date">{{ 'BANK_IMPORT.F.DATE_FORMAT' | translate }}</label>
              <nz-select
                nzId="bi-pf-date"
                nzShowSearch
                [nzDisabled]="readOnly()"
                [ngModel]="config().date_format ?? 'auto'"
                (ngModelChange)="patchConfig({ date_format: $event })"
              >
                @for (format of dateFormats(); track format) {
                  <nz-option
                    [nzValue]="format"
                    [nzLabel]="format | biEnum: 'DATE_FORMAT'"
                  ></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="bi-pf-number">{{ 'BANK_IMPORT.F.NUMBER_FORMAT' | translate }}</label>
              <nz-select
                nzId="bi-pf-number"
                [nzDisabled]="readOnly()"
                [ngModel]="numberFormatId()"
                (ngModelChange)="setNumberFormat($event)"
              >
                @for (format of lookup.numberFormats(); track format.id) {
                  <nz-option
                    [nzValue]="format.id"
                    [nzLabel]="format.id | biEnum: 'NUMBER_FORMAT'"
                  ></nz-option>
                }
                @if (numberFormatId() === customNumberFormat) {
                  <nz-option
                    [nzValue]="customNumberFormat"
                    [nzLabel]="'BANK_IMPORT.F.NUMBER_FORMAT_CUSTOM' | translate"
                  ></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="bi-pf-amount-mode">{{ 'BANK_IMPORT.F.AMOUNT_MODE' | translate }}</label>
              <nz-select
                nzId="bi-pf-amount-mode"
                [nzDisabled]="readOnly()"
                [ngModel]="config().amount_mode ?? 'single_signed'"
                (ngModelChange)="patchConfig({ amount_mode: $event })"
              >
                @for (mode of amountModes; track mode) {
                  <nz-option [nzValue]="mode" [nzLabel]="mode | biEnum: 'AMOUNT_MODE'"></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="bi-pf-fee-mode">{{ 'BANK_IMPORT.F.FEE_MODE' | translate }}</label>
              <nz-select
                nzId="bi-pf-fee-mode"
                [nzDisabled]="readOnly()"
                [ngModel]="config().fee_mode ?? 'net_in_amount'"
                (ngModelChange)="patchConfig({ fee_mode: $event })"
              >
                @for (mode of feeModes; track mode) {
                  <nz-option [nzValue]="mode" [nzLabel]="mode | biEnum: 'FEE_MODE'"></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="bi-pf-currency">{{ 'BANK_IMPORT.F.CURRENCY' | translate }}</label>
              <input
                nz-input
                id="bi-pf-currency"
                maxlength="3"
                [disabled]="readOnly()"
                [ngModel]="config().currency ?? ''"
                (ngModelChange)="patchConfig({ currency: $event })"
              />
            </div>
            <div class="field">
              <label for="bi-pf-skip">{{ 'BANK_IMPORT.F.SKIP_ROW_PATTERN' | translate }}</label>
              <input
                nz-input
                id="bi-pf-skip"
                class="mono"
                [disabled]="readOnly()"
                [ngModel]="config().skip_row_pattern ?? ''"
                (ngModelChange)="patchConfig({ skip_row_pattern: $event })"
              />
            </div>
            <div class="field">
              <label for="bi-pf-opening">{{
                'BANK_IMPORT.F.OPENING_BALANCE_CELL' | translate
              }}</label>
              <input
                nz-input
                id="bi-pf-opening"
                [disabled]="readOnly()"
                [ngModel]="config().opening_balance_cell ?? ''"
                (ngModelChange)="patchConfig({ opening_balance_cell: $event })"
              />
            </div>
            <div class="field">
              <label for="bi-pf-closing">{{
                'BANK_IMPORT.F.CLOSING_BALANCE_CELL' | translate
              }}</label>
              <input
                nz-input
                id="bi-pf-closing"
                [disabled]="readOnly()"
                [ngModel]="config().closing_balance_cell ?? ''"
                (ngModelChange)="patchConfig({ closing_balance_cell: $event })"
              />
            </div>
            <div class="field">
              <label for="bi-pf-sign-credit">{{
                'BANK_IMPORT.F.SIGN_VALUES_CREDIT' | translate
              }}</label>
              <input
                nz-input
                id="bi-pf-sign-credit"
                [disabled]="readOnly()"
                [ngModel]="signCredit()"
                (ngModelChange)="setSignValues('credit', $event)"
              />
            </div>
            <div class="field">
              <label for="bi-pf-sign-debit">{{
                'BANK_IMPORT.F.SIGN_VALUES_DEBIT' | translate
              }}</label>
              <input
                nz-input
                id="bi-pf-sign-debit"
                [disabled]="readOnly()"
                [ngModel]="signDebit()"
                (ngModelChange)="setSignValues('debit', $event)"
              />
            </div>
            <div class="field switch">
              <nz-switch
                nzId="bi-pf-invert"
                [nzDisabled]="readOnly()"
                [ngModel]="config().invert_sign ?? false"
                (ngModelChange)="patchConfig({ invert_sign: $event })"
              />
              <label for="bi-pf-invert">{{ 'BANK_IMPORT.F.INVERT_SIGN' | translate }}</label>
            </div>
          </div>

          <h3>{{ 'BANK_IMPORT.TITLE.COLUMN_MAPPINGS' | translate }}</h3>
          <p class="hint">{{ 'BANK_IMPORT.HINT.MAPPING_TEXT' | translate }}</p>
          <div class="grid" data-test="column-mappings">
            @for (field of statementFields; track field) {
              <div class="field">
                <label [for]="'bi-pf-map-' + field">{{ field | biEnum: 'FIELD' }}</label>
                <input
                  nz-input
                  [id]="'bi-pf-map-' + field"
                  [disabled]="readOnly()"
                  [ngModel]="mappings()[field] ?? ''"
                  (ngModelChange)="setMapping(field, $event)"
                />
              </div>
            }
          </div>
        }

        <div class="footer">
          <button nz-button type="button" (click)="closed.emit()">
            {{ 'BANK_IMPORT.BTN.CANCEL' | translate }}
          </button>
          @if (!readOnly()) {
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="save-profile"
              [disabled]="!valid()"
              [nzLoading]="busy()"
              (click)="save()"
            >
              {{ 'BANK_IMPORT.BTN.SAVE' | translate }}
            </button>
          }
        </div>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px 16px;
      margin-bottom: 16px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
    .field.wide {
      grid-column: 1 / -1;
    }
    .field.switch {
      flex-direction: row;
      align-items: center;
      gap: 8px;
    }
    .block {
      display: block;
      margin-bottom: 12px;
    }
    .hint {
      color: var(--ant-color-text-secondary, #666);
    }
    .mono {
      font-family: var(--font-mono, monospace);
    }
    .footer {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 16px;
    }
    :host ::ng-deep nz-input-number {
      width: 100%;
    }
  `,
})
export class BankImportProfileDrawerComponent {
  private readonly api = inject(BankImportApiService);
  private readonly i18n = inject(I18nService);
  protected readonly lookup = inject(BankImportLookup);

  readonly visible = input<boolean>(false);
  /** Profile to edit or view; null creates a new one. */
  readonly profile = input<BsiProfile | null>(null);

  readonly saved = output<BsiProfile>();
  readonly closed = output<void>();

  protected readonly providerTypes = BSI_PROVIDER_TYPES;
  protected readonly fileFormats = BSI_FILE_FORMATS;
  protected readonly encodings = BSI_ENCODINGS;
  protected readonly amountModes = BSI_AMOUNT_MODES;
  protected readonly feeModes = BSI_FEE_MODES;
  protected readonly delimiterKeys = BSI_DELIMITER_KEYS;
  protected readonly statementFields = BSI_STATEMENT_FIELDS;
  protected readonly customNumberFormat = CUSTOM_NUMBER_FORMAT;

  protected readonly form = signal<ProfileForm>(blankForm());
  protected readonly config = signal<BsiParserConfig>(withDefaults(null));
  protected readonly mappings = signal<MappingTexts>({});
  protected readonly busy = signal(false);
  protected readonly problem = signal<BsiOutcome | null>(null);

  protected readonly readOnly = computed(() => this.profile()?.is_system_preset === true);
  protected readonly tabular = computed(
    () => this.form().file_format === 'csv' || this.form().file_format === 'xlsx',
  );
  protected readonly title = computed(() => {
    if (this.readOnly()) {
      return 'BANK_IMPORT.TITLE.PROFILE_VIEW';
    }
    return this.profile() ? 'BANK_IMPORT.TITLE.PROFILE_EDIT' : 'BANK_IMPORT.TITLE.PROFILE_NEW';
  });
  protected readonly valid = computed(
    () => this.form().code.trim() !== '' && this.form().name.trim() !== '',
  );
  protected readonly delimiterKey = computed<BsiDelimiterKey>(() =>
    delimiterKeyOf(this.config().delimiter),
  );
  protected readonly numberFormatId = computed(
    () =>
      numberFormatIdOf(
        this.config().decimal_separator,
        this.config().thousands_separator,
        this.lookup.numberFormats(),
      ) ?? CUSTOM_NUMBER_FORMAT,
  );
  protected readonly dateFormats = computed(() => {
    const formats = this.lookup.meta()?.date_formats ?? [];
    const base =
      formats.length > 0
        ? formats
        : ['auto', 'iso', 'excel_serial', 'dd.MM.yyyy', 'dd/MM/yyyy', 'yyyy-MM-dd', 'MM/dd/yyyy'];
    const current = this.config().date_format;
    return current && !base.includes(current) ? [...base, current] : base;
  });
  protected readonly signCredit = computed(() => signValuesText(this.config().sign_values?.credit));
  protected readonly signDebit = computed(() => signValuesText(this.config().sign_values?.debit));

  constructor() {
    this.lookup.loadMeta();
    this.lookup.loadBankAccounts();

    effect(() => {
      if (!this.visible()) {
        return;
      }
      const profile = this.profile();
      untracked(() => {
        this.problem.set(null);
        if (profile) {
          this.form.set({
            code: profile.code,
            name: profile.name,
            description: profileDescription(profile, (key, params) =>
              this.i18n.translate(key, params),
            ),
            provider_type: profile.provider_type,
            file_format: profile.file_format,
            bank_account_id: profile.bank_account_id,
            is_active: profile.is_active,
          });
          this.config.set(withDefaults(profile.parser_config));
          this.mappings.set(mappingTextsOf(profile.parser_config?.column_mappings));
        } else {
          this.form.set(blankForm());
          this.config.set(withDefaults(null));
          this.mappings.set({});
        }
      });
    });
  }

  protected patch(change: Partial<ProfileForm>): void {
    this.form.update((current) => ({ ...current, ...change }));
  }

  protected patchConfig(change: Partial<BsiParserConfig>): void {
    this.config.update((current) => ({ ...current, ...change }));
  }

  protected delimiterValue(key: BsiDelimiterKey): string {
    return delimiterValueOf(key);
  }

  protected setNumberFormat(id: string): void {
    if (id !== CUSTOM_NUMBER_FORMAT) {
      this.config.update((current) => applyNumberFormat(current, id, this.lookup.numberFormats()));
    }
  }

  protected setSignValues(kind: 'credit' | 'debit', text: string): void {
    const current = this.config().sign_values ?? { credit: [], debit: [] };
    this.patchConfig({ sign_values: { ...current, [kind]: signValuesOf(text) } });
  }

  protected setMapping(field: (typeof BSI_STATEMENT_FIELDS)[number], text: string): void {
    this.mappings.update((current) => ({ ...current, [field]: text }));
  }

  protected async save(): Promise<void> {
    if (this.readOnly() || !this.valid()) {
      return;
    }
    this.busy.set(true);
    this.problem.set(null);
    const form = this.form();
    const profile = this.profile();
    const payload = {
      code: form.code.trim(),
      name: form.name.trim(),
      description: form.description.trim() === '' ? null : form.description.trim(),
      provider_type: form.provider_type,
      file_format: form.file_format,
      bank_account_id: form.bank_account_id,
      is_active: form.is_active,
      parser_config: cleanParserConfig({
        ...this.config(),
        column_mappings: mappingsOfTexts(this.mappings()),
      }),
    };
    let result: BsiProfile | null = null;
    const outcome = await attempt(async () => {
      const call = profile
        ? this.api.updateProfile(profile.id, payload)
        : this.api.createProfile(payload);
      result = (await firstValueFrom(call)).data;
    });
    this.busy.set(false);
    if (outcome.ok && result) {
      this.saved.emit(result);
    } else if (!outcome.ok) {
      this.problem.set(outcome);
    }
  }
}
