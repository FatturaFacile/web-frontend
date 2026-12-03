import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import {
  MSP_CONTRACT_STATUSES,
  MspContract,
  MspContractPayload,
  MspContractStatus,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { MspContractDrawerComponent } from './msp-contract-drawer.component';
import { MspCustomerSelectComponent } from './components/msp-customer-select.component';
import { MspHoursBarComponent } from './components/msp-hours-bar.component';
import { MspNoticeComponent } from './components/msp-notice.component';
import { MspTagComponent } from './components/msp-tag.component';
import { MspContractsStore } from './msp.stores';
import {
  contractFilters,
  contractStatusColor,
  contractStatusIcon,
  feedbackOf,
  MspFeedback,
} from './msp.util';

/** Service contracts with their Monte Ore pack: filters, status, consumption and the create / edit drawer. */
@Component({
  selector: 'app-msp-contracts',
  imports: [
    DatePipe,
    FormsModule,
    MspContractDrawerComponent,
    MspCustomerSelectComponent,
    MspHoursBarComponent,
    MspNoticeComponent,
    MspTagComponent,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [MspContractsStore],
  styleUrl: './msp.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.MSP_CONTRACTS' | translate"
      [subtitle]="'MSP.UI.contracts.subtitle' | translate"
    ></app-page-header>

    <app-msp-notice [error]="store.error()" [feedback]="feedback()"></app-msp-notice>

    <div class="toolbar">
      <label class="field" for="msp-filter-status">
        <span>{{ 'MSP.UI.column.status' | translate }}</span>
        <nz-select
          nzAllowClear
          nzId="msp-filter-status"
          data-test="filter-status"
          [nzPlaceHolder]="'MSP.UI.filter.all' | translate"
          [ngModel]="status()"
          (ngModelChange)="setStatus($event ?? null)"
        >
          @for (value of statuses; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'MSP.V.contract_status.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="msp-filter-customer">
        <span>{{ 'MSP.UI.column.customer' | translate }}</span>
        <app-msp-customer-select
          inputId="msp-filter-customer"
          [value]="customerId()"
          (valueChange)="setCustomer($event)"
        ></app-msp-customer-select>
      </label>
      <label class="field grow" for="msp-filter-search">
        <span>{{ 'MSP.UI.filter.search' | translate }}</span>
        <input
          nz-input
          id="msp-filter-search"
          data-test="filter-search"
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          (keydown.enter)="reload()"
        />
      </label>
      <button nz-button data-test="apply-filters" (click)="reload()">
        {{ 'MSP.UI.action.search' | translate }}
      </button>
      <button nz-button nzType="primary" data-test="new-contract" (click)="openDrawer(null)">
        {{ 'MSP.UI.contract.new' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        nzFrontPagination="false"
        [nzData]="store.items()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        (nzPageIndexChange)="goTo($event)"
      >
        <thead>
          <tr>
            <th>{{ 'MSP.UI.column.number' | translate }}</th>
            <th>{{ 'MSP.UI.column.customer' | translate }}</th>
            <th>{{ 'MSP.UI.column.status' | translate }}</th>
            <th>{{ 'MSP.UI.column.period' | translate }}</th>
            <th class="hours-col">{{ 'MSP.UI.column.hours' | translate }}</th>
            <th>{{ 'MSP.UI.column.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (contract of table.data; track contract.id) {
            <tr data-test="contract-row">
              <td>
                <a [routerLink]="['/msp/contracts', contract.id]">{{ contract.contract_number }}</a>
                <div class="hint">{{ contract.name }}</div>
              </td>
              <td>{{ contract.customer_name }}</td>
              <td>
                <app-msp-tag
                  enumName="contract_status"
                  [value]="contract.status"
                  [color]="statusColor(contract.status)"
                  [icon]="statusIcon(contract.status)"
                ></app-msp-tag>
              </td>
              <td>
                {{ contract.starts_on | date: 'mediumDate' }}
                @if (contract.ends_on) {
                  – {{ contract.ends_on | date: 'mediumDate' }}
                }
              </td>
              <td class="hours-col">
                <app-msp-hours-bar [contract]="contract"></app-msp-hours-bar>
              </td>
              <td>
                <button
                  nz-button
                  nzSize="small"
                  data-test="edit-contract"
                  [attr.aria-label]="'MSP.UI.action.edit' | translate"
                  (click)="openDrawer(contract)"
                >
                  <i class="fa-solid fa-pen" aria-hidden="true"></i>
                </button>
                @if (contract.status === 'draft') {
                  <button
                    nz-button
                    nzSize="small"
                    data-test="activate-contract"
                    [attr.aria-label]="'MSP.UI.action.activate' | translate"
                    (click)="activate(contract)"
                  >
                    <i class="fa-solid fa-play" aria-hidden="true"></i>
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    data-test="delete-contract"
                    [attr.aria-label]="'MSP.UI.action.delete' | translate"
                    (click)="confirmDelete(contract)"
                  >
                    <i class="fa-solid fa-trash" aria-hidden="true"></i>
                  </button>
                }
              </td>
            </tr>
          } @empty {
            @if (!store.loading()) {
              <tr>
                <td colspan="6" class="hint" data-test="contracts-empty">
                  {{ 'MSP.UI.contracts.empty' | translate }}
                </td>
              </tr>
            }
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <app-msp-contract-drawer
      [open]="drawerOpen()"
      [contract]="editing()"
      [saving]="saving()"
      [feedback]="drawerFeedback()"
      (save)="save($event)"
      (closed)="closeDrawer()"
    ></app-msp-contract-drawer>
  `,
  styles: '.hours-col{min-width:220px}',
})
export class MspContractsComponent implements OnInit {
  protected readonly store = inject(MspContractsStore);
  private readonly modal = inject(NzModalService);
  private readonly i18n = inject(TranslateService);

  protected readonly statuses = MSP_CONTRACT_STATUSES;
  protected readonly status = signal<MspContractStatus | null>(null);
  protected readonly customerId = signal<string | null>(null);
  protected readonly search = signal('');
  protected readonly feedback = signal<MspFeedback | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly editing = signal<MspContract | null>(null);
  protected readonly saving = signal(false);
  protected readonly drawerFeedback = signal<MspFeedback | null>(null);
  protected readonly statusColor = contractStatusColor;
  protected readonly statusIcon = contractStatusIcon;

  ngOnInit(): void {
    void this.reload();
  }

  protected setStatus(status: MspContractStatus | null): void {
    this.status.set(status);
    void this.reload();
  }

  protected setCustomer(customerId: string | null): void {
    this.customerId.set(customerId);
    void this.reload();
  }

  protected reload(page = 1): Promise<void> {
    return this.store.load(contractFilters(this.status(), this.customerId(), this.search(), page));
  }

  protected goTo(page: number): void {
    void this.reload(page);
  }

  protected openDrawer(contract: MspContract | null): void {
    this.editing.set(contract);
    this.drawerFeedback.set(null);
    this.drawerOpen.set(true);
  }

  protected closeDrawer(): void {
    this.drawerOpen.set(false);
  }

  protected async save(payload: MspContractPayload): Promise<void> {
    this.saving.set(true);
    const outcome = await this.store.save(payload, this.editing()?.id ?? null);
    this.saving.set(false);
    if (outcome.ok) {
      this.closeDrawer();
      this.feedback.set(feedbackOf(outcome, 'MSP.UI.contract.saved'));
    } else {
      this.drawerFeedback.set(feedbackOf(outcome, 'MSP.UI.contract.saved'));
    }
  }

  protected async activate(contract: MspContract): Promise<void> {
    const outcome = await this.store.activate(contract.id);
    this.feedback.set(feedbackOf(outcome, 'MSP.UI.contract.activated'));
  }

  protected confirmDelete(contract: MspContract): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('MSP.UI.contract.deleteTitle'),
      nzContent: this.i18n.translate('MSP.UI.contract.deleteContent', { name: contract.name }),
      nzOkText: this.i18n.translate('MSP.UI.action.delete'),
      nzOkDanger: true,
      nzCancelText: this.i18n.translate('MSP.UI.action.cancel'),
      nzOnOk: async () => {
        const outcome = await this.store.remove(contract.id);
        this.feedback.set(feedbackOf(outcome, 'MSP.UI.contract.deleted'));
      },
    });
  }
}
