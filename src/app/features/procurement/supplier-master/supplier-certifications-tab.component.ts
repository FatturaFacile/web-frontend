import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
  untracked,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AttachmentsApiService } from '@core/api/attachments-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierMasterApiService } from '@data-access/procurement/supplier-master-api.service';
import {
  Certification,
  CertificationInput,
  CertificationMatrixRow,
  DOCUMENT_TYPES,
  VerificationStatus,
} from '@domain/procurement/supplier-master.models';
import { downloadBlob, ModalActionsDirective, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { NzUploadFile, NzUploadModule } from 'ng-zorro-antd/upload';
import { catchError, map, of, switchMap } from 'rxjs';
import { SupplierDetailStore } from './supplier-detail.store';
import {
  applyFieldErrors,
  certificationDotColor,
  certificationStateColor,
  documentTypeKey,
  expiryCountdown,
  fromIsoDate,
  issueKey,
  messageKeyOf,
  timelineOrder,
  toIsoDate,
  verificationColor,
} from './supplier-master.helpers';

const MAX_EVIDENCE_BYTES = 25 * 1024 * 1024;

type DialogMode = 'add' | 'edit' | 'renew';

/**
 * Certifications and compliance of a supplier: the validity matrix against the documents the country requires, the
 * certificates with their expiry countdown, a timeline, add / renew / edit / delete with the evidence upload and the
 * verification by the company.
 */
@Component({
  selector: 'app-supplier-certifications-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    ModalActionsDirective,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzEmptyModule,
    NzFormModule,
    NzIconModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    NzTimelineModule,
    NzTooltipModule,
    NzUploadModule,
  ],
  template: `
    @if (store.forbidden()) {
      <nz-alert nzType="warning" nzShowIcon class="gap" [nzMessage]="'supplier_master.forbidden' | translate" />
    } @else if (store.error()) {
      <nz-alert
        nzType="error"
        nzShowIcon
        class="gap"
        [nzMessage]="'supplier_master.cert.error' | translate"
        [nzDescription]="store.error()"
      />
    }

    @if (blockingIssues().length > 0) {
      <nz-alert
        nzType="error"
        nzShowIcon
        class="gap"
        [nzMessage]="'supplier_master.cert.blocking' | translate"
        [nzDescription]="issuesList"
        data-testid="blocking-issues"
      />
      <ng-template #issuesList>
        <ul class="issues">
          @for (issue of blockingIssues(); track $index) {
            <li>
              {{ issueKey(issue.code) | translate }}
              @if (issue.document_type) {
                — {{ docKey(issue.document_type) | translate }}
              }
            </li>
          }
        </ul>
      </ng-template>
    }

    <nz-card [nzTitle]="'supplier_master.cert.matrix' | translate" class="gap" data-testid="validity-matrix">
      <nz-table
        [nzData]="matrix()"
        [nzFrontPagination]="false"
        [nzLoading]="store.busy()['certifications'] === true"
        [nzNoResult]="noMatrix"
        nzSize="small"
      >
        <thead>
          <tr>
            <th>{{ 'supplier_master.cert.col.type' | translate }}</th>
            <th>{{ 'supplier_master.cert.col.requirement' | translate }}</th>
            <th>{{ 'supplier_master.cert.col.state' | translate }}</th>
            <th>{{ 'supplier_master.cert.col.expires' | translate }}</th>
            <th>{{ 'supplier_master.cert.col.po' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of matrix(); track row.document_type) {
            <tr>
              <td>{{ docKey(row.document_type) | translate }}</td>
              <td>
                {{ (row.required ? 'supplier_master.cert.required' : 'supplier_master.cert.optional') | translate }}
              </td>
              <td>
                <nz-tag [nzColor]="stateColor(row)">{{
                  'supplier_master.certState.' + row.state | translate
                }}</nz-tag>
              </td>
              <td>
                @if (row.expires_at) {
                  {{ row.expires_at }} · {{ countdown(row.days_left) }}
                } @else {
                  <span class="muted">—</span>
                }
              </td>
              <td>
                @if (row.is_blocking && (row.state === 'missing' || row.state === 'expired' || row.verification_status === 'rejected')) {
                  <nz-tag nzColor="error">{{ 'supplier_master.cert.blocksPo' | translate }}</nz-tag>
                } @else if (row.is_blocking) {
                  <nz-tag>{{ 'supplier_master.cert.watchedForPo' | translate }}</nz-tag>
                } @else {
                  <span class="muted">—</span>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      <ng-template #noMatrix>
        <nz-empty [nzNotFoundContent]="'supplier_master.cert.emptyMatrix' | translate" />
      </ng-template>
    </nz-card>

    <nz-card [nzTitle]="'supplier_master.cert.list' | translate" class="gap" data-testid="certificate-list">
      <button nz-button nzType="primary" type="button" (click)="open('add')" data-testid="add-certification" class="add">
        <span nz-icon nzType="plus" aria-hidden="true"></span>
        {{ 'supplier_master.cert.add' | translate }}
      </button>
      <nz-table
        [nzData]="certificates()"
        [nzFrontPagination]="false"
        [nzLoading]="store.busy()['certifications'] === true || store.busy()['certificationSave'] === true"
        [nzNoResult]="noCerts"
        nzSize="small"
      >
        <thead>
          <tr>
            <th>{{ 'supplier_master.cert.col.type' | translate }}</th>
            <th>{{ 'supplier_master.cert.col.number' | translate }}</th>
            <th>{{ 'supplier_master.cert.col.authority' | translate }}</th>
            <th>{{ 'supplier_master.cert.col.expires' | translate }}</th>
            <th>{{ 'supplier_master.cert.col.state' | translate }}</th>
            <th>{{ 'supplier_master.cert.col.verification' | translate }}</th>
            <th>{{ 'supplier_master.cert.col.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (cert of certificates(); track cert.id) {
            <tr [attr.data-testid]="'cert-' + cert.id">
              <td>
                {{ docKey(cert.document_type) | translate }}
                @if (cert.is_blocking) {
                  <nz-tag nzColor="red" nz-tooltip [nzTooltipTitle]="'supplier_master.cert.blocksPo' | translate">
                    <span nz-icon nzType="stop" aria-hidden="true"></span>
                  </nz-tag>
                }
                @if (cert.is_mandatory) {
                  <nz-tag>{{ 'supplier_master.cert.mandatory' | translate }}</nz-tag>
                }
              </td>
              <td>{{ cert.certificate_number ?? '—' }}</td>
              <td>{{ cert.issuing_authority ?? '—' }}</td>
              <td>
                @if (cert.expires_at) {
                  {{ cert.expires_at }}
                  <div class="muted">{{ countdown(cert.days_left) }}</div>
                } @else {
                  —
                }
              </td>
              <td>
                <nz-tag [nzColor]="stateColor(cert)">{{ 'supplier_master.certState.' + cert.state | translate }}</nz-tag>
              </td>
              <td>
                @if (cert.verification_status; as status) {
                  <nz-tag [nzColor]="verificationColor(status)">{{
                    'supplier_master.verification.' + status | translate
                  }}</nz-tag>
                }
              </td>
              <td class="row-actions">
                @if (cert.attachment_id) {
                  <button nz-button nzSize="small" nzType="link" type="button" (click)="download(cert)">
                    <span nz-icon nzType="paper-clip" aria-hidden="true"></span>
                    {{ 'supplier_master.cert.evidence' | translate }}
                  </button>
                }
                <button nz-button nzSize="small" nzType="link" type="button" (click)="open('edit', cert)">
                  {{ 'supplier_master.cert.edit' | translate }}
                </button>
                <button nz-button nzSize="small" nzType="link" type="button" (click)="open('renew', cert)">
                  {{ 'supplier_master.cert.renew' | translate }}
                </button>
                @if (cert.verification_status !== 'verified') {
                  <button nz-button nzSize="small" nzType="link" type="button" (click)="verify(cert, 'verified')">
                    {{ 'supplier_master.cert.verify' | translate }}
                  </button>
                }
                @if (cert.verification_status !== 'rejected') {
                  <button nz-button nzSize="small" nzType="link" nzDanger type="button" (click)="verify(cert, 'rejected')">
                    {{ 'supplier_master.cert.reject' | translate }}
                  </button>
                }
                <button
                  nz-button
                  nzSize="small"
                  nzType="link"
                  nzDanger
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'supplier_master.cert.deleteConfirm' | translate"
                  (nzOnConfirm)="remove(cert)"
                >
                  {{ 'supplier_master.cert.delete' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      <ng-template #noCerts>
        <nz-empty [nzNotFoundContent]="'supplier_master.cert.empty' | translate" />
      </ng-template>
    </nz-card>

    <nz-card [nzTitle]="'supplier_master.cert.timeline' | translate" data-testid="certificate-timeline">
      @if (timeline().length === 0) {
        <nz-empty [nzNotFoundContent]="'supplier_master.cert.empty' | translate" />
      } @else {
        <nz-timeline>
          @for (cert of timeline(); track cert.id) {
            <nz-timeline-item [nzColor]="dot(cert)">
              <strong>{{ docKey(cert.document_type) | translate }}</strong>
              — {{ 'supplier_master.certState.' + cert.state | translate }}
              <div class="muted">
                @if (cert.expires_at) {
                  {{ cert.expires_at }} · {{ countdown(cert.days_left) }}
                } @else {
                  {{ 'supplier_master.cert.noExpiry' | translate }}
                }
              </div>
            </nz-timeline-item>
          }
        </nz-timeline>
      }
    </nz-card>

    <nz-modal
      appModalActions
      okAction="save"
      [nzVisible]="dialogOpen()"
      [nzTitle]="'supplier_master.cert.dialog.' + mode() | translate"
      [nzOkLoading]="store.busy()['certificationSave'] === true"
      (nzOnCancel)="close()"
      (nzOnOk)="submit()"
    >
      <ng-container *nzModalContent>
        <form nz-form nzLayout="vertical" [formGroup]="form" data-testid="certification-form">
          <nz-form-item>
            <nz-form-label nzRequired nzFor="cert_document_type">{{
              'supplier_master.cert.col.type' | translate
            }}</nz-form-label>
            <nz-form-control [nzErrorTip]="tip('document_type')">
              <nz-select nzId="cert_document_type" formControlName="document_type" nzShowSearch>
                @for (type of documentTypes(); track type) {
                  <nz-option [nzValue]="type" [nzLabel]="docKey(type) | translate" />
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="cert_number">{{ 'supplier_master.cert.col.number' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="tip('certificate_number')">
              <input nz-input id="cert_number" formControlName="certificate_number" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="cert_authority">{{ 'supplier_master.cert.col.authority' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="tip('issuing_authority')">
              <input nz-input id="cert_authority" formControlName="issuing_authority" />
            </nz-form-control>
          </nz-form-item>
          <div class="two">
            <nz-form-item>
              <nz-form-label nzFor="cert_issued">{{ 'supplier_master.cert.issuedAt' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('issued_at')">
                <nz-date-picker nzId="cert_issued" formControlName="issued_at" class="full" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="cert_expires">{{ 'supplier_master.cert.col.expires' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('expires_at')">
                <nz-date-picker nzId="cert_expires" formControlName="expires_at" class="full" />
              </nz-form-control>
            </nz-form-item>
          </div>
          <div class="two">
            <span nz-checkbox formControlName="is_mandatory">{{ 'supplier_master.cert.mandatory' | translate }}</span>
            <span nz-checkbox formControlName="is_blocking">{{ 'supplier_master.cert.blocksPo' | translate }}</span>
          </div>
          <nz-form-item>
            <nz-form-label nzFor="cert_notes">{{ 'supplier_master.cert.notes' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="tip('notes')">
              <textarea nz-input id="cert_notes" formControlName="notes" rows="2"></textarea>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label>{{ 'supplier_master.cert.evidence' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-upload
                [nzBeforeUpload]="pick"
                [nzFileList]="fileList()"
                [nzRemove]="dropFile"
                data-testid="evidence-upload"
              >
                <button nz-button type="button">
                  <span nz-icon nzType="upload" aria-hidden="true"></span>
                  {{ 'supplier_master.cert.upload' | translate }}
                </button>
              </nz-upload>
              @if (editing()?.attachment_id && !file()) {
                <div class="muted">{{ 'supplier_master.cert.evidenceKept' | translate }}</div>
              }
            </nz-form-control>
          </nz-form-item>
        </form>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .gap {
      display: block;
      margin-bottom: 16px;
    }
    .add {
      margin-bottom: 12px;
    }
    .issues {
      margin: 0;
      padding-left: 18px;
    }
    .muted {
      color: rgba(0, 0, 0, 0.45);
      font-size: 12px;
    }
    .row-actions {
      white-space: nowrap;
    }
    .two {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0 16px;
      margin-bottom: 8px;
    }
    .full {
      width: 100%;
    }
  `,
})
export class SupplierCertificationsTabComponent implements OnInit {
  protected readonly store = inject(SupplierDetailStore);
  private readonly attachments = inject(AttachmentsApiService);
  private readonly masterApi = inject(SupplierMasterApiService);
  private readonly i18n = inject(I18nService);
  private readonly message = inject(NzMessageService);

  protected readonly issueKey = issueKey;
  protected readonly docKey = documentTypeKey;
  protected readonly verificationColor = verificationColor;

  protected readonly certificates = computed(() => this.store.certifications()?.data ?? []);
  protected readonly matrix = computed(() => this.store.certifications()?.matrix ?? []);
  protected readonly blockingIssues = computed(() => this.store.certifications()?.blocking_issues ?? []);
  protected readonly timeline = computed(() => timelineOrder(this.certificates()));

  /** The document types of the supplier country plus the international ones; the whole list without a catalog. */
  protected readonly documentTypes = computed<string[]>(() => {
    const catalog = this.store.catalog();
    const country = this.store.certifications()?.country_code ?? null;
    if (!catalog) {
      return [...DOCUMENT_TYPES];
    }
    const types = new Set<string>();
    for (const scope of [country, 'international']) {
      const entry = scope ? catalog[scope] : undefined;
      entry?.required.forEach((type) => types.add(type));
      entry?.optional.forEach((type) => types.add(type));
    }
    this.certificates().forEach((cert) => types.add(cert.document_type));
    return types.size > 0 ? [...types] : [...DOCUMENT_TYPES];
  });

  protected readonly dialogOpen = signal(false);
  protected readonly mode = signal<DialogMode>('add');
  protected readonly editing = signal<Certification | null>(null);
  protected readonly file = signal<File | null>(null);
  protected readonly fileList = computed<NzUploadFile[]>(() => {
    const file = this.file();
    return file ? [{ uid: file.name, name: file.name, status: 'done' }] : [];
  });

  protected readonly form = new FormGroup({
    document_type: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    certificate_number: new FormControl<string>('', { nonNullable: true, validators: [Validators.maxLength(100)] }),
    issuing_authority: new FormControl<string>('', { nonNullable: true, validators: [Validators.maxLength(150)] }),
    issued_at: new FormControl<Date | null>(null),
    expires_at: new FormControl<Date | null>(null),
    is_mandatory: new FormControl<boolean>(false, { nonNullable: true }),
    is_blocking: new FormControl<boolean>(false, { nonNullable: true }),
    notes: new FormControl<string>('', { nonNullable: true, validators: [Validators.maxLength(2000)] }),
  });

  constructor() {
    // A failed save leaves the dialog open: the field messages of the API go on the form.
    effect(() => {
      const errors = this.store.fieldErrors();
      if (Object.keys(errors).length > 0) {
        untracked(() => applyFieldErrors(this.form, errors));
      }
    });
  }

  ngOnInit(): void {
    this.store.loadCertifications();
  }

  protected stateColor(item: { state: Certification['state'] | CertificationMatrixRow['state'] }): string {
    return certificationStateColor(item.state);
  }

  protected dot(cert: Certification): 'green' | 'orange' | 'red' | 'blue' | 'gray' {
    return certificationDotColor(cert.state);
  }

  protected countdown(daysLeft: number | null): string {
    const result = expiryCountdown(daysLeft);
    return this.i18n.translate(result.key, { days: result.days });
  }

  protected tip(field: string): string {
    const errors = this.form.get(field)?.errors;
    if (!errors) {
      return '';
    }
    const server: unknown = errors['serverError'];
    if (typeof server === 'string') {
      const key = messageKeyOf(server);
      return key ? this.i18n.translate(key) : server;
    }
    return errors['required']
      ? this.i18n.translate('supplier_master.validation.required')
      : this.i18n.translate('supplier_master.validation.length');
  }

  /** Keeps the picked file for the upload after the save; the request is sent by `submit`. */
  protected readonly pick = (file: NzUploadFile): boolean => {
    const picked = file as unknown as File;
    if (picked.size > MAX_EVIDENCE_BYTES) {
      this.message.error(this.i18n.translate('supplier_master.upload.tooLarge'));
      return false;
    }
    this.file.set(picked);
    return false;
  };

  protected readonly dropFile = (): boolean => {
    this.file.set(null);
    return true;
  };

  protected open(mode: DialogMode, cert: Certification | null = null): void {
    this.mode.set(mode);
    this.editing.set(mode === 'edit' ? cert : null);
    this.file.set(null);
    this.store.clearError();
    const type = this.documentTypes()[0] ?? '';
    this.form.reset({
      document_type: cert?.document_type ?? type,
      certificate_number: mode === 'renew' ? '' : (cert?.certificate_number ?? ''),
      issuing_authority: cert?.issuing_authority ?? '',
      issued_at: mode === 'edit' ? fromIsoDate(cert?.issued_at) : null,
      expires_at: mode === 'edit' ? fromIsoDate(cert?.expires_at) : null,
      is_mandatory: cert?.is_mandatory ?? false,
      is_blocking: cert?.is_blocking ?? false,
      notes: mode === 'renew' ? '' : (cert?.notes ?? ''),
    });
    if (mode === 'edit') {
      this.form.controls.document_type.disable();
    } else {
      this.form.controls.document_type.enable();
    }
    this.dialogOpen.set(true);
  }

  protected close(): void {
    this.dialogOpen.set(false);
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    const issued = toIsoDate(value.issued_at);
    const expires = toIsoDate(value.expires_at);
    if (issued !== null && expires !== null && expires < issued) {
      this.form.controls.expires_at.setErrors({
        serverError: this.i18n.translate('supplier_master.validation.expiryBeforeIssue'),
      });
      return;
    }

    const input: CertificationInput = {
      certificate_number: value.certificate_number.trim() || null,
      issuing_authority: value.issuing_authority.trim() || null,
      country_code: this.store.certifications()?.country_code ?? null,
      issued_at: issued,
      expires_at: expires,
      is_mandatory: value.is_mandatory,
      is_blocking: value.is_blocking,
      notes: value.notes.trim() || null,
    };

    const done = (cert: Certification): void => this.afterSave(cert);
    const editing = this.editing();
    if (this.mode() === 'edit' && editing) {
      this.store.updateCertification(editing.id, input, done);
    } else {
      this.store.addCertification({ ...input, document_type: value.document_type }, done);
    }
  }

  /** Uploads the evidence of the saved certification and links it, then reloads the lists. */
  private afterSave(cert: Certification): void {
    const file = this.file();
    if (file === null) {
      this.finish(cert);
      return;
    }
    this.attachments
      .upload('supplier_document', cert.id, file)
      .pipe(
        map((res) => res.data.id),
        switchMap((attachmentId) =>
          this.masterApi.updateCertification(cert.id, { attachment_id: attachmentId }),
        ),
        catchError(() => {
          this.message.error(this.i18n.translate('supplier_master.upload.failed'));
          return of(null);
        }),
      )
      .subscribe(() => this.finish(cert));
  }

  private finish(_cert: Certification): void {
    this.dialogOpen.set(false);
    this.file.set(null);
    this.message.success(this.i18n.translate('supplier_master.cert.saved'));
    this.store.loadCertifications();
    this.store.loadEligibility();
  }

  protected verify(cert: Certification, status: VerificationStatus): void {
    this.store.verifyCertification(cert.id, status, () => {
      this.message.success(this.i18n.translate('supplier_master.cert.verified'));
      this.store.loadCertifications();
      this.store.loadEligibility();
    });
  }

  protected remove(cert: Certification): void {
    this.store.deleteCertification(cert.id, () => {
      this.message.success(this.i18n.translate('supplier_master.cert.deleted'));
      this.store.loadCertifications();
      this.store.loadEligibility();
    });
  }

  protected download(cert: Certification): void {
    if (!cert.attachment_id) {
      return;
    }
    this.attachments.download(cert.attachment_id).subscribe({
      next: (blob) => downloadBlob(blob, `${cert.document_type}-${cert.certificate_number ?? cert.id}`),
      error: () => this.message.error(this.i18n.translate('supplier_master.upload.downloadFailed')),
    });
  }
}
