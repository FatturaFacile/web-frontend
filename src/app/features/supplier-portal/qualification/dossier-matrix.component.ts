import { Component, inject, input, output } from '@angular/core';
import { I18nService } from '@core';
import { DossierRow, reviewableDocument } from '@domain/supplier-portal/qualification.models';
import { DateFormatPipe, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { SpTranslatePipe } from '../shared/sp-i18n';
import { blockReasonKey, criticalityKey, CRITICALITY_COLORS, VERIFICATION_COLORS, verificationKey } from '../shared/sp-labels';
import { expiryTag, requirementLabel } from './dossier.utils';

/** The checklist matrix of a supplier: every required document with the latest version, its status, criticality and expiry. */
@Component({
  selector: 'app-dossier-matrix',
  imports: [DateFormatPipe, NzButtonModule, NzTableModule, NzTagModule, NzTooltipModule, SpTranslatePipe, TranslatePipe],
  template: `
    <nz-table #table nzSize="small" [nzData]="rows()" [nzShowPagination]="false">
      <thead>
        <tr>
          <th>{{ 'SUPPLIER_QUALIFICATION.DOSSIER.COLUMN.DOCUMENT' | translate }}</th>
          <th>{{ 'SUPPLIER_QUALIFICATION.DOSSIER.COLUMN.CRITICALITY' | translate }}</th>
          <th>{{ 'SUPPLIER_QUALIFICATION.DOSSIER.COLUMN.STATUS' | translate }}</th>
          <th>{{ 'SUPPLIER_QUALIFICATION.DOSSIER.COLUMN.EXPIRY' | translate }}</th>
          <th>{{ 'SUPPLIER_QUALIFICATION.DOSSIER.REFERENCE' | translate }}</th>
          <th>{{ 'SUPPLIER_QUALIFICATION.DOSSIER.COLUMN.ACTIONS' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (row of table.data; track row.requirement.id) {
          <tr data-testid="dossier-row" [class.blocking-row]="row.isBlocking">
            <td>
              <span nz-tooltip [nzTooltipTitle]="row.requirement.legalReference ?? null">{{ label(row) }}</span>
              <small class="code">{{ row.requirement.code }}</small>
              @if (row.requirement.issuingAuthority) {
                <small class="authority">{{ row.requirement.issuingAuthority }}</small>
              }
            </td>
            <td>
              <nz-tag [nzColor]="criticalityColors[row.requirement.criticality]">
                {{ criticalityKey(row.requirement.criticality) | translate }}
              </nz-tag>
            </td>
            <td>
              <nz-tag [nzColor]="statusColors[row.status]" data-testid="status-tag">{{ statusKey(row.status) | translate }}</nz-tag>
              @if (row.isBlocking && row.reason) {
                <small class="reason">{{ blockReasonKey(row.reason) | translate }}</small>
              }
              @if (row.pendingRenewal) {
                <nz-tag nzColor="gold">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.PENDING_RENEWAL' | translate }}</nz-tag>
              }
            </td>
            <td>
              @if (tag(row.daysToExpiry); as expiry) {
                <nz-tag [nzColor]="expiry.color" data-testid="expiry-tag">{{ expiry.key | spTranslate: expiry.params }}</nz-tag>
                <small class="date">{{ row.document?.expiresAt | appDate: 'shortDate' }}</small>
              } @else if (row.document) {
                <span class="muted">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.NO_EXPIRY' | translate }}</span>
              }
            </td>
            <td>{{ row.document?.reference }}</td>
            <td class="actions">
              @if (reviewable(row)) {
                <button nz-button nzSize="small" nzType="primary" type="button" (click)="review.emit(row)" data-testid="review-button">
                  {{ 'SUPPLIER_QUALIFICATION.DOSSIER.REVIEW' | translate }}
                </button>
              } @else if (row.document?.hasFile) {
                <button nz-button nzSize="small" type="button" (click)="review.emit(row)">
                  {{ 'SUPPLIER_QUALIFICATION.DOSSIER.PREVIEW' | translate }}
                </button>
              }
              @if (row.document) {
                <button nz-button nzSize="small" nzType="link" type="button" (click)="history.emit(row)">
                  {{ 'SUPPLIER_QUALIFICATION.DOSSIER.HISTORY' | translate }}
                </button>
              }
            </td>
          </tr>
        } @empty {
          <tr>
            <td colspan="6" class="empty">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.EMPTY' | translate }}</td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
  styles: `
    .code,
    .authority,
    .reason,
    .date {
      display: block;
      color: var(--ant-color-text-secondary, #595959);
    }
    .blocking-row td:first-child {
      border-inline-start: 3px solid var(--ant-color-error, #ff4d4f);
    }
    .actions {
      white-space: nowrap;
    }
    .empty {
      text-align: center;
    }
  `,
})
export class DossierMatrixComponent {
  readonly rows = input.required<readonly DossierRow[]>();
  /** The user wants to look at the file of a row (and decide it when it is waiting for review). */
  readonly review = output<DossierRow>();
  readonly history = output<DossierRow>();

  private readonly i18n = inject(I18nService);

  protected readonly statusColors = VERIFICATION_COLORS;
  protected readonly criticalityColors = CRITICALITY_COLORS;
  protected readonly statusKey = verificationKey;
  protected readonly criticalityKey = criticalityKey;
  protected readonly blockReasonKey = blockReasonKey;
  protected readonly tag = expiryTag;

  protected label(row: DossierRow): string {
    return requirementLabel(this.i18n, row.requirement);
  }

  protected reviewable(row: DossierRow): boolean {
    return reviewableDocument(row) !== null;
  }
}
