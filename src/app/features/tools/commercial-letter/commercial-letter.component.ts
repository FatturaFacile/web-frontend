import { Component, computed, DestroyRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { catchError, finalize, of, switchMap } from 'rxjs';
import { ToolDocumentsApiService } from '@core/api/tool-documents-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import type {
  LetterCatalog,
  LetterInput,
  ToolDocumentLanguage,
} from '@core/models/tool-documents.model';
import {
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
  hasOwnText,
  initialLetterState,
  letterInput,
  LetterState,
  restoreLetterState,
  translatedLetter,
} from './letter-state';

export const LETTER_TEMPLATE_KEYS: Partial<Record<string, { title: string; description: string }>> =
  {
    resignation: {
      title: 'TOOLS.LETTER.TEMPLATE_RESIGNATION_TITLE',
      description: 'TOOLS.LETTER.TEMPLATE_RESIGNATION_DESCRIPTION',
    },
    dismissal: {
      title: 'TOOLS.LETTER.TEMPLATE_DISMISSAL_TITLE',
      description: 'TOOLS.LETTER.TEMPLATE_DISMISSAL_DESCRIPTION',
    },
    work_certificate: {
      title: 'TOOLS.LETTER.TEMPLATE_WORK_CERTIFICATE_TITLE',
      description: 'TOOLS.LETTER.TEMPLATE_WORK_CERTIFICATE_DESCRIPTION',
    },
    interim_certificate: {
      title: 'TOOLS.LETTER.TEMPLATE_INTERIM_CERTIFICATE_TITLE',
      description: 'TOOLS.LETTER.TEMPLATE_INTERIM_CERTIFICATE_DESCRIPTION',
    },
    employment_confirmation: {
      title: 'TOOLS.LETTER.TEMPLATE_EMPLOYMENT_CONFIRMATION_TITLE',
      description: 'TOOLS.LETTER.TEMPLATE_EMPLOYMENT_CONFIRMATION_DESCRIPTION',
    },
    payment_reminder: {
      title: 'TOOLS.LETTER.TEMPLATE_PAYMENT_REMINDER_TITLE',
      description: 'TOOLS.LETTER.TEMPLATE_PAYMENT_REMINDER_DESCRIPTION',
    },
    invoice_dispute: {
      title: 'TOOLS.LETTER.TEMPLATE_INVOICE_DISPUTE_TITLE',
      description: 'TOOLS.LETTER.TEMPLATE_INVOICE_DISPUTE_DESCRIPTION',
    },
    order_confirmation: {
      title: 'TOOLS.LETTER.TEMPLATE_ORDER_CONFIRMATION_TITLE',
      description: 'TOOLS.LETTER.TEMPLATE_ORDER_CONFIRMATION_DESCRIPTION',
    },
    quote_request: {
      title: 'TOOLS.LETTER.TEMPLATE_QUOTE_REQUEST_TITLE',
      description: 'TOOLS.LETTER.TEMPLATE_QUOTE_REQUEST_DESCRIPTION',
    },
    contract_cancellation: {
      title: 'TOOLS.LETTER.TEMPLATE_CONTRACT_CANCELLATION_TITLE',
      description: 'TOOLS.LETTER.TEMPLATE_CONTRACT_CANCELLATION_DESCRIPTION',
    },
    health_insurance_cancellation: {
      title: 'TOOLS.LETTER.TEMPLATE_HEALTH_INSURANCE_CANCELLATION_TITLE',
      description: 'TOOLS.LETTER.TEMPLATE_HEALTH_INSURANCE_CANCELLATION_DESCRIPTION',
    },
    tenancy_termination: {
      title: 'TOOLS.LETTER.TEMPLATE_TENANCY_TERMINATION_TITLE',
      description: 'TOOLS.LETTER.TEMPLATE_TENANCY_TERMINATION_DESCRIPTION',
    },
  };

const ISSUE_KEYS: Record<string, string> = {
  sender_incomplete: 'TOOLS.LETTER.ISSUE_SENDER_INCOMPLETE',
  recipient_incomplete: 'TOOLS.LETTER.ISSUE_RECIPIENT_INCOMPLETE',
  date_missing: 'TOOLS.DOCUMENT.ISSUE_DATE_MISSING',
  content_missing: 'TOOLS.LETTER.ISSUE_CONTENT_MISSING',
  country_invalid: 'TOOLS.PAYMENT_SLIP.ISSUE_COUNTRY_INVALID',
  characters_unsupported: 'TOOLS.PAYMENT_SLIP.ISSUE_CHARACTERS_UNSUPPORTED',
  text_too_long: 'TOOLS.PAYMENT_SLIP.ISSUE_TEXT_TOO_LONG',
};

/** A business letter for a window envelope, started from a blank page or a template. */
@Component({
  selector: 'app-tool-commercial-letter',
  imports: [
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzFormModule,
    NzGridModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    ExportButtonsComponent,
    PageHeaderComponent,
    PdfPreviewComponent,
    ToolContactPickerComponent,
    ToolDraftsPanelComponent,
    ToolLogoFieldComponent,
    ToolPartyFieldsComponent,
    TranslatePipe,
  ],
  templateUrl: './commercial-letter.component.html',
  styleUrl: '../tool-page.scss',
})
export class CommercialLetterComponent {
  private readonly api = inject(ToolDocumentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly languages = DOCUMENT_LANGUAGES;
  protected readonly templateKeys = LETTER_TEMPLATE_KEYS;
  protected readonly exportFormats: readonly ExportFormat[] = ['pdf'];
  protected readonly state = signal(initialLetterState(toIsoDate(new Date())));
  protected readonly catalog = signal<LetterCatalog | null>(null);
  protected readonly template = signal<string | null>(null);
  protected readonly exporting = signal<ExportFormat | null>(null);
  protected readonly exportFailed = signal(false);

  private readonly drafts = viewChild.required(ToolDraftsPanelComponent);
  private restored = false;
  /** The texts the letter was in before the user changed its language. */
  private translateFrom: LetterCatalog | null = null;

  protected readonly language = computed(() =>
    documentLanguage(this.state().language, this.i18n.locale()),
  );

  protected readonly ownText = computed(() => hasOwnText(this.state(), this.catalog()));

  /** True while the letter still has "[...]" marks of a template to fill in. */
  protected readonly placeholdersLeft = computed(() =>
    /\[[^\]\n]*\]/.test(`${this.state().subject}\n${this.state().body}`),
  );

  protected readonly defaultTitle = computed(() =>
    [this.state().recipient.name, this.state().subject]
      .map((part) => part.trim())
      .filter(Boolean)
      .join(' - ')
      .slice(0, 200),
  );

  private readonly request = computed<LetterInput | null>(
    () => letterInput(this.state(), this.language()),
    { equal: sameInput },
  );

  protected readonly calculation = toolCalculation(
    this.request,
    answering((input: LetterInput) => this.api.letter(input)),
  );

  protected readonly issueKeys = computed(() =>
    (this.calculation.result()?.issues ?? []).flatMap((issue) => ISSUE_KEYS[issue] ?? []),
  );

  /** True when the letter on screen is complete and answers what is typed. */
  protected readonly ready = computed(() => {
    const result = this.calculation.result();
    return result !== null && result.input === this.request() && result.issues.length === 0;
  });

  private readonly printRequest = previewInput(this.request, this.calculation.result, (answer) =>
    answer.issues.length === 0 ? answer.input : null,
  );

  protected readonly preview = toolCalculation(
    this.printRequest,
    fileAnswer((input: LetterInput) => this.api.letterPdf(input)),
  );

  constructor() {
    toObservable(this.language)
      .pipe(
        switchMap((language) => this.api.letterCatalog(language).pipe(catchError(() => of(null)))),
        takeUntilDestroyed(),
      )
      .subscribe((response) => {
        if (response !== null) {
          this.receive(response.data);
        }
      });
    this.prefillSender();
  }

  protected patch(change: Partial<LetterState>): void {
    this.exportFailed.set(false);
    this.state.update((state) => ({ ...state, ...change }));
  }

  protected setLanguage(language: ToolDocumentLanguage): void {
    this.translateFrom = this.catalog();
    this.patch({ language });
  }

  /** Fills the letter from the chosen template; an open draft is left as it was. */
  protected async applyTemplate(): Promise<void> {
    const chosen = this.catalog()?.templates.find((item) => item.id === this.template());
    if (chosen === undefined) {
      return;
    }
    if (this.ownText()) {
      await this.drafts().close();
    }
    const { subject, body, salutation, closing } = chosen;
    this.patch({ subject, body, salutation, closing });
  }

  /** Starts another letter of the same sender, leaving the open draft as it is. */
  protected async startNew(): Promise<void> {
    await this.drafts().close();
    const state = this.state();
    this.patch({
      ...initialLetterState(toIsoDate(new Date())),
      sender: state.sender,
      senderEmail: state.senderEmail,
      senderPhone: state.senderPhone,
      logo: state.logo,
      window: state.window,
      place: state.place,
      signature: state.signature,
      language: state.language,
      salutation: this.catalog()?.salutation ?? '',
      closing: this.catalog()?.closing ?? '',
    });
  }

  protected restore(payload: Record<string, unknown>): void {
    this.restored = true;
    this.translateFrom = null;
    this.patch(restoreLetterState(initialLetterState(toIsoDate(new Date())), payload));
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
      .letterPdf(input)
      .pipe(finalize(() => this.exporting.set(null)))
      .subscribe({
        next: (blob) => downloadBlob(blob, result.file_name),
        error: () => this.exportFailed.set(true),
      });
  }

  private receive(catalog: LetterCatalog): void {
    const first = this.catalog() === null;
    this.catalog.set(catalog);
    if (this.translateFrom !== null) {
      this.patch(translatedLetter(this.state(), this.translateFrom, catalog));
      this.translateFrom = null;
    } else if (first && !this.restored && !this.state().salutation && !this.state().closing) {
      this.patch({ salutation: catalog.salutation, closing: catalog.closing });
    }
  }

  private prefillSender(): void {
    this.api
      .sender()
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((response) => {
        if (response === null || this.restored || this.state().sender.name) {
          return;
        }
        const { vat_number: _vat, iban: _iban, ...sender } = response.data;
        this.patch({ sender, place: this.state().place || sender.town });
      });
  }
}
