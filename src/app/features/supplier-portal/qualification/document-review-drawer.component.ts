import { Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { I18nService } from '@core';
import { QualificationApiService } from '@data-access/supplier-portal/qualification-api.service';
import { ComplianceDocument, DossierRow, reviewableDocument } from '@domain/supplier-portal/qualification.models';
import { DateFormatPipe, TranslatePipe } from '@shared';
import { downloadBlob } from '@shared/utils/download-blob';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { VERIFICATION_COLORS, verificationKey } from '../shared/sp-labels';
import { previewKind, requirementLabel } from './dossier.utils';
import { QualificationStore } from './qualification.store';

export type PreviewState = 'idle' | 'loading' | 'ready' | 'unsupported' | 'error';

function notBlank(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim() === '' ? { required: true } : null;
}

/**
 * Review of one document of the dossier: the file is fetched with the HTTP client (so the interceptors add the credentials)
 * and shown inline when it is a PDF or an image, then the reviewer approves it or rejects it with a reason.
 */
@Component({
  selector: 'app-document-review-drawer',
  imports: [
    DateFormatPipe,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzSpinModule,
    NzTagModule,
    ProblemAlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <nz-drawer
      [nzVisible]="row() !== null"
      [nzTitle]="title()"
      nzPlacement="right"
      [nzWidth]="760"
      (nzOnClose)="close()"
    >
      <ng-container *nzDrawerContent>
        @if (row() !== null) {
          <app-sp-problem-alert [problem]="store.error()" prefix="SUPPLIER_QUALIFICATION.ERROR." />

          @if (document(); as doc) {
            <div class="meta">
              <nz-tag [nzColor]="statusColors[doc.verificationStatus]">{{ statusKey(doc.verificationStatus) | translate }}</nz-tag>
              @if (doc.originalName) {
                <span class="file-name">{{ doc.originalName }}</span>
              }
              @if (doc.hasFile) {
                <button nz-button nzSize="small" type="button" (click)="download()" data-testid="download-button">
                  {{ 'SUPPLIER_QUALIFICATION.DOSSIER.DOWNLOAD' | translate }}
                </button>
              }
            </div>

            <section class="preview" data-testid="preview">
              @switch (previewState()) {
                @case ('loading') {
                  <nz-spin />
                }
                @case ('ready') {
                  @if (kind() === 'pdf') {
                    <iframe class="frame" [src]="safeUrl()" [title]="doc.originalName ?? ''"></iframe>
                  } @else {
                    <img class="image" [src]="objectUrl()" [alt]="doc.originalName ?? ''" />
                  }
                }
                @case ('unsupported') {
                  <nz-alert nzType="info" nzShowIcon [nzMessage]="'SUPPLIER_QUALIFICATION.DOSSIER.NO_PREVIEW' | translate" />
                }
                @case ('error') {
                  <nz-alert nzType="warning" nzShowIcon [nzMessage]="'SUPPLIER_QUALIFICATION.DOSSIER.PREVIEW_FAILED' | translate" />
                }
              }
            </section>

            @if (doc.rejectionReason) {
              <p class="note">
                <strong>{{ 'SUPPLIER_QUALIFICATION.DOSSIER.REJECTION_REASON' | translate }}:</strong> {{ doc.rejectionReason }}
              </p>
            }
            @if (doc.reviewerNotes) {
              <p class="note">
                <strong>{{ 'SUPPLIER_QUALIFICATION.DOSSIER.REVIEWER_NOTES' | translate }}:</strong> {{ doc.reviewerNotes }}
              </p>
            }

            @if (reviewable()) {
              <form class="decision" [formGroup]="approveForm" (ngSubmit)="approve()" data-testid="approve-form">
                <div class="grid">
                  <div>
                    <label for="review-reference">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.REFERENCE' | translate }}</label>
                    <input nz-input id="review-reference" formControlName="reference" maxlength="100" />
                  </div>
                  <div>
                    <label for="review-issued">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.ISSUED_AT' | translate }}</label>
                    <input nz-input id="review-issued" type="date" formControlName="issuedAt" />
                  </div>
                  <div>
                    <label for="review-expires">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.EXPIRES_AT' | translate }}</label>
                    <input nz-input id="review-expires" type="date" formControlName="expiresAt" />
                    @if (approveForm.controls.expiresAt.hasError('required')) {
                      <small class="error">{{ 'COMMON.REQUIRED' | translate }}</small>
                    }
                    @if (approveForm.hasError('endsBeforeStart')) {
                      <small class="error">{{ 'COMMON.VALIDATION.END_AFTER_START' | translate }}</small>
                    }
                  </div>
                </div>
                <label for="review-notes">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.REVIEWER_NOTES' | translate }}</label>
                <textarea nz-input id="review-notes" rows="2" maxlength="2000" formControlName="reviewerNotes"></textarea>

                @if (rejecting()) {
                  <label for="review-reason">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.REJECTION_REASON' | translate }}</label>
                  <textarea nz-input id="review-reason" rows="3" maxlength="2000" [formControl]="reasonControl" data-testid="reject-reason"></textarea>
                  @if (reasonControl.touched && reasonControl.invalid) {
                    <small class="error" data-testid="reason-required">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.REASON_REQUIRED' | translate }}</small>
                  }
                }

                <div class="buttons">
                  @if (!rejecting()) {
                    <button nz-button nzType="primary" type="submit" [disabled]="approveForm.invalid || store.saving()" data-testid="approve-button">
                      {{ 'SUPPLIER_QUALIFICATION.DOSSIER.APPROVE' | translate }}
                    </button>
                    <button nz-button nzDanger type="button" (click)="startReject()" data-testid="reject-start">
                      {{ 'SUPPLIER_QUALIFICATION.DOSSIER.REJECT' | translate }}
                    </button>
                  } @else {
                    <button nz-button nzDanger nzType="primary" type="button" [disabled]="store.saving()" (click)="reject()" data-testid="reject-confirm">
                      {{ 'SUPPLIER_QUALIFICATION.DOSSIER.REJECT' | translate }}
                    </button>
                    <button nz-button type="button" (click)="rejecting.set(false)">{{ 'COMMON.CANCEL' | translate }}</button>
                  }
                </div>
              </form>
            }
          }

          <h4>{{ 'SUPPLIER_QUALIFICATION.DOSSIER.HISTORY' | translate }}</h4>
          <ul class="history" data-testid="history">
            @for (version of store.history(); track version.id) {
              <li>
                <nz-tag [nzColor]="statusColors[version.verificationStatus]">{{ statusKey(version.verificationStatus) | translate }}</nz-tag>
                {{ version.createdAt | appDate: 'dateTime' }}
                @if (version.rejectionReason) {
                  <small class="reason">{{ version.rejectionReason }}</small>
                }
              </li>
            } @empty {
              <li class="muted">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.HISTORY_EMPTY' | translate }}</li>
            }
          </ul>
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .meta {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 12px;
    }
    .preview {
      min-height: 320px;
      margin-bottom: 16px;
      text-align: center;
    }
    .frame {
      width: 100%;
      height: 460px;
      border: 1px solid var(--ant-color-border, #d9d9d9);
    }
    .image {
      max-width: 100%;
      max-height: 460px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
    }
    .decision label {
      display: block;
      margin: 8px 0 4px;
      font-weight: 600;
    }
    .buttons {
      display: flex;
      gap: 8px;
      margin-top: 12px;
    }
    .error,
    .reason {
      display: block;
      color: var(--ant-color-error, #cf1322);
    }
    .history {
      padding-inline-start: 18px;
    }
    .note {
      margin: 4px 0;
    }
  `,
})
export class DocumentReviewDrawerComponent {
  /** The row under review; null keeps the drawer closed. */
  readonly row = input<DossierRow | null>(null);
  readonly supplierId = input.required<string>();
  /** The drawer was closed without a decision. */
  readonly closed = output<void>();
  /** The document was approved or rejected: the dossier has to be reloaded. */
  readonly decided = output<void>();

  protected readonly store = inject(QualificationStore);
  private readonly api = inject(QualificationApiService);
  private readonly i18n = inject(I18nService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);
  /** Identifies the latest preview request, so a slow answer for a row that was left is dropped. */
  private previewRequest = 0;

  protected readonly statusColors = VERIFICATION_COLORS;
  protected readonly statusKey = verificationKey;

  readonly approveForm = this.fb.group(
    {
      reference: [''],
      issuedAt: [''],
      expiresAt: [''],
      reviewerNotes: [''],
    },
    {
      validators: (group: AbstractControl): ValidationErrors | null => {
        const issued = group.get('issuedAt')?.value as string;
        const expires = group.get('expiresAt')?.value as string;
        return issued && expires && expires < issued ? { endsBeforeStart: true } : null;
      },
    },
  );
  readonly reasonControl = this.fb.control('', [Validators.required, notBlank, Validators.maxLength(2000)]);
  readonly rejecting = signal(false);
  readonly previewState = signal<PreviewState>('idle');
  readonly objectUrl = signal<string | null>(null);
  readonly kind = signal<'pdf' | 'image' | null>(null);
  readonly safeUrl = computed<SafeResourceUrl | null>(() => {
    const url = this.objectUrl();
    return url ? this.sanitizer.bypassSecurityTrustResourceUrl(url) : null;
  });

  /** The document the drawer shows: the one waiting for review, else the current one. */
  readonly document = computed<ComplianceDocument | null>(() => {
    const row = this.row();
    return row ? (reviewableDocument(row) ?? row.document) : null;
  });
  readonly reviewable = computed(() => {
    const row = this.row();
    return row !== null && reviewableDocument(row) !== null;
  });
  readonly title = computed(() => {
    const row = this.row();
    return row ? requirementLabel(this.i18n, row.requirement) : '';
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.releasePreview());

    effect(() => {
      const row = this.row();
      untracked(() => this.open(row));
    });
  }

  close(): void {
    this.releasePreview();
    this.closed.emit();
  }

  startReject(): void {
    this.rejecting.set(true);
    this.reasonControl.markAsUntouched();
  }

  approve(): void {
    const doc = this.document();
    if (!doc || this.rejecting() || this.approveForm.invalid || !this.reviewable()) {
      return;
    }
    const value = this.approveForm.getRawValue();
    this.store
      .approveDocument(doc.id, {
        reference: value.reference || null,
        issuedAt: value.issuedAt || null,
        expiresAt: value.expiresAt || null,
        reviewerNotes: value.reviewerNotes || null,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => this.finish(ok));
  }

  /** A rejection needs a reason: the supplier is told why. */
  reject(): void {
    const doc = this.document();
    this.reasonControl.markAsTouched();
    if (!doc || this.reasonControl.invalid || !this.reviewable()) {
      return;
    }
    this.store
      .rejectDocument(doc.id, { reason: this.reasonControl.value, reviewerNotes: this.approveForm.getRawValue().reviewerNotes || null })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => this.finish(ok));
  }

  download(): void {
    const doc = this.document();
    if (!doc) {
      return;
    }
    this.api
      .downloadDocument(doc.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (blob) => downloadBlob(blob, doc.originalName ?? 'document'), error: () => this.previewState.set('error') });
  }

  private finish(ok: boolean): void {
    if (ok) {
      this.releasePreview();
      this.decided.emit();
    }
  }

  private open(row: DossierRow | null): void {
    this.releasePreview();
    this.rejecting.set(false);
    this.store.clearError();
    this.reasonControl.reset('');
    if (!row) {
      return;
    }
    const doc = reviewableDocument(row) ?? row.document;
    this.approveForm.reset({
      reference: doc?.reference ?? '',
      issuedAt: doc?.issuedAt ?? '',
      expiresAt: doc?.expiresAt ?? '',
      reviewerNotes: '',
    });
    this.approveForm.controls.expiresAt.setValidators(row.requirement.requiresExpiry ? [Validators.required] : []);
    this.approveForm.controls.expiresAt.updateValueAndValidity();
    this.store.loadHistory(this.supplierId(), row.requirement.id);

    if (!doc?.hasFile) {
      this.previewState.set('unsupported');
      return;
    }
    this.previewState.set('loading');
    const request = ++this.previewRequest;
    this.api
      .previewDocument(doc.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          if (request !== this.previewRequest) {
            return;
          }
          const kind = previewKind(blob.type || doc.mimeType);
          if (kind === null) {
            this.previewState.set('unsupported');
            return;
          }
          this.kind.set(kind);
          this.objectUrl.set(URL.createObjectURL(blob));
          this.previewState.set('ready');
        },
        error: () => {
          if (request === this.previewRequest) {
            this.previewState.set('error');
          }
        },
      });
  }

  private releasePreview(): void {
    this.previewRequest++;
    const url = this.objectUrl();
    if (url) {
      URL.revokeObjectURL(url);
    }
    this.objectUrl.set(null);
    this.kind.set(null);
    this.previewState.set('idle');
  }
}
