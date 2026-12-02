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
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzUploadFile, NzUploadModule } from 'ng-zorro-antd/upload';
import { NcrEvidence, QualityNcrApiService, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { apiErrorText, blankToNull } from '../../fleet/fleet.util';
import { formatBytes, openBlob } from './ncr.util';

const ACCEPT = '.jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv';
const MAX_BYTES = 10 * 1024 * 1024;

/** Photographic and documentary evidence: upload with caption, thumbnail gallery with lightbox, download and removal. */
@Component({
  selector: 'app-ncr-evidence',
  styleUrl: './ncr.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslatePipe,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzUploadModule,
  ],
  template: `
    @if (editable()) {
      <div class="toolbar">
        <input
          nz-input
          style="width: 320px"
          [(ngModel)]="caption"
          [placeholder]="'QUALITY_NCR.EVIDENCE_CAPTION' | translate"
          maxlength="255"
        />
        <nz-upload
          [nzBeforeUpload]="beforeUpload"
          [nzShowUploadList]="false"
          [nzAccept]="accept"
          nzMultiple
        >
          <button nz-button nzType="primary" type="button" [disabled]="uploading()">
            {{ 'QUALITY_NCR.UPLOAD_EVIDENCE' | translate }}
          </button>
        </nz-upload>
        <span class="muted">{{ 'QUALITY_NCR.EVIDENCE_HINT' | translate }}</span>
      </div>
    }

    <div class="gallery">
      @for (file of evidence(); track file.id) {
        <div class="tile">
          @if (file.is_image && previews()[file.id]; as url) {
            <button type="button" class="thumb" (click)="openLightbox(file)">
              <img [src]="url" [alt]="file.caption || file.original_name" />
            </button>
          } @else {
            <div class="placeholder"><i class="fa-regular fa-file-lines"></i></div>
          }
          <div class="name" [title]="file.original_name">{{ file.original_name }}</div>
          @if (file.caption) {
            <div class="muted">{{ file.caption }}</div>
          }
          <div class="muted">{{ size(file.size_bytes) }} · {{ file.created_at.slice(0, 10) }}</div>
          <div class="row-actions">
            <button nz-button nzType="link" nzSize="small" (click)="download(file)">
              {{ 'QUALITY_NCR.DOWNLOAD' | translate }}
            </button>
            @if (editable()) {
              <button nz-button nzType="link" nzDanger nzSize="small" (click)="remove(file)">
                {{ 'QUALITY_NCR.DELETE' | translate }}
              </button>
            }
          </div>
        </div>
      }
    </div>
    @if (evidence().length === 0) {
      <nz-empty [nzNotFoundContent]="'QUALITY_NCR.NO_EVIDENCE' | translate"></nz-empty>
    }

    <nz-modal
      [nzVisible]="lightbox() !== null"
      [nzFooter]="null"
      [nzWidth]="900"
      [nzTitle]="lightbox()?.file?.caption || lightbox()?.file?.original_name || ''"
      (nzOnCancel)="lightbox.set(null)"
    >
      <ng-container *nzModalContent>
        <div class="lightbox">
          @if (lightbox(); as current) {
            <img [src]="current.url" [alt]="current.file.original_name" />
          }
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class NcrEvidenceComponent {
  private readonly api = inject(QualityNcrApiService);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly nonconformityId = input.required<string>();
  /** When set, the files are implementation evidence of this CAPA action. */
  readonly capaId = input<string | null>(null);
  readonly evidence = input<NcrEvidence[]>([]);
  readonly editable = input(false);
  readonly changed = output<void>();

  readonly accept = ACCEPT;
  caption = '';
  readonly uploading = signal(false);
  readonly previews = signal<Record<string, string>>({});
  readonly lightbox = signal<{ file: NcrEvidence; url: string } | null>(null);
  private readonly loaded = new Set<string>();

  constructor() {
    effect(() => {
      for (const file of this.evidence()) {
        if (file.is_image && !this.loaded.has(file.id)) {
          this.loaded.add(file.id);
          this.api
            .evidenceFile(file.id, 'inline')
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: (blob) =>
                this.previews.update((current) => ({
                  ...current,
                  [file.id]: URL.createObjectURL(blob),
                })),
              error: () => this.loaded.delete(file.id),
            });
        }
      }
    });

    this.destroyRef.onDestroy(() =>
      Object.values(this.previews()).forEach((url) => URL.revokeObjectURL(url)),
    );
  }

  readonly beforeUpload = (file: NzUploadFile): boolean => {
    const raw = file as unknown as File;
    if (raw.size > MAX_BYTES) {
      this.message.error(this.translate.instant('QUALITY_NCR.FILE_TOO_LARGE'));

      return false;
    }

    this.upload(raw);

    return false;
  };

  size(bytes: number): string {
    return formatBytes(bytes);
  }

  openLightbox(file: NcrEvidence): void {
    const url = this.previews()[file.id];
    if (url) {
      this.lightbox.set({ file, url });
    }
  }

  download(file: NcrEvidence): void {
    this.api.evidenceFile(file.id, 'attachment').subscribe({
      next: (blob) => openBlob(blob, file.original_name),
      error: () => this.message.error(this.translate.instant('QUALITY_NCR.ACTION_ERROR')),
    });
  }

  remove(file: NcrEvidence): void {
    this.modal.confirm({
      nzTitle: this.translate.instant('QUALITY_NCR.CONFIRM_DELETE_EVIDENCE'),
      nzOkDanger: true,
      nzOnOk: () =>
        this.api.deleteEvidence(file.id).subscribe({
          next: () => this.changed.emit(),
          error: (error: unknown) => this.fail(error),
        }),
    });
  }

  private upload(file: File): void {
    const capaId = this.capaId();
    const request$ = capaId
      ? this.api.uploadCapaEvidence(capaId, file, blankToNull(this.caption))
      : this.api.uploadEvidence(this.nonconformityId(), file, blankToNull(this.caption));
    this.uploading.set(true);
    request$.subscribe({
      next: () => {
        this.uploading.set(false);
        this.caption = '';
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.uploading.set(false);
        this.fail(error);
      },
    });
  }

  private fail(error: unknown): void {
    this.message.error(apiErrorText(error) ?? this.translate.instant('QUALITY_NCR.ACTION_ERROR'));
  }
}
