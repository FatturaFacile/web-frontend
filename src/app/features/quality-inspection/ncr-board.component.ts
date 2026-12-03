import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PermissionsService,
  QI_NCR_SEVERITIES,
  QI_NCR_SOURCES,
  QiNcr,
  QiNcrSeverity,
  QiNcrSource,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NcrDetailComponent } from './ncr-detail.component';
import { NcrStore } from './ncr.store';
import { QiErrorComponent } from './qi-error.component';
import {
  mergeOptions,
  NCR_COLUMNS,
  parseNumber,
  QiOutcome,
  QUALITY_INSPECTION_MODULE,
  severityColor,
} from './quality-inspection.util';
import { ReferenceStore } from './reference.store';

/**
 * The NCR kanban: the non-conformance reports in the columns open, dispositioned and closed, with the severity, the
 * quarantine state and the cost of poor quality on each card. A card opens the detail drawer; "New NCR" reports one by hand.
 */
@Component({
  selector: 'app-qi-ncr-board',
  imports: [
    DecimalPipe,
    FormsModule,
    NcrDetailComponent,
    NzButtonModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    PageHeaderComponent,
    QiErrorComponent,
    TranslatePipe,
  ],
  providers: [NcrStore],
  styleUrl: './quality-inspection.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.QI_NCR_BOARD' | translate"
      [subtitle]="'QI.HINT.ncr_board' | translate"
    ></app-page-header>

    <div class="toolbar">
      <label class="field" for="qi-ncr-severity">
        <span>{{ 'QI.F.severity' | translate }}</span>
        <nz-select
          nzId="qi-ncr-severity"
          nzAllowClear
          [ngModel]="severityFilter()"
          (ngModelChange)="severityFilter.set($event); reload()"
        >
          @for (severity of severities; track severity) {
            <nz-option [nzValue]="severity" [nzLabel]="'QI.V.' + severity | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="qi-ncr-source">
        <span>{{ 'QI.F.source_type' | translate }}</span>
        <nz-select
          nzId="qi-ncr-source"
          nzAllowClear
          [ngModel]="sourceFilter()"
          (ngModelChange)="sourceFilter.set($event); reload()"
        >
          @for (source of sources; track source) {
            <nz-option [nzValue]="source" [nzLabel]="'QI.V.' + source | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field wide" for="qi-ncr-search">
        <span>{{ 'QI.F.search' | translate }}</span>
        <input
          nz-input
          id="qi-ncr-search"
          maxlength="80"
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          (keyup.enter)="reload()"
        />
      </label>
      <button nz-button type="button" (click)="reload()">{{ 'QI.A.search' | translate }}</button>
      <span class="spacer"></span>
      @if (canWrite) {
        <button nz-button nzType="primary" type="button" data-test="new-ncr" (click)="openCreate()">
          {{ 'QI.A.new_ncr' | translate }}
        </button>
      }
    </div>

    <app-qi-error [errorKey]="store.error()"></app-qi-error>

    <nz-spin [nzSpinning]="store.loading()">
      <div class="board three" data-test="ncr-board">
        @for (status of columns; track status) {
          <section
            class="column"
            [attr.data-test]="'column-' + status"
            [attr.aria-label]="'QI.V.' + status | translate"
          >
            <div class="column-title">
              <span>{{ 'QI.V.' + status | translate }}</span>
              <nz-tag>{{ store.columns()[status].length }}</nz-tag>
            </div>
            @for (ncr of store.columns()[status]; track ncr.id) {
              <button
                type="button"
                class="card"
                [class]="'card sev-' + ncr.severity"
                [attr.data-test]="'ncr-' + ncr.id"
                (click)="open(ncr)"
              >
                <div class="card-title">{{ ncr.number }} · {{ ncr.title }}</div>
                <div class="card-meta">
                  <nz-tag [nzColor]="severityColor(ncr.severity)">{{
                    'QI.V.' + ncr.severity | translate
                  }}</nz-tag>
                  <nz-tag>{{ 'QI.V.' + ncr.source_type | translate }}</nz-tag>
                  @if (ncr.is_quarantined) {
                    <nz-tag nzColor="volcano" data-test="quarantine">{{
                      'QI.F.quarantined' | translate
                    }}</nz-tag>
                  }
                  @if (ncr.disposition !== 'pending') {
                    <nz-tag nzColor="blue">{{ 'QI.V.' + ncr.disposition | translate }}</nz-tag>
                  }
                  @if ((ncr.eight_d?.length ?? 0) > 0) {
                    <nz-tag nzColor="purple">8D</nz-tag>
                  }
                </div>
                <div class="muted">
                  {{ reference.productLabel(ncr.product_id) }}
                  @if (ncr.copq.total > 0) {
                    · {{ 'QI.F.total_copq' | translate }} {{ ncr.copq.total | number: '1.2-2' }}
                    {{ ncr.currency }}
                  }
                </div>
              </button>
            }
            @if (store.columns()[status].length === 0 && !store.loading()) {
              <nz-empty
                nzNotFoundImage="simple"
                [nzNotFoundContent]="'QI.M.no_ncrs' | translate"
              ></nz-empty>
            }
          </section>
        }
      </div>
    </nz-spin>

    <nz-drawer
      [nzVisible]="store.selected() !== null"
      [nzWidth]="640"
      [nzTitle]="'QI.S.ncr_detail' | translate"
      (nzOnClose)="store.close()"
    >
      <ng-container *nzDrawerContent>
        @if (store.selected(); as ncr) {
          <app-qi-ncr-detail [ncr]="ncr"></app-qi-ncr-detail>
        }
      </ng-container>
    </nz-drawer>

    <nz-drawer
      [nzVisible]="createOpen()"
      [nzWidth]="520"
      [nzTitle]="'QI.S.new_ncr' | translate"
      (nzOnClose)="createOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <app-qi-error
          [outcome]="createFeedback()"
          (dismiss)="createFeedback.set(null)"
        ></app-qi-error>
        <div class="form-grid">
          <label class="field full" for="qi-new-title">
            <span>{{ 'QI.F.title' | translate }}</span>
            <input
              nz-input
              id="qi-new-title"
              maxlength="190"
              [ngModel]="title()"
              (ngModelChange)="title.set($event)"
            />
          </label>
          <label class="field full" for="qi-new-description">
            <span>{{ 'QI.F.description' | translate }}</span>
            <textarea
              nz-input
              id="qi-new-description"
              rows="3"
              maxlength="4000"
              [ngModel]="description()"
              (ngModelChange)="description.set($event)"
            ></textarea>
          </label>
          <label class="field" for="qi-new-source">
            <span>{{ 'QI.F.source_type' | translate }}</span>
            <nz-select
              nzId="qi-new-source"
              [ngModel]="source()"
              (ngModelChange)="source.set($event)"
            >
              @for (item of sources; track item) {
                <nz-option [nzValue]="item" [nzLabel]="'QI.V.' + item | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="qi-new-severity">
            <span>{{ 'QI.F.severity' | translate }}</span>
            <nz-select
              nzId="qi-new-severity"
              [ngModel]="severity()"
              (ngModelChange)="severity.set($event)"
            >
              @for (item of severities; track item) {
                <nz-option [nzValue]="item" [nzLabel]="'QI.V.' + item | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="qi-new-product">
            <span>{{ 'QI.F.product' | translate }}</span>
            <nz-select
              nzId="qi-new-product"
              nzShowSearch
              nzServerSearch
              nzAllowClear
              [ngModel]="product()"
              (ngModelChange)="product.set($event)"
              (nzOnSearch)="reference.searchProducts($event)"
            >
              @for (option of productChoices(); track option.id) {
                <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="qi-new-supplier">
            <span>{{ 'QI.F.supplier' | translate }}</span>
            <nz-select
              nzId="qi-new-supplier"
              nzShowSearch
              nzServerSearch
              nzAllowClear
              [ngModel]="supplier()"
              (ngModelChange)="supplier.set($event)"
              (nzOnSearch)="reference.searchSuppliers($event)"
            >
              @for (option of supplierChoices(); track option.id) {
                <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="qi-new-lot">
            <span>{{ 'QI.F.lot' | translate }}</span>
            <input
              nz-input
              id="qi-new-lot"
              maxlength="80"
              [ngModel]="lot()"
              (ngModelChange)="lot.set($event)"
            />
          </label>
          <label class="field" for="qi-new-quantity">
            <span>{{ 'QI.F.quantity' | translate }}</span>
            <input
              nz-input
              id="qi-new-quantity"
              type="number"
              min="0"
              step="any"
              data-test="quantity"
              [ngModel]="quantity()"
              (ngModelChange)="quantity.set($event)"
            />
          </label>
          <label class="field" for="qi-new-unit-cost">
            <span>{{ 'QI.F.unit_cost' | translate }}</span>
            <input
              nz-input
              id="qi-new-unit-cost"
              type="number"
              min="0"
              step="any"
              [ngModel]="unitCost()"
              (ngModelChange)="unitCost.set($event)"
            />
          </label>
        </div>
        <p>
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="create-ncr"
            [nzLoading]="store.saving()"
            [disabled]="!canCreate() || store.saving()"
            (click)="create()"
          >
            {{ 'QI.A.create_ncr' | translate }}
          </button>
        </p>
      </ng-container>
    </nz-drawer>
  `,
})
export class NcrBoardComponent implements OnInit {
  protected readonly store = inject(NcrStore);
  protected readonly reference = inject(ReferenceStore);
  private readonly route = inject(ActivatedRoute);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(QUALITY_INSPECTION_MODULE);
  protected readonly columns = NCR_COLUMNS;
  protected readonly severities = QI_NCR_SEVERITIES;
  protected readonly sources = QI_NCR_SOURCES;
  protected readonly severityColor = severityColor;

  protected readonly severityFilter = signal<QiNcrSeverity | null>(null);
  protected readonly sourceFilter = signal<QiNcrSource | null>(null);
  protected readonly search = signal('');

  protected readonly createOpen = signal(false);
  protected readonly createFeedback = signal<QiOutcome | null>(null);
  protected readonly title = signal('');
  protected readonly description = signal('');
  protected readonly source = signal<QiNcrSource>('internal_production');
  protected readonly severity = signal<QiNcrSeverity>('minor');
  protected readonly product = signal<string | null>(null);
  protected readonly supplier = signal<string | null>(null);
  protected readonly lot = signal('');
  protected readonly quantity = signal<number | null>(null);
  protected readonly unitCost = signal<number | null>(null);

  protected readonly productChoices = computed(() =>
    mergeOptions(this.reference.productOptions(), this.reference.products(), [this.product()]),
  );
  protected readonly supplierChoices = computed(() =>
    mergeOptions(this.reference.supplierOptions(), this.reference.suppliers(), [this.supplier()]),
  );
  protected readonly canCreate = computed(() => {
    const quantity = parseNumber(this.quantity());

    return this.title().trim() !== '' && quantity !== null && quantity >= 0;
  });

  ngOnInit(): void {
    void this.reference.searchProducts('');
    void this.reload().then(() => {
      const id = this.route.snapshot.queryParamMap.get('ncr');
      if (id) {
        void this.store.open(id);
      }
    });
  }

  protected reload(): Promise<void> {
    const severity = this.severityFilter();
    const source = this.sourceFilter();
    const search = this.search().trim();

    return this.store
      .load({
        per_page: 100,
        ...(severity ? { severity } : {}),
        ...(source ? { source_type: source } : {}),
        ...(search !== '' ? { q: search } : {}),
      })
      .then(() =>
        Promise.all([
          this.reference.ensureProducts(this.store.ncrs().map((ncr) => ncr.product_id)),
          this.reference.ensureSuppliers(this.store.ncrs().map((ncr) => ncr.supplier_id)),
        ]).then(() => undefined),
      );
  }

  protected open(ncr: QiNcr): void {
    void this.reference.ensureSuppliers([ncr.supplier_id]);
    void this.store.open(ncr.id);
  }

  protected openCreate(): void {
    this.createFeedback.set(null);
    this.title.set('');
    this.description.set('');
    this.lot.set('');
    this.quantity.set(null);
    this.unitCost.set(null);
    this.product.set(null);
    this.supplier.set(null);
    void this.reference.searchSuppliers('');
    this.createOpen.set(true);
  }

  protected async create(): Promise<void> {
    const quantity = parseNumber(this.quantity());
    if (!this.canCreate() || quantity === null) {
      return;
    }
    const text = (value: string): string | null => (value.trim() === '' ? null : value.trim());
    const outcome = await this.store.create({
      title: this.title().trim(),
      description: text(this.description()),
      source_type: this.source(),
      severity: this.severity(),
      product_id: this.product(),
      supplier_id: this.supplier(),
      lot_code: text(this.lot()),
      quantity,
      unit_cost: parseNumber(this.unitCost()),
    });
    if (outcome.ok) {
      this.createOpen.set(false);
      this.message.success(this.i18n.instant('QI.M.ncr_opened'));
    } else {
      this.createFeedback.set(outcome);
    }
  }
}
