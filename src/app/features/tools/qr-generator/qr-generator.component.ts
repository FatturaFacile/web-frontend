import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { ToolQrApiService } from '@core/api/tool-qr-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import { QrContentInput, QrContentKind, WifiSecurity } from '@core/models/tool-qr.model';
import {
  downloadQrPng,
  downloadQrSvg,
  ExportButtonsComponent,
  ExportFormat,
  FileDropzoneComponent,
  PageHeaderComponent,
  parseDecimal,
  QrCodeComponent,
  QrErrorCorrection,
  QrRenderOptions,
  renderQrPng,
  TranslatePipe,
} from '@shared';
import { restoreState } from '../drafts/restore-state';
import { ToolDraftsPanelComponent } from '../drafts/tool-drafts-panel.component';
import { LOGO_MAX_FILE_BYTES, LOGO_TYPES, readLogo } from '../read-logo';
import { answering, sameInput, toolCalculation } from '../tool-calculation';

export interface QrGeneratorState {
  kind: QrContentKind;
  webAddress: string;
  /** Free text, the text of an SMS or the body of an e-mail. */
  text: string;
  ssid: string;
  security: WifiSecurity;
  password: string;
  hidden: boolean;
  recipient: string;
  subject: string;
  phone: string;
  name: string;
  iban: string;
  bic: string;
  amount: string;
  remittance: string;
  errorCorrection: QrErrorCorrection;
  foreground: string;
  background: string;
  /** The side of the PNG in pixels. */
  size: number;
  /** A data address; empty without a logo. */
  logo: string;
}

const KINDS: readonly { kind: QrContentKind; key: string }[] = [
  { kind: 'url', key: 'TOOLS.QR_GENERATOR.TYPE_URL' },
  { kind: 'text', key: 'TOOLS.QR_GENERATOR.TYPE_TEXT' },
  { kind: 'wifi', key: 'TOOLS.QR_GENERATOR.TYPE_WIFI' },
  { kind: 'email', key: 'TOOLS.QR_GENERATOR.TYPE_EMAIL' },
  { kind: 'phone', key: 'TOOLS.QR_GENERATOR.TYPE_PHONE' },
  { kind: 'sms', key: 'TOOLS.QR_GENERATOR.TYPE_SMS' },
  { kind: 'epc', key: 'TOOLS.QR_GENERATOR.TYPE_EPC' },
];

const LEVELS: readonly { level: QrErrorCorrection; key: string }[] = [
  { level: 'L', key: 'TOOLS.QR_GENERATOR.ECL_L' },
  { level: 'M', key: 'TOOLS.QR_GENERATOR.ECL_M' },
  { level: 'Q', key: 'TOOLS.QR_GENERATOR.ECL_Q' },
  { level: 'H', key: 'TOOLS.QR_GENERATOR.ECL_H' },
];

/** The codes of the API; "empty" is shown as the invitation to enter something. */
const ISSUE_KEYS: Record<string, string> = {
  address_invalid: 'TOOLS.QR_GENERATOR.ISSUE_ADDRESS_INVALID',
  ssid_missing: 'TOOLS.QR_GENERATOR.ISSUE_SSID_MISSING',
  password_missing: 'TOOLS.QR_GENERATOR.ISSUE_PASSWORD_MISSING',
  email_invalid: 'TOOLS.QR_GENERATOR.ISSUE_EMAIL_INVALID',
  phone_invalid: 'TOOLS.QR_GENERATOR.ISSUE_PHONE_INVALID',
  name_missing: 'TOOLS.QR_GENERATOR.ISSUE_NAME_MISSING',
  iban_invalid: 'TOOLS.QR_GENERATOR.ISSUE_IBAN_INVALID',
  bic_invalid: 'TOOLS.QR_GENERATOR.ISSUE_BIC_INVALID',
  amount_invalid: 'TOOLS.QR_GENERATOR.ISSUE_AMOUNT_INVALID',
  too_long: 'TOOLS.QR_GENERATOR.ISSUE_TOO_LONG',
};

const SIZES: readonly number[] = [512, 1024, 2048];

/** The smallest contrast ratio between code and background that readers cope with well. */
const MINIMUM_CONTRAST = 3;

function initialState(): QrGeneratorState {
  return {
    kind: 'url',
    webAddress: '',
    text: '',
    ssid: '',
    security: 'WPA',
    password: '',
    hidden: false,
    recipient: '',
    subject: '',
    phone: '',
    name: '',
    iban: '',
    bic: '',
    amount: '',
    remittance: '',
    errorCorrection: 'M',
    foreground: '#000000',
    background: '#ffffff',
    size: 1024,
    logo: '',
  };
}

/** The relative luminance of a `#rrggbb` colour. */
function luminance(colour: string): number {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = parseInt(colour.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

@Component({
  selector: 'app-qr-generator',
  imports: [
    FormsModule,
    NzAlertModule,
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
    QrCodeComponent,
    ToolDraftsPanelComponent,
    TranslatePipe,
  ],
  templateUrl: './qr-generator.component.html',
  styleUrl: '../tool-page.scss',
})
export class QrGeneratorComponent {
  private readonly api = inject(ToolQrApiService);
  private readonly i18n = inject(I18nService);

  protected readonly kinds = KINDS;
  protected readonly levels = LEVELS;
  protected readonly sizes = SIZES;
  protected readonly logoTypes = LOGO_TYPES;
  protected readonly logoMaxBytes = LOGO_MAX_FILE_BYTES;
  protected readonly exportFormats: readonly ExportFormat[] = ['png', 'svg'];
  protected readonly canCopyImage =
    typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function';

  protected readonly state = signal<QrGeneratorState>(initialState());
  protected readonly copied = signal(false);
  protected readonly logoFailed = signal(false);
  protected readonly exportFailed = signal(false);

  /** What is saved in a draft: everything but the network password. */
  protected readonly draftValue = computed(() => ({ ...this.state(), password: '' }));

  protected readonly invalidAmount = computed(() => {
    const { kind, amount } = this.state();
    return kind === 'epc' && amount.trim() !== '' && this.amount() === null;
  });

  private readonly amount = computed(() => parseDecimal(this.state().amount, this.i18n.locale()));

  private readonly request = computed<QrContentInput | null>(() => this.input(), {
    equal: sameInput,
  });

  protected readonly calculation = toolCalculation(
    this.request,
    answering((input: QrContentInput) => this.api.qrContent(input)),
  );

  protected readonly payload = computed(() => this.calculation.result()?.payload ?? null);
  /** True while the shown code answers an older input, which must not be exported. */
  protected readonly stale = computed(() => this.calculation.result()?.input !== this.request());
  protected readonly issueKeys = computed(() =>
    (this.calculation.result()?.issues ?? []).flatMap((issue) => ISSUE_KEYS[issue] ?? []),
  );

  private readonly logo = computed(() =>
    this.state().kind === 'epc' ? null : this.state().logo || null,
  );

  protected readonly levelLocked = computed(
    () => this.state().kind === 'epc' || this.logo() !== null,
  );

  /** A logo hides modules, and the SEPA transfer code is specified with level M. */
  protected readonly level = computed<QrErrorCorrection>(() => {
    if (this.state().kind === 'epc') {
      return 'M';
    }
    return this.logo() ? 'H' : this.state().errorCorrection;
  });

  protected readonly options = computed<QrRenderOptions>(() => {
    const { foreground, background, size } = this.state();
    return {
      errorCorrection: this.level(),
      foreground,
      background,
      size,
      logo: this.logo(),
    };
  });

  protected readonly warningKey = computed(() => {
    const code = luminance(this.state().foreground);
    const paper = luminance(this.state().background);
    if ((Math.max(code, paper) + 0.05) / (Math.min(code, paper) + 0.05) < MINIMUM_CONTRAST) {
      return 'TOOLS.QR_GENERATOR.CONTRAST_LOW';
    }
    return code > paper ? 'TOOLS.QR_GENERATOR.INVERTED' : null;
  });

  protected patch(change: Partial<QrGeneratorState>): void {
    this.copied.set(false);
    this.exportFailed.set(false);
    this.state.update((state) => ({ ...state, ...change }));
  }

  /** Starts another code with the same appearance, leaving the open draft as it is. */
  protected async startNew(drafts: ToolDraftsPanelComponent): Promise<void> {
    await drafts.close();
    const { kind, errorCorrection, foreground, background, size, logo } = this.state();
    this.patch({
      ...initialState(),
      kind,
      errorCorrection,
      foreground,
      background,
      size,
      logo,
    });
  }

  protected restore(payload: Record<string, unknown>): void {
    const state = restoreState(initialState(), payload);
    const colour = (value: string, fallback: string) =>
      /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
    this.patch({
      ...state,
      // A draft has no password: a typed one stays only with the network it was typed for.
      password: state.ssid === this.state().ssid ? this.state().password : '',
      foreground: colour(state.foreground, '#000000'),
      background: colour(state.background, '#ffffff'),
      logo: state.logo.startsWith('data:image/') ? state.logo : '',
    });
  }

  protected async chooseLogo(files: File[]): Promise<void> {
    const logo = await readLogo(files[0], 256, 256, 'image/png');
    this.logoFailed.set(logo === null);
    if (logo !== null) {
      this.patch({ logo });
    }
  }

  protected async exportAs(format: ExportFormat): Promise<void> {
    const payload = this.payload();
    if (payload === null) {
      return;
    }
    this.exportFailed.set(false);
    const name = `qr-${this.state().kind}.${format}`;
    const done =
      format === 'svg'
        ? downloadQrSvg(payload, this.options(), name)
        : await downloadQrPng(payload, this.options(), name);
    this.exportFailed.set(!done);
  }

  protected async copyImage(): Promise<void> {
    const payload = this.payload();
    if (payload === null) {
      return;
    }
    this.exportFailed.set(false);
    try {
      const image = await renderQrPng(payload, this.options());
      if (image === null) {
        this.exportFailed.set(true);
        return;
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': image })]);
      this.copied.set(true);
    } catch {
      this.exportFailed.set(true);
    }
  }

  /** The input of the kind, or null while its main field is empty. */
  private input(): QrContentInput | null {
    const state = this.state();
    const filled = (...values: string[]) => values.some((value) => value.trim() !== '');
    switch (state.kind) {
      case 'url':
        return filled(state.webAddress) ? { kind: 'url', web_address: state.webAddress } : null;
      case 'text':
        return filled(state.text) ? { kind: 'text', text: state.text } : null;
      case 'wifi':
        return filled(state.ssid)
          ? {
              kind: 'wifi',
              ssid: state.ssid,
              security: state.security,
              password: state.security === 'nopass' ? '' : state.password,
              hidden: state.hidden,
            }
          : null;
      case 'email':
        return filled(state.recipient)
          ? {
              kind: 'email',
              recipient: state.recipient,
              subject: state.subject,
              text: state.text,
            }
          : null;
      case 'phone':
        return filled(state.phone) ? { kind: 'phone', phone: state.phone } : null;
      case 'sms':
        return filled(state.phone) ? { kind: 'sms', phone: state.phone, text: state.text } : null;
      case 'epc':
        return filled(state.name, state.iban) && !this.invalidAmount()
          ? {
              kind: 'epc',
              name: state.name,
              iban: state.iban,
              bic: state.bic,
              amount: this.amount(),
              remittance: state.remittance,
            }
          : null;
    }
  }
}
