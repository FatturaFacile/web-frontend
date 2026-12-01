import { afterNextRender, Component, inject, Injector, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { applyFieldErrors } from '../../core/supplier-api-error';
import { SupplierFormErrors } from '../../core/supplier-form-errors';
import { formatFileSize } from '../../core/supplier-file-download';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierLabels } from '../../core/supplier-labels';
import { SupplierTranslatePipe, SupplierTranslator } from '../../core/supplier-translator.service';
import {
  checkUploadFile,
  DossierDocument,
  DossierRow,
  expiryCountdown,
  expiryUrgency,
  isExpiryBeforeIssue,
  UploadFileProblem,
} from '../../domain/qualification.model';
import { DossierStore } from '../../state/dossier.store';
import { criticalityColor, urgencyColor, verificationColor } from '../../ui/colors';
import { SupplierStateComponent, SupplierTagComponent } from '../../ui/supplier-ui.components';

/**
 * `/supplier-area/dossier`: the checklist of documents the buyer requires, with status, criticality and expiry countdown;
 * a warning while a blocking document stops orders and payments; upload (or renewal) with reference and dates; the
 * history of every version; the file of each version.
 */
@Component({
  selector: 'app-supplier-dossier-page',
  imports: [
    ReactiveFormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzProgressModule,
    NzTableModule,
    NzTagModule,
    SupplierTranslatePipe,
    SupplierStateComponent,
    SupplierTagComponent,
  ],
  providers: [DossierStore],
  template: `
    <h1>{{ 'SUPPLIER_QUALIFICATION.PORTAL.DOSSIER_TITLE' | st }}</h1>

    <app-supplier-state
      [loading]="store.loading() && !store.dossier()"
      [error]="store.error()"
      [empty]="store.dossier() !== null && store.rows().length === 0"
      emptyKey="SUPPLIER_QUALIFICATION.DOSSIER.EMPTY"
      (retry)="store.load()"
    >
      @if (store.dossier(); as dossier) {
        @if (dossier.blockedWarning.isBlocked) {
          <nz-alert
            class="blocked"
            nzType="error"
            nzShowIcon
            role="alert"
            [nzMessage]="(dossier.blockedWarning.messageKey ?? 'SUPPLIER_QUALIFICATION.PORTAL.BLOCKED_WARNING') | st"
            [nzDescription]="blockedList"
          />
          <ng-template #blockedList>
            <ul class="blocked-list">
              @for (item of dossier.blockedWarning.documents; track item.requirementId) {
                <li>
                  <strong>{{ labels.documentNameOf(item.code) }}</strong>
                  <span> - {{ 'SUPPLIER_QUALIFICATION.REASON.' + item.reason | st }}</span>
                </li>
              }
            </ul>
          </ng-template>
        } @else {
          <nz-alert
            class="blocked"
            nzType="success"
            nzShowIcon
            [nzMessage]="'SUPPLIER_QUALIFICATION.DOSSIER.COMPLIANT' | st"
          />
        }
        @if (dossier.blockedWarning.hasActiveOverride) {
          <p><app-supplier-tag prefix="SUPPLIER_QUALIFICATION.OVERRIDE" value="ACTIVE" color="blue" /></p>
        }

        <section class="summary" [attr.aria-label]="'SUPPLIER_QUALIFICATION.DOSSIER.COMPLETENESS' | st">
          <span>{{ 'SUPPLIER_QUALIFICATION.DOSSIER.COMPLETENESS' | st }}</span>
          <nz-progress [nzPercent]="dossier.summary.completenessPercent" nzType="line" />
          <span>
            {{ 'SUPPLIER_QUALIFICATION.DOSSIER.REQUIRED_DOCUMENTS' | st }}:
            {{ dossier.summary.approvedCount }} / {{ dossier.summary.requiredCount }}
          </span>
          @if (dossier.summary.warningCount > 0) {
            <span>{{ 'SUPPLIER_QUALIFICATION.DOSSIER.WARNINGS' | st }}: {{ dossier.summary.warningCount }}</span>
          }
        </section>

        <p class="hint">{{ 'SUPPLIER_QUALIFICATION.PORTAL.UPLOAD_HINT' | st }}</p>

        <nz-table #table [nzData]="store.rows()" [nzShowPagination]="false" nzSize="middle">
          <thead>
            <tr>
              <th scope="col">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.COLUMN.DOCUMENT' | st }}</th>
              <th scope="col">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.COLUMN.CRITICALITY' | st }}</th>
              <th scope="col">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.COLUMN.STATUS' | st }}</th>
              <th scope="col">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.COLUMN.EXPIRY' | st }}</th>
              <th scope="col">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.COLUMN.ACTIONS' | st }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.requirement.id) {
              <tr [attr.data-requirement]="row.requirement.code">
                <td>
                  <strong>{{ labels.documentName(row.requirement) }}</strong>
                  @if (labels.documentDescription(row.requirement); as description) {
                    <div class="muted">{{ description }}</div>
                  }
                  @if (row.requirement.legalReference) {
                    <div class="muted">
                      {{ 'SUPPLIER_QUALIFICATION.DOSSIER.LEGAL_REFERENCE' | st }}: {{ row.requirement.legalReference }}
                    </div>
                  }
                  @if (row.requirement.issuingAuthority) {
                    <div class="muted">
                      {{ 'SUPPLIER_QUALIFICATION.DOSSIER.ISSUING_AUTHORITY' | st }}: {{ row.requirement.issuingAuthority }}
                    </div>
                  }
                  @if (row.document?.rejectionReason; as reason) {
                    @if (row.status === 'REJECTED') {
                      <div class="rejection" role="note">
                        {{ 'SUPPLIER_QUALIFICATION.DOSSIER.REJECTION_REASON' | st }}: {{ reason }}
                      </div>
                    }
                  }
                </td>
                <td>
                  <app-supplier-tag
                    prefix="SUPPLIER_QUALIFICATION.CRITICALITY"
                    [value]="row.requirement.criticality"
                    [color]="criticalityColor(row.requirement.criticality)"
                  />
                  @if (row.isBlocking) {
                    <div class="muted">{{ 'SUPPLIER_QUALIFICATION.CRITICALITY.BLOCKING_HINT' | st }}</div>
                  }
                </td>
                <td>
                  <app-supplier-tag
                    prefix="SUPPLIER_QUALIFICATION.STATUS"
                    [value]="row.status"
                    [color]="verificationColor(row.status)"
                  />
                  @if (row.pendingRenewal) {
                    <div class="muted">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.PENDING_RENEWAL' | st }}</div>
                  }
                </td>
                <td>
                  @if (row.document?.expiresAt; as expiresAt) {
                    <div>{{ fmt.date(expiresAt) }}</div>
                  }
                  @if (expiry(row); as countdown) {
                    <nz-tag [nzColor]="countdown.color">{{ countdown.key | st: countdown.params }}</nz-tag>
                  }
                </td>
                <td class="actions">
                  <button nz-button nzType="primary" nzSize="small" type="button" (click)="openUpload(row)">
                    {{
                      (row.document
                        ? 'SUPPLIER_QUALIFICATION.DOSSIER.REPLACE'
                        : 'SUPPLIER_QUALIFICATION.DOSSIER.UPLOAD'
                      ) | st
                    }}
                  </button>
                  @if (row.document) {
                    <button nz-button nzSize="small" type="button" (click)="openHistory(row)">
                      {{ 'SUPPLIER_QUALIFICATION.DOSSIER.HISTORY' | st }}
                    </button>
                  }
                  @if (row.document; as current) {
                    @if (current.hasFile) {
                      <button nz-button nzSize="small" type="button" (click)="download(current)">
                        {{ 'SUPPLIER_QUALIFICATION.DOSSIER.DOWNLOAD' | st }}
                      </button>
                    }
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </app-supplier-state>

    @if (uploadFor(); as row) {
      <section class="panel" aria-labelledby="dossier-upload-title">
        <h2 id="dossier-upload-title">
          {{
            (row.document ? 'SUPPLIER_QUALIFICATION.DOSSIER.REPLACE' : 'SUPPLIER_QUALIFICATION.DOSSIER.UPLOAD') | st
          }}: {{ labels.documentName(row.requirement) }}
        </h2>
        <p class="hint">{{ 'SUPPLIER_QUALIFICATION.PORTAL.UPLOAD_HINT' | st }}</p>
        @if (uploadError(); as message) {
          <nz-alert nzType="error" nzShowIcon role="alert" [nzMessage]="message" />
        }
        <form [formGroup]="uploadForm" (ngSubmit)="submitUpload()" novalidate>
          <label for="dossier-upload-file">{{ 'SUPPLIER_ORDERS.ATTACHMENT.FILE' | st }}</label>
          <input
            id="dossier-upload-file"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            (change)="onFileChosen($event)"
          />
          @if (file(); as chosen) {
            <div class="muted">{{ chosen.name }} ({{ size(chosen) }})</div>
          }
          @if (fileProblemText(); as message) {
            <div class="field-error" role="alert">{{ message }}</div>
          }

          <label for="dossier-upload-reference">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.REFERENCE' | st }}</label>
          <input nz-input id="dossier-upload-reference" maxlength="100" formControlName="reference" />
          @if (formErrors.of(uploadForm.controls.reference); as message) {
            <div class="field-error" role="alert">{{ message }}</div>
          }

          <label for="dossier-upload-issued">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.ISSUED_AT' | st }}</label>
          <input nz-input id="dossier-upload-issued" type="date" formControlName="issuedAt" />
          @if (formErrors.of(uploadForm.controls.issuedAt); as message) {
            <div class="field-error" role="alert">{{ message }}</div>
          }

          <label for="dossier-upload-expires">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.EXPIRES_AT' | st }}</label>
          <input nz-input id="dossier-upload-expires" type="date" formControlName="expiresAt" />
          @if (formErrors.of(uploadForm.controls.expiresAt); as message) {
            <div class="field-error" role="alert">{{ message }}</div>
          }

          <div class="buttons">
            <button nz-button nzType="primary" type="submit" [nzLoading]="store.uploading()">
              {{ 'SUPPLIER_QUALIFICATION.DOSSIER.UPLOAD' | st }}
            </button>
            <button nz-button type="button" (click)="closeUpload()">
              {{ 'SUPPLIER_ORDERS.ACTION.CANCEL' | st }}
            </button>
          </div>
        </form>
      </section>
    }

    @if (historyFor(); as row) {
      <section class="panel" aria-labelledby="dossier-history-title">
        <h2 id="dossier-history-title">
          {{ 'SUPPLIER_QUALIFICATION.DOSSIER.HISTORY' | st }}: {{ labels.documentName(row.requirement) }}
        </h2>
        <app-supplier-state
          [loading]="store.historyLoading() === row.requirement.id"
          [empty]="(store.history()[row.requirement.id] ?? []).length === 0"
          emptyKey="SUPPLIER_AREA.DOSSIER.NO_HISTORY"
        >
          <ul class="history">
            @for (version of store.history()[row.requirement.id] ?? []; track version.id) {
              <li>
                <app-supplier-tag
                  prefix="SUPPLIER_QUALIFICATION.STATUS"
                  [value]="version.verificationStatus"
                  [color]="verificationColor(version.verificationStatus)"
                />
                @if (version.reference) {
                  <span>{{ 'SUPPLIER_QUALIFICATION.DOSSIER.REFERENCE' | st }}: {{ version.reference }}</span>
                }
                @if (version.issuedAt) {
                  <span>
                    {{ 'SUPPLIER_QUALIFICATION.DOSSIER.ISSUED_AT' | st }}: {{ fmt.date(version.issuedAt) }}
                  </span>
                }
                @if (version.expiresAt) {
                  <span>
                    {{ 'SUPPLIER_QUALIFICATION.DOSSIER.EXPIRES_AT' | st }}: {{ fmt.date(version.expiresAt) }}
                  </span>
                }
                @if (version.createdAt) {
                  <span>{{ fmt.dateTime(version.createdAt) }}</span>
                }
                @if (version.rejectionReason) {
                  <span class="rejection">
                    {{ 'SUPPLIER_QUALIFICATION.DOSSIER.REJECTION_REASON' | st }}: {{ version.rejectionReason }}
                  </span>
                }
                @if (version.hasFile) {
                  <button nz-button nzSize="small" type="button" (click)="download(version)">
                    {{ 'SUPPLIER_QUALIFICATION.DOSSIER.DOWNLOAD' | st }}
                  </button>
                }
              </li>
            }
          </ul>
        </app-supplier-state>
        <button nz-button type="button" (click)="historyFor.set(null)">
          {{ 'SUPPLIER_AREA.COMMON.CLOSE' | st }}
        </button>
      </section>
    }
  `,
  styles: `
    h1 {
      margin-bottom: 16px;
      font-size: 22px;
    }
    .blocked {
      margin-bottom: 16px;
    }
    .blocked-list {
      margin: 0;
      padding-left: 20px;
    }
    .summary {
      display: grid;
      gap: 4px;
      margin-bottom: 8px;
    }
    .hint,
    .muted {
      color: #595959;
      font-size: 13px;
    }
    .rejection {
      color: #cf1322;
      font-size: 13px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .panel {
      margin-top: 16px;
      padding: 16px;
      background: #fff;
      border-radius: 8px;
      display: grid;
      gap: 8px;
    }
    form {
      display: grid;
      gap: 8px;
      max-width: 480px;
    }
    .buttons {
      display: flex;
      gap: 8px;
    }
    .field-error {
      color: #cf1322;
      font-size: 13px;
    }
    .history {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 8px;
    }
    .history li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
  `,
})
export class SupplierDossierPageComponent implements OnInit {
  protected readonly store = inject(DossierStore);
  protected readonly labels = inject(SupplierLabels);
  protected readonly fmt = inject(SupplierFormat);
  protected readonly formErrors = inject(SupplierFormErrors);
  private readonly translator = inject(SupplierTranslator);
  private readonly message = inject(NzMessageService);
  private readonly injector = inject(Injector);

  protected readonly criticalityColor = criticalityColor;
  protected readonly verificationColor = verificationColor;

  protected readonly uploadFor = signal<DossierRow | null>(null);
  protected readonly historyFor = signal<DossierRow | null>(null);
  protected readonly file = signal<File | null>(null);
  protected readonly fileProblem = signal<UploadFileProblem | 'required'>(null);
  protected readonly uploadError = signal<string | null>(null);

  protected readonly uploadForm = new FormGroup({
    reference: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(100)] }),
    issuedAt: new FormControl('', { nonNullable: true }),
    expiresAt: new FormControl('', { nonNullable: true }),
  });

  ngOnInit(): void {
    void this.store.load();
  }

  protected expiry(row: DossierRow): { key: string; params: { days: number }; color: string } | null {
    const days = row.document?.daysToExpiry ?? row.daysToExpiry;
    if (days === null || row.status === 'MISSING') {
      return null;
    }
    return { ...expiryCountdown(days), color: urgencyColor(expiryUrgency(days)) };
  }

  protected size(file: File): string {
    return formatFileSize(file.size);
  }

  protected fileProblemText(): string | null {
    const problem = this.fileProblem();
    return problem ? this.formErrors.describe({ [problem]: true }) : null;
  }

  protected openUpload(row: DossierRow): void {
    this.historyFor.set(null);
    this.uploadFor.set(row);
    this.file.set(null);
    this.fileProblem.set(null);
    this.uploadError.set(null);
    this.uploadForm.reset({ reference: '', issuedAt: '', expiresAt: '' });
    afterNextRender(() => document.getElementById('dossier-upload-file')?.focus(), { injector: this.injector });
  }

  protected closeUpload(): void {
    this.uploadFor.set(null);
  }

  protected onFileChosen(event: Event): void {
    const chosen = (event.target as HTMLInputElement).files?.item(0) ?? null;
    this.file.set(chosen);
    this.fileProblem.set(chosen ? checkUploadFile(chosen) : null);
  }

  protected async submitUpload(): Promise<void> {
    const row = this.uploadFor();
    if (!row || this.store.uploading()) {
      return;
    }
    this.uploadError.set(null);
    this.uploadForm.markAllAsTouched();

    const chosen = this.file();
    const problem: UploadFileProblem | 'required' = chosen ? checkUploadFile(chosen) : 'required';
    this.fileProblem.set(problem);

    const { reference, issuedAt, expiresAt } = this.uploadForm.getRawValue();
    let invalid = problem !== null || this.uploadForm.invalid;
    if (row.requirement.requiresExpiry && !expiresAt) {
      this.uploadForm.controls.expiresAt.setErrors({ required: true });
      invalid = true;
    } else if (isExpiryBeforeIssue(issuedAt || null, expiresAt || null)) {
      this.uploadForm.controls.expiresAt.setErrors({ expiryBeforeIssue: true });
      invalid = true;
    }
    if (invalid || !chosen) {
      return;
    }

    const outcome = await this.store.upload({
      requirementId: row.requirement.id,
      file: chosen,
      issuedAt: issuedAt || null,
      expiresAt: expiresAt || null,
      reference: reference || null,
      notes: null,
    });
    if (outcome.ok) {
      this.message.success(this.translator.t('SUPPLIER_AREA.DOSSIER.UPLOADED'));
      this.uploadFor.set(null);
      return;
    }
    const unmapped = applyFieldErrors(this.uploadForm, outcome.error);
    this.uploadError.set(unmapped[0] ?? outcome.message);
  }

  protected openHistory(row: DossierRow): void {
    this.uploadFor.set(null);
    this.historyFor.set(row);
    void this.store.loadHistory(row.requirement.id);
  }

  protected async download(document: DossierDocument): Promise<void> {
    const outcome = await this.store.download(document);
    if (!outcome.ok) {
      this.message.error(outcome.message);
    }
  }
}
