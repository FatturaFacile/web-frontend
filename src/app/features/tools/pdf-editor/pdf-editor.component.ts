import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { firstValueFrom } from 'rxjs';
import { ToolDocumentsApiService } from '@core/api/tool-documents-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import type { ToolSender } from '@core/models/tool-documents.model';
import {
  downloadBlob,
  FileDropzoneComponent,
  PageHeaderComponent,
  SignaturePadComponent,
  TranslatePipe,
} from '@shared';
import {
  cropSignature,
  IMAGE_MAX_FILE_BYTES,
  IMAGE_TYPES,
  readImage,
  SizedImage,
} from './editor-images';
import { editedFileName, EditorTool, formDate } from './editor-model';
import { PdfEditorStore } from './editor-store';
import {
  MAX_PDF_BYTES,
  OpenFailure,
  PdfEditorDocument,
  PdfOpenError,
} from './pdf-editor-document.service';
import { PdfEditorPageComponent } from './pdf-editor-page.component';
import type { HoldsUnsavedWork } from './unsaved-work.guard';

const OPEN_KEYS: Record<OpenFailure, string> = {
  too_large: 'TOOLS.PDF_EDITOR.OPEN_TOO_LARGE',
  not_pdf: 'TOOLS.PDF_EDITOR.OPEN_NOT_PDF',
  encrypted: 'TOOLS.PDF_EDITOR.OPEN_ENCRYPTED',
  invalid: 'TOOLS.PDF_EDITOR.OPEN_INVALID',
  xfa: 'TOOLS.PDF_EDITOR.OPEN_XFA',
  protected: 'TOOLS.PDF_EDITOR.OPEN_PROTECTED',
};

const TOOLS: readonly { tool: EditorTool; key: string; icon: string }[] = [
  { tool: 'edit-text', key: 'TOOLS.PDF_EDITOR.TOOL_EDIT_TEXT', icon: 'fa-i-cursor' },
  { tool: 'text', key: 'TOOLS.PDF_EDITOR.TOOL_TEXT', icon: 'fa-font' },
  { tool: 'check', key: 'TOOLS.PDF_EDITOR.TOOL_CHECK', icon: 'fa-check' },
  { tool: 'cross', key: 'TOOLS.PDF_EDITOR.TOOL_CROSS', icon: 'fa-xmark' },
  { tool: 'date', key: 'TOOLS.PDF_EDITOR.TOOL_DATE', icon: 'fa-calendar-day' },
  { tool: 'signature', key: 'TOOLS.PDF_EDITOR.TOOL_SIGNATURE', icon: 'fa-signature' },
  { tool: 'image', key: 'TOOLS.PDF_EDITOR.TOOL_IMAGE', icon: 'fa-image' },
  { tool: 'cover', key: 'TOOLS.PDF_EDITOR.TOOL_COVER', icon: 'fa-eraser' },
  { tool: 'data', key: 'TOOLS.PDF_EDITOR.TOOL_DATA', icon: 'fa-id-card' },
];

const HINTS: Partial<Record<EditorTool, string>> = {
  'edit-text': 'TOOLS.PDF_EDITOR.HINT_EDIT_TEXT',
  check: 'TOOLS.PDF_EDITOR.HINT_MARK',
  cross: 'TOOLS.PDF_EDITOR.HINT_MARK',
  text: 'TOOLS.PDF_EDITOR.HINT_PLACE',
  date: 'TOOLS.PDF_EDITOR.HINT_PLACE',
  signature: 'TOOLS.PDF_EDITOR.HINT_PLACE',
  image: 'TOOLS.PDF_EDITOR.HINT_PLACE',
  cover: 'TOOLS.PDF_EDITOR.HINT_COVER',
  data: 'TOOLS.PDF_EDITOR.HINT_PLACE',
};

const LIMITS: readonly string[] = [
  'TOOLS.PDF_EDITOR.LIMIT_COVER',
  'TOOLS.PDF_EDITOR.LIMIT_LAYERS',
  'TOOLS.PDF_EDITOR.LIMIT_TEXT',
  'TOOLS.PDF_EDITOR.LIMIT_CHARACTERS',
  'TOOLS.PDF_EDITOR.LIMIT_SIGNATURE',
];

/** One line of the company data that can be put on a page. */
export interface DataOption {
  key: string;
  value: string;
}

/** The lines the "my data" tool offers, without the empty ones. */
export function senderOptions(sender: ToolSender): DataOption[] {
  const street = [sender.street, sender.house_number].filter(Boolean).join(' ');
  const town = [sender.postal_code, sender.town].filter(Boolean).join(' ');
  return [
    { key: 'TOOLS.PDF_EDITOR.DATA_NAME', value: sender.name },
    { key: 'TOOLS.PDF_EDITOR.DATA_STREET', value: street },
    { key: 'TOOLS.PDF_EDITOR.DATA_TOWN', value: town },
    {
      key: 'TOOLS.PDF_EDITOR.DATA_ADDRESS',
      value: [sender.name, street, town].filter(Boolean).join('\n'),
    },
    { key: 'TOOLS.PDF_EDITOR.DATA_IBAN', value: sender.iban.replace(/(.{4})(?=.)/g, '$1 ') },
    { key: 'TOOLS.PDF_EDITOR.DATA_VAT', value: sender.vat_number },
  ].filter((option) => option.value !== '');
}

/**
 * The PDF editor. The file is read, shown and rewritten in the browser and is never sent anywhere; nothing is kept
 * once the page is left.
 */
@Component({
  selector: 'app-tool-pdf-editor',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    FileDropzoneComponent,
    PageHeaderComponent,
    PdfEditorPageComponent,
    SignaturePadComponent,
    TranslatePipe,
  ],
  providers: [PdfEditorDocument, PdfEditorStore],
  host: {
    '(window:beforeunload)': 'warnUnload($event)',
    '(window:keydown)': 'onKey($event)',
  },
  templateUrl: './pdf-editor.component.html',
  styleUrls: ['../tool-page.scss', './pdf-editor.component.scss'],
})
export class PdfEditorComponent implements HoldsUnsavedWork {
  private readonly document = inject(PdfEditorDocument);
  protected readonly store = inject(PdfEditorStore);
  private readonly modal = inject(NzModalService);
  private readonly i18n = inject(I18nService);
  private readonly api = inject(ToolDocumentsApiService);

  protected readonly accept = ['.pdf'];
  protected readonly maxSize = MAX_PDF_BYTES;
  protected readonly imageAccept = IMAGE_TYPES.join(',');
  protected readonly tools = TOOLS;
  protected readonly limits = LIMITS;

  protected readonly fileName = signal<string | null>(null);
  protected readonly signed = signal(false);
  protected readonly loading = signal(false);
  protected readonly openError = signal<{ key: string; name: string } | null>(null);
  /** A translation key about the last tool action. */
  protected readonly notice = signal<string | null>(null);
  protected readonly flatten = signal(false);
  protected readonly saving = signal(false);
  protected readonly saveFailed = signal(false);
  protected readonly downloaded = signal(false);
  /** The names of the fields the last download could not fill in. */
  protected readonly failedFields = signal<readonly string[]>([]);
  protected readonly signing = signal(false);
  protected readonly drawn = signal<string | null>(null);
  protected readonly lastSignature = signal<SizedImage | null>(null);
  protected readonly dataOptions = signal<readonly DataOption[] | null>(null);

  protected readonly hint = computed(() => HINTS[this.store.tool()] ?? null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.document.close());
  }

  confirmDiscard(): boolean | Promise<boolean> {
    if (!this.store.dirty()) {
      return true;
    }
    return new Promise<boolean>((resolve) => {
      this.modal.confirm({
        nzTitle: this.i18n.translate('TOOLS.PDF_EDITOR.DISCARD_TITLE'),
        nzContent: this.i18n.translate('TOOLS.PDF_EDITOR.DISCARD_TEXT'),
        nzOkText: this.i18n.translate('TOOLS.PDF_EDITOR.DISCARD_OK'),
        nzCancelText: this.i18n.translate('COMMON.CANCEL'),
        nzOkDanger: true,
        nzOnOk: () => resolve(true),
        nzOnCancel: () => resolve(false),
      });
    });
  }

  protected warnUnload(event: Event): void {
    if (this.store.dirty()) {
      event.preventDefault();
    }
  }

  /** Escape goes back to the selection; Delete removes the selected item unless something is being typed. */
  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.signing.set(false);
      this.store.tool.set('select');
      this.store.selectedId.set(null);
      return;
    }
    const selected = this.store.selectedId();
    const typing =
      event.target instanceof HTMLElement &&
      event.target.closest('input, textarea, select') !== null;
    if (selected !== null && !typing && (event.key === 'Delete' || event.key === 'Backspace')) {
      event.preventDefault();
      this.store.remove(selected);
    }
  }

  protected openPicked(event: Event): void {
    const picker = event.target as HTMLInputElement;
    const file = picker.files?.[0];
    picker.value = '';
    if (file !== undefined) {
      void this.open([file]);
    }
  }

  protected async open(files: readonly File[]): Promise<void> {
    const [file] = files;
    if (file === undefined || !(await this.confirmDiscard())) {
      return;
    }
    this.loading.set(true);
    this.openError.set(null);
    try {
      const opened = await this.document.open(file);
      if (opened !== null) {
        this.forget();
        this.store.reset(opened.pages, opened.widgets, opened.values);
        this.signed.set(opened.signed);
        this.fileName.set(file.name);
      }
    } catch (error) {
      const reason = error instanceof PdfOpenError ? error.reason : 'invalid';
      this.openError.set({ key: OPEN_KEYS[reason], name: file.name });
    } finally {
      this.loading.set(false);
    }
  }

  protected async close(): Promise<void> {
    if (!(await this.confirmDiscard())) {
      return;
    }
    this.document.close();
    this.store.reset();
    this.forget();
    this.fileName.set(null);
    this.openError.set(null);
  }

  protected async choose(tool: EditorTool, imagePicker: HTMLInputElement): Promise<void> {
    this.notice.set(null);
    this.signing.set(false);
    if (this.store.tool() === tool) {
      this.store.choose(tool);
      return;
    }
    switch (tool) {
      case 'image':
        this.store.tool.set('select');
        imagePicker.click();
        return;
      case 'signature':
        this.store.tool.set('select');
        this.drawn.set(null);
        this.signing.set(true);
        return;
      case 'date':
        this.store.prefill.set(formDate(new Date()));
        break;
      case 'data':
        this.store.prefill.set(this.dataOptions()?.[0]?.value ?? '');
        this.store.choose(tool);
        await this.loadData();
        return;
      default:
        break;
    }
    this.store.choose(tool);
    if (tool === 'edit-text') {
      await this.checkText();
    }
  }

  protected async pickImage(event: Event): Promise<void> {
    const picker = event.target as HTMLInputElement;
    const file = picker.files?.[0];
    picker.value = '';
    if (file === undefined) {
      return;
    }
    if (!IMAGE_TYPES.includes(file.type) || file.size > IMAGE_MAX_FILE_BYTES) {
      this.notice.set('TOOLS.PDF_EDITOR.IMAGE_REFUSED');
      return;
    }
    const image = await readImage(file).catch(() => null);
    if (image === null) {
      this.notice.set('TOOLS.PDF_EDITOR.IMAGE_ERROR');
      return;
    }
    this.arm(image, 'image');
  }

  protected async useSignature(): Promise<void> {
    const drawn = this.drawn();
    if (drawn === null) {
      return;
    }
    const signature = await cropSignature(drawn).catch(() => null);
    if (signature === null) {
      this.notice.set('TOOLS.PDF_EDITOR.IMAGE_ERROR');
      return;
    }
    this.lastSignature.set(signature);
    this.arm(signature, 'signature');
  }

  protected usePreviousSignature(): void {
    const signature = this.lastSignature();
    if (signature !== null) {
      this.arm(signature, 'signature');
    }
  }

  protected async download(): Promise<void> {
    const name = this.fileName();
    if (name === null) {
      return;
    }
    this.saving.set(true);
    this.saveFailed.set(false);
    this.downloaded.set(false);
    this.failedFields.set([]);
    const revision = this.store.snapshot();
    try {
      const result = await this.document.export({
        pages: this.store.pages(),
        items: this.store.items(),
        fields: this.store.changed(),
        flatten: this.flatten(),
      });
      downloadBlob(
        new Blob([result.bytes as BlobPart], { type: 'application/pdf' }),
        editedFileName(name, this.i18n.translate('TOOLS.PDF_EDITOR.FILE_SUFFIX')),
      );
      this.failedFields.set(result.failed);
      this.downloaded.set(true);
      // With a field missing from the copy, the work on screen is still the only complete one.
      if (result.failed.length === 0) {
        this.store.markSaved(revision);
      }
    } catch {
      this.saveFailed.set(true);
    } finally {
      this.saving.set(false);
    }
  }

  private arm(image: SizedImage, tool: 'image' | 'signature'): void {
    this.signing.set(false);
    this.notice.set(null);
    this.store.image.set({ ...image, signature: tool === 'signature' });
    this.store.tool.set(tool);
  }

  private async checkText(): Promise<void> {
    const found = await this.document.hasText().catch(() => false);
    if (!found && this.store.tool() === 'edit-text') {
      this.store.tool.set('select');
      this.notice.set('TOOLS.PDF_EDITOR.NO_TEXT');
    }
  }

  private async loadData(): Promise<void> {
    if (this.dataOptions() !== null) {
      return;
    }
    try {
      const response = await firstValueFrom(this.api.sender());
      const options = senderOptions(response.data);
      this.dataOptions.set(options);
      this.store.prefill.set(options[0]?.value ?? '');
    } catch {
      this.notice.set('TOOLS.PDF_EDITOR.DATA_ERROR');
    }
  }

  /** Drops what belongs to the document that was open. */
  private forget(): void {
    this.signed.set(false);
    this.notice.set(null);
    this.flatten.set(false);
    this.saveFailed.set(false);
    this.downloaded.set(false);
    this.failedFields.set([]);
    this.signing.set(false);
  }
}
