import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  EW_ITEM_STATUSES,
  EW_MISSING_RESOLUTIONS,
  EwBag,
  EwItemStatus,
  EwMissingResolution,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EyewearContactSelectComponent } from './eyewear-contact-select.component';
import { EwBagsStore, EwLookupStore } from './eyewear.stores';
import {
  EwFeedback,
  countByStatus,
  feedbackOf,
  groupByTray,
  itemStatusColor,
  toNumber,
} from './eyewear.util';

interface BagRow {
  variant_id: string | null;
  tray_number: number;
  quantity: number;
}

const resolvable = EW_ITEM_STATUSES.filter((status) => status !== 'IN_CONSIGNMENT');

/**
 * Agent sample bags and trolleys in consignment ("conto visione") tray by tray, and the end of season reconciliation: scan the returned
 * frames, close the bag (returns to the outlet stock, the missing frames are invoiced or deducted from the commissions).
 */
@Component({
  selector: 'app-eyewear-bags',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    EyewearContactSelectComponent,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [EwBagsStore],
  styleUrl: './eyewear.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EYEWEAR_BAGS' | translate"
      [subtitle]="'eyewear.section.bagsSubtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.key | translate: f.params"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="ew-bag-status">
        <span>{{ 'eyewear.filter.status' | translate }}</span>
        <nz-select
          nzId="ew-bag-status"
          nzAllowClear
          [(ngModel)]="statusFilter"
          (ngModelChange)="reload()"
        >
          <nz-option nzValue="OPEN" [nzLabel]="'eyewear.bagStatus.OPEN' | translate"></nz-option>
          <nz-option
            nzValue="RECONCILED"
            [nzLabel]="'eyewear.bagStatus.RECONCILED' | translate"
          ></nz-option>
        </nz-select>
      </label>
      <span class="spacer"></span>
      <button nz-button nzType="primary" data-test="new-bag" (click)="openAssign()">
        {{ 'eyewear.action.newBag' | translate }}
      </button>
    </div>

    <div class="layout-two">
      <nz-spin [nzSpinning]="store.loading()">
        <nz-table #table [nzData]="store.items()" [nzShowPagination]="false" nzSize="small">
          <thead>
            <tr>
              <th>{{ 'eyewear.column.reference' | translate }}</th>
              <th>{{ 'eyewear.column.agent' | translate }}</th>
              <th>{{ 'eyewear.column.campaign' | translate }}</th>
              <th>{{ 'eyewear.column.pieces' | translate }}</th>
              <th>{{ 'eyewear.column.status' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (bag of table.data; track bag.id) {
              <tr data-test="bag-row">
                <td>{{ bag.reference }}</td>
                <td>{{ bag.agent_name }}</td>
                <td>
                  {{ 'eyewear.campaign.' + bag.campaign | translate }} {{ bag.campaign_year }}
                </td>
                <td>{{ bag.open_items_count ?? 0 }} / {{ bag.items_count ?? 0 }}</td>
                <td>
                  <nz-tag [nzColor]="bag.status === 'OPEN' ? 'blue' : 'green'">{{
                    'eyewear.bagStatus.' + bag.status | translate
                  }}</nz-tag>
                </td>
                <td>
                  <button
                    nz-button
                    nzSize="small"
                    data-test="open-bag"
                    (click)="store.open(bag.id)"
                  >
                    {{ 'eyewear.action.open' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-spin>

      @if (store.detail(); as bag) {
        <section data-test="bag-detail">
          <h3>{{ bag.reference }} · {{ bag.agent_name }}</h3>
          <div class="kpi-grid">
            @for (status of statuses; track status) {
              <nz-statistic
                [attr.data-test]="'count-' + status"
                [nzTitle]="'eyewear.itemStatus.' + status | translate"
                [nzValue]="counts()[status] ?? 0"
              ></nz-statistic>
            }
          </div>
          @if (bag.status === 'OPEN') {
            <div class="toolbar">
              <label class="field" for="ew-scan">
                <span>{{ 'eyewear.field.scanBarcode' | translate }}</span>
                <input nz-input id="ew-scan" [(ngModel)]="scanCode" (keyup.enter)="stage()" />
              </label>
              <label class="field" for="ew-scan-status">
                <span>{{ 'eyewear.field.resolution' | translate }}</span>
                <nz-select nzId="ew-scan-status" [(ngModel)]="scanStatus">
                  @for (status of resolvable; track status) {
                    <nz-option
                      [nzValue]="status"
                      [nzLabel]="'eyewear.itemStatus.' + status | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <button
                nz-button
                data-test="stage-scan"
                [disabled]="scanCode.trim() === ''"
                (click)="stage()"
              >
                {{ 'eyewear.action.scan' | translate }}
              </button>
            </div>
            @if (pending().length > 0) {
              <p class="hint" data-test="pending-scans">
                {{ 'eyewear.message.pendingScans' | translate: { count: pending().length } }}
              </p>
              <button nz-button data-test="apply-scans" (click)="apply(false)">
                {{ 'eyewear.action.applyScans' | translate }}
              </button>
            }
            <button nz-button nzType="primary" data-test="close-bag" (click)="closeOpen.set(true)">
              {{ 'eyewear.action.closeBag' | translate }}
            </button>
          }
          @if (store.lastResult(); as result) {
            <p data-test="reconcile-summary" class="hint">
              {{
                'eyewear.message.reconcileSummary'
                  | translate
                    : {
                        returned: result.summary.returned,
                        outlet: result.summary.outlet,
                        missing: result.summary.missing,
                        amount: (result.summary.missing_cents / 100 | number: '1.2-2') ?? '',
                      }
              }}
            </p>
          }
        </section>
      }
    </div>

    @if (store.detail(); as bag) {
      <h3 class="section-title">{{ 'eyewear.section.trays' | translate }}</h3>
      @for (group of trays(); track group.tray) {
        <div class="tray" data-test="tray">
          <strong>{{ 'eyewear.label.tray' | translate }} {{ group.tray }}</strong>
          <nz-table [nzData]="group.items" [nzShowPagination]="false" nzSize="small">
            <tbody>
              @for (item of group.items; track item.id) {
                <tr data-test="item-row">
                  <td>{{ item.sku }}</td>
                  <td class="mono">{{ item.barcode }}</td>
                  <td>{{ toNumber(item.unit_price) | number: '1.2-2' }}</td>
                  <td>
                    <nz-tag [nzColor]="color(item.status)">{{
                      'eyewear.itemStatus.' + item.status | translate
                    }}</nz-tag>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </div>
      }
      @if (bag.invoice_id) {
        <p class="hint">{{ 'eyewear.message.invoiced' | translate }}: {{ bag.invoice_id }}</p>
      }
    }

    <nz-modal
      [nzVisible]="assignOpen()"
      [nzTitle]="'eyewear.section.bagForm' | translate"
      [nzOkText]="'eyewear.action.assignBag' | translate"
      [nzCancelText]="'eyewear.action.cancel' | translate"
      [nzOkDisabled]="!canAssign()"
      nzWidth="820px"
      (nzOnOk)="assign()"
      (nzOnCancel)="assignOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (formError(); as f) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.key | translate: f.params"
          ></nz-alert>
        }
        <div class="form-grid">
          <label class="field" for="ew-bag-agent">
            <span>{{ 'eyewear.field.agentName' | translate }}</span>
            <input nz-input id="ew-bag-agent" [(ngModel)]="agentName" />
          </label>
          <label class="field" for="ew-bag-contact">
            <span>{{ 'eyewear.field.agentContact' | translate }}</span>
            <app-eyewear-contact-select
              inputId="ew-bag-contact"
              [(value)]="agentContact"
            ></app-eyewear-contact-select>
          </label>
          <label class="field" for="ew-bag-campaign">
            <span>{{ 'eyewear.field.campaign' | translate }}</span>
            <nz-select nzId="ew-bag-campaign" [(ngModel)]="campaign">
              @for (name of campaigns(); track name) {
                <nz-option
                  [nzValue]="name"
                  [nzLabel]="'eyewear.campaign.' + name | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ew-bag-year">
            <span>{{ 'eyewear.field.campaignYear' | translate }}</span>
            <nz-input-number
              nzId="ew-bag-year"
              [nzMin]="2000"
              [nzMax]="2100"
              [(ngModel)]="campaignYear"
            ></nz-input-number>
          </label>
        </div>
        <h4 class="section-title">{{ 'eyewear.section.trays' | translate }}</h4>
        @for (row of rows(); track $index; let index = $index) {
          <div class="form-grid" data-test="bag-row-input">
            <nz-select
              [ngModel]="row.variant_id"
              (ngModelChange)="setRow(index, { variant_id: $event })"
            >
              @for (variant of store.variants(); track variant.id) {
                <nz-option
                  [nzValue]="variant.id"
                  [nzLabel]="variant.sku + ' (' + variant.stock_on_hand + ')'"
                ></nz-option>
              }
            </nz-select>
            <nz-input-number
              [ngModel]="row.tray_number"
              [nzMin]="1"
              (ngModelChange)="setRow(index, { tray_number: $event ?? 1 })"
            ></nz-input-number>
            <nz-input-number
              [ngModel]="row.quantity"
              [nzMin]="1"
              (ngModelChange)="setRow(index, { quantity: $event ?? 1 })"
            ></nz-input-number>
          </div>
        }
        <button nz-button nzSize="small" data-test="add-row" (click)="addRow()">
          {{ 'eyewear.action.addRow' | translate }}
        </button>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="closeOpen()"
      [nzTitle]="'eyewear.section.closeBag' | translate"
      [nzOkText]="'eyewear.action.closeBag' | translate"
      [nzCancelText]="'eyewear.action.cancel' | translate"
      (nzOnOk)="apply(true)"
      (nzOnCancel)="closeOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (formError(); as f) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.key | translate: f.params"
          ></nz-alert>
        }
        <p class="hint">{{ 'eyewear.hint.closeBag' | translate }}</p>
        <div class="form-grid">
          <label class="field" for="ew-close-outlet">
            <span>{{ 'eyewear.field.outletWarehouse' | translate }}</span>
            <nz-select nzId="ew-close-outlet" nzAllowClear [(ngModel)]="outletWarehouse">
              @for (warehouse of lookup.warehouses(); track warehouse.id) {
                <nz-option [nzValue]="warehouse.id" [nzLabel]="warehouse.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ew-close-resolution">
            <span>{{ 'eyewear.field.missingResolution' | translate }}</span>
            <nz-select nzId="ew-close-resolution" [(ngModel)]="missingResolution">
              @for (value of resolutions; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'eyewear.missingResolution.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ew-close-customer">
            <span>{{ 'eyewear.field.invoiceContact' | translate }}</span>
            <app-eyewear-contact-select
              inputId="ew-close-customer"
              [(value)]="invoiceContact"
            ></app-eyewear-contact-select>
          </label>
          <label class="field" for="ew-close-jurisdiction">
            <span>{{ 'eyewear.field.jurisdiction' | translate }}</span>
            <nz-select nzId="ew-close-jurisdiction" [(ngModel)]="jurisdiction">
              <nz-option nzValue="IT" nzLabel="IT (FatturaPA)"></nz-option>
              <nz-option nzValue="CH" nzLabel="CH (QR-Bill)"></nz-option>
            </nz-select>
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class EyewearBagsComponent implements OnInit {
  protected readonly store = inject(EwBagsStore);
  protected readonly lookup = inject(EwLookupStore);

  protected readonly statuses = EW_ITEM_STATUSES;
  protected readonly resolvable = resolvable;
  protected readonly resolutions = EW_MISSING_RESOLUTIONS;
  protected readonly toNumber = toNumber;

  protected readonly feedback = signal<EwFeedback | null>(null);
  protected readonly formError = signal<EwFeedback | null>(null);
  protected readonly assignOpen = signal(false);
  protected readonly closeOpen = signal(false);
  protected readonly rows = signal<BagRow[]>([{ variant_id: null, tray_number: 1, quantity: 1 }]);
  protected readonly pending = signal<{ barcode: string; status: EwItemStatus }[]>([]);
  protected readonly campaigns = computed(() => this.lookup.reference()?.campaigns ?? []);
  protected readonly trays = computed(() => groupByTray(this.store.detail()?.items ?? []));
  protected readonly counts = computed(() => countByStatus(this.store.detail()?.items ?? []));

  protected statusFilter: string | null = null;
  protected agentName = '';
  protected agentContact: string | null = null;
  protected campaign = 'MIDO';
  protected campaignYear = new Date().getFullYear();
  protected scanCode = '';
  protected scanStatus: EwItemStatus = 'RETURNED_GOOD';
  protected outletWarehouse: string | null = null;
  protected missingResolution: EwMissingResolution = 'INVOICE';
  protected invoiceContact: string | null = null;
  protected jurisdiction: 'IT' | 'CH' = 'IT';

  async ngOnInit(): Promise<void> {
    await Promise.all([this.lookup.load(), this.store.load(), this.store.loadVariants()]);
  }

  protected reload(): Promise<void> {
    return this.store.load(this.statusFilter ?? undefined);
  }

  protected color(status: EwItemStatus): string {
    return itemStatusColor(status);
  }

  protected canAssign(): boolean {
    return this.agentName.trim() !== '' && this.rows().some((row) => row.variant_id !== null);
  }

  protected openAssign(): void {
    this.agentName = '';
    this.agentContact = null;
    this.rows.set([{ variant_id: null, tray_number: 1, quantity: 1 }]);
    this.formError.set(null);
    this.assignOpen.set(true);
  }

  protected addRow(): void {
    this.rows.update((rows) => [
      ...rows,
      { variant_id: null, tray_number: rows.at(-1)?.tray_number ?? 1, quantity: 1 },
    ]);
  }

  protected setRow(index: number, patch: Partial<BagRow>): void {
    this.rows.update((rows) =>
      rows.map((row, position) => (position === index ? { ...row, ...patch } : row)),
    );
  }

  protected async assign(): Promise<void> {
    const outcome = await this.store.assign({
      agent_name: this.agentName.trim(),
      agent_contact_id: this.agentContact,
      campaign: this.campaign,
      campaign_year: this.campaignYear,
      items: this.rows()
        .filter((row) => row.variant_id !== null)
        .map((row) => ({
          variant_id: row.variant_id ?? '',
          tray_number: row.tray_number,
          quantity: row.quantity,
        })),
    });
    if (outcome.ok) {
      this.assignOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'eyewear.message.bagAssigned'));
      await this.store.loadVariants();
    } else {
      this.formError.set(feedbackOf(outcome, ''));
    }
  }

  /** Queues a scanned barcode with the chosen position: the reconciliation is sent in one call. */
  protected stage(): void {
    const barcode = this.scanCode.trim();
    if (barcode === '') {
      return;
    }
    this.pending.update((list) => [
      ...list.filter((row) => row.barcode !== barcode),
      { barcode, status: this.scanStatus },
    ]);
    this.scanCode = '';
  }

  protected async apply(close: boolean): Promise<void> {
    const bag: EwBag | null = this.store.detail();
    if (bag === null) {
      return;
    }
    const outcome = await this.store.reconcile(bag.id, {
      resolutions: this.pending(),
      close,
      outlet_warehouse_id: close ? this.outletWarehouse : undefined,
      missing_resolution: close ? this.missingResolution : undefined,
      customer_contact_id: close ? this.invoiceContact : undefined,
      jurisdiction: close ? this.jurisdiction : undefined,
    });
    if (outcome.ok) {
      this.pending.set([]);
      this.closeOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'eyewear.message.bagReconciled'));
      await this.store.loadVariants();
    } else {
      this.formError.set(feedbackOf(outcome, ''));
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }
}
