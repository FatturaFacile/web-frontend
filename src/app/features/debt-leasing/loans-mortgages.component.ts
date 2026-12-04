import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { DL_LOAN_STATUSES, DL_LOAN_TYPES, DlLoan, PermissionsService } from '@core';
import { AppMoneyPipe, DateFormatPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { DEBT_LEASING_MODULE, loanStatusColor } from './debt-leasing.util';
import { LoanDetailComponent } from './loan-detail.component';
import { LoanSimulatorComponent } from './loan-simulator.component';
import { LoanWizardComponent } from './loan-wizard.component';
import { DebtLeasingLookupsStore } from './lookups.store';
import { LoansStore } from './loans.store';

/** Loans and mortgages (IT / CH): the register with its filters, the create / edit wizard, the detail drawer and the simulator. */
@Component({
  selector: 'app-dl-loans-mortgages',
  imports: [
    AppMoneyPipe,
    DateFormatPipe,
    FormsModule,
    LoanDetailComponent,
    LoanSimulatorComponent,
    LoanWizardComponent,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [LoansStore, DebtLeasingLookupsStore],
  styleUrl: './debt-leasing.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.DEBT_LEASING_LOANS' | translate"
      [subtitle]="'debtLeasing.loan.subtitle' | translate"
    ></app-page-header>

    <div class="toolbar">
      <label class="field" for="dl-l-search">
        <span>{{ 'debtLeasing.field.search' | translate }}</span>
        <input nz-input id="dl-l-search" [(ngModel)]="search" (keyup.enter)="reload()" />
      </label>
      <label class="field" for="dl-l-status">
        <span>{{ 'debtLeasing.field.status' | translate }}</span>
        <nz-select
          nzId="dl-l-status"
          nzAllowClear
          [(ngModel)]="status"
          (ngModelChange)="reload()"
          data-test="status-filter"
        >
          @for (item of statuses; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'debtLeasing.enum.loanStatus.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="dl-l-type">
        <span>{{ 'debtLeasing.field.loanType' | translate }}</span>
        <nz-select
          nzId="dl-l-type"
          nzAllowClear
          [(ngModel)]="type"
          (ngModelChange)="reload()"
          data-test="type-filter"
        >
          @for (item of types; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'debtLeasing.enum.loanType.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      @if (canWrite) {
        <button nz-button nzType="primary" type="button" data-test="create-loan" (click)="create()">
          {{ 'debtLeasing.action.newLoan' | translate }}
        </button>
      }
    </div>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        data-test="loans"
        [nzFrontPagination]="false"
        [nzData]="store.loans()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzPageSize]="store.meta()?.per_page ?? 15"
        [nzScroll]="{ x: '1000px' }"
        (nzPageIndexChange)="page($event)"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'debtLeasing.field.code' | translate }}</th>
            <th scope="col">{{ 'debtLeasing.field.bank' | translate }}</th>
            <th scope="col">{{ 'debtLeasing.field.loanType' | translate }}</th>
            <th scope="col" class="num">{{ 'debtLeasing.field.principal' | translate }}</th>
            <th scope="col" class="num">{{ 'debtLeasing.field.residual' | translate }}</th>
            <th scope="col">{{ 'debtLeasing.field.interestType' | translate }}</th>
            <th scope="col">{{ 'debtLeasing.field.maturityDate' | translate }}</th>
            <th scope="col">{{ 'debtLeasing.field.status' | translate }}</th>
            <th scope="col">{{ 'debtLeasing.field.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (loan of table.data; track loan.id) {
            <tr [attr.data-test]="'loan-' + loan.id">
              <th scope="row">{{ loan.code }}</th>
              <td>{{ loan.bank_name ?? '—' }}</td>
              <td>{{ 'debtLeasing.enum.loanType.' + loan.loan_type | translate }}</td>
              <td class="num">{{ loan.principal_amount | appMoney: loan.currency }}</td>
              <td class="num">{{ loan.residual_principal | appMoney: loan.currency }}</td>
              <td>
                {{ 'debtLeasing.enum.interestType.' + loan.interest_type | translate }}
                @if (loan.usury_exceeded) {
                  <nz-tag nzColor="red" data-test="usury-flag">{{
                    'debtLeasing.loan.usuryShort' | translate
                  }}</nz-tag>
                }
              </td>
              <td>{{ loan.maturity_date | appDate: 'regional' }}</td>
              <td>
                <nz-tag [nzColor]="statusColor(loan.status)">{{
                  'debtLeasing.enum.loanStatus.' + loan.status | translate
                }}</nz-tag>
              </td>
              <td class="row-actions">
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="open-loan"
                  (click)="open(loan)"
                >
                  {{ 'debtLeasing.action.open' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!store.loading() && store.loans().length === 0) {
        <nz-empty [nzNotFoundContent]="'debtLeasing.empty.loans' | translate"></nz-empty>
      }
    </nz-spin>

    <app-dl-loan-detail (edit)="edit()" (simulate)="simulatorOpen.set(true)" />
    <app-dl-loan-simulator [visible]="simulatorOpen()" (closed)="simulatorOpen.set(false)" />
    <app-dl-loan-wizard
      [visible]="wizardOpen()"
      [loan]="editing()"
      (closed)="wizardOpen.set(false)"
      (saved)="saved($event)"
    />
  `,
})
export class LoansMortgagesComponent implements OnInit {
  protected readonly store = inject(LoansStore);
  private readonly lookups = inject(DebtLeasingLookupsStore);

  protected readonly canWrite = inject(PermissionsService).canWrite(DEBT_LEASING_MODULE);
  protected readonly statuses = DL_LOAN_STATUSES;
  protected readonly types = DL_LOAN_TYPES;
  protected readonly statusColor = loanStatusColor;

  protected search = '';
  protected status: string | null = null;
  protected type: string | null = null;

  protected readonly wizardOpen = signal(false);
  protected readonly editing = signal<DlLoan | null>(null);
  protected readonly simulatorOpen = signal(false);

  ngOnInit(): void {
    void this.lookups.loadAll();
    void this.store.load();
  }

  protected reload(): void {
    void this.store.load(this.filters(1));
  }

  protected page(index: number): void {
    void this.store.load(this.filters(index));
  }

  private filters(page: number) {
    return {
      page,
      ...(this.search.trim() ? { search: this.search.trim() } : {}),
      ...(this.status ? { status: this.status } : {}),
      ...(this.type ? { loan_type: this.type } : {}),
    };
  }

  protected create(): void {
    this.editing.set(null);
    this.wizardOpen.set(true);
  }

  protected edit(): void {
    this.editing.set(this.store.selected());
    this.wizardOpen.set(true);
  }

  protected open(loan: DlLoan): void {
    void this.store.open(loan.id);
  }

  protected saved(id: string): void {
    this.wizardOpen.set(false);
    void this.store.open(id);
  }
}
