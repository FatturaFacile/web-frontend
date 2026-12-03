import { HttpErrorResponse, HttpEventType } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzUploadFile, NzUploadModule } from 'ng-zorro-antd/upload';
import { DmsApiService, DmsDossierUploadOptions, DmsTagResource, I18nService } from '@core';
import { TranslatePipe } from '@shared';
import {
  DMS_DOCUMENT_CATEGORIES,
  DMS_UPLOAD_EXTENSIONS,
  DmsUploadItemStatus,
  formatBytes,
  uploadRejection,
} from './dms-dossier.util';

interface UploadItem {
  uid: string;
  file: File;
  status: DmsUploadItemStatus | 'queued';
  progress: number;
  message: string | null;
  existingDocumentId: string | null;
  options: DmsDossierUploadOptions;
}

/**
 * Multi-file drag and drop upload into the dossier of a record: per-file progress, category, tags and confidentiality,
 * and feedback when the same file is already stored (with the choice to store it anyway) or the vault is full.
 */
@Component({
  selector: 'app-dossier-upload-zone',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzButtonModule,
    NzIconModule,
    NzProgressModule,
    NzSelectModule,
    NzSwitchModule,
    NzTagModule,
    NzUploadModule,
    TranslatePipe,
  ],
  template: `
    <div class="upload-options" data-test="upload-options">
      <nz-select
        class="option-category"
        [(ngModel)]="category"
        [nzPlaceHolder]="'dmsDossier.upload.category' | translate"
        nzAllowClear
      >
        @for (value of categories; track value) {
          <nz-option [nzValue]="value" [nzLabel]="'dmsDossier.category.' + value | translate" />
        }
      </nz-select>
      <nz-select
        class="option-tags"
        nzMode="multiple"
        [(ngModel)]="tagIds"
        [nzPlaceHolder]="'dmsDossier.upload.tags' | translate"
      >
        @for (tag of tags(); track tag.id) {
          <nz-option [nzValue]="tag.id" [nzLabel]="tag.name" />
        }
      </nz-select>
      <label class="option-confidential">
        <nz-switch [(ngModel)]="confidential" data-test="confidential-switch" />
        <span>{{ 'dmsDossier.upload.confidential' | translate }}</span>
      </label>
    </div>

    <nz-upload
      nzType="drag"
      [nzMultiple]="true"
      [nzShowUploadList]="false"
      [nzAccept]="accept"
      [nzBeforeUpload]="beforeUpload"
    >
      <p class="ant-upload-drag-icon"><span nz-icon nzType="inbox"></span></p>
      <p class="ant-upload-text">{{ 'dmsDossier.upload.dropHint' | translate }}</p>
      <p class="ant-upload-hint">{{ 'dmsDossier.upload.dropSubHint' | translate }}</p>
    </nz-upload>

    @if (items().length > 0) {
      <ul class="upload-list" data-test="upload-list">
        @for (item of items(); track item.uid) {
          <li class="upload-item" [attr.data-status]="item.status">
            <div class="upload-item-head">
              <span class="upload-name">{{ item.file.name }}</span>
              <span class="upload-size">{{ size(item.file.size) }}</span>
              <nz-tag [nzColor]="color(item.status)">{{ 'dmsDossier.upload.status.' + item.status | translate }}</nz-tag>
            </div>
            @if (item.status === 'uploading' || item.status === 'queued') {
              <nz-progress [nzPercent]="item.progress" nzSize="small" />
            }
            @if (item.message) {
              <div class="upload-message">{{ item.message }}</div>
            }
            @if (item.status === 'duplicate') {
              <button nz-button nzSize="small" type="button" data-test="upload-anyway" (click)="uploadAnyway(item)">
                {{ 'dmsDossier.upload.uploadAnyway' | translate }}
              </button>
            }
          </li>
        }
      </ul>
      <button nz-button nzType="link" type="button" (click)="clearFinished()">
        {{ 'dmsDossier.upload.clear' | translate }}
      </button>
    }
  `,
  styles: `
    .upload-options { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 12px; }
    .option-category { min-width: 200px; }
    .option-tags { min-width: 240px; }
    .option-confidential { display: inline-flex; gap: 8px; align-items: center; }
    .upload-list { list-style: none; margin: 12px 0 0; padding: 0; }
    .upload-item { padding: 8px 0; border-bottom: 1px solid var(--ant-color-border-secondary, #f0f0f0); }
    .upload-item-head { display: flex; gap: 12px; align-items: center; }
    .upload-name { flex: 1; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .upload-size { color: var(--ant-color-text-secondary, #8c8c8c); }
    .upload-message { color: var(--ant-color-text-secondary, #8c8c8c); font-size: 12px; margin-top: 4px; }
  `,
})
export class DossierUploadZoneComponent {
  readonly entityType = input.required<string>();
  readonly entityId = input.required<string>();
  readonly tags = input<DmsTagResource[]>([]);
  /** Emitted once a file reached the dossier. */
  readonly uploaded = output<void>();

  private readonly api = inject(DmsApiService);
  private readonly i18n = inject(I18nService);
  private readonly message = inject(NzMessageService);

  protected readonly categories = DMS_DOCUMENT_CATEGORIES;
  protected readonly accept = DMS_UPLOAD_EXTENSIONS.map((extension) => `.${extension}`).join(',');
  protected readonly items = signal<UploadItem[]>([]);
  protected category: string | null = null;
  protected tagIds: string[] = [];
  protected confidential = false;

  private counter = 0;

  /** Queues a dropped file and uploads it straight away; the default upload of nz-upload stays off. */
  protected readonly beforeUpload = (file: NzUploadFile): boolean => {
    const raw = (file as unknown as { originFileObj?: File }).originFileObj ?? (file as unknown as File);
    if (!(raw instanceof File)) {
      return false;
    }

    const rejection = uploadRejection(raw);
    if (rejection !== null) {
      this.message.error(`${raw.name}: ${this.i18n.instant(rejection)}`);
      return false;
    }

    const item: UploadItem = {
      uid: `upload-${(this.counter += 1)}`,
      file: raw,
      status: 'queued',
      progress: 0,
      message: null,
      existingDocumentId: null,
      options: {
        document_type: this.category,
        tag_ids: [...this.tagIds],
        is_confidential: this.confidential,
      },
    };
    this.items.update((list) => [...list, item]);
    this.send(item);
    return false;
  };

  protected size(bytes: number): string {
    return formatBytes(bytes);
  }

  protected color(status: UploadItem['status']): string {
    switch (status) {
      case 'created':
        return 'success';
      case 'duplicate':
        return 'warning';
      case 'quota_exceeded':
      case 'failed':
        return 'error';
      default:
        return 'processing';
    }
  }

  protected uploadAnyway(item: UploadItem): void {
    this.patch(item.uid, { status: 'queued', progress: 0, message: null });
    this.send({ ...item, options: { ...item.options, allow_duplicate: true } });
  }

  protected clearFinished(): void {
    this.items.update((list) => list.filter((item) => item.status === 'uploading' || item.status === 'queued'));
  }

  private send(item: UploadItem): void {
    this.patch(item.uid, { status: 'uploading' });
    this.api.uploadToDossier(this.entityType(), this.entityId(), item.file, item.options).subscribe({
      next: (event) => {
        if (event.type === HttpEventType.UploadProgress && event.total) {
          this.patch(item.uid, { progress: Math.round((100 * event.loaded) / event.total) });
        } else if (event.type === HttpEventType.Response) {
          const result = event.body?.data?.[0];
          this.patch(item.uid, {
            status: result?.status ?? 'failed',
            progress: 100,
            message: result?.message ?? null,
            existingDocumentId: result?.existing_document_id ?? null,
          });
          if (result?.status === 'created') {
            this.uploaded.emit();
          }
        }
      },
      error: (error: HttpErrorResponse) => {
        const quota = error.status === 413;
        this.patch(item.uid, {
          status: quota ? 'quota_exceeded' : 'failed',
          message: (error.error as { message?: string } | null)?.message ?? null,
        });
      },
    });
  }

  private patch(uid: string, changes: Partial<UploadItem>): void {
    this.items.update((list) => list.map((item) => (item.uid === uid ? { ...item, ...changes } : item)));
  }
}
