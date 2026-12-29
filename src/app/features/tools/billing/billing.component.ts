import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { catchError, debounceTime, finalize, of, Subject, switchMap } from 'rxjs';
import { ToolCalculatorsApiService } from '@core/api/tool-calculators-api.service';
import { ToolDocumentsApiService } from '@core/api/tool-documents-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import type {
  BillingInput,
  BillingOverview,
  BillingOverviewRow,
  BillingDocumentStatus,
  BillingTool,
  DocumentParty,
} from '@core/models/tool-documents.model';
import {
  AppMoneyPipe,
  DateFormatPipe,
  downloadBlob,
  ExportButtonsComponent,
  ExportFormat,
  PageHeaderComponent,
  PdfPreviewComponent,
  TranslatePipe,
} from '@shared';
import { toIsoDate } from '../../../shared/utils/iso-date';
import { ToolContactPickerComponent } from '../documents/contact-picker.component';
import { DOCUMENT_LANGUAGES, documentLanguage } from '../documents/document-fields';
import { ToolLogoFieldComponent } from '../documents/logo-field.component';
import { ToolPartyFieldsComponent } from '../documents/party-fields.component';
import { ToolDraftsPanelComponent } from '../drafts/tool-drafts-panel.component';
import {
  answering,
  fileAnswer,
  previewInput,
  sameInput,
  toolCalculation,
} from '../tool-calculation';
import {
  billingInput,
  BillingLine,
  BillingState,
  emptyLine,
  initialBillingState,
  isUnreadable,
  restoreBillingState,
} from './billing-state';

const ISSUE_KEYS: Record<string, string> = {
  sender_incomplete: 'TOOLS.DOCUMENT.ISSUE_SENDER_INCOMPLETE',
  customer_incomplete: 'TOOLS.DOCUMENT.ISSUE_CUSTOMER_INCOMPLETE',
  number_missing: 'TOOLS.DOCUMENT.ISSUE_NUMBER_MISSING',
  date_missing: 'TOOLS.DOCUMENT.ISSUE_DATE_MISSING',
  line_incomplete: 'TOOLS.DOCUMENT.ISSUE_LINE_INCOMPLETE',
  no_amount: 'TOOLS.DOCUMENT.ISSUE_NO_AMOUNT',
  too_large: 'TOOLS.DOCUMENT.ISSUE_TOO_LARGE',
  number_needs_reference: 'TOOLS.DOCUMENT.ISSUE_NUMBER_NEEDS_REFERENCE',
  iban_missing: 'TOOLS.DOCUMENT.ISSUE_IBAN_MISSING',
  iban_invalid: 'TOOLS.PAYMENT_SLIP.ISSUE_IBAN_INVALID',
  iban_country: 'TOOLS.PAYMENT_SLIP.ISSUE_IBAN_COUNTRY',
  country_invalid: 'TOOLS.PAYMENT_SLIP.ISSUE_COUNTRY_INVALID',
  characters_unsupported: 'TOOLS.PAYMENT_SLIP.ISSUE_CHARACTERS_UNSUPPORTED',
  text_too_long: 'TOOLS.PAYMENT_SLIP.ISSUE_TEXT_TOO_LONG',
  reference_digits_only: 'TOOLS.PAYMENT_SLIP.ISSUE_REFERENCE_DIGITS_ONLY',
  reference_invalid: 'TOOLS.PAYMENT_SLIP.ISSUE_REFERENCE_INVALID',
  reference_needs_qr_iban: 'TOOLS.PAYMENT_SLIP.ISSUE_REFERENCE_NEEDS_QR_IBAN',
  reference_too_long: 'TOOLS.PAYMENT_SLIP.ISSUE_REFERENCE_TOO_LONG',
};

const STATUS_KEYS: Record<BillingDocumentStatus, string> = {
  draft: 'TOOLS.DOCUMENT.STATUS_DRAFT',
  issued: 'TOOLS.DOCUMENT.STATUS_ISSUED',
  paid: 'TOOLS.DOCUMENT.STATUS_PAID',
  accepted: 'TOOLS.DOCUMENT.STATUS_ACCEPTED',
};

/** How long after a change of the drafts the list of documents is read again. */
export const OVERVIEW_DELAY_MS = 500;

/**
 * The QR invoice and the quote: the same form, kept in drafts outside accounting. The route says which of the two
 * it is.
 */
@Component({
  selector: 'app-tool-billing',
  imports: [
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzFormModule,
    NzGridModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    AppMoneyPipe,
    DateFormatPipe,
    ExportButtonsComponent,
    PageHeaderComponent,
    PdfPreviewComponent,
    ToolContactPickerComponent,
    ToolDraftsPanelComponent,
    ToolLogoFieldComponent,
    ToolPartyFieldsComponent,
    TranslatePipe,
  ],
  templateUrl: './billing.component.html',
  styleUrl: '../tool-page.scss',
})
export class BillingComponent {
  private readonly api = inject(ToolDocumentsApiService);
  private readonly calculators = inject(ToolCalculatorsApiService);
  private readonly i18n = inject(I18nService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute).snapshot;

  protected readonly tool: BillingTool =
    this.route.data['tool'] === 'quote' ? 'quote' : 'qr-invoice';
  protected readonly invoice = this.tool === 'qr-invoice';
  protected readonly languages = DOCUMENT_LANGUAGES;
  protected readonly statusKeys = STATUS_KEYS;
  protected readonly exportFormats: readonly ExportFormat[] = ['pdf'];
  protected readonly state = signal(initialBillingState(toIsoDate(new Date())));
  protected readonly overview = signal<BillingOverview | null>(null);
  protected readonly rates = signal<number[]>([]);
  protected readonly exporting = signal<ExportFormat | null>(null);
  protected readonly exportFailed = signal(false);
  protected readonly creating = signal(false);
  protected readonly createFailed = signal(false);

  private readonly drafts = viewChild.required(ToolDraftsPanelComponent);
  private readonly overviewRequests = new Subject<void>();
  private prefilled = false;

  protected readonly language = computed(() =>
    documentLanguage(this.state().language, this.i18n.locale()),
  );

  /** The rate of a new line: the highest of the country, its standard rate. */
  protected readonly standardRate = computed(() => this.rates()[0] ?? 0);

  protected readonly defaultTitle = computed(() =>
    [this.state().number, this.state().customer.name]
      .map((part) => part.trim())
      .filter(Boolean)
      .join(' - ')
      .slice(0, 200),
  );

  private readonly request = computed<BillingInput | null>(
    () => billingInput(this.state(), this.i18n.locale(), this.language(), this.standardRate()),
    { equal: sameInput },
  );

  protected readonly calculation = toolCalculation(
    this.request,
    answering((input: BillingInput) => this.api.billing(this.tool, input)),
  );

  protected readonly issueKeys = computed(() =>
    (this.calculation.result()?.issues ?? []).flatMap((issue) => ISSUE_KEYS[issue] ?? []),
  );

  /** True when the document on screen is complete and answers what is typed. */
  protected readonly ready = computed(() => {
    const result = this.calculation.result();
    return result !== null && result.input === this.request() && result.issues.length === 0;
  });

  private readonly printRequest = previewInput(this.request, this.calculation.result, (answer) =>
    answer.issues.length === 0 ? answer.input : null,
  );

  protected readonly preview = toolCalculation(
    this.printRequest,
    fileAnswer((input: BillingInput) => this.api.billingPdf(this.tool, input)),
  );

  constructor() {
    this.overviewRequests
      .pipe(
        debounceTime(OVERVIEW_DELAY_MS),
        switchMap(() => this.api.overview(this.tool).pipe(catchError(() => of(null)))),
        takeUntilDestroyed(),
      )
      .subscribe((response) => {
        if (response !== null) {
          this.overview.set(response.data);
          this.prefill(response.data);
        }
      });
    this.overviewRequests.next();
    this.loadRates();

    effect(() => {
      const result = this.calculation.result();
      if (result !== null && result.input === this.request()) {
        untracked(() => this.keepTotal(result.total));
      }
    });

    afterNextRender(() => {
      const draft = this.route.queryParamMap.get('draft');
      if (draft !== null) {
        this.drafts().open(draft);
      }
    });
  }

  protected unreadable(value: string): boolean {
    return isUnreadable(value, this.i18n.locale());
  }

  protected patch(change: Partial<BillingState>): void {
    this.exportFailed.set(false);
    this.createFailed.set(false);
    this.state.update((state) => ({ ...state, ...change }));
  }

  protected patchCustomer(customer: DocumentParty): void {
    this.patch({ customer });
  }

  protected patchLine(index: number, change: Partial<BillingLine>): void {
    this.patch({
      lines: this.state().lines.map((line, at) => (at === index ? { ...line, ...change } : line)),
    });
  }

  protected addLine(): void {
    this.patch({ lines: [...this.state().lines, emptyLine(this.rates()[0] ?? null)] });
  }

  protected removeLine(index: number): void {
    this.patch({ lines: this.state().lines.filter((_, at) => at !== index) });
  }

  /** Marks the invoice as paid or the quote as accepted today; the document then carries a stamp. */
  protected closeDocument(): void {
    this.patch({
      status: this.invoice ? 'paid' : 'accepted',
      closedOn: toIsoDate(new Date()),
    });
  }

  protected reopenDocument(): void {
    this.patch({ status: 'issued', closedOn: '' });
  }

  /** Starts the next document of the same sender, leaving the open draft as it is. */
  protected async startNew(): Promise<void> {
    await this.drafts().close();
    const state = this.state();
    this.patch({
      ...initialBillingState(toIsoDate(new Date())),
      sender: state.sender,
      senderEmail: state.senderEmail,
      senderPhone: state.senderPhone,
      vatNumber: state.vatNumber,
      iban: state.iban,
      logo: state.logo,
      vatEnabled: state.vatEnabled,
      currency: state.currency,
      language: state.language,
      termDays: state.termDays,
      lines: [emptyLine(this.rates()[0] ?? null)],
      number: this.overview()?.next_number ?? '',
    });
  }

  protected restore(payload: Record<string, unknown>): void {
    this.prefilled = true;
    this.patch(restoreBillingState(initialBillingState(toIsoDate(new Date())), payload));
  }

  protected openDocument(row: BillingOverviewRow): void {
    this.drafts().open(row.id);
  }

  protected refreshOverview(): void {
    this.overviewRequests.next();
  }

  protected exportPdf(): void {
    const input = this.request();
    const result = this.calculation.result();
    if (input === null || result === null || !this.ready()) {
      return;
    }
    this.exporting.set('pdf');
    this.exportFailed.set(false);
    this.api
      .billingPdf(this.tool, input)
      .pipe(finalize(() => this.exporting.set(null)))
      .subscribe({
        next: (blob) => {
          downloadBlob(blob, result.file_name);
          // A downloaded document counts as sent: it is then awaited in the totals.
          if (this.state().status === 'draft') {
            this.patch({ status: 'issued' });
          }
        },
        error: () => this.exportFailed.set(true),
      });
  }

  /** Saves the quote, lets the API make its invoice and opens it. */
  protected async createInvoice(): Promise<void> {
    this.creating.set(true);
    this.createFailed.set(false);
    const id = await this.drafts().ensureSaved();
    if (id === null) {
      this.creating.set(false);
      this.createFailed.set(true);
      return;
    }
    this.api
      .createInvoice(id, toIsoDate(new Date()))
      .pipe(
        finalize(() => this.creating.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (response) =>
          void this.router.navigate(['/tools/qr-invoice'], {
            queryParams: { draft: response.data.id },
          }),
        error: () => this.createFailed.set(true),
      });
  }

  private loadRates(): void {
    this.calculators
      .vatRates()
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(),
      )
      .subscribe((response) => {
        const rates = response?.data.countries.find((c) => c.country === 'CH')?.rates ?? [];
        this.rates.set(rates);
        if (rates.length > 0) {
          this.patch({
            lines: this.state().lines.map((line) => ({
              ...line,
              vatRate: line.vatRate ?? rates[0],
            })),
          });
        }
      });
  }

  /** Fills an untouched form with the next number and the sender of the last document, or of the company. */
  private prefill(overview: BillingOverview): void {
    if (this.prefilled || this.route.queryParamMap.get('draft') !== null) {
      return;
    }
    this.prefilled = true;
    const state = this.state();
    if (!state.number) {
      this.patch({ number: overview.next_number });
    }
    if (state.sender.name || state.iban) {
      return;
    }
    if (overview.defaults !== null) {
      this.patch(restoreBillingState(this.state(), overview.defaults));
      return;
    }
    this.api
      .sender()
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((response) => {
        if (response !== null && !this.state().sender.name && !this.state().iban) {
          const { vat_number: vatNumber, iban, ...sender } = response.data;
          this.patch({ sender, vatNumber, iban });
        }
      });
  }

  private keepTotal(total: number): void {
    if (this.state().total !== total) {
      this.state.update((state) => ({ ...state, total }));
    }
  }
}
