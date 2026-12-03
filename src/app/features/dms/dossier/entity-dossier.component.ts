import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  DmsApiService,
  DmsDocumentResource,
  DmsDocumentVersionResource,
  DmsDossierSummary,
  DmsSearchParams,
  DmsSignatureState,
  DmsTagResource,
  I18nService,
  PermissionsService,
  SignatureRequestService,
} from '@core';
import { TranslatePipe } from '@shared';
import { downloadBlob } from '@shared/utils/download-blob';
import { SendForSignatureButtonComponent } from '../../e-signature/send-for-signature-button.component';
import { DocumentPreviewDrawerComponent } from './document-preview-drawer.component';
import { DocumentVersionDrawerComponent } from './document-version-drawer.component';
import { DossierUploadZoneComponent } from './dossier-upload-zone.component';
import {
  DMS_DOCUMENT_CATEGORIES,
  DMS_SIGNATURE_STATES,
  formatBytes,
  highlightSegments,
  ocrColor,
  signatureColor,
} from './dms-dossier.util';
import { StorageQuotaWidgetComponent } from './storage-quota-widget.component';

/** Module whose access decides who can upload into a dossier. */
const DMS_MODULE = 'documents';

/**
 * Digital dossier (fascicolo digitale) of a business record: drop it into any detail page as a tab or panel,
 * `<app-entity-dossier entityType="contact" [entityId]="customer.id" />`. It lists the documents linked to the record,
 * takes multi-file drag and drop uploads, searches inside the OCR text, shows the signature state and opens the version
 * history, the previewer and the electronic signature wizard (eIDAS / ZertES).
 */
@Component({
  selector: 'app-entity-dossier',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DocumentPreviewDrawerComponent,
    DocumentVersionDrawerComponent,
    DossierUploadZoneComponent,
    FormsModule,
    NzButtonModule,
    NzDatePickerModule,
    NzEmptyModule,
    NzIconModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    SendForSignatureButtonComponent,
    StorageQuotaWidgetComponent,
    TranslatePipe,
  ],
  template: `
    <div class="dossier" data-test="entity-dossier">
      @if (summary(); as s) {
        <div class="dossier-summary" data-test="dossier-summary">
          <nz-tag>{{ 'dmsDossier.summary.documents' | translate: { count: s.document_count } }}</nz-tag>
          <nz-tag>{{ size(s.total_bytes) }}</nz-tag>
          @if (s.signed_count > 0) {
            <nz-tag nzColor="success">{{ 'dmsDossier.summary.signed' | translate: { count: s.signed_count } }}</nz-tag>
          }
          @if (s.pending_signature_count > 0) {
            <nz-tag nzColor="processing">{{ 'dmsDossier.summary.pending' | translate: { count: s.pending_signature_count } }}</nz-tag>
          }
          @if (s.confidential_count > 0) {
            <nz-tag nzColor="gold"><span nz-icon nzType="lock"></span> {{ 'dmsDossier.summary.confidential' | translate: { count: s.confidential_count } }}</nz-tag>
          }
        </div>
      }

      @if (entityId(); as id) {
        @if (canWrite()) {
          <app-dossier-upload-zone
            [entityType]="entityType()"
            [entityId]="id"
            [tags]="tags()"
            (uploaded)="refresh()"
          />
        }
      } @else {
        <nz-empty [nzNotFoundContent]="'dmsDossier.saveFirst' | translate" />
      }

      @if (entityId()) {
        <div class="dossier-filters" data-test="dossier-filters">
          <div class="search-box">
            <input
              nz-input
              [(ngModel)]="query"
              [placeholder]="'dmsDossier.search.placeholder' | translate"
              (keyup.enter)="applyFilters()"
              data-test="dossier-search"
            />
            <button nz-button nzType="primary" type="button" data-test="dossier-search-button" (click)="applyFilters()">
              <span nz-icon nzType="search"></span>
            </button>
          </div>
          <nz-select [(ngModel)]="category" [nzPlaceHolder]="'dmsDossier.filter.category' | translate" nzAllowClear (ngModelChange)="applyFilters()">
            @for (value of categories(); track value) {
              <nz-option [nzValue]="value" [nzLabel]="categoryLabel(value)" />
            }
          </nz-select>
          <nz-select [(ngModel)]="signature" [nzPlaceHolder]="'dmsDossier.filter.signature' | translate" nzAllowClear (ngModelChange)="applyFilters()">
            @for (state of signatureStates; track state) {
              <nz-option [nzValue]="state" [nzLabel]="'dmsDossier.signature.' + state | translate" />
            }
          </nz-select>
          <nz-range-picker [(ngModel)]="range" (ngModelChange)="applyFilters()" />
        </div>

        <nz-spin [nzSpinning]="loading()">
          <nz-table
            #table
            [nzData]="documents()"
            [nzFrontPagination]="false"
            [nzTotal]="total()"
            [nzPageIndex]="page()"
            [nzPageSize]="pageSize"
            nzSize="small"
            (nzPageIndexChange)="changePage($event)"
          >
            <thead>
              <tr>
                <th>{{ 'dmsDossier.column.title' | translate }}</th>
                <th>{{ 'dmsDossier.column.category' | translate }}</th>
                <th>{{ 'dmsDossier.column.signature' | translate }}</th>
                <th>{{ 'dmsDossier.column.version' | translate }}</th>
                <th>{{ 'dmsDossier.column.size' | translate }}</th>
                <th>{{ 'dmsDossier.column.updated' | translate }}</th>
                <th>{{ 'dmsDossier.column.actions' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (document of table.data; track document.id) {
                <tr [attr.data-document]="document.id">
                  <td>
                    <button type="button" nz-button nzType="link" class="doc-title" (click)="openPreview(document)">{{ document.title }}</button>
                    @if (document.is_confidential) {
                      <nz-tag nzColor="gold" data-test="confidential-badge"><span nz-icon nzType="lock"></span> {{ 'dmsDossier.confidential' | translate }}</nz-tag>
                    }
                    @if (document.source === 'mobile_camera') {
                      <nz-tag>{{ 'dmsDossier.source.mobile_camera' | translate }}</nz-tag>
                    }
                    @if (document.snippet; as snippet) {
                      <div class="snippet" data-test="snippet">
                        @for (part of segments(snippet); track $index) {
                          @if (part.mark) {
                            <mark>{{ part.text }}</mark>
                          } @else {
                            {{ part.text }}
                          }
                        }
                      </div>
                    }
                  </td>
                  <td>{{ document.document_type ? categoryLabel(document.document_type) : '—' }}</td>
                  <td>
                    @if (document.signature; as sig) {
                      @if (sig.status !== 'none') {
                        <nz-tag [nzColor]="signatureColor(sig.status)" data-test="signature-badge">
                          {{ 'dmsDossier.signature.' + sig.status | translate }}
                          @if (sig.level) { · {{ sig.level }} }
                        </nz-tag>
                      } @else {
                        <span class="muted">—</span>
                      }
                    }
                  </td>
                  <td>
                    v{{ document.current_version }}
                    @if (document.latest_version?.ocr_status; as ocr) {
                      <nz-tag [nzColor]="ocrColor(ocr)">OCR</nz-tag>
                    }
                  </td>
                  <td>{{ size(document.latest_version?.size) }}</td>
                  <td>{{ document.updated_at | date: 'short' }}</td>
                  <td class="actions">
                    <button nz-button nzSize="small" type="button" (click)="openPreview(document)">{{ 'dmsDossier.action.preview' | translate }}</button>
                    <button nz-button nzSize="small" type="button" data-test="open-versions" (click)="openVersions(document)">{{ 'dmsDossier.action.versions' | translate }}</button>
                    <button nz-button nzSize="small" type="button" (click)="download(document)">{{ 'dmsDossier.action.download' | translate }}</button>
                    <app-send-for-signature-button
                      signableType="document"
                      [signableId]="document.id"
                      [label]="document.title"
                    />
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="7"><nz-empty [nzNotFoundContent]="'dmsDossier.empty' | translate" /></td></tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      }

      <app-storage-quota-widget #quota />
      <app-document-preview-drawer [document]="previewing()" [versionId]="previewVersionId()" (closed)="closePreview()" />
      <app-document-version-drawer
        [document]="versioning()"
        (closed)="versioning.set(null)"
        (changed)="refresh()"
        (previewRequested)="previewVersion($event)"
      />
    </div>
  `,
  styles: `
    .dossier-summary { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 12px; }
    .dossier-filters { display: flex; flex-wrap: wrap; gap: 12px; margin: 16px 0; align-items: center; }
    .search-box { display: flex; gap: 8px; width: 340px; }
    .dossier-filters nz-select { min-width: 180px; }
    .doc-title { font-weight: 500; padding-inline: 0; }
    .snippet { color: var(--ant-color-text-secondary, #8c8c8c); font-size: 12px; margin-top: 4px; }
    .actions { display: flex; flex-wrap: wrap; gap: 6px; }
    .muted { color: var(--ant-color-text-quaternary, #bfbfbf); }
  `,
})
export class EntityDossierComponent {
  /** Alias of the record type: contact, supplier, sales_order, project, employee, quote, invoice... */
  readonly entityType = input.required<string>();
  /** Id of the record; null while a new record is not saved yet. */
  readonly entityId = input.required<string | null>();

  private readonly api = inject(DmsApiService);
  private readonly permissions = inject(PermissionsService);
  private readonly i18n = inject(I18nService);
  private readonly signatureRequests = inject(SignatureRequestService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly quota = viewChild(StorageQuotaWidgetComponent);

  protected readonly signatureStates = DMS_SIGNATURE_STATES.filter((state) => state !== 'cancelled');
  protected readonly pageSize = 10;
  protected readonly canWrite = computed(() => this.permissions.canWrite(DMS_MODULE));
  protected readonly documents = signal<DmsDocumentResource[]>([]);
  protected readonly summary = signal<DmsDossierSummary | null>(null);
  protected readonly tags = signal<DmsTagResource[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly loading = signal(false);
  protected readonly previewing = signal<DmsDocumentResource | null>(null);
  protected readonly previewVersionId = signal<string | null>(null);
  protected readonly versioning = signal<DmsDocumentResource | null>(null);
  protected readonly categories = computed(() => {
    const seen = new Set<string>([...DMS_DOCUMENT_CATEGORIES, ...Object.keys(this.summary()?.by_type ?? {})]);
    seen.delete('other');
    return [...seen, 'other'];
  });

  protected query = '';
  protected category: string | null = null;
  protected signature: DmsSignatureState | null = null;
  protected range: Date[] = [];

  protected readonly signatureColor = signatureColor;
  protected readonly ocrColor = ocrColor;

  constructor() {
    this.api
      .getTags()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (response) => this.tags.set(response.data), error: () => this.tags.set([]) });

    // A signature request sent from the wizard changes the signature state of a document: read the list again.
    let signaturesSeen = this.signatureRequests.created();
    effect(() => {
      const created = this.signatureRequests.created();
      if (created !== signaturesSeen) {
        signaturesSeen = created;
        untracked(() => this.refresh());
      }
    });

    effect(() => {
      // A different record starts from the first page with clean filters.
      this.entityType();
      this.entityId();
      this.page.set(1);
      this.refresh();
    });
  }

  /** Loads the documents and the summary again (after an upload, a new version or a signature). */
  refresh(): void {
    const id = this.entityId();
    if (id === null) {
      this.documents.set([]);
      this.summary.set(null);
      return;
    }

    this.loading.set(true);
    this.api
      .getDossierDocuments(this.entityType(), id, this.params())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.documents.set(response.data);
          this.total.set(response.meta.total);
          this.loading.set(false);
        },
        error: () => {
          this.documents.set([]);
          this.loading.set(false);
        },
      });
    this.api
      .getDossierSummary(this.entityType(), id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (response) => this.summary.set(response.data), error: () => this.summary.set(null) });
    this.quota()?.refresh();
  }

  protected applyFilters(): void {
    this.page.set(1);
    this.refresh();
  }

  protected changePage(page: number): void {
    this.page.set(page);
    this.refresh();
  }

  protected categoryLabel(value: string): string {
    return (DMS_DOCUMENT_CATEGORIES as readonly string[]).includes(value)
      ? this.i18n.instant(`dmsDossier.category.${value}`)
      : value;
  }

  protected segments(snippet: NonNullable<DmsDocumentResource['snippet']>): { text: string; mark: boolean }[] {
    return highlightSegments(snippet);
  }

  protected size(bytes: number | null | undefined): string {
    return formatBytes(bytes);
  }

  protected openPreview(document: DmsDocumentResource): void {
    this.previewVersionId.set(null);
    this.previewing.set(document);
  }

  protected previewVersion(version: DmsDocumentVersionResource): void {
    const document = this.versioning();
    if (document !== null) {
      this.previewVersionId.set(version.id);
      this.previewing.set(document);
    }
  }

  protected closePreview(): void {
    this.previewing.set(null);
    this.previewVersionId.set(null);
  }

  protected openVersions(document: DmsDocumentResource): void {
    this.versioning.set(document);
  }

  protected download(document: DmsDocumentResource): void {
    const version = document.latest_version;
    if (version === undefined) {
      return;
    }
    this.api.downloadVersion(document.id, version.id).subscribe((blob) => downloadBlob(blob, version.original_name));
  }

  private params(): DmsSearchParams {
    const [from, to] = this.range;
    return {
      q: this.query.trim() || undefined,
      document_type: this.category ?? undefined,
      signature_status: this.signature ?? undefined,
      date_from: from ? this.isoDate(from) : undefined,
      date_to: to ? this.isoDate(to) : undefined,
      page: this.page(),
      per_page: this.pageSize,
    };
  }

  private isoDate(date: Date): string {
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const day = `${date.getDate()}`.padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  }
}
