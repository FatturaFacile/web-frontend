import { Component, computed, ElementRef, inject, input, output, signal } from '@angular/core';
import { TranslatePipe } from '../../pipes/translate.pipe';
import {
  FileRejection,
  FileRejectionReason,
  formatFileSize,
  selectFiles,
} from './file-dropzone.util';

const REJECTION_KEYS: Record<FileRejectionReason, string> = {
  type: 'TOOLS.COMMON.DROPZONE_REJECT_TYPE',
  size: 'TOOLS.COMMON.DROPZONE_REJECT_SIZE',
  count: 'TOOLS.COMMON.DROPZONE_REJECT_COUNT',
};

/**
 * Picks local files by click, keyboard or drag and drop, without uploading anything. `nz-upload` is not used
 * because it silently discards dropped files that do not match its accept list; here every refused file is
 * reported with its reason.
 */
@Component({
  selector: 'app-file-dropzone',
  imports: [TranslatePipe],
  host: {
    '(dragover)': 'onDragOver($event)',
    '(dragleave)': 'onDragLeave($event)',
    '(drop)': 'onDrop($event)',
  },
  template: `
    <button
      type="button"
      class="zone"
      [class.over]="over()"
      [disabled]="disabled()"
      (click)="picker.click()"
    >
      <i class="fa-solid fa-file-arrow-up icon" aria-hidden="true"></i>
      <span class="title">{{ titleKey() | translate }}</span>
      @if (accept().length > 0) {
        <span class="hint">
          {{ 'TOOLS.COMMON.DROPZONE_ACCEPTED' | translate: { formats: accept().join(', ') } }}
        </span>
      }
      @if (maxSizeText(); as size) {
        <span class="hint">
          {{ 'TOOLS.COMMON.DROPZONE_MAX_SIZE' | translate: { size: size } }}
        </span>
      }
    </button>
    <input
      #picker
      type="file"
      hidden
      tabindex="-1"
      [accept]="accept().join(',')"
      [multiple]="multiple()"
      (change)="onPicked($event)"
    />
    @if (rejections().length > 0) {
      <ul class="rejections" role="alert">
        @for (rejection of rejections(); track $index) {
          <li>{{ reasonKey(rejection) | translate: { name: rejection.file.name } }}</li>
        }
      </ul>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .zone {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--ff-space-2);
      width: 100%;
      padding: var(--ff-space-6) var(--ff-space-4);
      background: var(--ff-color-surface);
      color: var(--ff-color-text);
      border: 1px dashed var(--ff-color-border);
      border-radius: var(--ff-radius-lg);
      cursor: pointer;
    }

    .zone:hover:enabled,
    .zone.over {
      border-color: var(--ant-color-primary, #1677ff);
    }

    .zone:disabled {
      cursor: not-allowed;
      opacity: 0.6;
    }

    .icon {
      color: var(--ff-color-text-muted);
      font-size: 2rem;
    }

    .hint {
      color: var(--ff-color-text-secondary);
      font-size: 12px;
    }

    .rejections {
      margin: var(--ff-space-2) 0 0;
      padding: 0;
      list-style: none;
      color: var(--ff-color-danger);
    }
  `,
})
export class FileDropzoneComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Extensions, MIME types or MIME families; an empty list accepts every file. */
  readonly accept = input<readonly string[]>([]);
  /** The largest size in bytes; null means no limit. */
  readonly maxSize = input<number | null>(null);
  readonly multiple = input(false);
  readonly disabled = input(false);
  /** A translation key that replaces the default invitation. */
  readonly labelKey = input<string | null>(null);

  /** The accepted files of one selection; not emitted when none was accepted. */
  readonly filesSelected = output<File[]>();
  /** The refused files of one selection, each with its reason. */
  readonly filesRejected = output<FileRejection[]>();

  protected readonly over = signal(false);
  protected readonly rejections = signal<FileRejection[]>([]);
  protected readonly titleKey = computed(
    () =>
      this.labelKey() ??
      (this.multiple() ? 'TOOLS.COMMON.DROPZONE_MANY' : 'TOOLS.COMMON.DROPZONE_ONE'),
  );
  protected readonly maxSizeText = computed(() => {
    const limit = this.maxSize();
    return limit === null ? null : formatFileSize(limit);
  });

  protected reasonKey(rejection: FileRejection): string {
    return REJECTION_KEYS[rejection.reason];
  }

  protected onDragOver(event: DragEvent): void {
    // Always cancelled, also when disabled: otherwise the browser would open the dropped file.
    event.preventDefault();
    this.over.set(!this.disabled());
  }

  protected onDragLeave(event: DragEvent): void {
    if (!this.host.nativeElement.contains(event.relatedTarget as Node | null)) {
      this.over.set(false);
    }
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.over.set(false);
    this.select(Array.from(event.dataTransfer?.files ?? []));
  }

  protected onPicked(event: Event): void {
    const picker = event.target as HTMLInputElement;
    this.select(Array.from(picker.files ?? []));
    // Cleared so that choosing the same file again raises another change.
    picker.value = '';
  }

  private select(files: File[]): void {
    if (this.disabled() || files.length === 0) {
      return;
    }
    const { accepted, rejected } = selectFiles(files, {
      accept: this.accept(),
      maxSize: this.maxSize(),
      multiple: this.multiple(),
    });
    this.rejections.set(rejected);
    if (rejected.length > 0) {
      this.filesRejected.emit(rejected);
    }
    if (accepted.length > 0) {
      this.filesSelected.emit(accepted);
    }
  }
}
