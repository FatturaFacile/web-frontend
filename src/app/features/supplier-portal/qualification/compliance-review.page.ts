import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { QualificationApiService } from '@data-access/supplier-portal/qualification-api.service';
import { EMPTY_PAGE_META, PageMeta } from '@domain/supplier-portal/common.models';
import {
  CatalogueEntry,
  ComplianceReviewDocument,
  CRITICALITIES,
  Criticality,
  VERIFICATION_STATUSES,
  VerificationStatus,
} from '@domain/supplier-portal/qualification.models';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { problemOf, SpProblem } from '../shared/problem.util';
import { CRITICALITY_COLORS, criticalityKey, VERIFICATION_COLORS, verificationKey } from '../shared/sp-labels';

/** The documents of every supplier by verification status, and the standard documents that can be required. */
@Component({
  selector: 'app-compliance-review-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    NzButtonModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    ProblemAlertComponent,
    TranslatePipe,
  ],
  template: `
    <app-page-header
      [title]="'SUPPLIER_QUALIFICATION.REVIEW.TITLE' | translate"
      [subtitle]="'SUPPLIER_QUALIFICATION.REVIEW.SUBTITLE' | translate"
    />

    <app-sp-problem-alert [problem]="error()" prefix="SUPPLIER_QUALIFICATION.ERROR." />

    <nz-tabs>
      <nz-tab [nzTitle]="'SUPPLIER_QUALIFICATION.REVIEW.DOCUMENTS' | translate">
        <div class="filters">
          <label for="review-status">{{ 'COMMON.STATUS' | translate }}</label>
          <select id="review-status" [ngModel]="status()" (ngModelChange)="setStatus($event)">
            <option value="">{{ 'COMMON.ALL' | translate }}</option>
            @for (value of statuses; track value) {
              <option [value]="value">{{ verificationKey(value) | translate }}</option>
            }
          </select>
          <label for="review-criticality">{{ 'SUPPLIER_QUALIFICATION.CRITICALITY.LABEL' | translate }}</label>
          <select id="review-criticality" [ngModel]="criticality()" (ngModelChange)="setCriticality($event)">
            <option value="">{{ 'COMMON.ALL' | translate }}</option>
            @for (value of criticalities; track value) {
              <option [value]="value">{{ criticalityKey(value) | translate }}</option>
            }
          </select>
        </div>

        <nz-table
          #table
          nzSize="small"
          [nzData]="documents()"
          [nzLoading]="loading()"
          [nzFrontPagination]="false"
          [nzTotal]="meta().total"
          [nzPageIndex]="meta().currentPage"
          [nzPageSize]="meta().perPage"
          (nzPageIndexChange)="load($event)"
        >
          <thead>
            <tr>
              <th>{{ 'SUPPLIER_PORTAL.SUPPLIER' | translate }}</th>
              <th>{{ 'SUPPLIER_QUALIFICATION.REVIEW.DOCUMENT' | translate }}</th>
              <th>{{ 'SUPPLIER_QUALIFICATION.CRITICALITY.LABEL' | translate }}</th>
              <th>{{ 'SUPPLIER_QUALIFICATION.REVIEW.EXPIRES' | translate }}</th>
              <th>{{ 'COMMON.STATUS' | translate }}</th>
              <th><span class="sr-only">{{ 'COMMON.ACTIONS' | translate }}</span></th>
            </tr>
          </thead>
          <tbody>
            @for (document of table.data; track document.id) {
              <tr data-testid="review-document-row">
                <td>{{ document.supplierName }}</td>
                <td>{{ document.requirementName }}</td>
                <td><nz-tag [nzColor]="criticalityColors[document.criticality]">{{ criticalityKey(document.criticality) | translate }}</nz-tag></td>
                <td>{{ document.expiresAt }}</td>
                <td><nz-tag [nzColor]="statusColors[document.verificationStatus]">{{ verificationKey(document.verificationStatus) | translate }}</nz-tag></td>
                <td>
                  <a nz-button nzSize="small" [routerLink]="['/supplier-portal/qualification/dossier', document.supplierId]">
                    {{ 'SUPPLIER_QUALIFICATION.DOSSIER.OPEN' | translate }}
                  </a>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="6" class="empty">{{ 'SUPPLIER_QUALIFICATION.REVIEW.NO_DOCUMENTS' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'SUPPLIER_QUALIFICATION.REVIEW.CATALOGUE' | translate">
        <div class="filters">
          <button nz-button nzType="primary" type="button" [nzLoading]="seeding()" [disabled]="allRequired()" (click)="seed()">
            {{ 'SUPPLIER_QUALIFICATION.REVIEW.ADD_STANDARD' | translate }}
          </button>
        </div>
        <nz-table #catalogueTable nzSize="small" [nzData]="catalogue()" [nzShowPagination]="false" [nzFrontPagination]="false">
          <thead>
            <tr>
              <th>{{ 'SUPPLIER_QUALIFICATION.REVIEW.DOCUMENT' | translate }}</th>
              <th>{{ 'SUPPLIER_PORTAL.COUNTRY' | translate }}</th>
              <th>{{ 'SUPPLIER_QUALIFICATION.CRITICALITY.LABEL' | translate }}</th>
              <th>{{ 'SUPPLIER_QUALIFICATION.REVIEW.LEGAL_REFERENCE' | translate }}</th>
              <th>{{ 'SUPPLIER_QUALIFICATION.REVIEW.REQUIRED' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (entry of catalogueTable.data; track entry.code) {
              <tr data-testid="catalogue-row">
                <td>{{ entry.nameKey ? (entry.nameKey | translate) : entry.name }}</td>
                <td>{{ entry.country }}</td>
                <td><nz-tag [nzColor]="criticalityColors[entry.criticality]">{{ criticalityKey(entry.criticality) | translate }}</nz-tag></td>
                <td>{{ entry.legalReference }}</td>
                <td>{{ (entry.exists ? 'COMMON.YES' : 'COMMON.NO') | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>
  `,
  styles: `
    .filters {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-bottom: 12px;
    }
    .empty {
      text-align: center;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
    }
  `,
})
export class ComplianceReviewPageComponent implements OnInit {
  private readonly api = inject(QualificationApiService);

  protected readonly statuses = VERIFICATION_STATUSES;
  protected readonly criticalities = CRITICALITIES;
  protected readonly criticalityColors = CRITICALITY_COLORS;
  protected readonly statusColors = VERIFICATION_COLORS;
  protected readonly criticalityKey = criticalityKey;
  protected readonly verificationKey = verificationKey;

  protected readonly documents = signal<ComplianceReviewDocument[]>([]);
  protected readonly meta = signal<PageMeta>(EMPTY_PAGE_META);
  protected readonly catalogue = signal<CatalogueEntry[]>([]);
  protected readonly status = signal<VerificationStatus | ''>('PENDING_REVIEW');
  protected readonly criticality = signal<Criticality | ''>('');
  protected readonly loading = signal(false);
  protected readonly seeding = signal(false);
  protected readonly error = signal<SpProblem | null>(null);

  ngOnInit(): void {
    this.load(1);
    this.loadCatalogue();
  }

  protected allRequired(): boolean {
    return this.catalogue().every((entry) => entry.exists);
  }

  protected setStatus(value: VerificationStatus | ''): void {
    this.status.set(value);
    this.load(1);
  }

  protected setCriticality(value: Criticality | ''): void {
    this.criticality.set(value);
    this.load(1);
  }

  protected load(page: number): void {
    this.loading.set(true);
    this.error.set(null);
    this.api
      .documents({ verificationStatus: this.status() || null, criticality: this.criticality() || null, page, perPage: 25 })
      .subscribe({
        next: (result) => {
          this.documents.set(result.items);
          this.meta.set(result.meta);
          this.loading.set(false);
        },
        error: (cause: unknown) => {
          this.error.set(problemOf(cause));
          this.loading.set(false);
        },
      });
  }

  protected seed(): void {
    this.seeding.set(true);
    this.api.seedStandardDocuments().subscribe({
      next: () => {
        this.seeding.set(false);
        this.loadCatalogue();
      },
      error: (cause: unknown) => {
        this.seeding.set(false);
        this.error.set(problemOf(cause));
      },
    });
  }

  private loadCatalogue(): void {
    this.api.catalogue().subscribe({
      next: (entries) => this.catalogue.set(entries),
      error: (cause: unknown) => this.error.set(problemOf(cause)),
    });
  }
}
