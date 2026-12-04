import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { NzUploadFile, NzUploadModule } from 'ng-zorro-antd/upload';
import { DmsApiService, DmsDocumentResource, DmsDocumentVersionResource, DmsVersionComparison, I18nService } from '@core';
import { TranslatePipe } from '@shared';
import { downloadBlob } from '@shared/utils/download-blob';
import { formatBytes, ocrColor, uploadRejection } from './dms-dossier.util';

/**
 * Version history of a document as a timeline (v1, v2, v3...) with author, date, size, OCR and signature badges and the
 * change note; upload a new revision, preview or download any version, compare it with the current one and restore it
 * (the old file becomes a new head version: history is never rewritten).
 */
@Component({
  selector: 'app-document-version-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzButtonModule,
    NzDrawerModule,
    NzEmptyModule,
    NzIconModule,
    NzInputModule,
    NzModalModule,
    NzSpinModule,
    NzTagModule,
    NzTimelineModule,
    NzUploadModule,
    TranslatePipe,
  ],
  template: `
    <nz-drawer
      [nzVisible]="document() !== null"
      [nzTitle]="('dmsDossier.versions.title' | translate) + ' — ' + (document()?.title ?? '')"
      nzPlacement="right"
      [nzWidth]="560"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <section class="revision" data-test="revision-upload">
          <h4>{{ 'dmsDossier.versions.uploadRevision' | translate }}</h4>
          <textarea
            nz-input
            rows="2"
            maxlength="500"
            [(ngModel)]="comment"
            [placeholder]="'dmsDossier.versions.notePlaceholder' | translate"
          ></textarea>
          <div class="revision-actions">
            <nz-upload [nzShowUploadList]="false" [nzBeforeUpload]="pickFile">
              <button nz-button type="button"><span nz-icon nzType="upload"></span> {{ 'dmsDossier.versions.chooseFile' | translate }}</button>
            </nz-upload>
            @if (pending(); as file) {
              <span class="pending-file">{{ file.name }} ({{ size(file.size) }})</span>
              <button nz-button nzType="primary" type="button" data-test="upload-revision" [nzLoading]="uploading()" (click)="uploadRevision()">
                {{ 'dmsDossier.versions.upload' | translate }}
              </button>
            }
          </div>
        </section>

        <nz-spin [nzSpinning]="loading()">
          @if (versions().length === 0 && !loading()) {
            <nz-empty />
          }
          <nz-timeline>
            @for (version of versions(); track version.id; let first = $first) {
              <nz-timeline-item [nzColor]="first ? 'green' : 'blue'">
                <div class="version-head" [attr.data-version]="version.version_number">
                  <nz-tag [nzColor]="first ? 'green' : 'blue'">v{{ version.version_number }}</nz-tag>
                  @if (first) {
                    <nz-tag nzColor="success">{{ 'dmsDossier.versions.current' | translate }}</nz-tag>
                  }
                  @if (version.is_locked) {
                    <nz-tag nzColor="gold" data-test="locked-badge"><span nz-icon nzType="lock"></span> {{ 'dmsDossier.signature.locked' | translate }}</nz-tag>
                  }
                  @if (version.ocr_status; as status) {
                    <nz-tag [nzColor]="ocrColor(status)">OCR: {{ 'dmsDossier.ocr.' + status | translate }}</nz-tag>
                  }
                  @if (version.source && version.source !== 'web') {
                    <nz-tag>{{ 'dmsDossier.source.' + version.source | translate }}</nz-tag>
                  }
                </div>
                <div class="version-meta">
                  {{ version.original_name }} · {{ size(version.size) }} · {{ version.created_at | date: 'medium' }}
                </div>
                @if (version.restored_from_version) {
                  <div class="version-meta">{{ 'dmsDossier.versions.restoredFrom' | translate: { version: version.restored_from_version } }}</div>
                }
                @if (version.comment) {
                  <div class="version-note">{{ version.comment }}</div>
                }
                <div class="version-actions">
                  <button nz-button nzSize="small" type="button" (click)="previewRequested.emit(version)">
                    {{ 'dmsDossier.versions.preview' | translate }}
                  </button>
                  <button nz-button nzSize="small" type="button" (click)="download(version)">
                    {{ 'dmsDossier.versions.download' | translate }}
                  </button>
                  @if (!first) {
                    <button nz-button nzSize="small" type="button" (click)="compare(version)">
                      {{ 'dmsDossier.versions.compare' | translate }}
                    </button>
                    <button nz-button nzSize="small" nzDanger type="button" data-test="restore" (click)="confirmRestore(version)">
                      {{ 'dmsDossier.versions.restore' | translate }}
                    </button>
                  }
                </div>
              </nz-timeline-item>
            }
          </nz-timeline>
        </nz-spin>

        @if (comparison(); as diff) {
          <section class="comparison" data-test="comparison">
            <h4>{{ 'dmsDossier.versions.comparison' | translate: { from: diff.from.version_number, to: diff.to.version_number } }}</h4>
            @if (diff.identical_content) {
              <p>{{ 'dmsDossier.versions.identical' | translate }}</p>
            }
            <ul>
              @for (change of changeKeys(diff); track change) {
                <li>
                  <strong>{{ 'dmsDossier.field.' + change | translate }}</strong>:
                  {{ display(diff.changes[change].from) }} → {{ display(diff.changes[change].to) }}
                </li>
              }
            </ul>
            <p>{{ 'dmsDossier.versions.sizeDelta' | translate }}: {{ diff.size_delta }} B</p>
          </section>
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .revision { margin-bottom: 20px; padding: 12px; border: 1px dashed var(--ant-color-border, #d9d9d9); border-radius: 6px; }
    .revision-actions { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-top: 8px; }
    .version-head { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
    .version-meta { color: var(--ant-color-text-secondary, #8c8c8c); font-size: 12px; margin-top: 2px; }
    .version-note { margin-top: 4px; font-style: italic; }
    .version-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
    .comparison { margin-top: 16px; padding: 12px; background: var(--ant-color-fill-quaternary, #fafafa); border-radius: 6px; }
  `,
})
export class DocumentVersionDrawerComponent {
  /** The document whose history is shown; null keeps the drawer closed. */
  readonly document = input<DmsDocumentResource | null>(null);
  readonly closed = output<void>();
  /** A version was added or restored: the list of documents refreshes. */
  readonly changed = output<void>();
  readonly previewRequested = output<DmsDocumentVersionResource>();

  private readonly api = inject(DmsApiService);
  private readonly i18n = inject(I18nService);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly versions = signal<DmsDocumentVersionResource[]>([]);
  protected readonly loading = signal(false);
  protected readonly uploading = signal(false);
  protected readonly pending = signal<File | null>(null);
  protected readonly comparison = signal<DmsVersionComparison | null>(null);
  protected comment = '';
  protected readonly ocrColor = ocrColor;

  constructor() {
    effect(() => {
      const document = this.document();
      this.versions.set([]);
      this.comparison.set(null);
      this.pending.set(null);
      this.comment = '';
      if (document !== null) {
        this.reload(document.id);
      }
    });
  }

  protected readonly pickFile = (file: NzUploadFile): boolean => {
    const raw = (file as unknown as { originFileObj?: File }).originFileObj ?? (file as unknown as File);
    if (!(raw instanceof File)) {
      return false;
    }
    const rejection = uploadRejection(raw);
    if (rejection !== null) {
      this.message.error(`${raw.name}: ${this.i18n.instant(rejection)}`);
      return false;
    }
    this.pending.set(raw);
    return false;
  };

  protected size(bytes: number): string {
    return formatBytes(bytes);
  }

  protected uploadRevision(): void {
    const document = this.document();
    const file = this.pending();
    if (document === null || file === null) {
      return;
    }
    this.uploading.set(true);
    this.api.createDocumentVersion(document.id, { file, comment: this.comment || undefined }).subscribe({
      next: () => {
        this.uploading.set(false);
        this.pending.set(null);
        this.comment = '';
        this.message.success(this.i18n.instant('dmsDossier.versions.uploaded'));
        this.reload(document.id);
        this.changed.emit();
      },
      error: (error: HttpErrorResponse) => {
        this.uploading.set(false);
        this.message.error(this.errorText(error, 'dmsDossier.versions.uploadFailed'));
      },
    });
  }

  protected download(version: DmsDocumentVersionResource): void {
    const document = this.document();
    if (document === null) {
      return;
    }
    this.api.downloadVersion(document.id, version.id).subscribe((blob) => downloadBlob(blob, version.original_name));
  }

  protected compare(version: DmsDocumentVersionResource): void {
    const document = this.document();
    const head = this.versions()[0];
    if (document === null || head === undefined) {
      return;
    }
    this.api.compareVersions(document.id, version.version_number, head.version_number).subscribe({
      next: (response) => this.comparison.set(response.data),
      error: (error: HttpErrorResponse) => this.message.error(this.errorText(error, 'dmsDossier.versions.compareFailed')),
    });
  }

  protected confirmRestore(version: DmsDocumentVersionResource): void {
    this.modal.confirm({
      nzTitle: this.i18n.instant('dmsDossier.versions.restoreTitle', { version: version.version_number }),
      nzContent: this.i18n.instant('dmsDossier.versions.restoreContent'),
      nzOkText: this.i18n.instant('dmsDossier.versions.restore'),
      nzCancelText: this.i18n.instant('dmsDossier.action.cancel'),
      nzOnOk: () => this.restore(version),
    });
  }

  protected changeKeys(diff: DmsVersionComparison): string[] {
    return Object.keys(diff.changes);
  }

  protected display(value: unknown): string {
    return value === null || value === undefined ? '—' : String(value);
  }

  private restore(version: DmsDocumentVersionResource): void {
    const document = this.document();
    if (document === null) {
      return;
    }
    this.api
      .restoreVersion(document.id, version.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.message.success(this.i18n.instant('dmsDossier.versions.restored', { version: version.version_number }));
          this.comparison.set(null);
          this.reload(document.id);
          this.changed.emit();
        },
        error: (error: HttpErrorResponse) => this.message.error(this.errorText(error, 'dmsDossier.versions.restoreFailed')),
      });
  }

  private reload(documentId: string): void {
    this.loading.set(true);
    this.api
      .getDocumentVersions(documentId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.versions.set(response.data);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  private errorText(error: HttpErrorResponse, fallbackKey: string): string {
    const body = error.error as { message?: string; detail?: string } | null;
    return body?.detail ?? body?.message ?? this.i18n.instant(fallbackKey);
  }
}
