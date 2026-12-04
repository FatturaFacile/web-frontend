import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { I18nService } from '@core';
import { GoodsReceivingApiService } from '@data-access/goods-receiving/goods-receiving-api.service';
import {
  GoodsReceipt,
  GrLine,
  GrTrackingRow,
  QualityResolutionPayload,
  RaiseNcrPayload,
} from '@domain/goods-receiving/goods-receiving.models';
import { DateFormatPipe, downloadBlob, PageHeaderComponent, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { Observable } from 'rxjs';
import {
  formatQuantity,
  packageKey,
  postNotice,
  QUALITY_COLORS,
  qualityKey,
  STATUS_COLORS,
  statusKey,
} from './goods-receiving.labels';
import { GoodsReceivingStore } from './goods-receiving.store';
import { GrProblemAlertComponent } from './gr-problem-alert.component';
import { GrQualityResolutionModalComponent } from './gr-quality-resolution-modal.component';
import { GrRaiseNcrModalComponent } from './gr-raise-ncr-modal.component';
import { GrToleranceApprovalComponent } from './gr-tolerance-approval.component';
import { GrToleranceBadgeComponent } from './gr-tolerance-badge.component';

/** A lot / serial row with the line it belongs to, for the traceability table. */
interface TrackingBreakdownRow extends GrTrackingRow {
  lineNumber: number | null;
  sku: string | null;
}

/** Read-only audit view of a receipt: header, lines with tolerance and quarantine routing, lots and serials, the voucher and the actions. */
@Component({
  selector: 'app-gr-detail-page',
  imports: [
    DateFormatPipe,
    GrProblemAlertComponent,
    GrQualityResolutionModalComponent,
    GrRaiseNcrModalComponent,
    GrToleranceApprovalComponent,
    GrToleranceBadgeComponent,
    NzButtonModule,
    NzDescriptionsModule,
    NzIconModule,
    NzModalModule,
    NzPopconfirmModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [GoodsReceivingStore],
  template: `
    @if (store.receipt(); as receipt) {
      <app-page-header [title]="receipt.receipt_number" [subtitle]="'GR.DETAIL.SUBTITLE' | translate" />

      <div class="toolbar">
        <nz-tag [nzColor]="statusColors[receipt.status]" data-testid="status-tag">{{ statusKey(receipt.status) | translate }}</nz-tag>
        <a nz-button routerLink="/procurement/goods-receiving">{{ 'GR.ACTION.BACK' | translate }}</a>
        @if (receipt.status === 'draft' && receipt.abilities.update) {
          <a nz-button [routerLink]="['/procurement/goods-receiving', receipt.id, 'edit']" data-testid="action-edit">
            {{ 'GR.ACTION.EDIT' | translate }}
          </a>
        }
        @if (receipt.status === 'draft' && receipt.abilities.post) {
          <button
            nz-button
            nzType="primary"
            type="button"
            nz-popconfirm
            [nzPopconfirmTitle]="'GR.CONFIRM.POST' | translate"
            [disabled]="store.saving()"
            (nzOnConfirm)="post()"
            data-testid="action-post"
          >
            {{ 'GR.ACTION.POST' | translate }}
          </button>
        }
        @if (receipt.abilities.download_voucher) {
          <button nz-button type="button" (click)="downloadVoucher()" data-testid="action-voucher">
            <span nz-icon nzType="download"></span>{{ 'GR.ACTION.DOWNLOAD_VOUCHER' | translate }}
          </button>
          <button nz-button type="button" (click)="previewVoucher()" data-testid="action-preview">
            <span nz-icon nzType="eye"></span>{{ 'GR.ACTION.PREVIEW_VOUCHER' | translate }}
          </button>
        }
        @if (receipt.abilities.cancel) {
          <button
            nz-button
            nzDanger
            type="button"
            nz-popconfirm
            [nzPopconfirmTitle]="'GR.CONFIRM.CANCEL' | translate"
            (nzOnConfirm)="cancel()"
            data-testid="action-cancel"
          >
            {{ 'GR.ACTION.CANCEL_RECEIPT' | translate }}
          </button>
        }
        @if (receipt.status === 'draft' && receipt.abilities.delete) {
          <button
            nz-button
            nzDanger
            type="button"
            nz-popconfirm
            [nzPopconfirmTitle]="'GR.CONFIRM.DELETE' | translate"
            (nzOnConfirm)="remove()"
            data-testid="action-delete"
          >
            {{ 'GR.ACTION.DELETE' | translate }}
          </button>
        }
      </div>

      <app-gr-problem-alert [problem]="store.error()" />

      <app-gr-tolerance-approval
        [receipt]="receipt"
        [saving]="store.saving()"
        (approved)="approve($event)"
        (rejected)="reject($event)"
      />

      <nz-descriptions nzBordered nzSize="small" [nzColumn]="{ xs: 1, md: 2, xl: 3 }" [nzTitle]="'GR.DETAIL.SUMMARY' | translate" data-testid="summary">
        <nz-descriptions-item [nzTitle]="'GR.FIELD.PO_NUMBER' | translate">{{ receipt.purchase_order_number }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'GR.FIELD.SUPPLIER' | translate">{{ receipt.supplier_name }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'GR.FIELD.WAREHOUSE' | translate">{{ receipt.warehouse_name }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'GR.FIELD.DDT_NUMBER' | translate">{{ receipt.supplier_ddt_number }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'GR.FIELD.DDT_DATE' | translate">{{ receipt.supplier_ddt_date | appDate: 'shortDate' }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'GR.FIELD.ARRIVAL_DATE' | translate">{{ receipt.physical_arrival_date | appDate: 'shortDate' }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'GR.FIELD.CARRIER' | translate">{{ receipt.carrier_name }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'GR.FIELD.TRACKING_NUMBER' | translate">{{ receipt.tracking_number }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'GR.FIELD.PACKAGE_COUNT' | translate">{{ receipt.package_count }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'GR.FIELD.PACKAGE_CONDITION' | translate">{{ packageKey(receipt.package_condition) | translate }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'GR.FIELD.PACKAGE_NOTES' | translate">{{ receipt.package_condition_notes }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'GR.FIELD.NOTES' | translate">{{ receipt.notes }}</nz-descriptions-item>
        @if (receipt.tolerance_decision) {
          <nz-descriptions-item [nzTitle]="'GR.DETAIL.TOLERANCE_DECISION' | translate">
            {{ ('GR.DECISION.' + receipt.tolerance_decision) | translate }}
          </nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'GR.DETAIL.DECIDED_BY' | translate">{{ receipt.tolerance_approved_by_name }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'GR.DETAIL.DECIDED_AT' | translate">
            {{ (receipt.tolerance_approved_at ?? receipt.tolerance_rejected_at) | appDate: 'dateTime' }}
          </nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'GR.DETAIL.DECISION_NOTES' | translate">{{ receipt.tolerance_approval_notes }}</nz-descriptions-item>
        }
        <nz-descriptions-item [nzTitle]="'GR.DETAIL.VOUCHER_GENERATED' | translate">{{ receipt.internal_voucher_generated_at | appDate: 'dateTime' }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'GR.DETAIL.CREATED_AT' | translate">{{ receipt.created_at | appDate: 'dateTime' }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'GR.DETAIL.UPDATED_AT' | translate">{{ receipt.updated_at | appDate: 'dateTime' }}</nz-descriptions-item>
      </nz-descriptions>

      <h3 class="section">{{ 'GR.DETAIL.LINES' | translate }}</h3>
      <nz-table #lineTable nzSize="small" [nzData]="lines()" [nzShowPagination]="false" [nzScroll]="{ x: '1200px' }">
        <thead>
          <tr>
            <th>{{ 'GR.COL.SKU' | translate }}</th>
            <th>{{ 'GR.COL.DESCRIPTION' | translate }}</th>
            <th class="num">{{ 'GR.COL.ORDERED' | translate }}</th>
            <th class="num">{{ 'GR.COL.PREVIOUSLY_RECEIVED' | translate }}</th>
            <th class="num">{{ 'GR.COL.RECEIVED' | translate }}</th>
            <th class="num">{{ 'GR.COL.ACCEPTED' | translate }}</th>
            <th class="num">{{ 'GR.COL.QUARANTINED' | translate }}</th>
            <th class="num">{{ 'GR.COL.REJECTED' | translate }}</th>
            <th>{{ 'GR.COL.TOLERANCE' | translate }}</th>
            <th>{{ 'GR.COL.QUALITY' | translate }}</th>
            <th>{{ 'GR.COL.DESTINATION' | translate }}</th>
            <th><span class="sr-only">{{ 'GR.COL.ACTIONS' | translate }}</span></th>
          </tr>
        </thead>
        <tbody>
          @for (line of lineTable.data; track line.id) {
            <tr data-testid="line-row">
              <td>{{ line.item_sku }}</td>
              <td>{{ line.description }}</td>
              <td class="num">{{ quantityText(line.ordered_quantity) }} {{ line.unit_of_measure }}</td>
              <td class="num">{{ quantityText(line.previously_received_quantity) }}</td>
              <td class="num">{{ quantityText(line.received_quantity) }}</td>
              <td class="num">{{ quantityText(line.accepted_quantity) }}</td>
              <td class="num">{{ quantityText(line.quarantined_quantity) }}</td>
              <td class="num">{{ quantityText(line.rejected_quantity) }}</td>
              <td><app-gr-tolerance-badge [status]="line.tolerance_status" [variancePct]="line.variance_pct" /></td>
              <td>
                @if (line.requires_quality_control || line.quarantined_quantity > 0) {
                  <nz-tag [nzColor]="qualityColors[line.quality_status]" data-testid="quality-tag">
                    {{ qualityKey(line.quality_status) | translate }}
                  </nz-tag>
                  @if (line.quarantined_quantity > 0) {
                    <nz-tag nzColor="purple" data-testid="quarantine-tag">
                      {{ 'GR.QUALITY.QUARANTINE_QTY' | translate: { quantity: quantityText(line.quarantined_quantity) } }}
                    </nz-tag>
                  }
                  @if (line.quality_inspection_status) {
                    <small data-testid="inspection-status">{{ 'GR.QUALITY.INSPECTION' | translate }}: {{ line.quality_inspection_status }}</small>
                  }
                }
              </td>
              <td>{{ line.destination_location_code }}</td>
              <td>
                @if (receipt.abilities.resolve_quality && line.quarantined_quantity > 0 && line.quality_status === 'pending_inspection') {
                  <button nz-button nzSize="small" type="button" (click)="resolvingLine.set(line)" data-testid="action-resolve">
                    {{ 'GR.ACTION.RESOLVE_QUALITY' | translate }}
                  </button>
                }
                @if (line.ncr_id) {
                  <nz-tag nzColor="red" data-testid="ncr-tag">
                    {{ 'GR.NCR.RAISED' | translate: { number: line.ncr_number ?? '' } }}
                  </nz-tag>
                } @else if (receipt.abilities.raise_ncr && line.received_quantity > 0) {
                  <button nz-button nzSize="small" nzDanger type="button" (click)="ncrLine.set(line)" data-testid="action-raise-ncr">
                    {{ 'GR.ACTION.RAISE_NCR' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      @if (breakdown().length > 0) {
        <h3 class="section">{{ 'GR.DETAIL.TRACEABILITY' | translate }}</h3>
        <nz-table #trackingTable nzSize="small" [nzData]="breakdown()" [nzShowPagination]="false" data-testid="traceability">
          <thead>
            <tr>
              <th>{{ 'GR.COL.SKU' | translate }}</th>
              <th>{{ 'GR.TRACKING.LOT' | translate }}</th>
              <th>{{ 'GR.TRACKING.SERIAL' | translate }}</th>
              <th>{{ 'GR.TRACKING.EXPIRATION' | translate }}</th>
              <th>{{ 'GR.TRACKING.MANUFACTURING' | translate }}</th>
              <th class="num">{{ 'GR.COL.QUANTITY' | translate }}</th>
              <th>{{ 'GR.TRACKING.BIN' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of trackingTable.data; track $index) {
              <tr data-testid="tracking-row">
                <td>{{ row.sku }}</td>
                <td>{{ row.lot_number }}</td>
                <td>{{ row.serial_number }}</td>
                <td>{{ row.expiration_date | appDate: 'shortDate' }}</td>
                <td>{{ row.manufacturing_date | appDate: 'shortDate' }}</td>
                <td class="num">{{ quantityText(row.quantity) }}</td>
                <td>{{ row.storage_location_code }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      }

      <app-gr-quality-resolution-modal
        [line]="resolvingLine()"
        [warehouseId]="receipt.warehouse_id"
        [saving]="store.saving()"
        (resolved)="resolve($event)"
        (closed)="resolvingLine.set(null)"
      />
      <app-gr-raise-ncr-modal [line]="ncrLine()" [saving]="store.saving()" (raised)="raiseNcr($event)" (closed)="ncrLine.set(null)" />
    } @else if (store.error()) {
      <app-gr-problem-alert [problem]="store.error()" />
      <a nz-button routerLink="/procurement/goods-receiving">{{ 'GR.ACTION.BACK' | translate }}</a>
    }

    <nz-modal
      [nzVisible]="previewUrl() !== null"
      [nzTitle]="'GR.VOUCHER.PREVIEW_TITLE' | translate"
      [nzFooter]="null"
      [nzWidth]="900"
      (nzOnCancel)="closePreview()"
    >
      <ng-container *nzModalContent>
        @if (previewUrl(); as url) {
          <iframe class="preview" [src]="url" [title]="'GR.VOUCHER.PREVIEW_TITLE' | translate" data-testid="voucher-preview"></iframe>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-bottom: 16px;
    }
    .section {
      margin: 24px 0 8px;
    }
    .num {
      text-align: end;
      font-variant-numeric: tabular-nums;
    }
    .preview {
      width: 100%;
      height: 70vh;
      border: 0;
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
export class GrDetailPageComponent implements OnInit {
  protected readonly store = inject(GoodsReceivingStore);
  private readonly api = inject(GoodsReceivingApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly statusColors = STATUS_COLORS;
  protected readonly qualityColors = QUALITY_COLORS;
  protected readonly statusKey = statusKey;
  protected readonly packageKey = packageKey;
  protected readonly qualityKey = qualityKey;
  protected readonly quantityText = formatQuantity;

  protected readonly resolvingLine = signal<GrLine | null>(null);
  protected readonly ncrLine = signal<GrLine | null>(null);
  protected readonly previewUrl = signal<SafeResourceUrl | null>(null);
  private objectUrl: string | null = null;

  protected readonly lines = computed(() => this.store.receipt()?.lines ?? []);
  protected readonly breakdown = computed<TrackingBreakdownRow[]>(() =>
    this.lines().flatMap((line) =>
      line.tracking.map((row) => ({ ...row, lineNumber: line.line_number, sku: line.item_sku })),
    ),
  );

  constructor() {
    this.destroyRef.onDestroy(() => this.closePreview());
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.store.loadReceipt(id);
    }
  }

  private get id(): string | null {
    return this.store.receipt()?.id ?? null;
  }

  private notify(level: 'success' | 'warning' | 'info', key: string): void {
    this.message[level](this.i18n.translate(key));
  }

  post(): void {
    const id = this.id;
    if (!id) {
      return;
    }
    this.store
      .post(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (!result) {
          return;
        }
        const notice = postNotice(result.status);
        this.notify(notice.level, notice.key);
        this.store.refreshReceipt(id);
      });
  }

  approve(notes: string): void {
    this.decide((id) => this.store.approveTolerance(id, notes), 'GR.MSG.TOLERANCE_APPROVED');
  }

  reject(notes: string): void {
    this.decide((id) => this.store.rejectTolerance(id, notes), 'GR.MSG.TOLERANCE_REJECTED');
  }

  private decide(call: (id: string) => Observable<GoodsReceipt | null>, successKey: string): void {
    const id = this.id;
    if (!id) {
      return;
    }
    call(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (result) {
          this.notify('success', successKey);
          this.store.refreshReceipt(id);
        }
      });
  }

  cancel(): void {
    const id = this.id;
    if (!id) {
      return;
    }
    this.store
      .cancel(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (result) {
          this.notify('success', 'GR.MSG.CANCELLED');
          this.store.refreshReceipt(id);
        }
      });
  }

  remove(): void {
    const id = this.id;
    if (!id) {
      return;
    }
    this.store
      .remove(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((deleted) => {
        if (deleted) {
          this.notify('success', 'GR.MSG.DELETED');
          void this.router.navigate(['/procurement/goods-receiving']);
        }
      });
  }

  resolve(payload: QualityResolutionPayload): void {
    const id = this.id;
    const line = this.resolvingLine();
    if (!id || !line) {
      return;
    }
    this.store
      .resolveQuality(id, line.id, payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (result) {
          this.resolvingLine.set(null);
          this.notify('success', 'GR.MSG.QUALITY_RESOLVED');
          this.store.refreshReceipt(id);
        }
      });
  }

  raiseNcr(payload: RaiseNcrPayload): void {
    const id = this.id;
    const line = this.ncrLine();
    if (!id || !line) {
      return;
    }
    this.store
      .raiseNcr(id, line.id, payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (result) {
          this.ncrLine.set(null);
          this.notify('success', 'GR.MSG.NCR_RAISED');
          this.store.refreshReceipt(id);
        }
      });
  }

  downloadVoucher(): void {
    const receipt = this.store.receipt();
    if (!receipt) {
      return;
    }
    this.api
      .voucherPdf(receipt.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => downloadBlob(blob, `${receipt.receipt_number}.pdf`),
        error: () => this.message.error(this.i18n.translate('GR.ERR.generic')),
      });
  }

  /** Loads the voucher PDF through the authenticated client and shows it in a modal. */
  previewVoucher(): void {
    const id = this.id;
    if (!id) {
      return;
    }
    this.api
      .voucherPdf(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.closePreview();
          this.objectUrl = URL.createObjectURL(blob);
          this.previewUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl));
        },
        error: () => this.message.error(this.i18n.translate('GR.ERR.generic')),
      });
  }

  closePreview(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.previewUrl.set(null);
  }
}
