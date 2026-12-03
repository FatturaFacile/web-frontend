import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PermissionsService,
  QI_INSPECTION_RESULTS,
  QI_INSPECTION_STATUSES,
  QI_TRIGGER_STAGES,
  QiInspectionResult,
  QiInspectionStatus,
  QiTriggerStage,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ControlPlansStore } from './control-plans.store';
import { InspectionsStore } from './inspections.store';
import { QiErrorComponent } from './qi-error.component';
import {
  inspectionStatusColor,
  mergeOptions,
  parseNumber,
  QiOutcome,
  QUALITY_INSPECTION_MODULE,
  resultColor,
  stageIcon,
} from './quality-inspection.util';
import { ReferenceStore } from './reference.store';

/**
 * The inspection queue: the executions of the control plans per stage (inbound, in-process, final, pre-shipment), the
 * status and result filters, the manual trigger and the link to the entry screen of each inspection.
 */
@Component({
  selector: 'app-qi-inspections',
  imports: [
    DatePipe,
    FormsModule,
    NzButtonModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    QiErrorComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [InspectionsStore, ControlPlansStore],
  styleUrl: './quality-inspection.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.QI_INSPECTIONS' | translate"
      [subtitle]="'QI.HINT.inspections' | translate"
    ></app-page-header>

    <nz-tabs
      [nzSelectedIndex]="tabIndex()"
      (nzSelectedIndexChange)="selectTab($event)"
      data-test="stage-tabs"
    >
      <nz-tab [nzTitle]="'QI.F.all_stages' | translate"></nz-tab>
      @for (stage of stages; track stage) {
        <nz-tab [nzTitle]="'QI.V.' + stage | translate"></nz-tab>
      }
    </nz-tabs>

    <div class="toolbar">
      <label class="field" for="qi-iq-status">
        <span>{{ 'QI.F.status' | translate }}</span>
        <nz-select
          nzId="qi-iq-status"
          nzAllowClear
          [ngModel]="statusFilter()"
          (ngModelChange)="statusFilter.set($event); reload()"
        >
          @for (status of statuses; track status) {
            <nz-option [nzValue]="status" [nzLabel]="'QI.V.' + status | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="qi-iq-result">
        <span>{{ 'QI.F.result' | translate }}</span>
        <nz-select
          nzId="qi-iq-result"
          nzAllowClear
          [ngModel]="resultFilter()"
          (ngModelChange)="resultFilter.set($event); reload()"
        >
          @for (result of results; track result) {
            <nz-option [nzValue]="result" [nzLabel]="'QI.V.' + result | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field wide" for="qi-iq-product">
        <span>{{ 'QI.F.product' | translate }}</span>
        <nz-select
          nzId="qi-iq-product"
          nzShowSearch
          nzServerSearch
          nzAllowClear
          [ngModel]="productFilter()"
          (ngModelChange)="productFilter.set($event); reload()"
          (nzOnSearch)="reference.searchProducts($event)"
        >
          @for (option of filterProducts(); track option.id) {
            <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      @if (canWrite) {
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="trigger"
          (click)="openTrigger()"
        >
          {{ 'QI.A.trigger_inspection' | translate }}
        </button>
      }
    </div>

    <app-qi-error [errorKey]="store.error()"></app-qi-error>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        [nzData]="store.inspections()"
        [nzShowPagination]="false"
        [nzScroll]="{ x: '1100px' }"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'QI.F.number' | translate }}</th>
            <th scope="col">{{ 'QI.F.trigger_stage' | translate }}</th>
            <th scope="col">{{ 'QI.F.product' | translate }}</th>
            <th scope="col">{{ 'QI.F.lot' | translate }}</th>
            <th scope="col">{{ 'QI.F.control_plan' | translate }}</th>
            <th scope="col" class="num">{{ 'QI.F.sample_size' | translate }}</th>
            <th scope="col">{{ 'QI.F.status' | translate }}</th>
            <th scope="col">{{ 'QI.F.result' | translate }}</th>
            <th scope="col">{{ 'QI.F.release' | translate }}</th>
            <th scope="col">{{ 'QI.F.created_at' | translate }}</th>
            <th scope="col">{{ 'QI.F.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (item of table.data; track item.id) {
            <tr [attr.data-test]="'inspection-' + item.id">
              <th scope="row">
                <a [routerLink]="['/quality/inspections', item.id]">{{ item.number }}</a>
              </th>
              <td>
                <i [class]="stageIcon(item.trigger_stage)" aria-hidden="true"></i>
                {{ 'QI.V.' + item.trigger_stage | translate }}
              </td>
              <td>{{ reference.productLabel(item.product_id) }}</td>
              <td>{{ item.lot_code }}</td>
              <td>
                {{ item.plan?.code }} <span class="muted">v{{ item.plan_version }}</span>
              </td>
              <td class="num">{{ item.sample_size }}</td>
              <td>
                <nz-tag [nzColor]="statusColor(item.status)">{{
                  'QI.V.' + item.status | translate
                }}</nz-tag>
              </td>
              <td>
                <nz-tag [nzColor]="resultColor(item.result)">{{
                  'QI.V.' + item.result | translate
                }}</nz-tag>
              </td>
              <td>
                @if (item.status === 'cancelled') {
                  <span class="muted">–</span>
                } @else if (item.blocks_release) {
                  <nz-tag nzColor="red" class="badge-blocking" data-test="blocking">{{
                    'QI.F.blocks_release' | translate
                  }}</nz-tag>
                } @else {
                  <nz-tag nzColor="green">{{ 'QI.F.released' | translate }}</nz-tag>
                }
              </td>
              <td>{{ item.created_at | date: 'short' }}</td>
              <td class="row-actions">
                <a nz-button nzSize="small" [routerLink]="['/quality/inspections', item.id]">{{
                  'QI.A.open' | translate
                }}</a>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!store.loading() && store.inspections().length === 0) {
        <nz-empty [nzNotFoundContent]="'QI.M.no_inspections' | translate"></nz-empty>
      }
    </nz-spin>

    <nz-drawer
      [nzVisible]="triggerOpen()"
      [nzWidth]="520"
      [nzTitle]="'QI.S.trigger_inspection' | translate"
      (nzOnClose)="triggerOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <app-qi-error
          [outcome]="triggerFeedback()"
          (dismiss)="triggerFeedback.set(null)"
        ></app-qi-error>
        <div class="form-grid">
          <label class="field" for="qi-tr-stage">
            <span>{{ 'QI.F.trigger_stage' | translate }}</span>
            <nz-select
              nzId="qi-tr-stage"
              [ngModel]="triggerStage()"
              (ngModelChange)="setTriggerStage($event)"
            >
              @for (stage of stages; track stage) {
                <nz-option [nzValue]="stage" [nzLabel]="'QI.V.' + stage | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="qi-tr-product">
            <span>{{ 'QI.F.product' | translate }}</span>
            <nz-select
              nzId="qi-tr-product"
              nzShowSearch
              nzServerSearch
              nzAllowClear
              [ngModel]="triggerProduct()"
              (ngModelChange)="triggerProduct.set($event)"
              (nzOnSearch)="reference.searchProducts($event)"
            >
              @for (option of triggerProducts(); track option.id) {
                <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="qi-tr-plan">
            <span>{{ 'QI.F.control_plan' | translate }}</span>
            <nz-select
              nzId="qi-tr-plan"
              nzAllowClear
              [ngModel]="triggerPlan()"
              (ngModelChange)="triggerPlan.set($event)"
            >
              @for (plan of plans.plans(); track plan.id) {
                <nz-option
                  [nzValue]="plan.id"
                  [nzLabel]="plan.code + ' v' + plan.version + ' · ' + plan.name"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="qi-tr-quantity">
            <span>{{ 'QI.F.quantity' | translate }}</span>
            <input
              nz-input
              id="qi-tr-quantity"
              type="number"
              min="0"
              step="any"
              data-test="quantity"
              [ngModel]="triggerQuantity()"
              (ngModelChange)="triggerQuantity.set($event)"
            />
          </label>
          <label class="field" for="qi-tr-lot">
            <span>{{ 'QI.F.lot' | translate }}</span>
            <input
              nz-input
              id="qi-tr-lot"
              maxlength="80"
              [ngModel]="triggerLot()"
              (ngModelChange)="triggerLot.set($event)"
            />
          </label>
          <label class="field" for="qi-tr-serial">
            <span>{{ 'QI.F.serial_number' | translate }}</span>
            <input
              nz-input
              id="qi-tr-serial"
              maxlength="80"
              [ngModel]="triggerSerial()"
              (ngModelChange)="triggerSerial.set($event)"
            />
          </label>
          <label class="field" for="qi-tr-reference">
            <span>{{ 'QI.F.source_reference' | translate }}</span>
            <input
              nz-input
              id="qi-tr-reference"
              maxlength="120"
              [ngModel]="triggerReference()"
              (ngModelChange)="triggerReference.set($event)"
            />
          </label>
          <label class="field" for="qi-tr-supplier">
            <span>{{ 'QI.F.supplier' | translate }}</span>
            <nz-select
              nzId="qi-tr-supplier"
              nzShowSearch
              nzServerSearch
              nzAllowClear
              [ngModel]="triggerSupplier()"
              (ngModelChange)="triggerSupplier.set($event)"
              (nzOnSearch)="reference.searchSuppliers($event)"
            >
              @for (option of triggerSuppliers(); track option.id) {
                <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="qi-tr-inspector">
            <span>{{ 'QI.F.inspector' | translate }}</span>
            <nz-select
              nzId="qi-tr-inspector"
              nzShowSearch
              nzAllowClear
              [ngModel]="triggerInspector()"
              (ngModelChange)="triggerInspector.set($event)"
            >
              @for (member of reference.members(); track member.id) {
                <nz-option [nzValue]="member.id" [nzLabel]="member.label"></nz-option>
              }
            </nz-select>
          </label>
        </div>
        <p>
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="confirm-trigger"
            [nzLoading]="store.saving()"
            [disabled]="!canTrigger() || store.saving()"
            (click)="trigger()"
          >
            {{ 'QI.A.trigger_inspection' | translate }}
          </button>
        </p>
      </ng-container>
    </nz-drawer>
  `,
})
export class InspectionsComponent implements OnInit {
  protected readonly store = inject(InspectionsStore);
  protected readonly plans = inject(ControlPlansStore);
  protected readonly reference = inject(ReferenceStore);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(QUALITY_INSPECTION_MODULE);
  protected readonly stages = QI_TRIGGER_STAGES;
  protected readonly statuses = QI_INSPECTION_STATUSES;
  protected readonly results = QI_INSPECTION_RESULTS;
  protected readonly statusColor = inspectionStatusColor;
  protected readonly resultColor = resultColor;
  protected readonly stageIcon = stageIcon;

  protected readonly stageFilter = signal<QiTriggerStage | null>(null);
  protected readonly statusFilter = signal<QiInspectionStatus | null>(null);
  protected readonly resultFilter = signal<QiInspectionResult | null>(null);
  protected readonly productFilter = signal<string | null>(null);
  protected readonly tabIndex = computed(() => {
    const stage = this.stageFilter();

    return stage === null ? 0 : this.stages.indexOf(stage) + 1;
  });

  protected readonly triggerOpen = signal(false);
  protected readonly triggerFeedback = signal<QiOutcome | null>(null);
  protected readonly triggerStage = signal<QiTriggerStage>('inbound_goods_receipt');
  protected readonly triggerProduct = signal<string | null>(null);
  protected readonly triggerPlan = signal<string | null>(null);
  protected readonly triggerQuantity = signal<number | null>(null);
  protected readonly triggerLot = signal('');
  protected readonly triggerSerial = signal('');
  protected readonly triggerReference = signal('');
  protected readonly triggerSupplier = signal<string | null>(null);
  protected readonly triggerInspector = signal<string | null>(null);

  protected readonly filterProducts = computed(() =>
    mergeOptions(this.reference.productOptions(), this.reference.products(), [
      this.productFilter(),
    ]),
  );
  protected readonly triggerProducts = computed(() =>
    mergeOptions(this.reference.productOptions(), this.reference.products(), [
      this.triggerProduct(),
    ]),
  );
  protected readonly triggerSuppliers = computed(() =>
    mergeOptions(this.reference.supplierOptions(), this.reference.suppliers(), [
      this.triggerSupplier(),
    ]),
  );
  protected readonly canTrigger = computed(() => {
    const quantity = parseNumber(this.triggerQuantity());

    return quantity !== null && quantity > 0;
  });

  ngOnInit(): void {
    void this.reference.searchProducts('');
    void this.reload();
  }

  protected selectTab(index: number): void {
    this.stageFilter.set(index <= 0 ? null : this.stages[index - 1]);
    void this.reload();
  }

  protected reload(): Promise<void> {
    const stage = this.stageFilter();
    const status = this.statusFilter();
    const result = this.resultFilter();
    const product = this.productFilter();

    return this.store
      .load({
        per_page: 25,
        ...(stage ? { stage } : {}),
        ...(status ? { status } : {}),
        ...(result ? { result } : {}),
        ...(product ? { product_id: product } : {}),
      })
      .then(() =>
        this.reference.ensureProducts(this.store.inspections().map((item) => item.product_id)),
      );
  }

  protected openTrigger(): void {
    this.triggerFeedback.set(null);
    this.triggerQuantity.set(null);
    this.triggerPlan.set(null);
    this.triggerOpen.set(true);
    void this.reference.loadMembers();
    void this.reference.searchSuppliers('');
    void this.plans.load({ active: true, stage: this.triggerStage(), per_page: 100 });
  }

  protected setTriggerStage(stage: QiTriggerStage): void {
    this.triggerStage.set(stage);
    this.triggerPlan.set(null);
    void this.plans.load({ active: true, stage, per_page: 100 });
  }

  protected async trigger(): Promise<void> {
    const quantity = parseNumber(this.triggerQuantity());
    if (quantity === null || quantity <= 0) {
      return;
    }
    const text = (value: string): string | null => (value.trim() === '' ? null : value.trim());
    const outcome = await this.store.trigger({
      trigger_stage: this.triggerStage(),
      quantity,
      product_id: this.triggerProduct(),
      control_plan_id: this.triggerPlan(),
      lot_code: text(this.triggerLot()),
      serial_number: text(this.triggerSerial()),
      source_reference: text(this.triggerReference()),
      supplier_id: this.triggerSupplier(),
      inspector_id: this.triggerInspector(),
    });
    if (!outcome.ok) {
      this.triggerFeedback.set(outcome);

      return;
    }
    this.triggerOpen.set(false);
    if (outcome.created.length === 0) {
      this.message.warning(this.i18n.instant('QI.M.no_plan_applies'));
    } else if (outcome.created.length === 1) {
      this.message.success(this.i18n.instant('QI.M.inspection_opened'));
      void this.router.navigate(['/quality/inspections', outcome.created[0].id]);
    } else {
      this.message.success(
        this.i18n.instant('QI.M.inspections_opened', { count: outcome.created.length }),
      );
    }
  }
}
