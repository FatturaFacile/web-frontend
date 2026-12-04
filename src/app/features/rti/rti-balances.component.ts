import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  RTI_AGING_BUCKETS,
  RTI_COUNTERPARTY_TYPES,
  RtiBalance,
  RtiCounterpartyType,
  RtiPickup,
  RtiStatement,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { RtiContactSelectComponent, RtiTypeSelectComponent } from './rti-selects.component';
import { RtiBalancesStore } from './rti.stores';
import {
  activeFilters,
  amountsLabel,
  freePeriodState,
  isoDate,
  pickupStatusColor,
  quantityLabel,
  RtiProblem,
  saveBlob,
} from './rti.util';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
}

/** Customer / carrier current accounts (pool and serialized, FIFO aging), the custody statement and the empty pickup queue of logistics. */
@Component({
  selector: 'app-rti-balances',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    RtiContactSelectComponent,
    RtiTypeSelectComponent,
    TranslatePipe,
  ],
  providers: [RtiBalancesStore],
  styleUrl: './rti.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.RTI_BALANCES' | translate"
      [subtitle]="'RTI.UI.balances_hint' | translate"
    ></app-page-header>

    @if (feedback(); as message) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        [nzType]="message.type"
        [nzMessage]="message.text ?? (message.key | translate)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('RTI.UI.load_error' | translate)"
      ></nz-alert>
    }

    <nz-tabs (nzSelectedIndexChange)="onTab($event)">
      <nz-tab [nzTitle]="'RTI.UI.tab_balances' | translate">
        <div class="toolbar" data-test="balance-filters">
          <label class="field">
            <span>{{ 'RTI.UI.col_counterparty_type' | translate }}</span>
            <nz-select
              nzAllowClear
              data-test="balance-kind"
              [ngModel]="kind()"
              (ngModelChange)="kind.set($event ?? null); applyBalances()"
            >
              @for (value of counterpartyTypes; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'RTI.V.COUNTERPARTY.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <div class="field">
            <span>{{ 'RTI.UI.col_type' | translate }}</span>
            <app-rti-type-select
              testId="balance-type"
              [value]="typeId()"
              (valueChange)="typeId.set($event); applyBalances()"
            />
          </div>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label
            nz-checkbox
            data-test="balance-overdue"
            [ngModel]="overdueOnly()"
            (ngModelChange)="overdueOnly.set($event); applyBalances()"
            >{{ 'RTI.UI.overdue_only' | translate }}</label
          >
        </div>
        <nz-spin [nzSpinning]="store.loading()">
          <nz-table
            nzSize="small"
            data-test="balances-table"
            nzFrontPagination="false"
            [nzData]="store.balances()"
            [nzTotal]="store.meta()?.total ?? 0"
            [nzPageIndex]="store.meta()?.current_page ?? 1"
            [nzPageSize]="store.meta()?.per_page ?? 25"
            (nzPageIndexChange)="balancesPage($event)"
          >
            <thead>
              <tr>
                <th>{{ 'RTI.UI.col_counterparty' | translate }}</th>
                <th>{{ 'RTI.UI.col_counterparty_type' | translate }}</th>
                <th>{{ 'RTI.UI.col_type' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_quantity' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_serialized' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_overdue_quantity' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_accrued' | translate }}</th>
                <th>{{ 'RTI.UI.col_last_statement' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (balance of store.balances(); track balance.id) {
                <tr>
                  <td>{{ balance.counterparty_name }}</td>
                  <td>{{ 'RTI.V.COUNTERPARTY.' + balance.counterparty_type | translate }}</td>
                  <td>{{ balance.container_type_code }}</td>
                  <td class="num">{{ label(balance.quantity_in_custody) }}</td>
                  <td class="num">{{ balance.serialized_units_count }}</td>
                  <td class="num" [class.overdue]="balance.overdue_quantity > 0">
                    {{ label(balance.overdue_quantity) }}
                  </td>
                  <td class="num">
                    {{ balance.accrued_unbilled_demurrage | number: '1.2-2' }}
                    {{ balance.currency }}
                  </td>
                  <td>
                    {{
                      balance.last_statement_sent_at
                        ? balance.last_statement_sent_at.slice(0, 10)
                        : '—'
                    }}
                  </td>
                  <td class="row-actions">
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      [attr.data-test]="'statement-' + balance.counterparty_id"
                      (click)="openStatement(balance)"
                    >
                      {{ 'RTI.UI.statement' | translate }}
                    </button>
                    <button nz-button nzSize="small" type="button" (click)="newPickupFor(balance)">
                      {{ 'RTI.UI.request_pickup' | translate }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'RTI.UI.tab_pickups' | translate">
        <ng-template nz-tab>
          <div class="toolbar">
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label
              nz-checkbox
              data-test="pickup-open"
              [ngModel]="openOnly()"
              (ngModelChange)="openOnly.set($event); applyPickups()"
              >{{ 'RTI.UI.open_only' | translate }}</label
            >
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="pickup-new"
              (click)="newPickupFor(null)"
            >
              {{ 'RTI.UI.new_pickup' | translate }}
            </button>
          </div>
          <nz-table
            nzSize="small"
            data-test="pickups-table"
            [nzData]="store.pickups()"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th>{{ 'RTI.UI.col_number' | translate }}</th>
                <th>{{ 'RTI.UI.col_counterparty' | translate }}</th>
                <th>{{ 'RTI.UI.requested_date' | translate }}</th>
                <th>{{ 'RTI.UI.col_status' | translate }}</th>
                <th>{{ 'RTI.UI.pickup_items' | translate }}</th>
                <th>{{ 'RTI.UI.route' | translate }}</th>
                <th>{{ 'RTI.UI.requested_via' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (pickup of store.pickups(); track pickup.id) {
                <tr [attr.data-test]="'pickup-row-' + pickup.request_number">
                  <td>{{ pickup.request_number }}</td>
                  <td>{{ pickup.counterparty_name }}</td>
                  <td>{{ pickup.requested_pickup_date }} {{ pickup.preferred_time_window }}</td>
                  <td>
                    <nz-tag [nzColor]="pickupColor(pickup)">{{
                      'RTI.V.PICKUP_STATUS.' + pickup.status | translate
                    }}</nz-tag>
                  </td>
                  <td>
                    @for (item of pickup.items; track item.container_type_id) {
                      <div>{{ item.container_type_code }} × {{ item.quantity }}</div>
                    }
                  </td>
                  <td>{{ pickup.scheduled_for ?? '' }} {{ pickup.route_reference ?? '' }}</td>
                  <td>{{ 'RTI.V.VIA.' + pickup.requested_via | translate }}</td>
                  <td class="row-actions">
                    @if (pickup.status === 'pending' || pickup.status === 'scheduled_on_route') {
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        [attr.data-test]="'pickup-schedule-' + pickup.request_number"
                        (click)="openSchedule(pickup)"
                      >
                        {{ 'RTI.UI.schedule' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        [attr.data-test]="'pickup-complete-' + pickup.request_number"
                        (click)="completePickup(pickup)"
                      >
                        {{ 'RTI.UI.complete' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        type="button"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'RTI.UI.confirm_cancel' | translate"
                        (nzOnConfirm)="cancelPickup(pickup)"
                      >
                        {{ 'RTI.UI.cancel' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </ng-template>
      </nz-tab>
    </nz-tabs>

    <nz-drawer
      [nzVisible]="statement() !== null"
      nzWidth="760"
      [nzTitle]="
        'RTI.UI.statement_title' | translate: { name: statement()?.counterparty?.name ?? '' }
      "
      (nzOnClose)="statement.set(null)"
    >
      <ng-container *nzDrawerContent>
        @if (statement(); as data) {
          <div class="toolbar">
            <button
              nz-button
              type="button"
              data-test="statement-send"
              [nzLoading]="busy()"
              (click)="sendStatement(data)"
            >
              {{ 'RTI.UI.send_statement' | translate }}
            </button>
            <button
              nz-button
              type="button"
              data-test="statement-pdf"
              [nzLoading]="busy()"
              (click)="downloadStatement(data)"
            >
              {{ 'RTI.UI.download_pdf' | translate }}
            </button>
          </div>
          <div class="kpi-grid" data-test="statement-totals">
            <nz-statistic
              [nzTitle]="'RTI.UI.col_quantity' | translate"
              [nzValue]="label(data.totals.quantity)"
            ></nz-statistic>
            <nz-statistic
              [nzTitle]="'RTI.UI.col_overdue_quantity' | translate"
              [nzValue]="label(data.totals.overdue_quantity)"
            ></nz-statistic>
            <nz-statistic
              [nzTitle]="'RTI.UI.col_accrued' | translate"
              [nzValue]="amounts(data.totals.accrued)"
            ></nz-statistic>
          </div>
          <h4 class="section-title">{{ 'RTI.UI.aging' | translate }}</h4>
          <div class="kpi-grid" data-test="statement-aging">
            @for (bucket of buckets; track bucket) {
              <nz-statistic
                [nzTitle]="'RTI.V.BUCKET.' + bucket | translate"
                [nzValue]="label(data.aging[bucket])"
              ></nz-statistic>
            }
          </div>
          <h4 class="section-title">{{ 'RTI.UI.statement_detail' | translate }}</h4>
          <nz-table
            nzSize="small"
            data-test="statement-lines"
            [nzData]="data.lines"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th>{{ 'RTI.UI.col_number' | translate }}</th>
                <th>{{ 'RTI.UI.col_type' | translate }}</th>
                <th>{{ 'RTI.UI.col_serial' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_quantity' | translate }}</th>
                <th>{{ 'RTI.UI.col_since' | translate }}</th>
                <th>{{ 'RTI.UI.col_free_until' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_days_left' | translate }}</th>
                <th class="num">{{ 'RTI.UI.col_accrued' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of data.lines; track line.movement_id) {
                <tr>
                  <td>{{ line.movement_number }}</td>
                  <td>{{ line.container_type_code }}</td>
                  <td>{{ line.serial_number ?? '—' }}</td>
                  <td class="num">{{ label(line.quantity) }}</td>
                  <td>{{ line.since }}</td>
                  <td>{{ line.free_until ?? '—' }}</td>
                  <td
                    class="num"
                    [class.overdue]="state(line) === 'overdue'"
                    [class.ending]="state(line) === 'ending'"
                  >
                    {{ line.days_remaining }}
                  </td>
                  <td class="num">{{ line.accrued | number: '1.2-2' }} {{ line.currency }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="pickupOpen()"
      [nzTitle]="'RTI.UI.new_pickup' | translate"
      [nzOkText]="'RTI.UI.save' | translate"
      [nzCancelText]="'RTI.UI.cancel' | translate"
      [nzOkDisabled]="!pickupValid()"
      [nzOkLoading]="busy()"
      (nzOnOk)="savePickup()"
      (nzOnCancel)="pickupOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (modalProblem(); as problem) {
          <nz-alert
            class="feedback"
            data-test="modal-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="problem.detail ?? ('RTI.UI.save_error' | translate)"
          ></nz-alert>
        }
        <div class="form-grid" data-test="pickup-form">
          <label class="field">
            <span>{{ 'RTI.UI.col_counterparty_type' | translate }}</span>
            <nz-select [ngModel]="pickupKind()" (ngModelChange)="pickupKind.set($event)">
              @for (value of counterpartyTypes; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'RTI.V.COUNTERPARTY.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <div class="field">
            <span>{{ 'RTI.UI.col_counterparty' | translate }}</span>
            <app-rti-contact-select
              testId="pickup-contact"
              [value]="pickupContact()"
              (valueChange)="pickupContact.set($event)"
            />
          </div>
          <label class="field">
            <span>{{ 'RTI.UI.requested_date' | translate }}</span>
            <nz-date-picker
              data-test="pickup-date"
              [ngModel]="pickupDate()"
              (ngModelChange)="pickupDate.set($event)"
            ></nz-date-picker>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.time_window' | translate }}</span>
            <input nz-input [ngModel]="pickupWindow()" (ngModelChange)="pickupWindow.set($event)" />
          </label>
          <div class="field">
            <span>{{ 'RTI.UI.col_type' | translate }}</span>
            <app-rti-type-select
              testId="pickup-type"
              [value]="pickupType()"
              (valueChange)="pickupType.set($event)"
            />
          </div>
          <label class="field">
            <span>{{ 'RTI.UI.col_quantity' | translate }}</span>
            <nz-input-number
              data-test="pickup-qty"
              [nzMin]="0"
              [ngModel]="pickupQty()"
              (ngModelChange)="pickupQty.set($event)"
            ></nz-input-number>
          </label>
          <label class="field wide">
            <span>{{ 'RTI.UI.notes' | translate }}</span>
            <input nz-input [ngModel]="pickupNotes()" (ngModelChange)="pickupNotes.set($event)" />
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="scheduling() !== null"
      [nzTitle]="'RTI.UI.schedule' | translate"
      [nzOkText]="'RTI.UI.save' | translate"
      [nzCancelText]="'RTI.UI.cancel' | translate"
      [nzOkDisabled]="scheduleDate() === null"
      [nzOkLoading]="busy()"
      (nzOnOk)="saveSchedule()"
      (nzOnCancel)="scheduling.set(null)"
    >
      <ng-container *nzModalContent>
        @if (modalProblem(); as problem) {
          <nz-alert
            class="feedback"
            data-test="modal-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="problem.detail ?? ('RTI.UI.save_error' | translate)"
          ></nz-alert>
        }
        <div class="form-grid" data-test="schedule-form">
          <label class="field">
            <span>{{ 'RTI.UI.scheduled_for' | translate }}</span>
            <nz-date-picker
              data-test="schedule-date"
              [ngModel]="scheduleDate()"
              (ngModelChange)="scheduleDate.set($event)"
            ></nz-date-picker>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.route' | translate }}</span>
            <input
              nz-input
              data-test="schedule-route"
              [ngModel]="scheduleRoute()"
              (ngModelChange)="scheduleRoute.set($event)"
            />
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class RtiBalancesComponent implements OnInit {
  protected readonly store = inject(RtiBalancesStore);

  protected readonly counterpartyTypes = RTI_COUNTERPARTY_TYPES;
  protected readonly buckets = RTI_AGING_BUCKETS;

  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly modalProblem = signal<RtiProblem | null>(null);
  protected readonly busy = signal(false);

  protected readonly kind = signal<string | null>(null);
  protected readonly typeId = signal<string | null>(null);
  protected readonly overdueOnly = signal(false);
  protected readonly openOnly = signal(true);

  protected readonly statement = signal<RtiStatement | null>(null);

  protected readonly pickupOpen = signal(false);
  protected readonly pickupKind = signal<RtiCounterpartyType>('customer');
  protected readonly pickupContact = signal<string | null>(null);
  protected readonly pickupDate = signal<Date | null>(null);
  protected readonly pickupWindow = signal('');
  protected readonly pickupType = signal<string | null>(null);
  protected readonly pickupQty = signal<number | null>(null);
  protected readonly pickupNotes = signal('');

  protected readonly scheduling = signal<RtiPickup | null>(null);
  protected readonly scheduleDate = signal<Date | null>(null);
  protected readonly scheduleRoute = signal('');

  ngOnInit(): void {
    void this.store.loadBalances();
  }

  protected label(value: number): string {
    return quantityLabel(value);
  }

  protected amounts(value: Record<string, number>): string {
    return amountsLabel(value) || '0.00';
  }

  protected state = freePeriodState;

  protected pickupColor(pickup: RtiPickup): ReturnType<typeof pickupStatusColor> {
    return pickupStatusColor(pickup.status);
  }

  protected onTab(index: number): void {
    if (index === 1) {
      void this.store.loadPickups();
    }
  }

  protected applyBalances(): void {
    void this.store.loadBalances(
      activeFilters({
        counterparty_type: this.kind() ?? undefined,
        rti_container_type_id: this.typeId() ?? undefined,
        overdue_only: this.overdueOnly() || undefined,
      }),
    );
  }

  protected balancesPage(index: number): void {
    void this.store.loadBalances({ ...this.store.filters(), page: index });
  }

  protected applyPickups(): void {
    void this.store.loadPickups(activeFilters({ open_only: this.openOnly() || undefined }));
  }

  protected async openStatement(balance: RtiBalance): Promise<void> {
    const outcome = await this.store.statement(balance.counterparty_type, balance.counterparty_id);
    if (outcome.value) {
      this.statement.set(outcome.value);
    } else {
      this.feedback.set({
        type: 'error',
        key: 'RTI.UI.load_error',
        text: outcome.problem?.detail ?? null,
      });
    }
  }

  protected async sendStatement(data: RtiStatement): Promise<void> {
    this.busy.set(true);
    const outcome = await this.store.sendStatement(data.counterparty.type, data.counterparty.id);
    this.busy.set(false);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'RTI.UI.statement_sent', text: null }
        : { type: 'error', key: 'RTI.UI.save_error', text: outcome.problem?.detail ?? null },
    );
  }

  protected async downloadStatement(data: RtiStatement): Promise<void> {
    this.busy.set(true);
    const outcome = await this.store.downloadStatement(
      data.counterparty.type,
      data.counterparty.id,
    );
    this.busy.set(false);
    if (outcome.value) {
      saveBlob(outcome.value, `rti-statement-${data.as_of}.pdf`);
    } else {
      this.feedback.set({
        type: 'error',
        key: 'RTI.UI.load_error',
        text: outcome.problem?.detail ?? null,
      });
    }
  }

  protected newPickupFor(balance: RtiBalance | null): void {
    this.modalProblem.set(null);
    this.pickupKind.set(balance?.counterparty_type ?? 'customer');
    this.pickupContact.set(balance?.counterparty_id ?? null);
    this.pickupType.set(balance?.rti_container_type_id ?? null);
    this.pickupQty.set(null);
    this.pickupDate.set(null);
    this.pickupWindow.set('');
    this.pickupNotes.set('');
    this.pickupOpen.set(true);
  }

  protected pickupValid(): boolean {
    return (
      !!this.pickupContact() &&
      !!this.pickupType() &&
      (this.pickupQty() ?? 0) > 0 &&
      this.pickupDate() !== null
    );
  }

  protected async savePickup(): Promise<void> {
    if (!this.pickupValid()) {
      return;
    }
    this.busy.set(true);
    const outcome = await this.store.createPickup({
      counterparty_type: this.pickupKind(),
      counterparty_id: this.pickupContact() as string,
      requested_pickup_date: isoDate(this.pickupDate() as Date),
      preferred_time_window: this.pickupWindow() === '' ? null : this.pickupWindow(),
      notes: this.pickupNotes() === '' ? null : this.pickupNotes(),
      items: [{ container_type_id: this.pickupType() as string, quantity: this.pickupQty() }],
    });
    this.busy.set(false);
    this.modalProblem.set(outcome.problem);
    if (outcome.ok) {
      this.pickupOpen.set(false);
      this.feedback.set({ type: 'success', key: 'RTI.UI.saved', text: null });
    }
  }

  protected openSchedule(pickup: RtiPickup): void {
    this.modalProblem.set(null);
    this.scheduleDate.set(pickup.scheduled_for ? new Date(pickup.scheduled_for) : null);
    this.scheduleRoute.set(pickup.route_reference ?? '');
    this.scheduling.set(pickup);
  }

  protected async saveSchedule(): Promise<void> {
    const pickup = this.scheduling();
    const date = this.scheduleDate();
    if (pickup === null || date === null) {
      return;
    }
    this.busy.set(true);
    const outcome = await this.store.schedulePickup(pickup.id, {
      scheduled_for: isoDate(date),
      route_reference: this.scheduleRoute() === '' ? null : this.scheduleRoute(),
    });
    this.busy.set(false);
    this.modalProblem.set(outcome.problem);
    if (outcome.ok) {
      this.scheduling.set(null);
    }
  }

  protected async completePickup(pickup: RtiPickup): Promise<void> {
    const outcome = await this.store.completePickup(pickup.id);
    this.feedback.set(
      outcome.ok
        ? null
        : { type: 'error', key: 'RTI.UI.save_error', text: outcome.problem?.detail ?? null },
    );
  }

  protected async cancelPickup(pickup: RtiPickup): Promise<void> {
    const outcome = await this.store.cancelPickup(pickup.id);
    this.feedback.set(
      outcome.ok
        ? null
        : { type: 'error', key: 'RTI.UI.save_error', text: outcome.problem?.detail ?? null },
    );
  }
}
