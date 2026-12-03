import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  applyServerErrors,
  EmployeeDocumentResource,
  HrEmployeeApiService,
  I18nService,
  isValidationError,
} from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { reportHttpError, saveBlob } from '../shared/hr-http.util';
import { Employee360ApiService } from './employee-360-api.service';

/**
 * Version history of a personnel file document (contract, amendment, payslip): every version with its download and, for
 * the latest one, the upload of a new version. Versions are immutable: there is nothing to edit or delete here.
 */
@Component({
  selector: 'app-document-versions-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDividerModule,
    NzDrawerModule,
    NzFormModule,
    NzInputModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    <nz-drawer [nzVisible]="document() !== null" [nzTitle]="'HCM_MD.DOCUMENT_VERSIONS' | translate" [nzWidth]="640" (nzOnClose)="closed.emit()">
      <ng-container *nzDrawerContent>
        <nz-alert nzType="info" nzShowIcon class="mb-3" [nzMessage]="'HCM360.VERSIONS_IMMUTABLE' | translate" />
        @if (failed()) {
          <nz-alert nzType="error" nzShowIcon class="mb-3" data-testid="versions-error" [nzMessage]="'HCM360.LOAD_ERROR' | translate" />
        }
        <nz-table #table [nzData]="versions()" [nzLoading]="loading()" [nzShowPagination]="false" nzSize="small" [nzNoResult]="'hrmCommon.empty' | translate">
          <thead>
            <tr>
              <th>{{ 'HCM360.VERSION' | translate }}</th>
              <th>{{ 'hrmCommon.title' | translate }}</th>
              <th>{{ 'hrmEmp.issueDate' | translate }}</th>
              <th>{{ 'hrmEmp.expiryDate' | translate }}</th>
              <th>{{ 'HCM360.UPLOADED_AT' | translate }}</th>
              <th>{{ 'hrmCommon.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (version of table.data; track version.id) {
              <tr data-testid="version-row">
                <td>
                  {{ 'HCM_MD.VERSION_N' | translate: { n: version.version ?? 1 } }}
                  @if (version.is_current) {
                    <nz-tag nzColor="green">{{ 'HCM360.VERSION_CURRENT' | translate }}</nz-tag>
                  }
                </td>
                <td>{{ version.title }}</td>
                <td>{{ version.issue_date | date: 'mediumDate' }}</td>
                <td>{{ version.expiry_date | date: 'mediumDate' }}</td>
                <td>{{ version.created_at | date: 'short' }}</td>
                <td>
                  <button nz-button nzSize="small" type="button" data-testid="download-version" (click)="download(version)">
                    {{ 'hrmCommon.download' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>

        @if (canUpload()) {
          <nz-divider />
          <h4 class="mb-2">{{ 'HCM_MD.UPLOAD_NEW_VERSION' | translate }}</h4>
          <form nz-form nzLayout="vertical" [formGroup]="form" data-testid="version-form">
            <nz-form-item>
              <nz-form-label nzRequired nzFor="dv-file">{{ 'hrmEmp.file' | translate }}</nz-form-label>
              <nz-form-control [nzValidateStatus]="fileMissing() ? 'error' : ''" [nzErrorTip]="'hrmCommon.required' | translate">
                <input id="dv-file" type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.odt,.txt" (change)="onFileSelected($event)" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="dv-title">{{ 'hrmCommon.title' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="'hrmCommon.tooLong' | translate: { max: 200 }">
                <input nz-input id="dv-title" maxlength="200" formControlName="title" />
              </nz-form-control>
            </nz-form-item>
            <div class="grid grid-cols-2 gap-3">
              <nz-form-item>
                <nz-form-label nzFor="dv-issue">{{ 'hrmEmp.issueDate' | translate }}</nz-form-label>
                <nz-form-control><input nz-input id="dv-issue" type="date" formControlName="issue_date" /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="dv-expiry">{{ 'hrmEmp.expiryDate' | translate }}</nz-form-label>
                <nz-form-control><input nz-input id="dv-expiry" type="date" formControlName="expiry_date" /></nz-form-control>
              </nz-form-item>
            </div>
            <button nz-button nzType="primary" type="button" data-testid="upload-version" [nzLoading]="saving()" [disabled]="form.invalid || !file()" (click)="upload()">
              {{ 'HCM_MD.UPLOAD_NEW_VERSION' | translate }}
            </button>
          </form>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class DocumentVersionsDrawerComponent {
  private readonly api = inject(Employee360ApiService);
  private readonly documentsApi = inject(HrEmployeeApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  /** The document whose history is shown; `null` keeps the drawer closed. It must be the latest version to take a new one. */
  readonly document = input<EmployeeDocumentResource | null>(null);
  readonly canWrite = input(false);
  readonly closed = output<void>();
  /** A version was uploaded: the list of the personnel file shows the new current one. */
  readonly uploaded = output<EmployeeDocumentResource>();

  protected readonly versions = signal<EmployeeDocumentResource[]>([]);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly saving = signal(false);
  protected readonly file = signal<File | null>(null);
  protected readonly fileMissing = signal(false);
  protected readonly canUpload = computed(() => this.canWrite() && this.document()?.is_current !== false);

  protected readonly form = this.fb.group({
    title: ['', Validators.maxLength(200)],
    issue_date: [''],
    expiry_date: [''],
  });

  constructor() {
    effect(() => {
      const document = this.document();

      if (document === null) {
        return;
      }

      untracked(() => {
        this.file.set(null);
        this.fileMissing.set(false);
        this.form.reset();
        this.load(document.id);
      });
    });
  }

  protected onFileSelected(event: Event): void {
    const selected = (event.target as HTMLInputElement).files?.item(0) ?? null;

    this.file.set(selected);
    this.fileMissing.set(selected === null);
  }

  protected download(version: EmployeeDocumentResource): void {
    this.documentsApi.downloadEmployeeDocument(version.id).subscribe({
      next: (blob) => saveBlob(blob, version.original_name ?? version.title),
      error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
    });
  }

  protected upload(): void {
    const document = this.document();
    const file = this.file();

    if (document === null || this.form.invalid || !file) {
      this.fileMissing.set(!file);
      this.form.markAllAsTouched();

      return;
    }

    const value = this.form.getRawValue();

    this.saving.set(true);
    this.api
      .uploadDocumentVersion(document.id, {
        file,
        title: value.title.trim() || null,
        issue_date: value.issue_date || null,
        expiry_date: value.expiry_date || null,
      })
      .subscribe({
        next: (res) => {
          this.saving.set(false);
          this.message.success(this.i18n.translate('HCM360.VERSION_UPLOADED'));
          this.uploaded.emit(res.data);
        },
        error: (err: unknown) => {
          this.saving.set(false);

          if (isValidationError(err)) {
            applyServerErrors(this.form, err);
            this.message.error(err.error.message);
          } else {
            reportHttpError(err, this.message, this.i18n);
          }
        },
      });
  }

  private load(documentId: string): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.listDocumentVersions(documentId).subscribe({
      next: (res) => {
        this.versions.set(Array.isArray(res.data) ? res.data : []);
        this.loading.set(false);
      },
      error: () => {
        this.versions.set([]);
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }
}
