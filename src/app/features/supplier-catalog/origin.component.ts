import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  SUP_ORIGIN_DOCUMENT_TYPES,
  SUP_PREFERENTIAL_STATUSES,
  SupOriginDocument,
  SupOriginDocumentPayload,
  SupOriginDocumentType,
  SupOriginStatus,
  SupOriginStatusPayload,
  SupOriginValidity,
  SupPreferentialStatus,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SupplierCatalogLookupStore } from './supplier-catalog.stores';
import { SupplierCatalogOriginDocumentStore, SupplierCatalogOriginStatusStore } from './supplier-catalog-origin.stores';
import { blankToNull, feedbackOf, SupFeedback, toNumber } from './supplier-catalog.util';

/** Editable copy of the origin data of a supplier or article. */
export interface OriginStatusDraft {
  id: string | null;
  item_id: string;
  origin_country: string;
  preferential_status: SupPreferentialStatus;
  agreement_code: string;
  hs_code: string;
  duty_rate_percent: number;
  preferential_duty_rate_percent: number | null;
  valid_from: string;
  valid_until: string;
  notes: string;
}

export function draftOfStatus(status: SupOriginStatus | null): OriginStatusDraft {
  return {
    id: status?.id ?? null,
    item_id: status?.item_id ?? '',
    origin_country: status?.origin_country ?? '',
    preferential_status: status?.preferential_status ?? 'none',
    agreement_code: status?.agreement_code ?? '',
    hs_code: status?.hs_code ?? '',
    duty_rate_percent: status?.duty_rate_percent ?? 0,
    preferential_duty_rate_percent: status?.preferential_duty_rate_percent ?? null,
    valid_from: status?.valid_from ?? '',
    valid_until: status?.valid_until ?? '',
    notes: status?.notes ?? '',
  };
}

export function isStatusValid(draft: OriginStatusDraft): boolean {
  const duty = toNumber(draft.duty_rate_percent);

  return (
    /^[A-Za-z]{2}$/.test(draft.origin_country.trim()) &&
    duty >= 0 &&
    duty <= 100 &&
    (draft.preferential_status === 'none' || draft.preferential_duty_rate_percent !== null) &&
    (draft.valid_from === '' || draft.valid_until === '' || draft.valid_until >= draft.valid_from)
  );
}

export function statusPayload(draft: OriginStatusDraft, supplierId: string | null): SupOriginStatusPayload {
  return {
    ...(draft.id === null && supplierId !== null ? { supplier_id: supplierId, item_id: blankToNull(draft.item_id) } : {}),
    origin_country: draft.origin_country.trim().toUpperCase(),
    preferential_status: draft.preferential_status,
    agreement_code: blankToNull(draft.agreement_code),
    hs_code: blankToNull(draft.hs_code),
    duty_rate_percent: toNumber(draft.duty_rate_percent),
    preferential_duty_rate_percent: draft.preferential_duty_rate_percent === null ? null : toNumber(draft.preferential_duty_rate_percent),
    valid_from: blankToNull(draft.valid_from),
    valid_until: blankToNull(draft.valid_until),
    notes: blankToNull(draft.notes),
  };
}

/** Editable copy of a proof of origin. */
export interface OriginDocumentDraft {
  id: string | null;
  document_type: SupOriginDocumentType;
  number: string;
  issue_date: string;
  valid_until: string;
  issuing_authority: string;
  agreement_code: string;
  status: 'active' | 'revoked';
  item_ids: string[];
  notes: string;
  file: File | null;
}

export function draftOfDocument(document: SupOriginDocument | null): OriginDocumentDraft {
  return {
    id: document?.id ?? null,
    document_type: document?.document_type ?? 'eur1',
    number: document?.number ?? '',
    issue_date: document?.issue_date ?? '',
    valid_until: document?.valid_until ?? '',
    issuing_authority: document?.issuing_authority ?? '',
    agreement_code: document?.agreement_code ?? '',
    status: document?.status ?? 'active',
    item_ids: document?.item_ids ?? [],
    notes: document?.notes ?? '',
    file: null,
  };
}

export function isDocumentValid(draft: OriginDocumentDraft): boolean {
  return draft.number.trim() !== '' && draft.issue_date !== '' && (draft.valid_until === '' || draft.valid_until >= draft.issue_date);
}

export function documentPayload(draft: OriginDocumentDraft, supplierId: string | null): SupOriginDocumentPayload {
  return {
    ...(draft.id === null && supplierId !== null ? { supplier_id: supplierId } : {}),
    document_type: draft.document_type,
    number: draft.number.trim(),
    issue_date: draft.issue_date,
    valid_until: blankToNull(draft.valid_until),
    issuing_authority: blankToNull(draft.issuing_authority),
    agreement_code: blankToNull(draft.agreement_code),
    status: draft.status,
    notes: blankToNull(draft.notes),
    item_ids: draft.item_ids,
    file: draft.file,
  };
}

/** Colour of the validity tag of a proof. */
export function validityColor(validity: SupOriginValidity): string {
  return { valid: 'green', expiring: 'orange', expired: 'red', revoked: 'default' }[validity];
}

/**
 * Preferential origin of the supplier articles: the origin country, the preferential status and the duty rates the landed cost comparison
 * reads, and the proofs of origin (EUR.1 certificates, REX declarations, approved exporter authorisations) with their validity and scan.
 */
@Component({
  selector: 'app-supplier-origin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [SupplierCatalogOriginStatusStore, SupplierCatalogOriginDocumentStore],
  styleUrl: './supplier-catalog.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.SUPCAT_ORIGIN' | translate" [subtitle]="'SUPCAT.UI.origin.subtitle' | translate"></app-page-header>

    @if (feedback(); as f) {
      <nz-alert class="feedback" data-test="feedback" [nzType]="f.type" nzShowIcon [nzMessage]="f.text ?? (f.key | translate)"></nz-alert>
    }

    <div class="toolbar">
      <div class="field grow">
        <label for="supcat-origin-supplier">{{ 'SUPCAT.UI.origin.supplier' | translate }}</label>
        <nz-select nzId="supcat-origin-supplier" style="width: 100%" nzShowSearch nzAllowClear data-test="supplier" [ngModel]="supplierId()" (ngModelChange)="onSupplier($event)" [nzPlaceHolder]="'SUPCAT.UI.origin.choose_supplier' | translate">
          @for (supplier of lookups.suppliers(); track supplier.id) {
            <nz-option [nzValue]="supplier.id" [nzLabel]="supplier.supplier_code + ' - ' + supplier.company_name"></nz-option>
          }
        </nz-select>
      </div>
    </div>

    <nz-tabset>
      <nz-tab [nzTitle]="'SUPCAT.UI.origin.tab_statuses' | translate">
        @if (statuses.error(); as error) {
          <nz-alert class="feedback" data-test="statuses-error" nzType="error" nzShowIcon [nzMessage]="error.message ?? ('SUPCAT.UI.error.unknown' | translate)"></nz-alert>
        }
        <p>
          <button nz-button nzType="primary" type="button" data-test="new-status" [disabled]="supplierId() === null" (click)="addStatus()">{{ 'SUPCAT.UI.origin.new_status' | translate }}</button>
        </p>
        <nz-table nzSize="small" data-test="statuses" [nzData]="statuses.items()" [nzLoading]="statuses.loading()" [nzFrontPagination]="false" [nzScroll]="{ x: '1100px' }">
          <thead>
            <tr>
              <th>{{ 'SUPCAT.UI.origin.country' | translate }}</th>
              <th>{{ 'SUPCAT.UI.origin.status' | translate }}</th>
              <th>{{ 'SUPCAT.UI.origin.agreement' | translate }}</th>
              <th>{{ 'SUPCAT.UI.origin.hs_code' | translate }}</th>
              <th class="num">{{ 'SUPCAT.UI.origin.duty' | translate }}</th>
              <th class="num">{{ 'SUPCAT.UI.origin.preferential_duty' | translate }}</th>
              <th>{{ 'SUPCAT.UI.origin.scope' | translate }}</th>
              <th>{{ 'SUPCAT.UI.discounts.valid_until' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @if (statusDraft(); as d) {
              <tr class="editing" data-test="status-draft">
                <td><input nz-input style="width: 70px" maxlength="2" data-test="status-country" [ngModel]="d.origin_country" (ngModelChange)="patchStatus({ origin_country: $event })" /></td>
                <td>
                  <nz-select style="min-width: 130px" [ngModel]="d.preferential_status" (ngModelChange)="patchStatus({ preferential_status: $event })">
                    @for (status of preferentialStatuses; track status) {
                      <nz-option [nzValue]="status" [nzLabel]="'SUPCAT.V.' + status | translate"></nz-option>
                    }
                  </nz-select>
                </td>
                <td><input nz-input [ngModel]="d.agreement_code" (ngModelChange)="patchStatus({ agreement_code: $event })" /></td>
                <td><input nz-input [ngModel]="d.hs_code" (ngModelChange)="patchStatus({ hs_code: $event })" /></td>
                <td><nz-input-number [nzMin]="0" [nzMax]="100" [nzStep]="0.5" [ngModel]="d.duty_rate_percent" (ngModelChange)="patchStatus({ duty_rate_percent: $event ?? 0 })"></nz-input-number></td>
                <td><nz-input-number [nzMin]="0" [nzMax]="100" [nzStep]="0.5" data-test="status-preferential" [ngModel]="d.preferential_duty_rate_percent" (ngModelChange)="patchStatus({ preferential_duty_rate_percent: $event })"></nz-input-number></td>
                <td><input nz-input [disabled]="d.id !== null" [ngModel]="d.item_id" [placeholder]="'SUPCAT.UI.origin.item_id' | translate" (ngModelChange)="patchStatus({ item_id: $event })" /></td>
                <td><input nz-input type="date" [ngModel]="d.valid_until" (ngModelChange)="patchStatus({ valid_until: $event })" /></td>
                <td class="nowrap">
                  <button nz-button nzType="primary" type="button" data-test="save-status" [disabled]="!statusValid()" (click)="saveStatus()">{{ 'SUPCAT.UI.save' | translate }}</button>
                  <button nz-button type="button" (click)="statusDraft.set(null)">{{ 'SUPCAT.UI.cancel' | translate }}</button>
                </td>
              </tr>
            }
            @for (status of statuses.items(); track status.id) {
              <tr>
                <td>{{ status.origin_country }}</td>
                <td><nz-tag>{{ 'SUPCAT.V.' + status.preferential_status | translate }}</nz-tag></td>
                <td>{{ status.agreement_code ?? '' }}</td>
                <td>{{ status.hs_code ?? '' }}</td>
                <td class="num">{{ status.duty_rate_percent }}</td>
                <td class="num">{{ status.preferential_duty_rate_percent ?? '' }}</td>
                <td>{{ (status.item_id === null ? 'SUPCAT.UI.origin.scope_supplier' : 'SUPCAT.UI.origin.scope_item') | translate }}</td>
                <td>{{ status.valid_until ?? '' }}</td>
                <td class="nowrap">
                  <button nz-button nzType="link" type="button" (click)="editStatus(status)">{{ 'SUPCAT.UI.edit' | translate }}</button>
                  <button nz-button nzType="link" nzDanger type="button" nz-popconfirm [nzPopconfirmTitle]="'SUPCAT.UI.origin.delete_confirm' | translate" (nzOnConfirm)="removeStatus(status)">
                    {{ 'SUPCAT.UI.delete' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'SUPCAT.UI.origin.tab_documents' | translate">
        @if (documents.error(); as error) {
          <nz-alert class="feedback" data-test="documents-error" nzType="error" nzShowIcon [nzMessage]="error.message ?? ('SUPCAT.UI.error.unknown' | translate)"></nz-alert>
        }
        <p>
          <button nz-button nzType="primary" type="button" data-test="new-document" [disabled]="supplierId() === null" (click)="addDocument()">{{ 'SUPCAT.UI.origin.new_document' | translate }}</button>
          <button nz-button type="button" data-test="expiring-only" (click)="toggleExpiring()">
            {{ (expiringOnly() ? 'SUPCAT.UI.origin.show_all' : 'SUPCAT.UI.origin.show_expiring') | translate }}
          </button>
        </p>
        @if (documentDraft(); as d) {
          <form class="origin-form" data-test="document-form" (ngSubmit)="saveDocument()">
            <div class="field">
              <label for="supcat-origin-type">{{ 'SUPCAT.UI.origin.document_type' | translate }}</label>
              <nz-select nzId="supcat-origin-type" style="min-width: 220px" [ngModel]="d.document_type" [ngModelOptions]="{ standalone: true }" (ngModelChange)="patchDocument({ document_type: $event })">
                @for (type of documentTypes; track type) {
                  <nz-option [nzValue]="type" [nzLabel]="'SUPCAT.V.' + type | translate"></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="supcat-origin-number">{{ 'SUPCAT.UI.origin.number' | translate }}</label>
              <input id="supcat-origin-number" nz-input data-test="document-number" [ngModel]="d.number" [ngModelOptions]="{ standalone: true }" (ngModelChange)="patchDocument({ number: $event })" />
            </div>
            <div class="field">
              <label for="supcat-origin-issue">{{ 'SUPCAT.UI.origin.issue_date' | translate }}</label>
              <input id="supcat-origin-issue" nz-input type="date" data-test="document-issue" [ngModel]="d.issue_date" [ngModelOptions]="{ standalone: true }" (ngModelChange)="patchDocument({ issue_date: $event })" />
            </div>
            <div class="field">
              <label for="supcat-origin-until">{{ 'SUPCAT.UI.origin.valid_until' | translate }}</label>
              <input id="supcat-origin-until" nz-input type="date" [ngModel]="d.valid_until" [ngModelOptions]="{ standalone: true }" (ngModelChange)="patchDocument({ valid_until: $event })" />
            </div>
            <div class="field">
              <label for="supcat-origin-authority">{{ 'SUPCAT.UI.origin.issuing_authority' | translate }}</label>
              <input id="supcat-origin-authority" nz-input [ngModel]="d.issuing_authority" [ngModelOptions]="{ standalone: true }" (ngModelChange)="patchDocument({ issuing_authority: $event })" />
            </div>
            <div class="field">
              <label for="supcat-origin-agreement">{{ 'SUPCAT.UI.origin.agreement' | translate }}</label>
              <input id="supcat-origin-agreement" nz-input [ngModel]="d.agreement_code" [ngModelOptions]="{ standalone: true }" (ngModelChange)="patchDocument({ agreement_code: $event })" />
            </div>
            <div class="field grow">
              <label for="supcat-origin-items">{{ 'SUPCAT.UI.origin.items' | translate }}</label>
              <nz-select nzId="supcat-origin-items" style="width: 100%" nzMode="tags" [ngModel]="d.item_ids" [ngModelOptions]="{ standalone: true }" (ngModelChange)="patchDocument({ item_ids: $event })" [nzPlaceHolder]="'SUPCAT.UI.origin.items_hint' | translate"></nz-select>
            </div>
            <div class="field">
              <label for="supcat-origin-file">{{ 'SUPCAT.UI.origin.attachment' | translate }}</label>
              <input id="supcat-origin-file" type="file" accept=".pdf,.png,.jpg,.jpeg" data-test="document-file" (change)="onFile($event)" />
            </div>
            <div class="actions">
              <button nz-button nzType="primary" type="submit" data-test="save-document" [disabled]="!documentValid()">{{ 'SUPCAT.UI.save' | translate }}</button>
              <button nz-button type="button" (click)="documentDraft.set(null)">{{ 'SUPCAT.UI.cancel' | translate }}</button>
            </div>
          </form>
        }
        <nz-table nzSize="small" data-test="documents" [nzData]="documents.items()" [nzLoading]="documents.loading()" [nzFrontPagination]="false" [nzScroll]="{ x: '1000px' }">
          <thead>
            <tr>
              <th>{{ 'SUPCAT.UI.origin.document_type' | translate }}</th>
              <th>{{ 'SUPCAT.UI.origin.number' | translate }}</th>
              <th>{{ 'SUPCAT.UI.origin.issue_date' | translate }}</th>
              <th>{{ 'SUPCAT.UI.origin.valid_until' | translate }}</th>
              <th>{{ 'SUPCAT.UI.origin.issuing_authority' | translate }}</th>
              <th>{{ 'SUPCAT.UI.origin.validity' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (document of documents.items(); track document.id) {
              <tr>
                <td>{{ 'SUPCAT.V.' + document.document_type | translate }}</td>
                <td class="nowrap">{{ document.number }}</td>
                <td>{{ document.issue_date }}</td>
                <td>{{ document.valid_until ?? '' }}</td>
                <td>{{ document.issuing_authority ?? '' }}</td>
                <td><nz-tag [nzColor]="color(document.validity)">{{ 'SUPCAT.V.validity_' + document.validity | translate }}</nz-tag></td>
                <td class="nowrap">
                  @if (document.has_file) {
                    <button nz-button nzType="link" type="button" data-test="download" (click)="download(document)">{{ 'SUPCAT.UI.origin.download' | translate }}</button>
                  }
                  <button nz-button nzType="link" type="button" (click)="editDocument(document)">{{ 'SUPCAT.UI.edit' | translate }}</button>
                  <button nz-button nzType="link" nzDanger type="button" nz-popconfirm [nzPopconfirmTitle]="'SUPCAT.UI.origin.delete_document_confirm' | translate" (nzOnConfirm)="removeDocument(document)">
                    {{ 'SUPCAT.UI.delete' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabset>
  `,
})
export class SupplierOriginComponent implements OnInit {
  protected readonly statuses = inject(SupplierCatalogOriginStatusStore);
  protected readonly documents = inject(SupplierCatalogOriginDocumentStore);
  protected readonly lookups = inject(SupplierCatalogLookupStore);

  protected readonly preferentialStatuses = SUP_PREFERENTIAL_STATUSES;
  protected readonly documentTypes = SUP_ORIGIN_DOCUMENT_TYPES;
  protected readonly color = validityColor;
  protected readonly supplierId = signal<string | null>(null);
  protected readonly statusDraft = signal<OriginStatusDraft | null>(null);
  protected readonly documentDraft = signal<OriginDocumentDraft | null>(null);
  protected readonly expiringOnly = signal(false);
  protected readonly feedback = signal<SupFeedback | null>(null);

  ngOnInit(): void {
    void this.lookups.load();
    void this.statuses.load();
    void this.documents.load();
  }

  protected statusValid(): boolean {
    const draft = this.statusDraft();
    return draft !== null && isStatusValid(draft);
  }

  protected documentValid(): boolean {
    const draft = this.documentDraft();
    return draft !== null && isDocumentValid(draft);
  }

  protected onSupplier(supplierId: string | null): void {
    this.supplierId.set(supplierId);
    this.statusDraft.set(null);
    this.documentDraft.set(null);
    void this.statuses.setFilters({ supplier_id: supplierId ?? undefined });
    void this.documents.setFilters({ supplier_id: supplierId ?? undefined });
  }

  protected toggleExpiring(): void {
    this.expiringOnly.update((value) => !value);
    void this.documents.setFilters({ expiring_within_days: this.expiringOnly() ? 30 : undefined });
  }

  // --- Origin data ---

  protected addStatus(): void {
    this.statusDraft.set(draftOfStatus(null));
  }

  protected editStatus(status: SupOriginStatus): void {
    this.statusDraft.set(draftOfStatus(status));
  }

  protected patchStatus(changes: Partial<OriginStatusDraft>): void {
    this.statusDraft.update((draft) => (draft === null ? null : { ...draft, ...changes }));
  }

  protected async saveStatus(): Promise<void> {
    const draft = this.statusDraft();

    if (draft === null || !isStatusValid(draft)) {
      return;
    }

    const outcome = await this.statuses.save(statusPayload(draft, this.supplierId()), draft.id);
    this.feedback.set(feedbackOf(outcome, 'SUPCAT.UI.origin.saved'));

    if (outcome.ok) {
      this.statusDraft.set(null);
    }
  }

  protected async removeStatus(status: SupOriginStatus): Promise<void> {
    this.feedback.set(feedbackOf(await this.statuses.remove(status.id), 'SUPCAT.UI.origin.deleted'));
  }

  // --- Proofs of origin ---

  protected addDocument(): void {
    this.documentDraft.set(draftOfDocument(null));
  }

  protected editDocument(document: SupOriginDocument): void {
    this.documentDraft.set(draftOfDocument(document));
  }

  protected patchDocument(changes: Partial<OriginDocumentDraft>): void {
    this.documentDraft.update((draft) => (draft === null ? null : { ...draft, ...changes }));
  }

  protected onFile(event: Event): void {
    this.patchDocument({ file: (event.target as HTMLInputElement).files?.[0] ?? null });
  }

  protected async saveDocument(): Promise<void> {
    const draft = this.documentDraft();

    if (draft === null || !isDocumentValid(draft)) {
      return;
    }

    const outcome = await this.documents.save(documentPayload(draft, this.supplierId()), draft.id);
    this.feedback.set(feedbackOf(outcome, 'SUPCAT.UI.origin.document_saved'));

    if (outcome.ok) {
      this.documentDraft.set(null);
    }
  }

  protected async removeDocument(document: SupOriginDocument): Promise<void> {
    this.feedback.set(feedbackOf(await this.documents.remove(document.id), 'SUPCAT.UI.origin.document_deleted'));
  }

  protected async download(document: SupOriginDocument): Promise<void> {
    const outcome = await this.documents.download(document);

    if (!outcome.ok) {
      this.feedback.set(feedbackOf(outcome, 'SUPCAT.UI.origin.document_saved'));
    }
  }
}
