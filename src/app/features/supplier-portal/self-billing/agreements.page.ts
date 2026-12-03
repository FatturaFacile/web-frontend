import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { I18nService } from '@core';
import { AGREEMENT_STATUSES, Agreement, AgreementStatus } from '@domain/supplier-portal/self-billing.models';
import { DateFormatPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { AGREEMENT_COLORS, agreementStatusKey } from '../shared/sp-labels';
import { AgreementFormComponent } from './agreement-form.component';
import { SelfBillingStore } from './self-billing.store';

const PAGE_SIZE = 25;

/** Self-billing agreements with the suppliers: list, create, edit and delete (drafts), with a link to the workflow of each. */
@Component({
  selector: 'app-agreements-page',
  imports: [
    AgreementFormComponent,
    DateFormatPipe,
    FormsModule,
    NzButtonModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ProblemAlertComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [SelfBillingStore],
  template: `
    <app-page-header [title]="'SELF_BILLING.PAGE_TITLE.AGREEMENTS' | translate" [subtitle]="'SELF_BILLING.TITLE' | translate">
      <span header-actions class="actions">
        <a nz-button routerLink="/supplier-portal/self-billing/runs/new">{{ 'SELF_BILLING.PAGE_TITLE.NEW_RUN' | translate }}</a>
        <button nz-button nzType="primary" type="button" (click)="openForm(null)" data-testid="new-agreement">
          {{ 'SELF_BILLING.ACTION.CREATE_AGREEMENT' | translate }}
        </button>
      </span>
    </app-page-header>

    @if (!formVisible()) {
      <app-sp-problem-alert [problem]="store.error()" prefix="SELF_BILLING.ERROR." [upperCase]="true" />
    }

    <div class="filters">
      <label for="agreement-status">{{ 'COMMON.STATUS' | translate }}</label>
      <nz-select nzId="agreement-status" nzAllowClear [ngModel]="status()" (ngModelChange)="setStatus($event)" [nzPlaceHolder]="'COMMON.ALL_STATUSES' | translate">
        @for (item of statuses; track item) {
          <nz-option [nzValue]="item" [nzLabel]="statusKey(item) | translate" />
        }
      </nz-select>
    </div>

    <nz-table
      #table
      nzSize="small"
      [nzData]="store.agreements()"
      [nzLoading]="store.loading()"
      [nzFrontPagination]="false"
      [nzTotal]="store.agreementsMeta().total"
      [nzPageIndex]="store.agreementsMeta().currentPage"
      [nzPageSize]="store.agreementsMeta().perPage"
      (nzPageIndexChange)="load($event)"
    >
      <thead>
        <tr>
          <th>{{ 'SELF_BILLING.FIELD.AGREEMENT_NUMBER' | translate }}</th>
          <th>{{ 'SELF_BILLING.FIELD.SUPPLIER' | translate }}</th>
          <th>{{ 'SELF_BILLING.FIELD.FISCAL_REGIME' | translate }}</th>
          <th>{{ 'SELF_BILLING.FIELD.SOURCE_TYPE' | translate }}</th>
          <th>{{ 'SELF_BILLING.FIELD.EFFECTIVE_FROM' | translate }}</th>
          <th>{{ 'SELF_BILLING.FIELD.EFFECTIVE_TO' | translate }}</th>
          <th>{{ 'SELF_BILLING.FIELD.NEXT_RUN' | translate }}</th>
          <th>{{ 'COMMON.STATUS' | translate }}</th>
          <th><span class="sr-only">{{ 'COMMON.ACTIONS' | translate }}</span></th>
        </tr>
      </thead>
      <tbody>
        @for (agreement of table.data; track agreement.id) {
          <tr data-testid="agreement-row">
            <td>{{ agreement.agreementNumber }}</td>
            <td>{{ agreement.supplierName }}</td>
            <td>{{ agreement.fiscalRegime }} {{ agreement.documentType }}</td>
            <td>{{ 'SELF_BILLING.SOURCE_TYPE.' + agreement.sourceType | translate }}</td>
            <td>{{ agreement.effectiveFrom | appDate: 'shortDate' }}</td>
            <td>{{ agreement.effectiveTo | appDate: 'shortDate' }}</td>
            <td>{{ agreement.nextRunOn | appDate: 'shortDate' }}</td>
            <td>
              <nz-tag [nzColor]="colors[agreement.status]" data-testid="status-tag">{{ statusKey(agreement.status) | translate }}</nz-tag>
            </td>
            <td class="row-actions">
              <a nz-button nzSize="small" [routerLink]="['/supplier-portal/self-billing/agreements', agreement.id]">{{ 'COMMON.VIEW' | translate }}</a>
              @if (agreement.status === 'DRAFT') {
                <button nz-button nzSize="small" type="button" (click)="openForm(agreement)" data-testid="edit-button">
                  {{ 'SELF_BILLING.ACTION.EDIT' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'SELF_BILLING.MESSAGE.DELETE_CONFIRM' | translate"
                  (nzOnConfirm)="remove(agreement)"
                  data-testid="delete-button"
                >
                  {{ 'SELF_BILLING.ACTION.DELETE' | translate }}
                </button>
              }
            </td>
          </tr>
        } @empty {
          <tr>
            <td colspan="9" class="empty">{{ 'SELF_BILLING.MESSAGE.EMPTY_AGREEMENTS' | translate }}</td>
          </tr>
        }
      </tbody>
    </nz-table>

    <app-agreement-form [visible]="formVisible()" [agreement]="edited()" (closed)="formVisible.set(false)" (saved)="onSaved($event)" />
  `,
  styles: `
    .actions {
      display: inline-flex;
      gap: 8px;
    }
    .filters {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 12px;
    }
    .filters nz-select {
      min-width: 220px;
    }
    .row-actions {
      display: flex;
      gap: 6px;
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
export class AgreementsPageComponent implements OnInit {
  protected readonly store = inject(SelfBillingStore);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly statuses = AGREEMENT_STATUSES;
  protected readonly colors = AGREEMENT_COLORS;
  protected readonly statusKey = agreementStatusKey;

  readonly status = signal<AgreementStatus | null>(null);
  readonly formVisible = signal(false);
  readonly edited = signal<Agreement | null>(null);

  ngOnInit(): void {
    this.load(1);
  }

  setStatus(status: AgreementStatus | null): void {
    this.status.set(status);
    this.load(1);
  }

  load(page: number): void {
    this.store.loadAgreements({ status: this.status(), page, perPage: PAGE_SIZE });
  }

  openForm(agreement: Agreement | null): void {
    this.edited.set(agreement);
    this.formVisible.set(true);
  }

  /** A new agreement continues on its detail page, where it is accepted and submitted. */
  onSaved(agreement: Agreement | null): void {
    const created = this.edited() === null;
    this.formVisible.set(false);
    this.message.success(this.i18n.translate('SELF_BILLING.MESSAGE.AGREEMENT_SAVED'));
    if (created && agreement) {
      void this.router.navigate(['/supplier-portal/self-billing/agreements', agreement.id]);
      return;
    }
    this.load(this.store.agreementsMeta().currentPage);
  }

  remove(agreement: Agreement): void {
    this.store
      .deleteAgreement(agreement.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => {
        if (ok) {
          this.message.success(this.i18n.translate('SELF_BILLING.MESSAGE.AGREEMENT_DELETED'));
        }
      });
  }
}
