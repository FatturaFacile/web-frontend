import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService, PkgBalance, PkgMovementPayload, PermissionsService } from '@core';
import {
  AppMoneyPipe,
  DateFormatPipe,
  DecimalFormatPipe,
  PageHeaderComponent,
  TranslatePipe,
} from '@shared';
import {
  PkgMovementDrawerComponent,
  PkgMovementPreset,
} from './packaging-movement-drawer.component';
import { PackagingOptionsStore, PkgReturnablesFilters, ReturnablesStore } from './packaging.stores';
import {
  carrierRole,
  DELIVERY_MOVEMENT,
  enumKey,
  PACKAGING_MODULE,
  PkgProblem,
  statusColor,
} from './packaging.util';

/** Route of the invoices list, where a generated invoice is opened. */
export const INVOICES_ROUTE = '/sales/invoices';

/**
 * Returnable packaging dashboard: balance of every partner and container (delivered, returned, billed, open, deposit value held, overdue), the partner
 * statement, manual movements (delivery, return, adjustment, transfer to a carrier) and the one-click reconciliation that bills the unreturned containers.
 */
@Component({
  selector: 'app-pkg-returnables',
  imports: [
    AppMoneyPipe,
    DateFormatPipe,
    DecimalFormatPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    PkgMovementDrawerComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [ReturnablesStore],
  styleUrl: './packaging.scss',
  template: `
    <app-page-header
      [title]="'PKG.UI.returnables_page_title' | translate"
      [subtitle]="'PKG.UI.returnables_page_hint' | translate"
    >
      @if (canWrite) {
        <div header-actions class="row-actions">
          <button
            nz-button
            type="button"
            data-test="transfer-carrier"
            [disabled]="carrier() === null"
            (click)="openMovement('carrier')"
          >
            {{ 'PKG.UI.carrier_transfer' | translate }}
          </button>
          <button nz-button type="button" data-test="reconcile-all" (click)="askReconcile(null)">
            {{ 'PKG.UI.reconcile_all' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="record"
            (click)="openMovement('manual')"
          >
            {{ 'PKG.UI.record_movement' | translate }}
          </button>
        </div>
      }
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('PKG.UI.load_error' | translate)"
      ></nz-alert>
    }
    @if (store.totals().overduePartners > 0) {
      <nz-alert
        class="feedback"
        data-test="overdue-alert"
        nzType="warning"
        nzShowIcon
        [nzMessage]="
          'PKG.UI.overdue_alert'
            | translate
              : { partners: store.totals().overduePartners, quantity: store.totals().overdueQty }
        "
      ></nz-alert>
    }

    <div class="stats" data-test="totals">
      <nz-statistic
        [nzTitle]="'PKG.UI.total_open_qty' | translate"
        [nzValue]="store.totals().openQty | appDecimal: 0"
      ></nz-statistic>
      <nz-statistic
        [nzTitle]="'PKG.UI.total_deposit_held' | translate"
        [nzValue]="store.totals().depositHeld | appMoney: currency()"
      ></nz-statistic>
      <nz-statistic
        [nzTitle]="'PKG.UI.total_overdue_qty' | translate"
        [nzValue]="store.totals().overdueQty | appDecimal: 0"
      ></nz-statistic>
      <nz-statistic
        [nzTitle]="'PKG.UI.total_overdue_partners' | translate"
        [nzValue]="store.totals().overduePartners | appDecimal: 0"
      ></nz-statistic>
    </div>

    <div class="toolbar">
      <div class="field">
        <label for="pkg-f-role">{{ 'PKG.UI.f_partner_role' | translate }}</label>
        <nz-select
          nzAllowClear
          nzId="pkg-f-role"
          data-test="filter-role"
          [ngModel]="store.filters().partnerRole"
          (ngModelChange)="filter({ partnerRole: $event ?? null })"
        >
          @for (role of options.options()?.partnerRoles ?? []; track role) {
            <nz-option [nzValue]="role" [nzLabel]="roleKey(role) | translate"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="pkg-f-kind">{{ 'PKG.UI.f_container_kind' | translate }}</label>
        <nz-select
          nzAllowClear
          nzId="pkg-f-kind"
          data-test="filter-kind"
          [ngModel]="store.filters().containerKind"
          (ngModelChange)="filter({ containerKind: $event ?? null })"
        >
          @for (kind of options.options()?.containerKinds ?? []; track kind) {
            <nz-option [nzValue]="kind" [nzLabel]="containerKey(kind) | translate"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field grow">
        <label for="pkg-f-search">{{ 'PKG.UI.f_partner_search' | translate }}</label>
        <input
          nz-input
          id="pkg-f-search"
          data-test="filter-search"
          [ngModel]="store.filters().search"
          (ngModelChange)="store.setFilters({ search: $event })"
        />
      </div>
      <label
        nz-checkbox
        for="pkg-f-overdue"
        nzId="pkg-f-overdue"
        data-test="filter-overdue"
        [ngModel]="store.filters().overdueOnly"
        (ngModelChange)="filter({ overdueOnly: $event })"
      >
        {{ 'PKG.UI.f_overdue_only' | translate }}
      </label>
      <button nz-button type="button" data-test="reset" (click)="reset()">
        {{ 'PKG.UI.reset_filters' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        data-test="balances-table"
        [nzData]="store.rows()"
        [nzPageSize]="25"
        [nzNoResult]="'PKG.UI.empty_balances' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'PKG.UI.f_partner' | translate }}</th>
            <th>{{ 'PKG.UI.f_partner_role' | translate }}</th>
            <th>{{ 'PKG.UI.f_container' | translate }}</th>
            <th class="numeric">{{ 'PKG.UI.col_delivered' | translate }}</th>
            <th class="numeric">{{ 'PKG.UI.col_returned' | translate }}</th>
            <th class="numeric">{{ 'PKG.UI.col_billed' | translate }}</th>
            <th class="numeric">{{ 'PKG.UI.col_open_balance' | translate }}</th>
            <th class="numeric">{{ 'PKG.UI.col_deposit_held' | translate }}</th>
            <th class="numeric">{{ 'PKG.UI.col_overdue_qty' | translate }}</th>
            <th>{{ 'PKG.UI.col_oldest_due' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (row of store.rows(); track rowKey(row)) {
            <tr [attr.data-test]="'balance-' + row.partner_id">
              <td>{{ row.partner_name }}</td>
              <td>{{ roleKey(row.partner_role) | translate }}</td>
              <td>{{ row.container_code }} - {{ row.container_name }}</td>
              <td class="numeric">{{ row.delivered_qty | appDecimal: 0 }}</td>
              <td class="numeric">{{ row.returned_qty | appDecimal: 0 }}</td>
              <td class="numeric">{{ row.billed_qty | appDecimal: 0 }}</td>
              <td class="numeric">{{ row.open_qty | appDecimal: 0 }}</td>
              <td class="numeric">{{ row.deposit_held | appMoney: row.currency }}</td>
              <td class="numeric">
                @if (row.overdue_qty > 0) {
                  <nz-tag nzColor="red">{{ row.overdue_qty | appDecimal: 0 }}</nz-tag>
                } @else {
                  {{ row.overdue_qty | appDecimal: 0 }}
                }
              </td>
              <td>{{ row.oldest_due_date | appDate: 'regional' }}</td>
              <td>
                <div class="row-actions">
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="open-statement"
                    (click)="store.openStatement(row.partner_id)"
                  >
                    {{ 'PKG.UI.statement' | translate }}
                  </button>
                  @if (canWrite && row.overdue_qty > 0) {
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      data-test="reconcile-row"
                      (click)="askReconcile(row)"
                    >
                      {{ 'PKG.UI.reconcile_partner' | translate }}
                    </button>
                  }
                </div>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-drawer
      [nzVisible]="store.statementOpen()"
      [nzWidth]="720"
      [nzTitle]="'PKG.UI.statement_title' | translate"
      (nzOnClose)="store.closeStatement()"
    >
      <ng-container *nzDrawerContent>
        <nz-spin [nzSpinning]="store.loadingStatement()">
          @if (store.statement(); as statement) {
            <h4 data-test="statement-partner">{{ statement.partner.name }}</h4>
            <div class="stats">
              <nz-statistic
                [nzTitle]="'PKG.UI.total_deposit_held' | translate"
                [nzValue]="statement.totals.deposit_held | appMoney: currency()"
              ></nz-statistic>
              <nz-statistic
                [nzTitle]="'PKG.UI.total_overdue_qty' | translate"
                [nzValue]="statement.totals.overdue_qty | appDecimal: 0"
              ></nz-statistic>
            </div>
            <h5 class="section-title">{{ 'PKG.UI.statement_balances' | translate }}</h5>
            <nz-table
              nzSize="small"
              [nzData]="statement.balances"
              [nzShowPagination]="false"
              [nzNoResult]="'PKG.UI.empty_balances' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'PKG.UI.f_container' | translate }}</th>
                  <th class="numeric">{{ 'PKG.UI.col_open_balance' | translate }}</th>
                  <th class="numeric">{{ 'PKG.UI.col_deposit_held' | translate }}</th>
                  <th class="numeric">{{ 'PKG.UI.col_overdue_qty' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (
                  balance of statement.balances;
                  track balance.container_type_id + balance.partner_role
                ) {
                  <tr>
                    <td>{{ balance.container_code }} - {{ balance.container_name }}</td>
                    <td class="numeric">{{ balance.open_qty | appDecimal: 0 }}</td>
                    <td class="numeric">{{ balance.deposit_held | appMoney: balance.currency }}</td>
                    <td class="numeric">{{ balance.overdue_qty | appDecimal: 0 }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <h5 class="section-title">{{ 'PKG.UI.statement_entries' | translate }}</h5>
            <nz-table
              nzSize="small"
              data-test="statement-entries"
              [nzData]="statement.entries"
              [nzPageSize]="15"
              [nzNoResult]="'PKG.UI.empty_returnables' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'PKG.UI.f_document_date' | translate }}</th>
                  <th>{{ 'PKG.UI.f_container' | translate }}</th>
                  <th>{{ 'PKG.UI.f_movement_type' | translate }}</th>
                  <th class="numeric">{{ 'PKG.UI.col_delivered' | translate }}</th>
                  <th class="numeric">{{ 'PKG.UI.col_returned' | translate }}</th>
                  <th>{{ 'PKG.UI.col_due_date' | translate }}</th>
                  <th>{{ 'PKG.UI.col_billing' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (entry of statement.entries; track entry.id) {
                  <tr>
                    <td>{{ entry.document_date | appDate: 'regional' }}</td>
                    <td>{{ entry.container_code }}</td>
                    <td>{{ movementKey(entry.movement_type) | translate }}</td>
                    <td class="numeric">{{ entry.delivered_qty | appDecimal: 0 }}</td>
                    <td class="numeric">{{ entry.returned_qty | appDecimal: 0 }}</td>
                    <td>{{ entry.due_return_date | appDate: 'regional' }}</td>
                    <td>
                      <nz-tag
                        [nzColor]="color(entry.is_overdue ? 'OVERDUE' : entry.billing_status)"
                      >
                        {{ billingKey(entry.billing_status) | translate }}
                      </nz-tag>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
        </nz-spin>
      </ng-container>
    </nz-drawer>

    <app-pkg-movement-drawer
      [visible]="movementOpen()"
      [preset]="preset()"
      [containers]="options.activeContainers()"
      [roles]="options.options()?.partnerRoles ?? []"
      [movementTypes]="options.options()?.movementTypes ?? []"
      [saving]="store.saving()"
      [problem]="movementProblem()"
      (submitted)="record($event)"
      (closed)="movementOpen.set(false)"
    />

    <nz-modal
      [nzVisible]="reconcileTarget() !== null"
      [nzTitle]="'PKG.UI.reconcile_title' | translate"
      [nzOkText]="'PKG.UI.reconcile_confirm' | translate"
      [nzCancelText]="'PKG.UI.cancel' | translate"
      [nzOkLoading]="store.reconciling()"
      (nzOnOk)="reconcile()"
      (nzOnCancel)="reconcileTarget.set(null)"
    >
      <ng-container *nzModalContent>
        <p data-test="reconcile-text">
          @if (reconcileTarget(); as target) {
            @if (target.partner_id === '') {
              {{ 'PKG.UI.reconcile_all_text' | translate }}
            } @else {
              {{ 'PKG.UI.reconcile_partner_text' | translate: { partner: target.partner_name } }}
            }
          }
        </p>
        <label
          nz-checkbox
          for="pkg-reconcile-emit"
          nzId="pkg-reconcile-emit"
          data-test="reconcile-emit"
          [ngModel]="emit()"
          (ngModelChange)="emit.set($event)"
        >
          {{ 'PKG.UI.reconcile_emit' | translate }}
        </label>
        <p class="hint">{{ 'PKG.UI.reconcile_emit_hint' | translate }}</p>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="store.reconcileResult() !== null"
      [nzTitle]="'PKG.UI.reconcile_result_title' | translate"
      [nzFooter]="null"
      [nzWidth]="720"
      (nzOnCancel)="store.clearReconcileResult()"
    >
      <ng-container *nzModalContent>
        @if (store.reconcileResult(); as result) {
          <p data-test="reconcile-summary">
            {{
              'PKG.UI.reconcile_result_summary'
                | translate
                  : {
                      invoices: result.invoices.length,
                      partners: result.partners_billed,
                      containers: result.containers_billed,
                    }
            }}
          </p>
          <nz-table
            nzSize="small"
            data-test="reconcile-invoices"
            [nzData]="result.invoices"
            [nzShowPagination]="false"
            [nzNoResult]="'PKG.UI.reconcile_nothing' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'PKG.UI.col_invoice' | translate }}</th>
                <th>{{ 'PKG.UI.f_partner' | translate }}</th>
                <th>{{ 'PKG.UI.f_container' | translate }}</th>
                <th class="numeric">{{ 'PKG.UI.col_gross_total' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (invoice of result.invoices; track invoice.invoice_id) {
                <tr>
                  <td>
                    <a [routerLink]="invoicesRoute" data-test="invoice-link">{{
                      invoice.invoice_number ?? invoice.invoice_id
                    }}</a>
                    <nz-tag [nzColor]="color(invoice.status)">{{ invoice.status }}</nz-tag>
                  </td>
                  <td>{{ invoice.partner_name }}</td>
                  <td>
                    @for (container of invoice.containers; track container.container_type_id) {
                      <div>{{ container.code }}: {{ container.quantity | appDecimal: 0 }}</div>
                    }
                  </td>
                  <td class="numeric">{{ invoice.total_gross | appMoney: invoice.currency }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class ReturnablesComponent implements OnInit {
  protected readonly store = inject(ReturnablesStore);
  protected readonly options = inject(PackagingOptionsStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly canWrite = inject(PermissionsService).canWrite(PACKAGING_MODULE);
  protected readonly invoicesRoute = INVOICES_ROUTE;
  protected readonly currency = computed(() => this.options.currency());
  protected readonly carrier = computed(() =>
    carrierRole(this.options.options()?.partnerRoles ?? []),
  );

  protected readonly movementOpen = signal(false);
  protected readonly preset = signal<PkgMovementPreset>({});
  protected readonly movementProblem = signal<PkgProblem | null>(null);
  /** Target of the reconciliation: one partner (a balance row), or every partner (an empty id). */
  protected readonly reconcileTarget = signal<Pick<
    PkgBalance,
    'partner_id' | 'partner_name'
  > | null>(null);
  protected readonly emit = signal(false);

  protected readonly roleKey = (value: string): string => enumKey('ROLE', value);
  protected readonly containerKey = (value: string): string => enumKey('CONTAINER', value);
  protected readonly movementKey = (value: string): string => enumKey('MOVEMENT', value);
  protected readonly billingKey = (value: string): string => enumKey('BILLING', value);
  protected readonly color = statusColor;

  ngOnInit(): void {
    void this.options.load();
    void this.store.load();
  }

  protected rowKey(row: PkgBalance): string {
    return `${row.partner_id}|${row.partner_role}|${row.container_type_id}`;
  }

  protected filter(changes: Partial<PkgReturnablesFilters>): void {
    this.store.setFilters(changes);
    void this.store.load();
  }

  protected reset(): void {
    this.store.resetFilters();
    void this.store.load();
  }

  protected openMovement(kind: 'manual' | 'carrier'): void {
    this.movementProblem.set(null);
    this.preset.set(
      kind === 'carrier' ? { partner_role: this.carrier(), movement_type: DELIVERY_MOVEMENT } : {},
    );
    this.movementOpen.set(true);
  }

  protected async record(payload: PkgMovementPayload): Promise<void> {
    const outcome = await this.store.recordMovement(payload);
    if (outcome.ok) {
      this.movementOpen.set(false);
      this.message.success(this.i18n.translate('PKG.UI.movement_recorded'));
    } else {
      this.movementProblem.set(outcome.problem);
    }
  }

  protected askReconcile(row: PkgBalance | null): void {
    this.emit.set(false);
    this.reconcileTarget.set(
      row === null
        ? { partner_id: '', partner_name: '' }
        : { partner_id: row.partner_id, partner_name: row.partner_name },
    );
  }

  protected async reconcile(): Promise<void> {
    const target = this.reconcileTarget();
    if (target === null) {
      return;
    }
    const outcome = await this.store.reconcile({
      ...(target.partner_id === '' ? {} : { partner_id: target.partner_id }),
      emit: this.emit(),
    });
    this.reconcileTarget.set(null);
    if (!outcome.ok) {
      this.message.error(outcome.problem?.detail ?? this.i18n.translate('PKG.UI.save_error'));
    }
  }
}
