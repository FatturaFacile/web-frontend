import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  DmsApiService,
  DmsDocumentResource,
  DmsDocumentVersionResource,
  DmsSearchParams,
  DmsSearchSnippet,
  DmsSignatureState,
  DmsTagResource,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { downloadBlob } from '@shared/utils/download-blob';
import { DocumentPreviewDrawerComponent } from './document-preview-drawer.component';
import { DocumentVersionDrawerComponent } from './document-version-drawer.component';
import {
  DMS_DOCUMENT_CATEGORIES,
  DMS_DOSSIER_ENTITY_TYPES,
  DMS_SIGNATURE_STATES,
  DMS_SOURCES,
  formatBytes,
  highlightSegments,
  ocrColor,
  signatureColor,
} from './dms-dossier.util';
import { StorageQuotaWidgetComponent } from './storage-quota-widget.component';

/**
 * Central DMS explorer: instant full-text search over every document the user may open, inside the OCR text and the
 * metadata, with excerpts, the records each document belongs to and filters (record type, category, tags, dates,
 * signature state, origin).
 */
@Component({
  selector: 'app-dms-explorer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DocumentPreviewDrawerComponent,
    DocumentVersionDrawerComponent,
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzEmptyModule,
    NzIconModule,
    NzInputModule,
    NzPaginationModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    PageHeaderComponent,
    StorageQuotaWidgetComponent,
    TranslatePipe,
  ],
  template: `
    <app-page-header [title]="'dmsDossier.explorer.title' | translate" [subtitle]="'dmsDossier.explorer.subtitle' | translate" />

    <nz-card class="explorer-search">
      <div class="explorer-top">
        <div class="explorer-query">
          <input
            nz-input
            nzSize="large"
            [(ngModel)]="query"
            [placeholder]="'dmsDossier.search.placeholder' | translate"
            (keyup.enter)="search()"
            data-test="explorer-search"
          />
          <button nz-button nzType="primary" nzSize="large" type="button" data-test="explorer-search-button" (click)="search()">
            <span nz-icon nzType="search"></span>
          </button>
        </div>
        <app-storage-quota-widget />
      </div>

      <div class="explorer-filters" data-test="explorer-filters">
        <nz-select [(ngModel)]="entityType" [nzPlaceHolder]="'dmsDossier.filter.entityType' | translate" nzAllowClear (ngModelChange)="search()">
          @for (type of entityTypes; track type) {
            <nz-option [nzValue]="type" [nzLabel]="'dmsDossier.entity.' + type | translate" />
          }
        </nz-select>
        <nz-select [(ngModel)]="category" [nzPlaceHolder]="'dmsDossier.filter.category' | translate" nzAllowClear (ngModelChange)="search()">
          @for (value of categories; track value) {
            <nz-option [nzValue]="value" [nzLabel]="'dmsDossier.category.' + value | translate" />
          }
        </nz-select>
        <nz-select nzMode="multiple" [(ngModel)]="tagNames" [nzPlaceHolder]="'dmsDossier.filter.tags' | translate" (ngModelChange)="search()">
          @for (tag of tags(); track tag.id) {
            <nz-option [nzValue]="tag.name" [nzLabel]="tag.name" />
          }
        </nz-select>
        <nz-select [(ngModel)]="signature" [nzPlaceHolder]="'dmsDossier.filter.signature' | translate" nzAllowClear (ngModelChange)="search()">
          @for (state of signatureStates; track state) {
            <nz-option [nzValue]="state" [nzLabel]="'dmsDossier.signature.' + state | translate" />
          }
        </nz-select>
        <nz-select [(ngModel)]="source" [nzPlaceHolder]="'dmsDossier.filter.source' | translate" nzAllowClear (ngModelChange)="search()">
          @for (value of sources; track value) {
            <nz-option [nzValue]="value" [nzLabel]="'dmsDossier.source.' + value | translate" />
          }
        </nz-select>
        <nz-range-picker [(ngModel)]="range" (ngModelChange)="search()" />
      </div>
    </nz-card>

    <nz-spin [nzSpinning]="loading()">
      @for (document of documents(); track document.id) {
        <nz-card class="explorer-result" [attr.data-document]="document.id" nzSize="small">
          <div class="result-head">
            <button type="button" nz-button nzType="link" class="result-title" (click)="preview.set(document)">{{ document.title }}</button>
            <span class="result-badges">
              @if (document.is_confidential) {
                <nz-tag nzColor="gold"><span nz-icon nzType="lock"></span> {{ 'dmsDossier.confidential' | translate }}</nz-tag>
              }
              @if (document.signature; as sig) {
                @if (sig.status !== 'none') {
                  <nz-tag [nzColor]="signatureColor(sig.status)">{{ 'dmsDossier.signature.' + sig.status | translate }}</nz-tag>
                }
              }
              @if (document.latest_version?.ocr_status; as ocr) {
                <nz-tag [nzColor]="ocrColor(ocr)">OCR: {{ 'dmsDossier.ocr.' + ocr | translate }}</nz-tag>
              }
            </span>
          </div>
          @if (document.snippet; as snippet) {
            <p class="result-snippet" data-test="result-snippet">
              <nz-tag>{{ 'dmsDossier.snippet.' + snippet.source | translate }}</nz-tag>
              @for (part of segments(snippet); track $index) {
                @if (part.mark) {
                  <mark>{{ part.text }}</mark>
                } @else {
                  {{ part.text }}
                }
              }
            </p>
          }
          <div class="result-meta">
            @for (link of document.link_labels ?? []; track link.id) {
              <nz-tag nzColor="blue" data-test="entity-badge">
                {{ 'dmsDossier.entity.' + link.linkable_type | translate }}{{ link.label ? ': ' + link.label : '' }}
              </nz-tag>
            }
            @for (tag of document.tags ?? []; track tag.id) {
              <nz-tag>{{ tag.name }}</nz-tag>
            }
            <span>{{ size(document.latest_version?.size) }} · v{{ document.current_version }} · {{ document.updated_at | date: 'short' }}</span>
          </div>
          <div class="result-actions">
            <button nz-button nzSize="small" type="button" (click)="preview.set(document)">{{ 'dmsDossier.action.preview' | translate }}</button>
            <button nz-button nzSize="small" type="button" (click)="versioning.set(document)">{{ 'dmsDossier.action.versions' | translate }}</button>
            <button nz-button nzSize="small" type="button" (click)="download(document)">{{ 'dmsDossier.action.download' | translate }}</button>
          </div>
        </nz-card>
      } @empty {
        @if (!loading()) {
          <nz-empty [nzNotFoundContent]="'dmsDossier.explorer.empty' | translate" />
        }
      }
    </nz-spin>

    @if (total() > pageSize) {
      <nz-pagination
        class="explorer-pagination"
        [nzPageIndex]="page()"
        [nzPageSize]="pageSize"
        [nzTotal]="total()"
        (nzPageIndexChange)="changePage($event)"
      />
    }

    <app-document-preview-drawer [document]="preview()" [versionId]="previewVersionId()" (closed)="closePreview()" />
    <app-document-version-drawer
      [document]="versioning()"
      (closed)="versioning.set(null)"
      (changed)="reload()"
      (previewRequested)="previewVersion($event)"
    />
  `,
  styles: `
    .explorer-top { display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start; }
    .explorer-query { display: flex; gap: 8px; flex: 1; min-width: 320px; }
    .explorer-filters { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 16px; }
    .explorer-filters nz-select { min-width: 190px; }
    .explorer-result { margin-top: 12px; }
    .result-head { display: flex; justify-content: space-between; gap: 12px; }
    .result-title { font-weight: 600; font-size: 15px; padding-inline: 0; }
    .result-snippet { margin: 8px 0 4px; color: var(--ant-color-text-secondary, #595959); }
    .result-meta { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; color: var(--ant-color-text-secondary, #8c8c8c); font-size: 12px; }
    .result-actions { display: flex; gap: 8px; margin-top: 8px; }
    .explorer-pagination { margin-top: 16px; text-align: right; }
  `,
})
export class DmsExplorerComponent implements OnInit {
  private readonly api = inject(DmsApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly entityTypes = DMS_DOSSIER_ENTITY_TYPES;
  protected readonly categories = DMS_DOCUMENT_CATEGORIES;
  protected readonly signatureStates = DMS_SIGNATURE_STATES.filter((state) => state !== 'cancelled');
  protected readonly sources = DMS_SOURCES;
  protected readonly pageSize = 10;
  protected readonly documents = signal<DmsDocumentResource[]>([]);
  protected readonly tags = signal<DmsTagResource[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly loading = signal(false);
  protected readonly preview = signal<DmsDocumentResource | null>(null);
  protected readonly previewVersionId = signal<string | null>(null);
  protected readonly versioning = signal<DmsDocumentResource | null>(null);

  protected query = '';
  protected entityType: string | null = null;
  protected category: string | null = null;
  protected tagNames: string[] = [];
  protected signature: DmsSignatureState | null = null;
  protected source: string | null = null;
  protected range: Date[] = [];

  protected readonly signatureColor = signatureColor;
  protected readonly ocrColor = ocrColor;

  ngOnInit(): void {
    this.api
      .getTags()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (response) => this.tags.set(response.data), error: () => this.tags.set([]) });
    this.reload();
  }

  /** A new search starts from the first page. */
  protected search(): void {
    this.page.set(1);
    this.reload();
  }

  protected changePage(page: number): void {
    this.page.set(page);
    this.reload();
  }

  protected reload(): void {
    this.loading.set(true);
    this.api
      .searchDocuments(this.params())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.documents.set(response.data);
          this.total.set(response.meta.total);
          this.loading.set(false);
        },
        error: () => {
          this.documents.set([]);
          this.total.set(0);
          this.loading.set(false);
        },
      });
  }

  protected segments(snippet: DmsSearchSnippet): { text: string; mark: boolean }[] {
    return highlightSegments(snippet);
  }

  protected size(bytes: number | null | undefined): string {
    return formatBytes(bytes);
  }

  protected previewVersion(version: DmsDocumentVersionResource): void {
    const document = this.versioning();
    if (document !== null) {
      this.previewVersionId.set(version.id);
      this.preview.set(document);
    }
  }

  protected closePreview(): void {
    this.preview.set(null);
    this.previewVersionId.set(null);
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
      linkable_type: this.entityType ?? undefined,
      document_type: this.category ?? undefined,
      tags: this.tagNames.length > 0 ? this.tagNames : undefined,
      signature_status: this.signature ?? undefined,
      source: this.source ?? undefined,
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
