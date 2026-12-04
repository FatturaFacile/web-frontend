import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { NzUploadFile, NzUploadModule } from 'ng-zorro-antd/upload';
import { catchError, of } from 'rxjs';
import {
  PLM_DOCUMENT_CATEGORIES,
  PLM_DOCUMENT_STATUSES,
  PlmApiService,
  PlmDocument,
  PlmDocumentCategory,
  PlmDocumentComparison,
  PlmDocumentStatus,
  PlmDocumentVersion,
  PlmItemRevision,
  PlmOption,
  TranslateService,
} from '@core';
import { IconActionDirective, ModalActionsDirective, PageHeaderComponent, TranslatePipe } from '@shared';
import { apiErrorText, blankToNull, DOCUMENT_STATUS_COLORS, formatBytes } from './plm.util';

/** Technical document vault: drawings, datasheets and certificates per item and revision, versioned and approved. */
@Component({
  selector: 'app-plm-documents',
  styleUrl: './plm.scss',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    IconActionDirective,
    ModalActionsDirective,
    PageHeaderComponent,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzEmptyModule,
    NzFormModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    NzTimelineModule,
    NzUploadModule,
  ],
  template: `
    <app-page-header [title]="'PAGE_TITLE.PLM_DOCUMENTS' | translate" [subtitle]="'PLM.DOC_COMPARE' | translate">
      <a nz-button routerLink="/plm/revisions">{{ 'NAV.PLM_REVISIONS' | translate }}</a>
      <button nz-button nzType="primary" (click)="openCreate()" appIconAction="create"></button>
    </app-page-header>

    <div class="toolbar">
      <input nz-input style="width: 260px" [ngModel]="search()" (ngModelChange)="search.set($event)" (keyup.enter)="load()" [placeholder]="'PLM.DOC_SEARCH' | translate" />
      <nz-select style="width: 200px" nzAllowClear [ngModel]="categoryFilter()" (ngModelChange)="categoryFilter.set($event); load()" [nzPlaceHolder]="'PLM.DOC_CATEGORY' | translate">
        @for (category of categories; track category) {
          <nz-option [nzValue]="category" [nzLabel]="categoryLabel(category) | translate"></nz-option>
        }
      </nz-select>
      <nz-select style="width: 200px" nzAllowClear [ngModel]="statusFilter()" (ngModelChange)="statusFilter.set($event); load()" [nzPlaceHolder]="'PLM.DOC_STATUS' | translate">
        @for (status of statuses; track status) {
          <nz-option [nzValue]="status" [nzLabel]="statusLabel(status) | translate"></nz-option>
        }
      </nz-select>
    </div>

    <nz-card class="main-card">
      <nz-table #table [nzData]="documents()" [nzLoading]="loading()" nzSize="small" [nzPageSize]="25">
        <thead>
          <tr>
            <th>{{ 'PLM.DOC_CODE' | translate }}</th>
            <th>{{ 'PLM.DOC_TITLE' | translate }}</th>
            <th>{{ 'PLM.DOC_ITEM' | translate }}</th>
            <th>{{ 'PLM.DOC_REVISION' | translate }}</th>
            <th>{{ 'PLM.DOC_CATEGORY' | translate }}</th>
            <th>{{ 'PLM.DOC_VERSION' | translate }}</th>
            <th>{{ 'PLM.DOC_STATUS' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr>
              <td>{{ row.code }}</td>
              <td>{{ row.title }}</td>
              <td>{{ row.item?.item_code }}</td>
              <td>{{ row.revision?.revision ?? '' }}</td>
              <td>{{ categoryLabel(row.category) | translate }}</td>
              <td>v{{ row.current_version }}</td>
              <td>
                <nz-tag [nzColor]="statusColor(row.status)">{{ statusLabel(row.status) | translate }}</nz-tag>
              </td>
              <td>
                <button nz-button nzType="text" type="button" (click)="open(row)">{{ 'PLM.DOC_VERSIONS' | translate }}</button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!loading() && documents().length === 0) {
        <nz-empty [nzNotFoundContent]="'PLM.DOC_EMPTY' | translate"></nz-empty>
      }
    </nz-card>

    <nz-card class="main-card" [nzTitle]="'PLM.DOC_COMPARE' | translate">
      <div class="toolbar">
        <nz-select style="width: 260px" nzShowSearch [ngModel]="compareItemId()" (ngModelChange)="pickCompareItem($event)" [nzPlaceHolder]="'PLM.DOC_ITEM' | translate">
          @for (item of items(); track item.id) {
            <nz-option [nzValue]="item.id" [nzLabel]="item.label"></nz-option>
          }
        </nz-select>
        <nz-select style="width: 180px" [ngModel]="compareFrom()" (ngModelChange)="compareFrom.set($event)" [nzPlaceHolder]="'PLM.DOC_COMPARE_FROM' | translate">
          @for (revision of compareRevisions(); track revision.id) {
            <nz-option [nzValue]="revision.id" [nzLabel]="revision.revision"></nz-option>
          }
        </nz-select>
        <nz-select style="width: 180px" [ngModel]="compareTo()" (ngModelChange)="compareTo.set($event)" [nzPlaceHolder]="'PLM.DOC_COMPARE_TO' | translate">
          @for (revision of compareRevisions(); track revision.id) {
            <nz-option [nzValue]="revision.id" [nzLabel]="revision.revision"></nz-option>
          }
        </nz-select>
        <button nz-button nzType="primary" type="button" [disabled]="!compareFrom() || !compareTo()" (click)="compare()">{{ 'PLM.DOC_COMPARE_RUN' | translate }}</button>
      </div>
      @if (comparison(); as diff) {
        <div class="compare-grid">
          @for (group of comparisonGroups(); track group.key) {
            <div>
              <h4>{{ group.label | translate }} ({{ group.rows.length }})</h4>
              @for (row of group.rows; track row.code) {
                <nz-tag [nzColor]="group.color">{{ row.code }} {{ row.title }}</nz-tag>
              }
            </div>
          }
        </div>
        @if (diff.changed.length > 0) {
          <div>
            <h4>{{ 'PLM.DOC_COMPARE_CHANGED' | translate }}</h4>
            @for (row of diff.changed; track row.code) {
              <p>{{ row.code }}: v{{ row.from.version }} → v{{ row.to.version }}</p>
            }
          </div>
        }
      }
    </nz-card>

    <nz-modal appModalActions [(nzVisible)]="createVisible" [nzTitle]="'PLM.DOC_NEW' | translate" (nzOnCancel)="createVisible.set(false)" (nzOnOk)="create()" okAction="save" [nzOkDisabled]="form.invalid || !file()">
      <ng-container *nzModalContent>
        <form nz-form [formGroup]="form" nzLayout="vertical">
          <nz-form-item>
            <nz-form-label nzRequired>{{ 'PLM.DOC_ITEM' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-select formControlName="mfg_item_id" nzShowSearch (ngModelChange)="loadRevisionOptions($event)">
                @for (item of items(); track item.id) {
                  <nz-option [nzValue]="item.id" [nzLabel]="item.label"></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label>{{ 'PLM.DOC_REVISION' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-select formControlName="revision_id" nzAllowClear [nzPlaceHolder]="'PLM.DOC_NO_REVISION' | translate">
                @for (revision of draftRevisions(); track revision.id) {
                  <nz-option [nzValue]="revision.id" [nzLabel]="revision.revision"></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <div class="form-row">
            <nz-form-item>
              <nz-form-label nzRequired nzFor="doc-code">{{ 'PLM.DOC_CODE' | translate }}</nz-form-label>
              <nz-form-control><input nz-input id="doc-code" formControlName="code" maxlength="60" /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'PLM.DOC_CATEGORY' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="category">
                  @for (category of categories; track category) {
                    <nz-option [nzValue]="category" [nzLabel]="categoryLabel(category) | translate"></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
          </div>
          <nz-form-item>
            <nz-form-label nzRequired nzFor="doc-title">{{ 'PLM.DOC_TITLE' | translate }}</nz-form-label>
            <nz-form-control><input nz-input id="doc-title" formControlName="title" maxlength="190" /></nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="doc-description">{{ 'PLM.DOC_DESCRIPTION' | translate }}</nz-form-label>
            <nz-form-control><textarea nz-input id="doc-description" rows="2" formControlName="description" maxlength="5000"></textarea></nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired>{{ 'PLM.DOC_FILE' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-upload nzType="drag" [nzBeforeUpload]="pickFile" [nzShowUploadList]="false">
                <p class="upload-hint">{{ file()?.name ?? ('PLM.DOC_DRAG_HINT' | translate) }}</p>
              </nz-upload>
            </nz-form-control>
          </nz-form-item>
        </form>
      </ng-container>
    </nz-modal>

    <nz-drawer [nzVisible]="selected() !== null" [nzWidth]="720" [nzTitle]="selected()?.code ?? ''" (nzOnClose)="closeDrawer()">
      <ng-container *nzDrawerContent>
        @if (selected(); as doc) {
          <p>
            <strong>{{ doc.title }}</strong>
            <nz-tag [nzColor]="statusColor(doc.status)">{{ statusLabel(doc.status) | translate }}</nz-tag>
            <nz-tag>{{ categoryLabel(doc.category) | translate }}</nz-tag>
          </p>
          @if (doc.revision && doc.revision.status !== 'draft') {
            <p class="muted">{{ 'PLM.DOC_REVISION_LOCKED' | translate }}</p>
          }
          <div class="row-actions">
            @if (doc.status === 'draft') {
              <button nz-button type="button" (click)="submit(doc)">{{ 'PLM.DOC_SUBMIT' | translate }}</button>
            }
            @if (doc.status === 'in_review') {
              <button nz-button nzType="primary" type="button" (click)="openDecision(doc, 'approve')">{{ 'PLM.DOC_APPROVE' | translate }}</button>
              <button nz-button nzDanger type="button" (click)="openDecision(doc, 'reject')">{{ 'PLM.DOC_REJECT' | translate }}</button>
            }
            @if (doc.status === 'approved') {
              <button nz-button type="button" nz-popconfirm [nzPopconfirmTitle]="'PLM.DOC_OBSOLETE' | translate" (nzOnConfirm)="obsolete(doc)">{{ 'PLM.DOC_OBSOLETE' | translate }}</button>
            }
            @if (doc.status === 'draft' || doc.status === 'approved') {
              <nz-upload [nzBeforeUpload]="pickVersionFile" [nzShowUploadList]="false">
                <button nz-button type="button">{{ 'PLM.DOC_UPLOAD_VERSION' | translate }}</button>
              </nz-upload>
            }
            @if (doc.status === 'draft') {
              <button nz-button nzDanger type="button" nz-popconfirm [nzPopconfirmTitle]="'PLM.DOC_DELETE_CONFIRM' | translate" (nzOnConfirm)="remove(doc)">{{ 'PLM.DOC_DELETE' | translate }}</button>
            }
          </div>

          <nz-table #versionsTable [nzData]="doc.versions ?? []" nzSize="small" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'PLM.DOC_VERSION' | translate }}</th>
                <th>{{ 'PLM.DOC_FILE' | translate }}</th>
                <th>{{ 'PLM.DOC_SIZE' | translate }}</th>
                <th>{{ 'PLM.DOC_CHECKSUM' | translate }}</th>
                <th>{{ 'PLM.DOC_CHANGE_NOTE' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (version of versionsTable.data; track version.version) {
                <tr>
                  <td>v{{ version.version }}</td>
                  <td>{{ version.file_name }}</td>
                  <td>{{ size(version) }}</td>
                  <td class="mono" [title]="version.checksum_sha256">{{ version.checksum_sha256.slice(0, 12) }}…</td>
                  <td>{{ version.change_note ?? '' }}</td>
                  <td>
                    <div class="row-actions">
                      <button nz-button nzType="text" type="button" (click)="download(doc, version)">{{ 'PLM.DOC_DOWNLOAD' | translate }}</button>
                      <button nz-button nzType="text" type="button" (click)="preview(doc, version)">{{ 'PLM.DOC_PREVIEW' | translate }}</button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>

          <h4>{{ 'PLM.DOC_AUDIT' | translate }}</h4>
          <nz-timeline>
            @for (entry of doc.audit_trail; track $index) {
              <nz-timeline-item>
                {{ eventLabel(entry.event) | translate }} · {{ entry.at }}
                @if (entry.comment) {
                  <div class="muted">{{ entry.comment }}</div>
                }
              </nz-timeline-item>
            }
          </nz-timeline>
        }
      </ng-container>
    </nz-drawer>

    <nz-modal appModalActions [(nzVisible)]="decisionVisible" [nzTitle]="'PLM.DOC_COMMENT' | translate" (nzOnCancel)="decisionVisible.set(false)" (nzOnOk)="decide()" okAction="save" [nzOkDisabled]="decisionKind() === 'reject' && comment().trim() === ''">
      <ng-container *nzModalContent>
        <textarea nz-input rows="3" maxlength="2000" [ngModel]="comment()" (ngModelChange)="comment.set($event)" [placeholder]="(decisionKind() === 'reject' ? 'PLM.DOC_COMMENT_REQUIRED' : 'PLM.DOC_COMMENT') | translate"></textarea>
      </ng-container>
    </nz-modal>

    <nz-modal [nzVisible]="previewUrl() !== null || previewImage() !== null" [nzWidth]="900" [nzFooter]="null" [nzTitle]="'PLM.DOC_PREVIEW' | translate" (nzOnCancel)="closePreview()">
      <ng-container *nzModalContent>
        @if (previewUrl(); as url) {
          <iframe class="doc-preview" [src]="url"></iframe>
        }
        @if (previewImage(); as image) {
          <img class="doc-preview" [src]="image" alt="" />
        }
      </ng-container>
    </nz-modal>
  `,
})
export class PlmDocumentsComponent implements OnInit, OnDestroy {
  private readonly api = inject(PlmApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly categories = PLM_DOCUMENT_CATEGORIES;
  readonly statuses = PLM_DOCUMENT_STATUSES;
  readonly documents = signal<PlmDocument[]>([]);
  readonly items = signal<PlmOption[]>([]);
  readonly revisions = signal<PlmItemRevision[]>([]);
  readonly draftRevisions = computed(() => this.revisions().filter((revision) => revision.status === 'draft'));
  readonly loading = signal(false);
  readonly search = signal('');
  readonly categoryFilter = signal<PlmDocumentCategory | null>(null);
  readonly statusFilter = signal<PlmDocumentStatus | null>(null);
  readonly createVisible = signal(false);
  readonly file = signal<File | null>(null);
  readonly selected = signal<PlmDocument | null>(null);
  readonly decisionVisible = signal(false);
  readonly decisionKind = signal<'approve' | 'reject'>('approve');
  readonly comment = signal('');
  readonly previewUrl = signal<SafeResourceUrl | null>(null);
  readonly previewImage = signal<string | null>(null);
  readonly compareItemId = signal<string | null>(null);
  readonly compareRevisions = signal<PlmItemRevision[]>([]);
  readonly compareFrom = signal<string | null>(null);
  readonly compareTo = signal<string | null>(null);
  readonly comparison = signal<PlmDocumentComparison | null>(null);
  readonly comparisonGroups = computed(() => {
    const diff = this.comparison();
    return diff
      ? [
          { key: 'added', label: 'PLM.DOC_COMPARE_ADDED', color: 'green', rows: diff.added },
          { key: 'removed', label: 'PLM.DOC_COMPARE_REMOVED', color: 'red', rows: diff.removed },
          { key: 'unchanged', label: 'PLM.DOC_COMPARE_UNCHANGED', color: 'default', rows: diff.unchanged },
        ]
      : [];
  });

  private versionFile: File | null = null;
  private objectUrl: string | null = null;

  readonly form = this.fb.group({
    mfg_item_id: ['', [Validators.required]],
    revision_id: [''],
    code: ['', [Validators.required]],
    category: ['drawing' as PlmDocumentCategory, [Validators.required]],
    title: ['', [Validators.required]],
    description: [''],
  });

  readonly pickFile = (file: NzUploadFile): boolean => {
    this.file.set(file as unknown as File);
    return false;
  };

  readonly pickVersionFile = (file: NzUploadFile): boolean => {
    this.versionFile = file as unknown as File;
    this.uploadVersion();
    return false;
  };

  ngOnInit(): void {
    this.load();
    this.api
      .getItemOptions()
      .pipe(catchError(() => of([])))
      .subscribe((items) => this.items.set(items));
  }

  ngOnDestroy(): void {
    this.releaseObjectUrl();
  }

  load(): void {
    this.loading.set(true);
    this.api
      .getDocuments({ category: this.categoryFilter() ?? undefined, status: this.statusFilter() ?? undefined, search: this.search(), per_page: 100 })
      .subscribe({
        next: (response) => {
          this.documents.set(response.data);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.message.error(this.translate.instant('PLM.ACTION_ERROR'));
        },
      });
  }

  categoryLabel(category: string): string {
    return `PLM.DOC_CAT_${category.toUpperCase()}`;
  }

  statusLabel(status: string): string {
    return `PLM.DOC_ST_${status.toUpperCase()}`;
  }

  eventLabel(event: string): string {
    return `PLM.DOC_EV_${event.toUpperCase()}`;
  }

  statusColor(status: string): string {
    return DOCUMENT_STATUS_COLORS[status] ?? 'default';
  }

  size(version: PlmDocumentVersion): string {
    return formatBytes(version.size_bytes);
  }

  openCreate(): void {
    this.file.set(null);
    this.revisions.set([]);
    this.form.reset({ mfg_item_id: '', revision_id: '', code: '', category: 'drawing', title: '', description: '' });
    this.createVisible.set(true);
  }

  loadRevisionOptions(itemId: string): void {
    this.form.patchValue({ revision_id: '' });
    this.fetchRevisions(itemId, (revisions) => this.revisions.set(revisions));
  }

  create(): void {
    const value = this.form.getRawValue();
    const file = this.file();
    if (file === null) {
      return;
    }

    this.api
      .createDocument({
        mfg_item_id: value.mfg_item_id,
        revision_id: blankToNull(value.revision_id),
        code: value.code.trim(),
        title: value.title.trim(),
        category: value.category,
        description: blankToNull(value.description),
        file,
      })
      .subscribe({
        next: () => {
          this.message.success(this.translate.instant('PLM.DOC_SAVED'));
          this.createVisible.set(false);
          this.load();
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  open(document: PlmDocument): void {
    this.api.getDocument(document.id).subscribe({
      next: (response) => this.selected.set(response.data),
      error: (error: unknown) => this.fail(error),
    });
  }

  closeDrawer(): void {
    this.selected.set(null);
    this.load();
  }

  submit(document: PlmDocument): void {
    this.apply(this.api.submitDocument(document.id), 'PLM.DOC_SAVED');
  }

  obsolete(document: PlmDocument): void {
    this.apply(this.api.obsoleteDocument(document.id), 'PLM.DOC_SAVED');
  }

  openDecision(document: PlmDocument, kind: 'approve' | 'reject'): void {
    this.decisionKind.set(kind);
    this.comment.set('');
    this.decisionVisible.set(true);
    this.selected.set(document);
  }

  decide(): void {
    const document = this.selected();
    if (document === null) {
      return;
    }

    this.decisionVisible.set(false);
    this.apply(this.api.decideDocument(document.id, { decision: this.decisionKind(), comment: blankToNull(this.comment()) }), 'PLM.DOC_DECIDED');
  }

  remove(document: PlmDocument): void {
    this.api.deleteDocument(document.id).subscribe({
      next: () => {
        this.message.success(this.translate.instant('PLM.DOC_SAVED'));
        this.closeDrawer();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  download(document: PlmDocument, version: PlmDocumentVersion): void {
    this.api.downloadDocumentVersion(document.id, version.version).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = window.document.createElement('a');
        link.href = url;
        link.download = version.file_name;
        link.click();
        URL.revokeObjectURL(url);
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  preview(document: PlmDocument, version: PlmDocumentVersion): void {
    if (!version.previewable) {
      this.message.info(this.translate.instant('PLM.DOC_NO_PREVIEW'));
      return;
    }

    this.api.downloadDocumentVersion(document.id, version.version, true).subscribe({
      next: (blob) => {
        this.releaseObjectUrl();
        this.objectUrl = URL.createObjectURL(blob);
        if (version.extension === 'pdf') {
          this.previewUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl));
        } else {
          this.previewImage.set(this.objectUrl);
        }
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  closePreview(): void {
    this.previewUrl.set(null);
    this.previewImage.set(null);
    this.releaseObjectUrl();
  }

  pickCompareItem(itemId: string | null): void {
    this.compareItemId.set(itemId);
    this.compareFrom.set(null);
    this.compareTo.set(null);
    this.comparison.set(null);
    if (itemId === null) {
      this.compareRevisions.set([]);
      return;
    }
    this.fetchRevisions(itemId, (revisions) => this.compareRevisions.set(revisions));
  }

  compare(): void {
    const from = this.compareFrom();
    const to = this.compareTo();
    if (from === null || to === null) {
      return;
    }

    this.api.compareRevisionDocuments(from, to).subscribe({
      next: (response) => this.comparison.set(response.data),
      error: (error: unknown) => this.fail(error),
    });
  }

  private uploadVersion(): void {
    const document = this.selected();
    const file = this.versionFile;
    if (document === null || file === null) {
      return;
    }

    this.apply(this.api.uploadDocumentVersion(document.id, file), 'PLM.DOC_SAVED');
  }

  private apply(request: ReturnType<PlmApiService['submitDocument']>, successKey: string): void {
    request.subscribe({
      next: (response) => {
        this.message.success(this.translate.instant(successKey));
        this.selected.set(response.data);
        this.load();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  private fetchRevisions(itemId: string, assign: (revisions: PlmItemRevision[]) => void): void {
    this.api
      .getRevisions({ mfg_item_id: itemId, per_page: 100 })
      .pipe(catchError(() => of({ data: [] as PlmItemRevision[] })))
      .subscribe((response) => assign(response.data));
  }

  private releaseObjectUrl(): void {
    if (this.objectUrl !== null) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }

  private fail(error: unknown): void {
    this.message.error(apiErrorText(error) ?? this.translate.instant('PLM.ACTION_ERROR'));
  }
}
