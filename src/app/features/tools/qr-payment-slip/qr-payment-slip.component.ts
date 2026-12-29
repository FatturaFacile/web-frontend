import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { finalize } from 'rxjs';
import { ToolQrApiService } from '@core/api/tool-qr-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import {
  PaymentSlipCurrency,
  PaymentSlipInput,
  PaymentSlipLanguage,
  PaymentSlipParty,
} from '@core/models/tool-qr.model';
import {
  downloadBlob,
  ExportButtonsComponent,
  ExportFormat,
  PageHeaderComponent,
  parseDecimal,
  PdfPreviewComponent,
  TranslatePipe,
} from '@shared';
import { countryOptions } from '../../settings/pages/enterprise-security/countries.util';
import { restoreState } from '../drafts/restore-state';
import { ToolDraftsPanelComponent } from '../drafts/tool-drafts-panel.component';
import {
  answering,
  fileAnswer,
  previewInput,
  sameInput,
  toolCalculation,
} from '../tool-calculation';
import { newAutoReference } from './auto-reference';

export interface PaymentSlipState {
  creditor: PaymentSlipParty;
  iban: string;
  currency: PaymentSlipCurrency;
  amount: string;
  debtor: PaymentSlipParty;
  message: string;
  reference: string;
  autoReference: string;
  /** Empty follows the language of the interface. */
  language: PaymentSlipLanguage | '';
}

type PartyRole = 'creditor' | 'debtor';

interface PartyField {
  field: Exclude<keyof PaymentSlipParty, 'country'>;
  key: string;
  maxLength: number;
  /** The columns of the field out of 24. */
  span: number;
}

const PARTIES: readonly { role: PartyRole; key: string; hintKey: string | null }[] = [
  { role: 'creditor', key: 'TOOLS.PAYMENT_SLIP.CREDITOR', hintKey: null },
  {
    role: 'debtor',
    key: 'TOOLS.PAYMENT_SLIP.DEBTOR',
    hintKey: 'TOOLS.PAYMENT_SLIP.DEBTOR_HINT',
  },
];

const PARTY_FIELDS: readonly PartyField[] = [
  { field: 'name', key: 'TOOLS.PAYMENT_SLIP.NAME', maxLength: 70, span: 24 },
  { field: 'street', key: 'TOOLS.PAYMENT_SLIP.STREET', maxLength: 70, span: 16 },
  { field: 'house_number', key: 'TOOLS.PAYMENT_SLIP.HOUSE_NUMBER', maxLength: 16, span: 8 },
  { field: 'postal_code', key: 'TOOLS.PAYMENT_SLIP.POSTAL_CODE', maxLength: 16, span: 8 },
  { field: 'town', key: 'TOOLS.PAYMENT_SLIP.TOWN', maxLength: 35, span: 16 },
];

const LANGUAGES: readonly { language: PaymentSlipLanguage; key: string }[] = [
  { language: 'it', key: 'TOOLS.PAYMENT_SLIP.LANGUAGE_IT' },
  { language: 'de', key: 'TOOLS.PAYMENT_SLIP.LANGUAGE_DE' },
  { language: 'fr', key: 'TOOLS.PAYMENT_SLIP.LANGUAGE_FR' },
  { language: 'en', key: 'TOOLS.PAYMENT_SLIP.LANGUAGE_EN' },
];

const ISSUE_KEYS: Record<string, string> = {
  creditor_incomplete: 'TOOLS.PAYMENT_SLIP.ISSUE_CREDITOR_INCOMPLETE',
  iban_missing: 'TOOLS.PAYMENT_SLIP.ISSUE_IBAN_MISSING',
  iban_invalid: 'TOOLS.PAYMENT_SLIP.ISSUE_IBAN_INVALID',
  iban_country: 'TOOLS.PAYMENT_SLIP.ISSUE_IBAN_COUNTRY',
  amount_invalid: 'TOOLS.PAYMENT_SLIP.ISSUE_AMOUNT_INVALID',
  debtor_incomplete: 'TOOLS.PAYMENT_SLIP.ISSUE_DEBTOR_INCOMPLETE',
  country_invalid: 'TOOLS.PAYMENT_SLIP.ISSUE_COUNTRY_INVALID',
  characters_unsupported: 'TOOLS.PAYMENT_SLIP.ISSUE_CHARACTERS_UNSUPPORTED',
  text_too_long: 'TOOLS.PAYMENT_SLIP.ISSUE_TEXT_TOO_LONG',
  reference_missing: 'TOOLS.PAYMENT_SLIP.ISSUE_REFERENCE_MISSING',
  reference_digits_only: 'TOOLS.PAYMENT_SLIP.ISSUE_REFERENCE_DIGITS_ONLY',
  reference_invalid: 'TOOLS.PAYMENT_SLIP.ISSUE_REFERENCE_INVALID',
  reference_needs_qr_iban: 'TOOLS.PAYMENT_SLIP.ISSUE_REFERENCE_NEEDS_QR_IBAN',
  reference_too_long: 'TOOLS.PAYMENT_SLIP.ISSUE_REFERENCE_TOO_LONG',
};

/** The longest message a slip can carry. */
const MESSAGE_LIMIT = 140;

function emptyParty(): PaymentSlipParty {
  return { name: '', street: '', house_number: '', postal_code: '', town: '', country: 'CH' };
}

function initialState(): PaymentSlipState {
  return {
    creditor: emptyParty(),
    iban: '',
    currency: 'CHF',
    amount: '',
    debtor: emptyParty(),
    message: '',
    reference: '',
    autoReference: newAutoReference(),
    language: '',
  };
}

@Component({
  selector: 'app-qr-payment-slip',
  imports: [
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzFormModule,
    NzGridModule,
    NzInputModule,
    NzSelectModule,
    ExportButtonsComponent,
    PageHeaderComponent,
    PdfPreviewComponent,
    ToolDraftsPanelComponent,
    TranslatePipe,
  ],
  templateUrl: './qr-payment-slip.component.html',
  styleUrl: '../tool-page.scss',
})
export class QrPaymentSlipComponent {
  private readonly api = inject(ToolQrApiService);
  private readonly i18n = inject(I18nService);

  protected readonly parties = PARTIES;
  protected readonly partyFields = PARTY_FIELDS;
  protected readonly languages = LANGUAGES;
  protected readonly messageLimit = MESSAGE_LIMIT;
  protected readonly exportFormats: readonly ExportFormat[] = ['pdf'];
  protected readonly state = signal<PaymentSlipState>(initialState());
  protected readonly exporting = signal<ExportFormat | null>(null);
  protected readonly exportFailed = signal(false);

  protected readonly countries = computed(() => countryOptions(this.i18n.locale()));

  protected readonly language = computed<PaymentSlipLanguage>(() => {
    const chosen = this.state().language || this.i18n.locale().slice(0, 2);
    return LANGUAGES.find((option) => option.language === chosen)?.language ?? 'en';
  });

  private readonly amount = computed(() => parseDecimal(this.state().amount, this.i18n.locale()));

  protected readonly invalidAmount = computed(
    () => this.state().amount.trim() !== '' && this.amount() === null,
  );

  private readonly request = computed<PaymentSlipInput | null>(() => this.input(), {
    equal: sameInput,
  });

  protected readonly calculation = toolCalculation(
    this.request,
    answering((input: PaymentSlipInput) => this.api.paymentSlip(input)),
  );

  protected readonly issueKeys = computed(() =>
    (this.calculation.result()?.issues ?? []).flatMap((issue) => ISSUE_KEYS[issue] ?? []),
  );

  /** True when the slip on screen is complete and answers what is typed. */
  protected readonly ready = computed(() => {
    const result = this.calculation.result();
    return result !== null && result.input === this.request() && result.issues.length === 0;
  });

  private readonly printRequest = previewInput(this.request, this.calculation.result, (answer) =>
    answer.issues.length === 0 ? answer.input : null,
  );

  protected readonly preview = toolCalculation(
    this.printRequest,
    fileAnswer((input: PaymentSlipInput) => this.api.paymentSlipPdf(input)),
  );

  protected patch(change: Partial<PaymentSlipState>): void {
    this.exportFailed.set(false);
    this.state.update((state) => ({ ...state, ...change }));
  }

  protected patchParty(role: PartyRole, field: keyof PaymentSlipParty, value: string): void {
    this.patch({ [role]: { ...this.state()[role], [field]: value } });
  }

  /** A slip has no line breaks. */
  protected patchMessage(message: string): void {
    this.patch({ message: message.replace(/[\r\n]+/g, ' ') });
  }

  /** Starts another slip of the same creditor, leaving the open draft as it is. */
  protected async startNew(drafts: ToolDraftsPanelComponent): Promise<void> {
    await drafts.close();
    const { creditor, iban, currency, language } = this.state();
    this.patch({ ...initialState(), creditor, iban, currency, language });
  }

  protected restore(payload: Record<string, unknown>): void {
    const state = restoreState(initialState(), payload);
    this.patch({
      ...state,
      creditor: restoreState(emptyParty(), { ...state.creditor }),
      debtor: restoreState(emptyParty(), { ...state.debtor }),
      currency: state.currency === 'EUR' ? 'EUR' : 'CHF',
      language: LANGUAGES.some((option) => option.language === state.language)
        ? state.language
        : '',
    });
  }

  protected exportPdf(): void {
    const input = this.request();
    if (input === null || !this.ready()) {
      return;
    }
    this.exporting.set('pdf');
    this.exportFailed.set(false);
    this.api
      .paymentSlipPdf(input)
      .pipe(finalize(() => this.exporting.set(null)))
      .subscribe({
        next: (blob) => downloadBlob(blob, 'qr-payment-slip.pdf'),
        error: () => this.exportFailed.set(true),
      });
  }

  /** What is sent to the API, or null while neither creditor nor account is entered. */
  private input(): PaymentSlipInput | null {
    const state = this.state();
    if (!`${state.creditor.name}${state.iban}`.trim() || this.invalidAmount()) {
      return null;
    }
    return {
      creditor: state.creditor,
      iban: state.iban,
      currency: state.currency,
      amount: this.amount(),
      debtor: state.debtor,
      message: state.message,
      reference: state.reference,
      auto_reference: state.autoReference,
      language: this.language(),
    };
  }
}
