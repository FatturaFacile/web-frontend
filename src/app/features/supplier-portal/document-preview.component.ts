import { Component, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { SupplierDocument, SupplierPortalApiService } from '@core';
import { TranslatePipe } from '@shared';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';

/** The file of a supplier document (PDF or image) shown in the browser, from the preview route of the API. */
@Component({
  selector: 'app-supplier-document-preview',
  imports: [NzModalModule, NzSpinModule, TranslatePipe],
  template: `
    <nz-modal
      [nzVisible]="true"
      [nzTitle]="document().original_name ?? document().requirement_name ?? ''"
      [nzWidth]="800"
      [nzFooter]="null"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        @if (url(); as source) {
          @if (image()) {
            <img class="preview-image" [src]="source" [alt]="document().original_name ?? ''" />
          } @else {
            <iframe class="preview-frame" [src]="source" [title]="document().original_name ?? ''"></iframe>
          }
        } @else if (failed()) {
          <p role="alert">{{ 'SUPPLIER_PORTAL.ACTION_ERROR' | translate }}</p>
        } @else {
          <nz-spin nzSimple />
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .preview-frame {
      width: 100%;
      height: 70vh;
      border: 0;
    }
    .preview-image {
      max-width: 100%;
      display: block;
      margin: 0 auto;
    }
  `,
})
export class SupplierDocumentPreviewComponent implements OnInit {
  private readonly api = inject(SupplierPortalApiService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  readonly document = input.required<SupplierDocument>();
  readonly closed = output<void>();

  protected readonly url = signal<SafeResourceUrl | null>(null);
  protected readonly image = signal(false);
  protected readonly failed = signal(false);

  private objectUrl: string | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.objectUrl !== null) {
        URL.revokeObjectURL(this.objectUrl);
      }
    });
  }

  ngOnInit(): void {
    this.api
      .previewDocument(this.document().id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.image.set(blob.type.startsWith('image/'));
          this.objectUrl = URL.createObjectURL(blob);
          this.url.set(this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl));
        },
        error: () => this.failed.set(true),
      });
  }
}
