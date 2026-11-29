import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LotTraceabilityApiService, TranslateService } from '@core';
import {
  LotComplianceStatus,
  LotRecallDossierDto,
  StockLotDto,
  StockSerialDto,
  TraceabilityGraphNode,
  TraceabilityGraphPayload,
} from '@core/models/lot-traceability.models';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';

@Component({
  selector: 'app-lot-serial-registry',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    ReactiveFormsModule,
    TranslatePipe,
    PageHeaderComponent,
    NzAlertModule,
    NzBadgeModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzDividerModule,
    NzDrawerModule,
    NzEmptyModule,
    NzFormModule,
    NzGridModule,
    NzIconModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzStatisticModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    NzTooltipModule,
  ],
  templateUrl: './lot-serial-registry.component.html',
  styles: [
    `
      .dag-board {
        display: grid;
        grid-template-columns: repeat(3, minmax(260px, 1fr));
        gap: 16px;
        margin-top: 16px;
      }
      @media (max-width: 1024px) {
        .dag-board {
          grid-template-columns: 1fr;
        }
      }
      .dag-column {
        background: #fafafa;
        border: 1px solid #f0f0f0;
        border-radius: 8px;
        padding: 12px;
        min-height: 240px;
      }
      .dag-column-title {
        font-weight: 600;
        font-size: 13px;
        margin-bottom: 12px;
        color: #434343;
      }
      .dag-node-card {
        background: #fff;
        border: 1px solid #d9d9d9;
        border-left: 4px solid #1890ff;
        border-radius: 6px;
        padding: 10px 12px;
        margin-bottom: 10px;
        transition: box-shadow 0.2s;
      }
      .dag-node-card:hover {
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
      }
      .dag-node-card.dag-node-restricted {
        border-left-color: #ff4d4f;
        background: #fff2f0;
      }
      .dag-node-card.dag-node-root {
        border-left-color: #722ed1;
        box-shadow: 0 0 0 1px #722ed1;
      }
    `,
  ],
})
export class LotSerialRegistryComponent implements OnInit {
  private readonly api = inject(LotTraceabilityApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly activeTabIndex = signal(0);

  // Lots state
  readonly lots = signal<StockLotDto[]>([]);
  readonly lotsLoading = signal(false);
  readonly lotSearch = signal('');
  readonly lotComplianceFilter = signal<string>('');

  // Serials state
  readonly serials = signal<StockSerialDto[]>([]);
  readonly serialsLoading = signal(false);
  readonly serialSearch = signal('');
  readonly serialLifecycleFilter = signal<string>('');
  readonly serialComplianceFilter = signal<string>('');
  readonly warrantyLookupInput = signal('');
  readonly warrantyLookupResult = signal<StockSerialDto | null>(null);

  // Genealogy DAG state
  readonly graphTargetType = signal<'lot' | 'serial'>('lot');
  readonly graphTargetId = signal<string>('');
  readonly graphDirection = signal<'both' | 'backward' | 'forward'>('both');
  readonly graphLoading = signal(false);
  readonly graphData = signal<TraceabilityGraphPayload | null>(null);

  readonly upstreamNodes = computed(() =>
    (this.graphData()?.nodes ?? []).filter((n) => n.direction === 'upstream'),
  );
  readonly rootNodes = computed(() =>
    (this.graphData()?.nodes ?? []).filter((n) => n.direction === 'root'),
  );
  readonly downstreamNodes = computed(() =>
    (this.graphData()?.nodes ?? []).filter((n) => n.direction === 'downstream'),
  );

  // Recall Dossier state
  readonly recallSubjectType = signal<'lot' | 'serial'>('lot');
  readonly recallSubjectId = signal<string>('');
  readonly recallLoading = signal(false);
  readonly recallDossier = signal<LotRecallDossierDto | null>(null);

  // Detail Drawer state
  readonly drawerVisible = signal(false);
  readonly selectedLot = signal<StockLotDto | null>(null);
  readonly selectedSerial = signal<StockSerialDto | null>(null);

  // Precautionary Block Modal state
  readonly blockModalVisible = signal(false);
  readonly blockSubmitting = signal(false);
  readonly blockTargetType = signal<'lot' | 'serial'>('lot');
  readonly blockTargetId = signal('');
  readonly blockTargetLabel = signal('');

  readonly blockForm = this.fb.group({
    compliance_status: ['blocked' as 'blocked' | 'quarantine', [Validators.required]],
    reason: ['', [Validators.required, Validators.minLength(3)]],
    cascade_downstream: [true],
  });

  // Warranty Update form inside Drawer
  readonly warrantyForm = this.fb.group({
    warranty_months: [24, [Validators.required, Validators.min(1), Validators.max(240)]],
    warranty_start_date: [''],
    warranty_end_date: [''],
    warranty_terms: [''],
  });

  ngOnInit(): void {
    this.loadLots();
    this.loadSerials();
  }

  loadLots(): void {
    this.lotsLoading.set(true);
    this.api
      .listLots({
        search: this.lotSearch() || undefined,
        compliance_status: this.lotComplianceFilter() || undefined,
        per_page: 50,
      })
      .subscribe({
        next: (res) => {
          const rows = res.data ?? [];
          this.lots.set(rows);
          if (!this.graphTargetId() && rows.length > 0) {
            this.graphTargetType.set('lot');
            this.graphTargetId.set(rows[0].id);
            this.recallSubjectType.set('lot');
            this.recallSubjectId.set(rows[0].id);
          }
          this.lotsLoading.set(false);
        },
        error: () => {
          this.lotsLoading.set(false);
        },
      });
  }

  loadSerials(): void {
    this.serialsLoading.set(true);
    this.api
      .listSerials({
        search: this.serialSearch() || undefined,
        status: this.serialLifecycleFilter() || undefined,
        compliance_status: this.serialComplianceFilter() || undefined,
        per_page: 50,
      })
      .subscribe({
        next: (res) => {
          this.serials.set(res.data ?? []);
          this.serialsLoading.set(false);
        },
        error: () => {
          this.serialsLoading.set(false);
        },
      });
  }

  lookupWarranty(): void {
    const sn = this.warrantyLookupInput().trim();
    if (!sn) {
      this.warrantyLookupResult.set(null);
      return;
    }
    this.api.lookupWarranty(sn).subscribe({
      next: (serial) => {
        this.warrantyLookupResult.set(serial);
        this.inspectSerial(serial);
      },
      error: () => {
        this.warrantyLookupResult.set(null);
        this.message.warning(this.translate.instant('INVENTORY.TRACEABILITY.WARRANTY_NONE'));
      },
    });
  }

  inspectLot(lot: StockLotDto): void {
    this.selectedSerial.set(null);
    this.selectedLot.set(lot);
    this.drawerVisible.set(true);
    this.api.getLot(lot.id).subscribe({
      next: (full) => this.selectedLot.set(full),
    });
  }

  inspectSerial(serial: StockSerialDto): void {
    this.selectedLot.set(null);
    this.selectedSerial.set(serial);
    this.warrantyForm.patchValue({
      warranty_months: serial.warranty_months ?? 24,
      warranty_start_date: serial.warranty_start_date ?? '',
      warranty_end_date: serial.warranty_end_date ?? '',
      warranty_terms: serial.warranty_terms ?? '',
    });
    this.drawerVisible.set(true);
    this.api.getSerial(serial.id).subscribe({
      next: (full) => this.selectedSerial.set(full),
    });
  }

  closeDrawer(): void {
    this.drawerVisible.set(false);
  }

  openGenealogy(type: 'lot' | 'serial', id: string): void {
    this.graphTargetType.set(type);
    this.graphTargetId.set(id);
    this.activeTabIndex.set(2);
    this.loadGraph();
  }

  loadGraph(): void {
    const id = this.graphTargetId();
    if (!id) {
      return;
    }
    this.graphLoading.set(true);
    const req$ =
      this.graphTargetType() === 'serial'
        ? this.api.getSerialGraph(id, this.graphDirection())
        : this.api.getLotGraph(id, this.graphDirection());

    req$.subscribe({
      next: (payload) => {
        this.graphData.set(payload);
        this.graphLoading.set(false);
      },
      error: () => {
        this.graphLoading.set(false);
      },
    });
  }

  inspectGraphNode(node: TraceabilityGraphNode): void {
    if (node.node_type === 'serial') {
      this.api.getSerial(node.entity_id).subscribe({
        next: (serial) => this.inspectSerial(serial),
      });
    } else if (['raw_lot', 'intermediate_lot', 'finished_lot'].includes(node.node_type)) {
      this.api.getLot(node.entity_id).subscribe({
        next: (lot) => this.inspectLot(lot),
      });
    }
  }

  openRecall(type: 'lot' | 'serial', id: string): void {
    this.recallSubjectType.set(type);
    this.recallSubjectId.set(id);
    this.activeTabIndex.set(3);
    this.loadRecallDossier();
  }

  loadRecallDossier(): void {
    const id = this.recallSubjectId();
    if (!id) {
      return;
    }
    this.recallLoading.set(true);
    const req$ =
      this.recallSubjectType() === 'serial'
        ? this.api.getSerialRecallReport(id)
        : this.api.getLotRecallReport(id);

    req$.subscribe({
      next: (dossier) => {
        this.recallDossier.set(dossier);
        this.recallLoading.set(false);
      },
      error: () => {
        this.recallLoading.set(false);
      },
    });
  }

  triggerRecallQuarantine(): void {
    const id = this.recallSubjectId();
    if (!id || this.recallSubjectType() !== 'lot') {
      return;
    }
    this.recallLoading.set(true);
    this.api
      .executeLotRecall(id, {
        quarantine: true,
        compliance_status: 'quarantine',
        cascade_downstream: true,
        reason: 'Recall dossier precautionary quarantine',
      })
      .subscribe({
        next: (dossier) => {
          this.recallDossier.set(dossier);
          this.recallLoading.set(false);
          this.loadLots();
          this.loadSerials();
        },
        error: () => {
          this.recallLoading.set(false);
        },
      });
  }

  exportRecall(format: 'csv' | 'pdf'): void {
    const lotId = this.recallDossier()?.lot_id ?? this.recallSubjectId();
    if (!lotId) {
      return;
    }
    this.api.exportLotRecall(lotId, format).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `recall-dossier-${this.recallDossier()?.lot_number ?? lotId}.${format}`;
        a.click();
        URL.revokeObjectURL(url);
      },
    });
  }

  openBlockModal(type: 'lot' | 'serial', id: string, label: string): void {
    this.blockTargetType.set(type);
    this.blockTargetId.set(id);
    this.blockTargetLabel.set(label);
    this.blockForm.reset({
      compliance_status: 'blocked',
      reason: '',
      cascade_downstream: true,
    });
    this.blockModalVisible.set(true);
  }

  submitBlock(): void {
    if (this.blockForm.invalid) {
      this.blockForm.markAllAsTouched();
      return;
    }
    this.blockSubmitting.set(true);
    const val = this.blockForm.getRawValue();
    const id = this.blockTargetId();

    if (this.blockTargetType() === 'lot') {
      this.api.blockLot(id, val).subscribe({
        next: (updated) => {
          this.blockSubmitting.set(false);
          this.blockModalVisible.set(false);
          if (this.selectedLot()?.id === updated.id) {
            this.selectedLot.set(updated);
          }
          this.loadLots();
          this.loadSerials();
          if (this.graphData()) {
            this.loadGraph();
          }
          if (this.recallDossier()) {
            this.loadRecallDossier();
          }
        },
        error: () => this.blockSubmitting.set(false),
      });
    } else {
      this.api.blockSerial(id, val).subscribe({
        next: (updated) => {
          this.blockSubmitting.set(false);
          this.blockModalVisible.set(false);
          if (this.selectedSerial()?.id === updated.id) {
            this.selectedSerial.set(updated);
          }
          this.loadSerials();
          if (this.graphData()) {
            this.loadGraph();
          }
        },
        error: () => this.blockSubmitting.set(false),
      });
    }
  }

  releaseLot(lot: StockLotDto): void {
    this.api.releaseLot(lot.id, { cascade_downstream: true }).subscribe({
      next: (updated) => {
        if (this.selectedLot()?.id === updated.id) {
          this.selectedLot.set(updated);
        }
        this.loadLots();
        this.loadSerials();
      },
    });
  }

  releaseSerial(serial: StockSerialDto): void {
    this.api.releaseSerial(serial.id).subscribe({
      next: (updated) => {
        if (this.selectedSerial()?.id === updated.id) {
          this.selectedSerial.set(updated);
        }
        this.loadSerials();
      },
    });
  }

  onCoaFileSelected(event: Event, lot: StockLotDto): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    this.api.uploadLotCoa(lot.id, file, lot.coa_reference ?? undefined).subscribe({
      next: (updated) => {
        this.selectedLot.set(updated);
        this.loadLots();
      },
    });
  }

  downloadCoa(lot: StockLotDto): void {
    this.api.downloadLotCoa(lot.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = lot.coa_original_name || `coa-${lot.lot_number}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
      },
    });
  }

  saveWarranty(): void {
    const serial = this.selectedSerial();
    if (!serial || this.warrantyForm.invalid) {
      return;
    }
    const raw = this.warrantyForm.getRawValue();
    this.api
      .updateWarranty(serial.id, {
        warranty_months: raw.warranty_months,
        warranty_start_date: raw.warranty_start_date || undefined,
        warranty_end_date: raw.warranty_end_date || undefined,
        warranty_terms: raw.warranty_terms || undefined,
      })
      .subscribe({
        next: (updated) => {
          this.selectedSerial.set(updated);
          this.loadSerials();
        },
      });
  }

  complianceColor(status: LotComplianceStatus | string | undefined): string {
    switch (status) {
      case 'released':
        return 'green';
      case 'quarantine':
        return 'orange';
      case 'blocked':
        return 'red';
      case 'expired':
        return 'volcano';
      default:
        return 'default';
    }
  }

  complianceLabelKey(status: LotComplianceStatus | string | undefined): string {
    switch (status) {
      case 'quarantine':
        return 'INVENTORY.TRACEABILITY.STATUS_QUARANTINE';
      case 'blocked':
        return 'INVENTORY.TRACEABILITY.STATUS_BLOCKED';
      case 'expired':
        return 'INVENTORY.TRACEABILITY.STATUS_EXPIRED';
      default:
        return 'INVENTORY.TRACEABILITY.STATUS_RELEASED';
    }
  }

  serialLifecycleLabelKey(status: string | undefined): string {
    switch (status) {
      case 'reserved':
        return 'INVENTORY.TRACEABILITY.SERIAL_RESERVED';
      case 'shipped':
        return 'INVENTORY.TRACEABILITY.SERIAL_SHIPPED';
      case 'delivered':
        return 'INVENTORY.TRACEABILITY.SERIAL_DELIVERED';
      case 'returned':
        return 'INVENTORY.TRACEABILITY.SERIAL_RETURNED';
      case 'scrapped':
        return 'INVENTORY.TRACEABILITY.SERIAL_SCRAPPED';
      case 'in_repair':
        return 'INVENTORY.TRACEABILITY.SERIAL_IN_REPAIR';
      default:
        return 'INVENTORY.TRACEABILITY.SERIAL_IN_STOCK';
    }
  }

  isNodeRestricted(node: TraceabilityGraphNode): boolean {
    return ['quarantine', 'blocked', 'expired'].includes(node.compliance_status);
  }
}
