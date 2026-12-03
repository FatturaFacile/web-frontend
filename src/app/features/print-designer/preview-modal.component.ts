import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  model,
  OnDestroy,
  signal,
} from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import {
  PD_OUTPUT_FORMATS,
  PdDocumentLookup,
  PdOutputFormat,
  PrintDesignerApiService,
} from '@core';
import { TranslatePipe } from '@shared';
import { PdDesignerStore } from './pd.stores';
import { PdFeedbackComponent, PdViolationsComponent } from './pd-shared.components';
import { base64ToBlob, previewText } from './pd.util';

/** Live preview: the template rendered against a real invoice / delivery note or the sample data, as PDF, ZPL or ESC/POS. */
@Component({
  selector: 'app-pd-preview-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzButtonModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    PdFeedbackComponent,
    PdViolationsComponent,
    TranslatePipe,
  ],
  styleUrl: './print-designer.scss',
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'PRINTD.UI.preview.title' | translate"
      [nzWidth]="960"
      [nzFooter]="null"
      (nzOnCancel)="close()"
    >
      <ng-container *nzModalContent>
        <div class="pd-preview-bar">
          <label>
            <span>{{ 'PRINTD.UI.preview.source' | translate }}</span>
            <nz-select
              nzShowSearch
              nzAllowClear
              style="min-width: 280px"
              [nzServerSearch]="true"
              [ngModel]="documentId()"
              [nzPlaceHolder]="'PRINTD.UI.preview.sampleData' | translate"
              (nzOnSearch)="search($event)"
              (ngModelChange)="documentId.set($event)"
            >
              @for (doc of documents(); track doc.id) {
                <nz-option [nzValue]="doc.id" [nzLabel]="doc.label"></nz-option>
              }
            </nz-select>
          </label>
          <label>
            <span>{{ 'PRINTD.UI.preview.format' | translate }}</span>
            <nz-select
              style="width: 140px"
              [ngModel]="format()"
              (ngModelChange)="format.set($event)"
            >
              @for (kind of formats; track kind) {
                <nz-option
                  [nzValue]="kind"
                  [nzLabel]="'PRINTD.FORMAT.' + kind | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <button
            nz-button
            nzType="primary"
            type="button"
            [nzLoading]="store.previewing()"
            (click)="run()"
          >
            {{ 'PRINTD.UI.preview.render' | translate }}
          </button>
        </div>

        <app-pd-feedback
          [feedback]="store.feedback()"
          (closed)="store.clearFeedback()"
        ></app-pd-feedback>
        <app-pd-violations [violations]="store.violations()"></app-pd-violations>

        <nz-spin [nzSpinning]="store.previewing()">
          @if (store.preview(); as result) {
            <div class="pd-preview-meta">
              {{ result.language.toUpperCase() }} · {{ result.formats.currency }} ·
              {{ result.formats.date }} · {{ result.formats.number }} · {{ result.page_count }}
              {{ 'PRINTD.UI.preview.pages' | translate }}
            </div>
            @if (result.format === 'pdf' && pdfUrl(); as url) {
              <iframe
                class="pd-pdf"
                [src]="url"
                [title]="'PRINTD.UI.preview.pdfTitle' | translate"
              ></iframe>
            } @else {
              <pre class="pd-code" tabindex="0">{{ text() }}</pre>
            }
            <div class="pd-preview-actions">
              @if (result.format !== 'pdf') {
                <button nz-button type="button" (click)="copy()">
                  {{ 'PRINTD.UI.preview.copy' | translate }}
                </button>
              }
              <button nz-button type="button" (click)="download()">
                {{ 'PRINTD.UI.preview.download' | translate }}
              </button>
            </div>
          }
        </nz-spin>
      </ng-container>
    </nz-modal>
  `,
})
export class PreviewModalComponent implements OnDestroy {
  protected readonly store = inject(PdDesignerStore);
  private readonly api = inject(PrintDesignerApiService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly open = model(false);
  protected readonly formats = PD_OUTPUT_FORMATS;
  protected readonly documents = signal<PdDocumentLookup[]>([]);
  protected readonly documentId = signal<string | null>(null);
  protected readonly format = signal<PdOutputFormat>('pdf');
  protected readonly pdfUrl = signal<SafeResourceUrl | null>(null);
  private objectUrl: string | null = null;

  protected readonly text = computed(() => {
    const result = this.store.preview();
    return result === null || result.format === 'pdf'
      ? ''
      : previewText(result.encoding, result.content, result.format === 'escpos');
  });

  constructor() {
    effect(() => {
      const result = this.store.preview();
      this.release();
      if (result?.format === 'pdf') {
        this.objectUrl = URL.createObjectURL(base64ToBlob(result.content, result.mime_type));
        this.pdfUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl));
      }
    });
    effect(() => {
      if (this.open()) {
        this.format.set(this.store.draft().document_type === 'zpl_label' ? 'zpl' : 'pdf');
        void this.search('');
      }
    });
  }

  ngOnDestroy(): void {
    this.release();
  }

  protected async search(term: string): Promise<void> {
    try {
      const response = await firstValueFrom(
        this.api.lookupDocuments(this.store.draft().document_type, term),
      );
      this.documents.set(response.data);
    } catch {
      this.documents.set([]);
    }
  }

  protected async run(): Promise<void> {
    await this.store.runPreview({ document_id: this.documentId(), format: this.format() });
  }

  protected close(): void {
    this.open.set(false);
    this.store.clearPreview();
  }

  protected async copy(): Promise<void> {
    await navigator.clipboard.writeText(this.text());
  }

  protected download(): void {
    const result = this.store.preview();
    if (result === null) {
      return;
    }
    const blob =
      result.encoding === 'base64'
        ? base64ToBlob(result.content, result.mime_type)
        : new Blob([result.content], { type: result.mime_type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = result.filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  private release(): void {
    if (this.objectUrl !== null) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.pdfUrl.set(null);
  }
}
