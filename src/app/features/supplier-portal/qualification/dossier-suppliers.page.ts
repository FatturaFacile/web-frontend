import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { blockReasonKey } from '../shared/sp-labels';
import { QualificationStore } from './qualification.store';

/** Compliance of every supplier: completeness, blocking documents and active overrides, with a link to its dossier. */
@Component({
  selector: 'app-dossier-suppliers-page',
  imports: [
    FormsModule,
    RouterLink,
    NzButtonModule,
    NzProgressModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ProblemAlertComponent,
    TranslatePipe,
  ],
  providers: [QualificationStore],
  template: `
    <app-page-header
      [title]="'SUPPLIER_QUALIFICATION.DOSSIER.SUPPLIERS_TITLE' | translate"
      [subtitle]="'SUPPLIER_QUALIFICATION.DOSSIER.SUBTITLE' | translate"
    />

    <app-sp-problem-alert [problem]="store.error()" prefix="SUPPLIER_QUALIFICATION.ERROR." />

    <div class="filters">
      <label for="dossier-only-blocked">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.FILTER.ONLY_BLOCKED' | translate }}</label>
      <nz-switch nzId="dossier-only-blocked" [ngModel]="onlyBlocked()" (ngModelChange)="setOnlyBlocked($event)" />
    </div>

    <nz-table
      #table
      nzSize="small"
      [nzData]="store.suppliers()"
      [nzLoading]="store.loading()"
      [nzFrontPagination]="false"
      [nzTotal]="store.suppliersMeta().total"
      [nzPageIndex]="store.suppliersMeta().currentPage"
      [nzPageSize]="store.suppliersMeta().perPage"
      (nzPageIndexChange)="load($event)"
    >
      <thead>
        <tr>
          <th>{{ 'SUPPLIER_PORTAL.SUPPLIER' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL.COUNTRY' | translate }}</th>
          <th>{{ 'SUPPLIER_QUALIFICATION.DOSSIER.COMPLETENESS' | translate }}</th>
          <th>{{ 'SUPPLIER_QUALIFICATION.DOSSIER.BLOCKING_ISSUES' | translate }}</th>
          <th>{{ 'SUPPLIER_QUALIFICATION.DOSSIER.WARNINGS' | translate }}</th>
          <th>{{ 'COMMON.STATUS' | translate }}</th>
          <th><span class="sr-only">{{ 'COMMON.ACTIONS' | translate }}</span></th>
        </tr>
      </thead>
      <tbody>
        @for (supplier of table.data; track supplier.supplierId) {
          <tr data-testid="dossier-supplier-row">
            <td>{{ supplier.companyName }}</td>
            <td>{{ supplier.country }}</td>
            <td class="progress-cell">
              <nz-progress [nzPercent]="supplier.completenessPercent" nzSize="small" [nzStatus]="supplier.isBlocked ? 'exception' : 'normal'" />
            </td>
            <td>
              @for (issue of supplier.blockingIssues; track issue.requirementId) {
                <nz-tag nzColor="red">{{ issue.code }}: {{ blockReasonKey(issue.reason) | translate }}</nz-tag>
              }
            </td>
            <td>{{ supplier.warningCount }}</td>
            <td>
              @if (supplier.isBlocked) {
                <nz-tag nzColor="red">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.BLOCKED' | translate }}</nz-tag>
              } @else {
                <nz-tag nzColor="green">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.COMPLIANT' | translate }}</nz-tag>
              }
              @if (supplier.hasActiveOverride) {
                <nz-tag nzColor="gold">{{ 'SUPPLIER_QUALIFICATION.OVERRIDE.ACTIVE' | translate }}</nz-tag>
              }
            </td>
            <td>
              <a nz-button nzSize="small" [routerLink]="['/supplier-portal/qualification/dossier', supplier.supplierId]">
                {{ 'SUPPLIER_QUALIFICATION.DOSSIER.OPEN' | translate }}
              </a>
            </td>
          </tr>
        } @empty {
          <tr>
            <td colspan="7" class="empty">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.NO_SUPPLIERS' | translate }}</td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
  styles: `
    .filters {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 12px;
    }
    .progress-cell {
      min-width: 160px;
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
export class DossierSuppliersPageComponent implements OnInit {
  protected readonly store = inject(QualificationStore);
  protected readonly blockReasonKey = blockReasonKey;
  readonly onlyBlocked = signal(false);

  ngOnInit(): void {
    this.load(1);
  }

  setOnlyBlocked(value: boolean): void {
    this.onlyBlocked.set(value);
    this.load(1);
  }

  load(page: number): void {
    this.store.loadSuppliers({ blocked: this.onlyBlocked() ? true : null, page, perPage: 25 });
  }
}
