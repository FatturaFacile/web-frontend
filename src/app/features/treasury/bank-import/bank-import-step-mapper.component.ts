import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  BSI_AMOUNT_MODES,
  BSI_ENCODINGS,
  BSI_FEE_MODES,
  BSI_PROVIDER_TYPES,
  BSI_STATEMENT_FIELDS,
  BsiParserConfig,
  BsiProfilePayload,
  BsiProviderType,
  BsiStatementField,
  I18nService,
} from '@core';
import { TranslatePipe } from '@shared';
import { BankImportEnumPipe, BankImportProblemComponent } from './bank-import-shared.components';
import {
  BankImportLookup,
  BankImportProfilesStore,
  BankImportWizardStore,
} from './bank-import.stores';
import {
  applyNumberFormat,
  assignColumn,
  BSI_DELIMITER_KEYS,
  BsiDelimiterKey,
  BsiOutcome,
  cleanParserConfig,
  columnTitles,
  delimiterKeyOf,
  delimiterValueOf,
  fieldOfColumn,
  formatOfFileName,
  numberFormatIdOf,
  profileCodeOf,
  signValuesOf,
  signValuesText,
} from './bank-import.util';

/** Value of the number format picker when the separators of the config match no preset. */
const CUSTOM_NUMBER_FORMAT = 'custom';

const FALLBACK_DATE_FORMATS: readonly string[] = [
  'auto',
  'iso',
  'excel_serial',
  'dd.MM.yyyy',
  'dd/MM/yyyy',
  'yyyy-MM-dd',
  'MM/dd/yyyy',
];

/**
 * Step 2: reader settings and column mapper (spreadsheets and delimited text). The API reads the first rows of the file
 * (`inspect`); the user picks the header row and maps the columns to the fields of the statement, and can save the result
 * as a profile. Formats with a fixed layout (MT940, MT942, BAI2, OFX, QIF) need none of this.
 */
@Component({
  selector: 'app-bank-import-step-mapper',
  providers: [BankImportProfilesStore],
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTagModule,
    TranslatePipe,
    BankImportEnumPipe,
    BankImportProblemComponent,
  ],
  template: `
    @if (!wizard.isTabular()) {
      <nz-alert
        nzShowIcon
        nzType="info"
        data-test="mapper-not-needed"
        [nzMessage]="'BANK_IMPORT.TITLE.MAPPER_NOT_NEEDED' | translate"
        [nzDescription]="'BANK_IMPORT.HINT.MAPPER_NOT_NEEDED' | translate"
      ></nz-alert>
    } @else {
      <app-bank-import-problem [problem]="wizard.problem()" />
      <app-bank-import-problem [problem]="profiles.problem()" />

      <div class="toolbar">
        <button
          nz-button
          type="button"
          data-test="auto-map"
          [disabled]="!wizard.inspect()"
          (click)="wizard.autoMap()"
        >
          {{ 'BANK_IMPORT.BTN.AUTO_MAP' | translate }}
        </button>
        <button
          nz-button
          type="button"
          data-test="reread"
          [nzLoading]="wizard.inspectBusy()"
          (click)="reread()"
        >
          {{ 'BANK_IMPORT.BTN.REREAD' | translate }}
        </button>
        <span class="spacer"></span>
        @if (canUpdate()) {
          <button
            nz-button
            type="button"
            data-test="update-profile"
            [nzLoading]="profiles.busy()"
            (click)="updateProfile()"
          >
            {{ 'BANK_IMPORT.BTN.UPDATE_PROFILE' | translate }}
          </button>
        }
        <button
          nz-button
          nzType="default"
          type="button"
          data-test="save-profile"
          (click)="openSaveDialog()"
        >
          {{ 'BANK_IMPORT.BTN.SAVE_AS_PROFILE' | translate }}
        </button>
      </div>

      <section class="settings" data-test="reader-settings">
        <h3>{{ 'BANK_IMPORT.TITLE.READER_SETTINGS' | translate }}</h3>
        <div class="grid">
          <div class="field">
            <label for="bi-map-delimiter">{{ 'BANK_IMPORT.F.DELIMITER' | translate }}</label>
            <nz-select
              nzId="bi-map-delimiter"
              [ngModel]="delimiterKey()"
              (ngModelChange)="setDelimiter($event)"
            >
              @for (key of delimiterKeys; track key) {
                <nz-option [nzValue]="key" [nzLabel]="key | biEnum: 'DELIMITER'"></nz-option>
              }
            </nz-select>
            @if (wizard.inspect()?.delimiter; as detected) {
              <small class="hint">{{
                'BANK_IMPORT.HINT.DETECTED' | translate: { value: delimiterLabel(detected) }
              }}</small>
            }
          </div>
          <div class="field">
            <label for="bi-map-encoding">{{ 'BANK_IMPORT.F.ENCODING' | translate }}</label>
            <nz-select
              nzId="bi-map-encoding"
              [ngModel]="config().encoding ?? 'auto'"
              (ngModelChange)="setEncoding($event)"
            >
              @for (encoding of encodings; track encoding) {
                <nz-option
                  [nzValue]="encoding"
                  [nzLabel]="encoding | biEnum: 'ENCODING'"
                ></nz-option>
              }
            </nz-select>
            @if (wizard.inspect()?.encoding; as detected) {
              <small class="hint">{{
                'BANK_IMPORT.HINT.DETECTED' | translate: { value: detected }
              }}</small>
            }
          </div>
          <div class="field">
            <label for="bi-map-enclosure">{{ 'BANK_IMPORT.F.ENCLOSURE' | translate }}</label>
            <input
              nz-input
              id="bi-map-enclosure"
              maxlength="1"
              [ngModel]="config().enclosure"
              (ngModelChange)="patch({ enclosure: $event })"
            />
          </div>
          <div class="field">
            <label for="bi-map-escape">{{ 'BANK_IMPORT.F.ESCAPE' | translate }}</label>
            <input
              nz-input
              id="bi-map-escape"
              maxlength="1"
              [ngModel]="config().escape"
              (ngModelChange)="patch({ escape: $event })"
            />
          </div>
          <div class="field">
            <label for="bi-map-sheet">{{ 'BANK_IMPORT.F.SHEET_INDEX' | translate }}</label>
            <nz-input-number
              nzId="bi-map-sheet"
              [nzMin]="0"
              [ngModel]="config().sheet_index ?? 0"
              (ngModelChange)="setSheet($event)"
            />
          </div>
          <div class="field">
            <label for="bi-map-header">{{ 'BANK_IMPORT.F.HEADER_ROW_INDEX' | translate }}</label>
            <nz-input-number
              nzId="bi-map-header"
              [nzMin]="-1"
              [ngModel]="config().header_row_index ?? 0"
              (ngModelChange)="patch({ header_row_index: $event ?? 0 })"
            />
            <small class="hint">{{ 'BANK_IMPORT.HINT.HEADER_ROW' | translate }}</small>
          </div>
          <div class="field">
            <label for="bi-map-footer">{{ 'BANK_IMPORT.F.SKIP_FOOTER_ROWS' | translate }}</label>
            <nz-input-number
              nzId="bi-map-footer"
              [nzMin]="0"
              [ngModel]="config().skip_footer_rows ?? 0"
              (ngModelChange)="patch({ skip_footer_rows: $event ?? 0 })"
            />
          </div>
          <div class="field">
            <label for="bi-map-date">{{ 'BANK_IMPORT.F.DATE_FORMAT' | translate }}</label>
            <nz-select
              nzId="bi-map-date"
              nzShowSearch
              [ngModel]="config().date_format ?? 'auto'"
              (ngModelChange)="patch({ date_format: $event })"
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
            <label for="bi-map-number">{{ 'BANK_IMPORT.F.NUMBER_FORMAT' | translate }}</label>
            <nz-select
              nzId="bi-map-number"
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
            <label for="bi-map-amount-mode">{{ 'BANK_IMPORT.F.AMOUNT_MODE' | translate }}</label>
            <nz-select
              nzId="bi-map-amount-mode"
              [ngModel]="config().amount_mode ?? 'single_signed'"
              (ngModelChange)="patch({ amount_mode: $event })"
            >
              @for (mode of amountModes; track mode) {
                <nz-option [nzValue]="mode" [nzLabel]="mode | biEnum: 'AMOUNT_MODE'"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="bi-map-fee-mode">{{ 'BANK_IMPORT.F.FEE_MODE' | translate }}</label>
            <nz-select
              nzId="bi-map-fee-mode"
              [ngModel]="config().fee_mode ?? 'net_in_amount'"
              (ngModelChange)="patch({ fee_mode: $event })"
            >
              @for (mode of feeModes; track mode) {
                <nz-option [nzValue]="mode" [nzLabel]="mode | biEnum: 'FEE_MODE'"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="bi-map-currency">{{ 'BANK_IMPORT.F.CURRENCY' | translate }}</label>
            <input
              nz-input
              id="bi-map-currency"
              maxlength="3"
              [ngModel]="config().currency ?? ''"
              (ngModelChange)="patch({ currency: $event })"
            />
            <small class="hint">{{ 'BANK_IMPORT.HINT.CURRENCY_DEFAULT' | translate }}</small>
          </div>
          <div class="field">
            <label for="bi-map-skip-pattern">{{
              'BANK_IMPORT.F.SKIP_ROW_PATTERN' | translate
            }}</label>
            <input
              nz-input
              id="bi-map-skip-pattern"
              class="mono"
              [ngModel]="config().skip_row_pattern ?? ''"
              (ngModelChange)="patch({ skip_row_pattern: $event })"
            />
          </div>
          <div class="field">
            <label for="bi-map-opening">{{
              'BANK_IMPORT.F.OPENING_BALANCE_CELL' | translate
            }}</label>
            <input
              nz-input
              id="bi-map-opening"
              [ngModel]="config().opening_balance_cell ?? ''"
              (ngModelChange)="patch({ opening_balance_cell: $event })"
            />
            <small class="hint">{{ 'BANK_IMPORT.HINT.BALANCE_CELL' | translate }}</small>
          </div>
          <div class="field">
            <label for="bi-map-closing">{{
              'BANK_IMPORT.F.CLOSING_BALANCE_CELL' | translate
            }}</label>
            <input
              nz-input
              id="bi-map-closing"
              [ngModel]="config().closing_balance_cell ?? ''"
              (ngModelChange)="patch({ closing_balance_cell: $event })"
            />
          </div>
          @if (config().amount_mode === 'sign_column') {
            <div class="field">
              <label for="bi-map-sign-credit">{{
                'BANK_IMPORT.F.SIGN_VALUES_CREDIT' | translate
              }}</label>
              <input
                nz-input
                id="bi-map-sign-credit"
                [ngModel]="signCredit()"
                (ngModelChange)="setSignValues('credit', $event)"
              />
              <small class="hint">{{ 'BANK_IMPORT.HINT.SIGN_VALUES' | translate }}</small>
            </div>
            <div class="field">
              <label for="bi-map-sign-debit">{{
                'BANK_IMPORT.F.SIGN_VALUES_DEBIT' | translate
              }}</label>
              <input
                nz-input
                id="bi-map-sign-debit"
                [ngModel]="signDebit()"
                (ngModelChange)="setSignValues('debit', $event)"
              />
            </div>
          }
          <div class="field switch">
            <nz-switch
              nzId="bi-map-invert"
              [ngModel]="config().invert_sign ?? false"
              (ngModelChange)="patch({ invert_sign: $event })"
            />
            <label for="bi-map-invert">{{ 'BANK_IMPORT.F.INVERT_SIGN' | translate }}</label>
          </div>
        </div>
      </section>

      <nz-spin [nzSpinning]="wizard.inspectBusy()">
        @if (wizard.inspect(); as inspect) {
          @if (wizard.mappingMissing().length > 0) {
            <nz-alert
              class="alert"
              nzShowIcon
              nzType="warning"
              data-test="mapping-missing"
              [nzMessage]="'BANK_IMPORT.HINT.MAPPING_MISSING' | translate"
              [nzDescription]="missingText()"
            ></nz-alert>
          }

          <section class="sample">
            <h3>{{ 'BANK_IMPORT.TITLE.SAMPLE' | translate }}</h3>
            <p class="hint">
              {{
                'BANK_IMPORT.HINT.SAMPLE_ROWS'
                  | translate: { shown: inspect.rows.length, total: inspect.total_rows }
              }}
            </p>
            <div class="scroll">
              <table class="sample-table" data-test="sample-table">
                <thead>
                  <tr>
                    <th scope="col">{{ 'BANK_IMPORT.COL.ROW' | translate }}</th>
                    @for (title of titles(); track $index) {
                      <th scope="col">
                        <nz-select
                          class="column-select"
                          nzAllowClear
                          nzSize="small"
                          [attr.aria-label]="
                            'BANK_IMPORT.F.COLUMN_FIELD' | translate: { column: title }
                          "
                          [nzPlaceHolder]="'BANK_IMPORT.PLACEHOLDER.COLUMN_FIELD' | translate"
                          [ngModel]="fieldOf($index)"
                          (ngModelChange)="mapColumn($index, $event)"
                        >
                          @for (field of fields; track field) {
                            <nz-option
                              [nzValue]="field"
                              [nzLabel]="field | biEnum: 'FIELD'"
                            ></nz-option>
                          }
                        </nz-select>
                      </th>
                    }
                  </tr>
                  <tr class="titles">
                    <th scope="row">
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        data-test="no-header"
                        [nzType]="headerRow() < 0 ? 'primary' : 'default'"
                        (click)="setHeaderRow(-1)"
                      >
                        {{ 'BANK_IMPORT.BTN.NO_HEADER' | translate }}
                      </button>
                    </th>
                    @for (title of titles(); track $index) {
                      <th scope="col">{{ title }}</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (row of inspect.rows; track $index; let rowIndex = $index) {
                    <tr [class.header-row]="rowIndex === headerRow()">
                      <th scope="row">
                        <button
                          nz-button
                          nzSize="small"
                          type="button"
                          data-test="pick-header"
                          [nzType]="rowIndex === headerRow() ? 'primary' : 'default'"
                          [attr.aria-label]="'BANK_IMPORT.BTN.USE_AS_HEADER' | translate"
                          (click)="setHeaderRow(rowIndex)"
                        >
                          {{ rowIndex + 1 }}
                        </button>
                      </th>
                      @for (cell of cellsOf(row); track $index) {
                        <td>{{ cell }}</td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            @if (mappedFields().length > 0) {
              <div class="mapped" data-test="mapped-fields">
                @for (field of mappedFields(); track field) {
                  <nz-tag nzColor="blue">{{ field | biEnum: 'FIELD' }}</nz-tag>
                }
              </div>
            }
          </section>
        } @else if (!wizard.inspectBusy() && !wizard.problem()) {
          <p class="hint">{{ 'BANK_IMPORT.EMPTY.SAMPLE' | translate }}</p>
        }
      </nz-spin>

      <nz-modal
        [nzVisible]="saveDialog()"
        [nzTitle]="'BANK_IMPORT.TITLE.SAVE_PROFILE' | translate"
        [nzOkText]="'BANK_IMPORT.BTN.SAVE' | translate"
        [nzCancelText]="'BANK_IMPORT.BTN.CANCEL' | translate"
        [nzOkDisabled]="profileName().trim() === '' || profileCode().trim() === ''"
        [nzOkLoading]="profiles.busy()"
        (nzOnOk)="saveProfile()"
        (nzOnCancel)="saveDialog.set(false)"
      >
        <ng-container *nzModalContent>
          <app-bank-import-problem [problem]="profiles.problem()" />
          <div class="field">
            <label for="bi-save-name">{{ 'BANK_IMPORT.F.PROFILE_NAME' | translate }}</label>
            <input
              nz-input
              id="bi-save-name"
              [ngModel]="profileName()"
              (ngModelChange)="setProfileName($event)"
            />
          </div>
          <div class="field">
            <label for="bi-save-code">{{ 'BANK_IMPORT.F.PROFILE_CODE' | translate }}</label>
            <input
              nz-input
              id="bi-save-code"
              class="mono"
              [ngModel]="profileCode()"
              (ngModelChange)="setProfileCode($event)"
            />
          </div>
          <div class="field">
            <label for="bi-save-provider">{{ 'BANK_IMPORT.F.PROVIDER_TYPE' | translate }}</label>
            <nz-select
              nzId="bi-save-provider"
              [ngModel]="providerType()"
              (ngModelChange)="providerType.set($event)"
            >
              @for (provider of providerTypes; track provider) {
                <nz-option
                  [nzValue]="provider"
                  [nzLabel]="provider | biEnum: 'PROVIDER_TYPE'"
                ></nz-option>
              }
            </nz-select>
          </div>
        </ng-container>
      </nz-modal>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .toolbar {
      display: flex;
      gap: 8px;
      align-items: center;
      margin-bottom: 16px;
    }
    .spacer {
      flex: 1;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 12px 16px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
    .field.switch {
      flex-direction: row;
      align-items: center;
      gap: 8px;
    }
    .hint {
      color: var(--ant-color-text-secondary, #666);
    }
    .mono {
      font-family: var(--font-mono, monospace);
    }
    .alert {
      margin: 16px 0;
    }
    .sample {
      margin-top: 16px;
    }
    .scroll {
      overflow: auto;
      max-height: 480px;
      border: 1px solid var(--ant-color-border, #d9d9d9);
      border-radius: 6px;
    }
    table.sample-table {
      border-collapse: collapse;
      min-width: 100%;
    }
    table.sample-table th,
    table.sample-table td {
      padding: 4px 8px;
      border-bottom: 1px solid var(--ant-color-border-secondary, #f0f0f0);
      white-space: nowrap;
      text-align: left;
      font-weight: normal;
    }
    table.sample-table thead th {
      position: sticky;
      background: var(--ant-color-bg-container, #fff);
      z-index: 1;
    }
    table.sample-table thead tr:first-child th {
      top: 0;
    }
    table.sample-table thead tr.titles th {
      top: 36px;
      font-weight: 600;
    }
    tr.header-row td,
    tr.header-row th {
      background: var(--ant-color-primary-bg, #e6f4ff);
    }
    .column-select {
      min-width: 150px;
    }
    .mapped {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: 12px;
    }
  `,
})
export class BankImportStepMapperComponent implements OnInit {
  protected readonly wizard = inject(BankImportWizardStore);
  protected readonly lookup = inject(BankImportLookup);
  protected readonly profiles = inject(BankImportProfilesStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly delimiterKeys = BSI_DELIMITER_KEYS;
  protected readonly encodings = BSI_ENCODINGS;
  protected readonly amountModes = BSI_AMOUNT_MODES;
  protected readonly feeModes = BSI_FEE_MODES;
  protected readonly providerTypes = BSI_PROVIDER_TYPES;
  protected readonly fields = BSI_STATEMENT_FIELDS;
  protected readonly customNumberFormat = CUSTOM_NUMBER_FORMAT;

  protected readonly saveDialog = signal(false);
  protected readonly profileName = signal('');
  protected readonly profileCode = signal('');
  protected readonly providerType = signal<BsiProviderType>('bank');
  private codeEdited = false;

  protected readonly config = this.wizard.effectiveConfig;
  protected readonly headerRow = computed(() => this.config().header_row_index ?? 0);
  protected readonly titles = computed(() =>
    columnTitles(this.wizard.inspect()?.rows ?? [], this.headerRow()),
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
    const base = formats.length > 0 ? formats : [...FALLBACK_DATE_FORMATS];
    const current = this.config().date_format;
    return current && !base.includes(current) ? [...base, current] : base;
  });
  protected readonly signCredit = computed(() => signValuesText(this.config().sign_values?.credit));
  protected readonly signDebit = computed(() => signValuesText(this.config().sign_values?.debit));
  protected readonly mappedFields = computed(() =>
    BSI_STATEMENT_FIELDS.filter((field) => {
      const value = this.config().column_mappings?.[field];
      return value !== undefined && value !== null && value !== '';
    }),
  );
  protected readonly canUpdate = computed(() => {
    const profile = this.wizard.profile();
    return !!profile && !profile.is_system_preset;
  });

  ngOnInit(): void {
    this.lookup.loadMeta();
    if (this.wizard.isTabular() && !this.wizard.inspect()) {
      void this.wizard.runInspect();
    }
  }

  protected patch(change: Partial<BsiParserConfig>): void {
    this.wizard.patchConfig(change);
  }

  /** The delimiter and the encoding change how the file is read: the sample is read again. */
  protected setDelimiter(key: BsiDelimiterKey): void {
    this.wizard.patchConfig({ delimiter: delimiterValueOf(key) });
    void this.wizard.runInspect();
  }

  protected setEncoding(encoding: string): void {
    this.wizard.patchConfig({ encoding });
    void this.wizard.runInspect();
  }

  protected setSheet(index: number | null): void {
    this.wizard.patchConfig({ sheet_index: index ?? 0 });
    void this.wizard.runInspect();
  }

  protected reread(): void {
    void this.wizard.runInspect();
  }

  protected setNumberFormat(id: string): void {
    if (id !== CUSTOM_NUMBER_FORMAT) {
      this.wizard.setConfig(applyNumberFormat(this.config(), id, this.lookup.numberFormats()));
    }
  }

  protected setSignValues(kind: 'credit' | 'debit', text: string): void {
    const current = this.config().sign_values ?? { credit: [], debit: [] };
    this.patch({ sign_values: { ...current, [kind]: signValuesOf(text) } });
  }

  protected setHeaderRow(index: number): void {
    this.patch({ header_row_index: index });
  }

  protected fieldOf(column: number): BsiStatementField | null {
    return fieldOfColumn(this.config().column_mappings, this.titles(), column);
  }

  protected mapColumn(column: number, field: BsiStatementField | null): void {
    this.patch({
      column_mappings: assignColumn(
        this.config().column_mappings,
        field,
        column,
        this.titles(),
        this.headerRow(),
      ),
    });
  }

  /** Pads short rows so the cells stay under their column. */
  protected cellsOf(row: readonly string[]): string[] {
    return Array.from({ length: this.titles().length }, (_, column) => row[column] ?? '');
  }

  protected delimiterLabel(value: string): string {
    return this.i18n.translate(`BANK_IMPORT.V.DELIMITER.${delimiterKeyOf(value)}`);
  }

  protected missingText(): string {
    return this.wizard
      .mappingMissing()
      .map((field) => this.i18n.translate(`BANK_IMPORT.V.FIELD.${field}`))
      .join(', ');
  }

  // --- Profiles ---

  protected openSaveDialog(): void {
    const name = this.wizard.file()?.name.replace(/\.[^.]+$/, '') ?? '';
    this.profileName.set(name);
    this.profileCode.set(profileCodeOf(name));
    this.codeEdited = false;
    this.providerType.set('bank');
    this.saveDialog.set(true);
  }

  protected setProfileCode(code: string): void {
    this.codeEdited = true;
    this.profileCode.set(code);
  }

  protected setProfileName(name: string): void {
    this.profileName.set(name);
    if (!this.codeEdited) {
      this.profileCode.set(profileCodeOf(name));
    }
  }

  private payloadOf(base: {
    code: string;
    name: string;
    description?: string | null;
    provider: BsiProviderType;
  }): BsiProfilePayload {
    const format =
      this.wizard.profile()?.file_format ?? formatOfFileName(this.wizard.file()?.name ?? '');
    return {
      code: base.code,
      name: base.name,
      description: base.description ?? null,
      provider_type: base.provider,
      file_format: format === 'xlsx' ? 'xlsx' : 'csv',
      bank_account_id: this.wizard.profile()?.bank_account_id ?? null,
      is_active: true,
      parser_config: cleanParserConfig(this.config()),
    };
  }

  protected async saveProfile(): Promise<void> {
    const payload = this.payloadOf({
      code: this.profileCode().trim().toUpperCase(),
      name: this.profileName().trim(),
      provider: this.providerType(),
    });
    const outcome = await this.profiles.save(payload);
    if (outcome.ok) {
      const created = this.profiles.profiles().find((profile) => profile.code === payload.code);
      this.saveDialog.set(false);
      this.notifyOutcome(outcome, 'BANK_IMPORT.MSG.profile_saved');
      if (created) {
        this.wizard.selectProfile(created);
        void this.wizard.runInspect();
      }
    }
  }

  protected async updateProfile(): Promise<void> {
    const profile = this.wizard.profile();
    if (!profile || profile.is_system_preset) {
      return;
    }
    const payload = this.payloadOf({
      code: profile.code,
      name: profile.name,
      description: profile.description,
      provider: profile.provider_type,
    });
    const outcome = await this.profiles.save(payload, profile.id);
    if (outcome.ok) {
      const updated = this.profiles.profiles().find((candidate) => candidate.id === profile.id);
      this.notifyOutcome(outcome, 'BANK_IMPORT.MSG.profile_saved');
      if (updated) {
        this.wizard.selectProfile(updated);
        void this.wizard.runInspect();
      }
    }
  }

  private notifyOutcome(outcome: BsiOutcome, key: string): void {
    if (outcome.ok) {
      this.message.success(this.i18n.translate(key));
    }
  }
}
