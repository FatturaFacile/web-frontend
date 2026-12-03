import { DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslateService } from '@core';
import {
  classifyCancellationUrgency,
  ClmContractAgreement,
  ClmContractCategory,
  ClmContractStatus,
  ClmCounterpartyType,
  ClmDraftContractRequest,
  ClmIndexationRule,
} from '@domain/clm/clm-contract.models';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ClmContractDrawerComponent } from '../components/clm-contract-drawer.component';
import { ClmRepositoryStore } from '../state/clm-repository.store';

@Component({
  selector: 'app-clm-repository',
  templateUrl: './clm-repository.component.html',
  styleUrl: './clm-repository.component.scss',
  providers: [ClmRepositoryStore],
  imports: [
    DecimalPipe,
    FormsModule,
    NzCardModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    NzIconModule,
    NzEmptyModule,
    PageHeaderComponent,
    TranslatePipe,
    ClmContractDrawerComponent,
  ],
})
export class ClmRepositoryComponent implements OnInit {
  protected readonly store = inject(ClmRepositoryStore);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly drawerVisible = signal(false);
  readonly searchText = signal('');
  readonly statusFilter = signal<ClmContractStatus | ''>('');
  readonly categoryFilter = signal<ClmContractCategory | ''>('');
  readonly counterpartyFilter = signal<ClmCounterpartyType | ''>('');
  readonly indexationFilter = signal<ClmIndexationRule | ''>('');

  readonly statuses: readonly ClmContractStatus[] = [
    'Draft',
    'InNegotiation',
    'PendingSignature',
    'Active',
    'NoticeGiven',
    'Expired',
    'Terminated',
  ];
  readonly categories: readonly ClmContractCategory[] = [
    'SalesMsa',
    'SaaSSubscription',
    'SupplierFramework',
    'FacilityLease',
    'Insurance',
    'Maintenance',
  ];
  readonly counterpartyTypes: readonly ClmCounterpartyType[] = ['Customer', 'Vendor', 'Landlord', 'Insurer', 'Partner'];
  readonly indexationRules: readonly ClmIndexationRule[] = ['None', 'CH_LIK', 'IT_ISTAT_FOI'];

  ngOnInit(): void {
    void this.store.loadAll();
  }

  applyFilters(): void {
    void this.store.loadContracts({
      search: this.searchText().trim(),
      status: this.statusFilter(),
      category: this.categoryFilter(),
      counterparty_type: this.counterpartyFilter(),
      indexation_rule: this.indexationFilter(),
      page: 1,
    });
  }

  resetAll(): void {
    this.searchText.set('');
    this.statusFilter.set('');
    this.categoryFilter.set('');
    this.counterpartyFilter.set('');
    this.indexationFilter.set('');
    void this.store.resetFilters();
  }

  async handleDraftSubmit(payload: ClmDraftContractRequest): Promise<void> {
    const created = await this.store.draftContract(payload);
    if (created) {
      this.drawerVisible.set(false);
      this.message.success(this.translate.instant('CLM.MSG.DRAFT_CREATED'));
    } else {
      this.message.error(this.translate.instant('CLM.ERR.ACTION_FAILED'));
    }
  }

  openDetail(contract: ClmContractAgreement): void {
    void this.router.navigate(['/clm/contracts', contract.id]);
  }

  openClauseLibrary(): void {
    void this.router.navigate(['/clm/clause-library']);
  }

  statusColor(status: ClmContractStatus): string {
    switch (status) {
      case 'Active':
        return 'green';
      case 'PendingSignature':
      case 'InNegotiation':
        return 'gold';
      case 'NoticeGiven':
        return 'orange';
      case 'Expired':
      case 'Terminated':
        return 'red';
      default:
        return 'default';
    }
  }

  urgencyColor(days: number | null): string {
    switch (classifyCancellationUrgency(days)) {
      case 'overdue':
      case 'critical':
        return 'red';
      case 'warning':
        return 'orange';
      case 'watch':
        return 'gold';
      case 'safe':
        return 'green';
      default:
        return 'default';
    }
  }
}
