import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { finalize } from 'rxjs';
import { ToolQrApiService } from '@core/api/tool-qr-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import { VcardCardFormat, VcardInput, VcardPdfInput } from '@core/models/tool-qr.model';
import {
  downloadBlob,
  downloadQrPng,
  downloadQrSvg,
  ExportButtonsComponent,
  ExportFormat,
  FileDropzoneComponent,
  PageHeaderComponent,
  PdfPreviewComponent,
  QrCodeComponent,
  TranslatePipe,
} from '@shared';
import { countryOptions } from '../../settings/pages/enterprise-security/countries.util';
import { restoreState } from '../drafts/restore-state';
import { ToolDraftsPanelComponent } from '../drafts/tool-drafts-panel.component';
import { LOGO_MAX_FILE_BYTES, LOGO_TYPES, readLogo } from '../read-logo';
import {
  answering,
  fileAnswer,
  previewInput,
  sameInput,
  toolCalculation,
} from '../tool-calculation';

export interface VcardState {
  firstName: string;
  lastName: string;
  jobTitle: string;
  company: string;
  street: string;
  postalCode: string;
  city: string;
  country: string;
  phone: string;
  mobile: string;
  email: string;
  website: string;
  format: VcardCardFormat;
  includeQr: boolean;
  /** A JPEG data address; empty without a logo. */
  logo: string;
}

type TextField = Exclude<keyof VcardState, 'format' | 'includeQr' | 'logo' | 'country'>;

interface FieldDefinition {
  field: TextField;
  key: string;
  maxLength: number;
  type: 'text' | 'tel' | 'email';
  /** The columns of the field out of 24. */
  span: number;
}

const FIELDS: readonly FieldDefinition[] = [
  { field: 'firstName', key: 'TOOLS.VCARD.FIRST_NAME', maxLength: 50, type: 'text', span: 12 },
  { field: 'lastName', key: 'TOOLS.VCARD.LAST_NAME', maxLength: 50, type: 'text', span: 12 },
  { field: 'jobTitle', key: 'TOOLS.VCARD.JOB_TITLE', maxLength: 70, type: 'text', span: 12 },
  { field: 'company', key: 'TOOLS.VCARD.COMPANY', maxLength: 70, type: 'text', span: 12 },
  { field: 'street', key: 'TOOLS.VCARD.STREET', maxLength: 90, type: 'text', span: 24 },
  { field: 'postalCode', key: 'TOOLS.VCARD.POSTAL_CODE', maxLength: 16, type: 'text', span: 8 },
  { field: 'city', key: 'TOOLS.VCARD.CITY', maxLength: 35, type: 'text', span: 16 },
  { field: 'phone', key: 'TOOLS.VCARD.PHONE', maxLength: 40, type: 'tel', span: 12 },
  { field: 'mobile', key: 'TOOLS.VCARD.MOBILE', maxLength: 40, type: 'tel', span: 12 },
  { field: 'email', key: 'TOOLS.VCARD.EMAIL', maxLength: 120, type: 'email', span: 12 },
  { field: 'website', key: 'TOOLS.VCARD.WEBSITE', maxLength: 120, type: 'text', span: 12 },
];

const ISSUE_KEYS: Record<string, string> = {
  name_missing: 'TOOLS.VCARD.ISSUE_NAME_MISSING',
  email_invalid: 'TOOLS.VCARD.ISSUE_EMAIL_INVALID',
};

function initialState(): VcardState {
  return {
    firstName: '',
    lastName: '',
    jobTitle: '',
    company: '',
    street: '',
    postalCode: '',
    city: '',
    country: 'CH',
    phone: '',
    mobile: '',
    email: '',
    website: '',
    format: 'sheet',
    includeQr: true,
    logo: '',
  };
}

@Component({
  selector: 'app-vcard-qr',
  imports: [
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzFormModule,
    NzGridModule,
    NzInputModule,
    NzSelectModule,
    ExportButtonsComponent,
    FileDropzoneComponent,
    PageHeaderComponent,
    PdfPreviewComponent,
    QrCodeComponent,
    ToolDraftsPanelComponent,
    TranslatePipe,
  ],
  templateUrl: './vcard-qr.component.html',
  styleUrl: '../tool-page.scss',
})
export class VcardQrComponent {
  private readonly api = inject(ToolQrApiService);
  private readonly i18n = inject(I18nService);

  protected readonly fields = FIELDS;
  protected readonly logoTypes = LOGO_TYPES;
  protected readonly logoMaxBytes = LOGO_MAX_FILE_BYTES;
  protected readonly state = signal<VcardState>(initialState());
  protected readonly logoFailed = signal(false);
  protected readonly exporting = signal<ExportFormat | null>(null);
  protected readonly exportFailed = signal(false);

  protected readonly countries = computed(() => countryOptions(this.i18n.locale()));

  private readonly request = computed<VcardInput | null>(() => this.input(), { equal: sameInput });

  protected readonly calculation = toolCalculation(
    this.request,
    answering((input: VcardInput) => this.api.vcard(input)),
  );

  protected readonly vcard = computed(() => this.calculation.result()?.vcard ?? null);
  /** True while the shown answer belongs to an older input, which must not be exported. */
  protected readonly stale = computed(() => this.calculation.result()?.input !== this.request());
  protected readonly unprintable = computed(() => {
    const result = this.calculation.result();
    return result !== null && result.vcard !== null && !result.printable;
  });
  protected readonly issueKeys = computed(() =>
    (this.calculation.result()?.issues ?? []).flatMap((issue) => ISSUE_KEYS[issue] ?? []),
  );
  protected readonly exportFormats = computed<readonly ExportFormat[]>(() =>
    this.unprintable() ? ['png', 'svg', 'vcf'] : ['pdf', 'png', 'svg', 'vcf'],
  );

  private readonly printRequest = previewInput(this.request, this.calculation.result, (answer) =>
    answer.vcard !== null && answer.printable ? this.print(answer.input) : null,
  );

  protected readonly preview = toolCalculation(
    this.printRequest,
    fileAnswer((input: VcardPdfInput) => this.api.vcardPdf(input)),
  );

  protected patch(change: Partial<VcardState>): void {
    this.exportFailed.set(false);
    this.state.update((state) => ({ ...state, ...change }));
  }

  protected patchField(field: TextField, value: string): void {
    this.patch({ [field]: value });
  }

  /** Starts the card of another person of the same company, leaving the open draft as it is. */
  protected async startNew(drafts: ToolDraftsPanelComponent): Promise<void> {
    await drafts.close();
    const { company, street, postalCode, city, country, website, format, includeQr, logo } =
      this.state();
    this.patch({
      ...initialState(),
      company,
      street,
      postalCode,
      city,
      country,
      website,
      format,
      includeQr,
      logo,
    });
  }

  protected restore(payload: Record<string, unknown>): void {
    const state = restoreState(initialState(), payload);
    this.patch({
      ...state,
      format: state.format === 'card' ? 'card' : 'sheet',
      logo: state.logo.startsWith('data:image/jpeg;base64,') ? state.logo : '',
    });
  }

  protected async chooseLogo(files: File[]): Promise<void> {
    const logo = await readLogo(files[0], 600, 300, 'image/jpeg');
    this.logoFailed.set(logo === null);
    if (logo !== null) {
      this.patch({ logo });
    }
  }

  protected async exportAs(format: ExportFormat): Promise<void> {
    const result = this.calculation.result();
    if (result === null || result.vcard === null || this.stale()) {
      return;
    }
    const { vcard, file_name: name, input } = result;
    this.exportFailed.set(false);
    if (format === 'vcf') {
      downloadBlob(new Blob([`${vcard}\r\n`], { type: 'text/vcard;charset=utf-8' }), `${name}.vcf`);
    } else if (format === 'svg') {
      this.exportFailed.set(!downloadQrSvg(vcard, { size: 1024 }, `${name}.svg`));
    } else if (format === 'png') {
      this.exportFailed.set(!(await downloadQrPng(vcard, { size: 1024 }, `${name}.png`)));
    } else {
      this.exporting.set('pdf');
      this.api
        .vcardPdf(this.print(input))
        .pipe(finalize(() => this.exporting.set(null)))
        .subscribe({
          next: (blob) => downloadBlob(blob, `${name}.pdf`),
          error: () => this.exportFailed.set(true),
        });
    }
  }

  private print(card: VcardInput): VcardPdfInput {
    const { format, includeQr, logo } = this.state();
    return { card, format, include_qr: includeQr, logo: logo || null };
  }

  /** The card for the API, or null while there is neither a name nor a company. */
  private input(): VcardInput | null {
    const state = this.state();
    if (!`${state.firstName}${state.lastName}${state.company}`.trim()) {
      return null;
    }
    return {
      first_name: state.firstName,
      last_name: state.lastName,
      job_title: state.jobTitle,
      company: state.company,
      street: state.street,
      postal_code: state.postalCode,
      city: state.city,
      country: state.country,
      country_name: this.countryName(state.country),
      phone: state.phone,
      mobile: state.mobile,
      email: state.email,
      website: state.website,
    };
  }

  private countryName(code: string): string {
    const label = this.countries().find((option) => option.code === code)?.label;
    return label === undefined ? '' : label.slice(label.indexOf('·') + 1).trim();
  }
}
