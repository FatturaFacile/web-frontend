import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  DmsApiService,
  DmsAuditEntry,
  DmsDocumentResource,
  DmsDocumentVersionResource,
  DmsOcrJobResource,
} from '@core';
import { TranslatePipe } from '@shared';
import { formatBytes, isImage, isInlinePreviewable, ocrColor, signatureColor } from './dms-dossier.util';

/**
 * In-app document previewer: the file of a version (PDF or image) rendered in the browser, the text the OCR extracted
 * from it, and its metadata with the audit trail. Opens on the current version, or on the one named by `versionId`.
 */
@Component({
  selector: 'app-document-preview-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    NzDescriptionsModule,
    NzDrawerModule,
    NzEmptyModule,
    NzSpinModule,
    NzTabsModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    <nz-drawer
      [nzVisible]="document() !== null"
      [nzTitle]="document()?.title ?? ''"
      nzPlacement="right"
      [nzWidth]="720"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <nz-spin [nzSpinning]="loading()">
          <nz-tabs>
            <nz-tab [nzTitle]="'dmsDossier.preview.tabPreview' | translate">
              @if (previewUrl(); as url) {
                @if (image()) {
                  <img class="preview-image" [src]="url" [alt]="document()?.title ?? ''" data-test="preview-image" />
                } @else {
                  <iframe class="preview-frame" [src]="url" [title]="document()?.title ?? ''" data-test="preview-frame"></iframe>
                }
              } @else if (!loading()) {
                <nz-empty [nzNotFoundContent]="'dmsDossier.preview.notAvailable' | translate" />
              }
            </nz-tab>
            <nz-tab [nzTitle]="'dmsDossier.preview.tabText' | translate">
              @if (ocrJob(); as job) {
                <div class="ocr-head">
                  <nz-tag [nzColor]="ocrColor(job.status)">{{ 'dmsDossier.ocr.' + job.status | translate }}</nz-tag>
                  @if (job.engine) {
                    <span>{{ 'dmsDossier.ocr.engine' | translate }}: {{ job.engine }}</span>
                  }
                  @if (job.confidence) {
                    <span>{{ 'dmsDossier.ocr.confidence' | translate }}: {{ job.confidence }}%</span>
                  }
                </div>
                @if (job.text_content) {
                  <pre class="ocr-text" data-test="ocr-text">{{ job.text_content }}</pre>
                } @else if (job.failure_reason) {
                  <p class="ocr-error">{{ job.failure_reason }}</p>
                } @else {
                  <nz-empty [nzNotFoundContent]="'dmsDossier.ocr.pending' | translate" />
                }
              } @else {
                <nz-empty [nzNotFoundContent]="'dmsDossier.ocr.none' | translate" />
              }
            </nz-tab>
            <nz-tab [nzTitle]="'dmsDossier.preview.tabDetails' | translate">
              @if (version(); as v) {
                <nz-descriptions nzBordered nzSize="small" [nzColumn]="1">
                  <nz-descriptions-item [nzTitle]="'dmsDossier.field.file' | translate">{{ v.original_name }}</nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'dmsDossier.field.version' | translate">v{{ v.version_number }}</nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'dmsDossier.field.size' | translate">{{ size(v.size) }}</nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'dmsDossier.field.type' | translate">{{ v.mime_type }}</nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'dmsDossier.field.sha256' | translate"><code>{{ v.sha256 }}</code></nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'dmsDossier.field.source' | translate">{{ 'dmsDossier.source.' + (v.source ?? 'web') | translate }}</nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'dmsDossier.field.vault' | translate">
                    {{ (v.in_vault ? 'dmsDossier.field.vaultYes' : 'dmsDossier.field.vaultNo') | translate }}
                  </nz-descriptions-item>
                  <nz-descriptions-item [nzTitle]="'dmsDossier.field.uploaded' | translate">{{ v.created_at | date: 'medium' }}</nz-descriptions-item>
                  @if (v.is_locked) {
                    <nz-descriptions-item [nzTitle]="'dmsDossier.field.signature' | translate">
                      <nz-tag nzColor="success">{{ 'dmsDossier.signature.locked' | translate }}</nz-tag>
                    </nz-descriptions-item>
                  }
                </nz-descriptions>
              }
              @if (document()?.signature; as signature) {
                <p class="signature-line">
                  <nz-tag [nzColor]="signatureColor(signature.status)">{{ 'dmsDossier.signature.' + signature.status | translate }}</nz-tag>
                  @if (signature.jurisdiction) {
                    <nz-tag>{{ signature.jurisdiction }}</nz-tag>
                  }
                  @if (signature.level) {
                    <nz-tag>{{ signature.level }}</nz-tag>
                  }
                </p>
              }
            </nz-tab>
            <nz-tab [nzTitle]="'dmsDossier.preview.tabAudit' | translate">
              @for (entry of audit(); track entry.id) {
                <div class="audit-entry">
                  <strong>{{ entry.event_type }}</strong>
                  <span>{{ entry.actor_name ?? entry.actor_id }}</span>
                  <span>{{ entry.created_at | date: 'medium' }}</span>
                </div>
              } @empty {
                <nz-empty />
              }
            </nz-tab>
          </nz-tabs>
        </nz-spin>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .preview-frame { width: 100%; height: 70vh; border: 0; }
    .preview-image { max-width: 100%; display: block; margin: 0 auto; }
    .ocr-head { display: flex; gap: 12px; align-items: center; margin-bottom: 8px; }
    .ocr-text { white-space: pre-wrap; max-height: 65vh; overflow: auto; }
    .ocr-error { color: var(--ant-color-error, #ff4d4f); }
    .audit-entry { display: flex; gap: 12px; padding: 6px 0; border-bottom: 1px solid var(--ant-color-border-secondary, #f0f0f0); }
    .signature-line { margin-top: 12px; }
  `,
})
export class DocumentPreviewDrawerComponent {
  /** The document to show; null keeps the drawer closed. */
  readonly document = input<DmsDocumentResource | null>(null);
  /** A specific version; the current one when null. */
  readonly versionId = input<string | null>(null);
  readonly closed = output<void>();

  private readonly api = inject(DmsApiService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(false);
  protected readonly previewUrl = signal<SafeResourceUrl | null>(null);
  protected readonly version = signal<DmsDocumentVersionResource | null>(null);
  protected readonly image = signal(false);
  protected readonly ocrJob = signal<DmsOcrJobResource | null>(null);
  protected readonly audit = signal<DmsAuditEntry[]>([]);
  protected readonly ocrColor = ocrColor;
  protected readonly signatureColor = signatureColor;

  private objectUrl: string | null = null;

  constructor() {
    effect(() => {
      const document = this.document();
      const versionId = this.versionId();
      this.reset();
      if (document !== null) {
        this.load(document, versionId);
      }
    });
    this.destroyRef.onDestroy(() => this.revoke());
  }

  protected size(bytes: number): string {
    return formatBytes(bytes);
  }

  private load(document: DmsDocumentResource, versionId: string | null): void {
    this.loading.set(true);
    this.api
      .getDocumentVersions(document.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const versions = response.data;
          const version = versions.find((candidate) => candidate.id === versionId) ?? versions[0] ?? null;
          this.version.set(version);
          this.image.set(isImage(version?.mime_type));
          if (version !== null && isInlinePreviewable(version.mime_type)) {
            this.loadFile(document.id, version.id);
          } else {
            this.loading.set(false);
          }
          this.loadOcr(document.id, version?.id ?? null);
        },
        error: () => this.loading.set(false),
      });
    this.api
      .getDocumentAuditTrail(document.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (response) => this.audit.set(response.data), error: () => this.audit.set([]) });
  }

  private loadFile(documentId: string, versionId: string): void {
    this.api
      .previewVersion(documentId, versionId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.objectUrl = URL.createObjectURL(blob);
          this.previewUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl));
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  private loadOcr(documentId: string, versionId: string | null): void {
    this.api
      .getOcrJobs(documentId, true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const jobs = response.data.filter((job) => versionId === null || job.document_version_id === versionId);
          this.ocrJob.set(jobs[0] ?? null);
        },
        error: () => this.ocrJob.set(null),
      });
  }

  private reset(): void {
    this.revoke();
    this.previewUrl.set(null);
    this.version.set(null);
    this.ocrJob.set(null);
    this.audit.set([]);
    this.image.set(false);
  }

  private revoke(): void {
    if (this.objectUrl !== null) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }
}
