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
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  RTI_COUNTERPARTY_TYPES,
  RTI_MOVEMENT_TYPES,
  RtiCounterpartyType,
  RtiScanResult,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import {
  RtiContactSelectComponent,
  RtiTypeSelectComponent,
  RtiWarehouseSelectComponent,
} from './rti-selects.component';
import { RtiCustodyStore } from './rti.stores';
import {
  activeFilters,
  adjustmentValid,
  blockedStatusOf,
  isComplianceBlock,
  isoDate,
  movementItems,
  parseAllergens,
  PoolLineInput,
  quantityLabel,
  RtiProblem,
  unitStatusColor,
} from './rti.util';

type Mode = 'dispatch' | 'return' | 'transfer' | 'lost' | 'adjust';

interface ScannedCode {
  code: string;
  scan: RtiScanResult | null;
  problem: RtiProblem | null;
}

/**
 * Quick custody console: dispatch and return of serialized units (scan input, live compliance check) and pool items (bulk quantities), internal transfer,
 * declared losses, pool reconciliation, and the ledger of the movements. A compliance refusal of the API is shown with its structured reason.
 */
@Component({
  selector: 'app-rti-custody',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzRadioModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    RtiContactSelectComponent,
    RtiTypeSelectComponent,
    RtiWarehouseSelectComponent,
    TranslatePipe,
  ],
  providers: [RtiCustodyStore],
  styleUrl: './rti.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.RTI_CUSTODY' | translate"
      [subtitle]="'RTI.UI.custody_hint' | translate"
    ></app-page-header>

    <nz-tabs (nzSelectedIndexChange)="onTab($event)">
      <nz-tab [nzTitle]="'RTI.UI.tab_console' | translate">
        <nz-radio-group data-test="mode" [ngModel]="mode()" (ngModelChange)="setMode($event)">
          @for (value of modes; track value) {
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label nz-radio-button [nzValue]="value" [attr.data-test]="'mode-' + value">{{
              'RTI.UI.mode_' + value | translate
            }}</label>
          }
        </nz-radio-group>

        @if (result(); as count) {
          <nz-alert
            class="feedback"
            data-test="result"
            nzType="success"
            nzShowIcon
            [nzMessage]="'RTI.UI.done_count' | translate: { count: count }"
          ></nz-alert>
        }
        @if (problem(); as refusal) {
          <nz-alert
            class="feedback"
            data-test="refusal"
            nzType="error"
            nzShowIcon
            [nzMessage]="refusal.detail ?? ('RTI.UI.save_error' | translate)"
          ></nz-alert>
          @if (complianceBlock()) {
            <div class="compliance feedback" data-test="compliance">
              {{ 'RTI.UI.compliance_block' | translate }}
              @if (blockedStatus(); as blocked) {
                <nz-tag [nzColor]="statusColor(blocked)">{{
                  'RTI.V.UNIT_STATUS.' + blocked | translate
                }}</nz-tag>
              }
              @if (reason(); as why) {
                <nz-tag>{{ why }}</nz-tag>
              }
            </div>
          }
        }

        <div class="form-grid" data-test="console-form">
          @if (
            mode() === 'dispatch' || mode() === 'adjust' || mode() === 'return' || mode() === 'lost'
          ) {
            <label class="field">
              <span>{{ 'RTI.UI.col_counterparty_type' | translate }}</span>
              <nz-select
                data-test="counterparty-type"
                [ngModel]="counterpartyType()"
                (ngModelChange)="counterpartyType.set($event)"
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
              <span
                >{{ 'RTI.UI.col_counterparty' | translate }}
                @if (mode() === 'return' || mode() === 'lost') {
                  ({{ 'RTI.UI.optional_serialized' | translate }})
                }
              </span>
              <app-rti-contact-select
                testId="counterparty"
                [value]="counterpartyId()"
                (valueChange)="counterpartyId.set($event)"
              />
            </div>
          }
          @if (mode() !== 'lost' && mode() !== 'adjust') {
            <div class="field">
              <span>{{
                (mode() === 'dispatch'
                  ? 'RTI.UI.warehouse_origin'
                  : mode() === 'return'
                    ? 'RTI.UI.warehouse_receiving'
                    : 'RTI.UI.warehouse_target'
                ) | translate
              }}</span>
              <app-rti-warehouse-select
                testId="warehouse"
                [value]="warehouseId()"
                (valueChange)="warehouseId.set($event)"
              />
            </div>
          }
          <label class="field">
            <span>{{ 'RTI.UI.date' | translate }}</span>
            <nz-date-picker
              data-test="movement-date"
              [ngModel]="date()"
              (ngModelChange)="date.set($event)"
            ></nz-date-picker>
          </label>
          @if (mode() === 'dispatch') {
            <label class="field">
              <span>{{ 'RTI.UI.hazard_class' | translate }}</span>
              <input
                nz-input
                data-test="hazard"
                placeholder="ADR 3, ADR 8, FOOD"
                [ngModel]="hazardClass()"
                (ngModelChange)="hazardClass.set($event)"
              />
            </label>
            <label class="field">
              <span>{{ 'RTI.UI.allergens' | translate }}</span>
              <input
                nz-input
                data-test="allergens"
                placeholder="MILK, SOY"
                [ngModel]="allergens()"
                (ngModelChange)="allergens.set($event)"
              />
            </label>
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label
              class="field"
              nz-checkbox
              data-test="food-contact"
              [ngModel]="foodContact()"
              (ngModelChange)="foodContact.set($event)"
              >{{ 'RTI.UI.food_contact' | translate }}</label
            >
          }
          @if (mode() === 'return') {
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label
              class="field"
              nz-checkbox
              data-test="quarantine"
              [ngModel]="quarantine()"
              (ngModelChange)="quarantine.set($event)"
              >{{ 'RTI.UI.quarantine_returned' | translate }}</label
            >
          }
          @if (mode() === 'adjust') {
            <div class="field">
              <span>{{ 'RTI.UI.col_type' | translate }}</span>
              <app-rti-type-select
                testId="adjust-type"
                trackingMode="pool_quantitative"
                [value]="adjustType()"
                (valueChange)="adjustType.set($event)"
              />
            </div>
            <label class="field">
              <span>{{ 'RTI.UI.delta' | translate }}</span>
              <nz-input-number
                data-test="adjust-delta"
                [ngModel]="delta()"
                (ngModelChange)="delta.set($event)"
              ></nz-input-number>
            </label>
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label
              class="field"
              nz-checkbox
              data-test="waive"
              [ngModel]="waive()"
              (ngModelChange)="waive.set($event)"
              >{{ 'RTI.UI.waive_demurrage' | translate }}</label
            >
          }
          <label class="field wide">
            <span>{{
              mode() === 'adjust' ? ('RTI.UI.reason' | translate) : ('RTI.UI.notes' | translate)
            }}</span>
            <input
              nz-input
              data-test="notes"
              [ngModel]="notes()"
              (ngModelChange)="notes.set($event)"
            />
          </label>
        </div>

        @if (mode() !== 'adjust') {
          <h3 class="section-title">{{ 'RTI.UI.serialized_units' | translate }}</h3>
          <div class="toolbar">
            <label class="field grow">
              <span>{{ 'RTI.UI.scan_hint' | translate }}</span>
              <input
                nz-input
                data-test="scan-input"
                [ngModel]="scanText()"
                (ngModelChange)="scanText.set($event)"
                (keyup.enter)="addCode()"
              />
            </label>
            <button
              nz-button
              type="button"
              data-test="scan-add"
              [disabled]="scanText().trim() === ''"
              (click)="addCode()"
            >
              {{ 'RTI.UI.add' | translate }}
            </button>
          </div>
          <div data-test="scanned">
            @for (entry of scanned(); track entry.code) {
              <div class="scan-result" [attr.data-test]="'scanned-' + entry.code">
                <strong>{{ entry.code }}</strong>
                @if (entry.scan; as scan) {
                  <nz-tag [nzColor]="statusColor(scan.unit.status)">{{
                    'RTI.V.UNIT_STATUS.' + scan.unit.status | translate
                  }}</nz-tag>
                  @if (mode() === 'dispatch' && !scan.can_dispatch) {
                    <nz-tag nzColor="error" data-test="scan-block">{{
                      'RTI.V.BLOCK.' + scan.block | translate
                    }}</nz-tag>
                  }
                } @else if (entry.problem) {
                  <nz-tag nzColor="error">{{ entry.problem.detail }}</nz-tag>
                }
                <button
                  nz-button
                  nzSize="small"
                  nzType="link"
                  type="button"
                  (click)="removeCode(entry.code)"
                >
                  {{ 'RTI.UI.remove' | translate }}
                </button>
              </div>
            }
          </div>
          @if (mode() === 'dispatch' && blockedCodes().length > 0) {
            <nz-alert
              class="compliance"
              data-test="blocked-alert"
              nzType="warning"
              nzShowIcon
              [nzMessage]="'RTI.UI.blocked_units' | translate: { count: blockedCodes().length }"
            ></nz-alert>
          }

          @if (mode() !== 'adjust') {
            <h3 class="section-title">{{ 'RTI.UI.pool_items' | translate }}</h3>
            @for (line of poolLines(); track $index; let i = $index) {
              <div class="toolbar" [attr.data-test]="'pool-line-' + i">
                <div class="field">
                  <span>{{ 'RTI.UI.col_type' | translate }}</span>
                  <app-rti-type-select
                    [testId]="'pool-type-' + i"
                    trackingMode="pool_quantitative"
                    [value]="line.container_type_id"
                    (valueChange)="setPool(i, { container_type_id: $event })"
                  />
                </div>
                <label class="field">
                  <span>{{ 'RTI.UI.col_quantity' | translate }}</span>
                  <nz-input-number
                    [attr.data-test]="'pool-qty-' + i"
                    [nzMin]="0"
                    [ngModel]="line.quantity"
                    (ngModelChange)="setPool(i, { quantity: $event })"
                  ></nz-input-number>
                </label>
                <button nz-button nzDanger nzSize="small" type="button" (click)="removePool(i)">
                  {{ 'RTI.UI.remove' | translate }}
                </button>
              </div>
            }
            <button nz-button type="button" data-test="pool-add" (click)="addPool()">
              {{ 'RTI.UI.add_pool_line' | translate }}
            </button>
          }
        }

        <div class="actions">
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="submit"
            [nzLoading]="saving()"
            [disabled]="!canSubmit()"
            (click)="submit()"
          >
            {{ 'RTI.UI.submit_' + mode() | translate }}
          </button>
          <button nz-button type="button" data-test="reset" (click)="reset()">
            {{ 'RTI.UI.reset' | translate }}
          </button>
        </div>
      </nz-tab>

      <nz-tab [nzTitle]="'RTI.UI.tab_ledger' | translate">
        <ng-template nz-tab>
          <div class="toolbar" data-test="ledger-filters">
            <label class="field">
              <span>{{ 'RTI.UI.col_movement_type' | translate }}</span>
              <nz-select
                nzAllowClear
                data-test="ledger-type"
                [ngModel]="ledgerType()"
                (ngModelChange)="ledgerType.set($event ?? null); loadLedger()"
              >
                @for (value of movementTypes; track value) {
                  <nz-option
                    [nzValue]="value"
                    [nzLabel]="'RTI.V.MOVEMENT.' + value | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field grow">
              <span>{{ 'RTI.UI.search_number' | translate }}</span>
              <input
                nz-input
                data-test="ledger-search"
                [ngModel]="ledgerSearch()"
                (ngModelChange)="ledgerSearch.set($event)"
                (keyup.enter)="loadLedger()"
              />
            </label>
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label
              nz-checkbox
              data-test="ledger-open"
              [ngModel]="ledgerOpen()"
              (ngModelChange)="ledgerOpen.set($event); loadLedger()"
              >{{ 'RTI.UI.open_only' | translate }}</label
            >
          </div>
          @if (store.error(); as error) {
            <nz-alert
              class="feedback"
              data-test="load-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="error.detail ?? ('RTI.UI.load_error' | translate)"
            ></nz-alert>
          }
          <nz-spin [nzSpinning]="store.loading()">
            <nz-table
              nzSize="small"
              data-test="ledger-table"
              nzFrontPagination="false"
              [nzData]="store.items()"
              [nzTotal]="store.meta()?.total ?? 0"
              [nzPageIndex]="store.meta()?.current_page ?? 1"
              [nzPageSize]="store.meta()?.per_page ?? 25"
              (nzPageIndexChange)="ledgerPage($event)"
            >
              <thead>
                <tr>
                  <th>{{ 'RTI.UI.col_number' | translate }}</th>
                  <th>{{ 'RTI.UI.date' | translate }}</th>
                  <th>{{ 'RTI.UI.col_movement_type' | translate }}</th>
                  <th>{{ 'RTI.UI.col_type' | translate }}</th>
                  <th>{{ 'RTI.UI.col_serial' | translate }}</th>
                  <th>{{ 'RTI.UI.col_counterparty' | translate }}</th>
                  <th class="num">{{ 'RTI.UI.col_quantity' | translate }}</th>
                  <th class="num">{{ 'RTI.UI.col_open_quantity' | translate }}</th>
                  <th>{{ 'RTI.UI.col_free_until' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (movement of store.items(); track movement.id) {
                  <tr>
                    <td>{{ movement.movement_number }}</td>
                    <td>{{ movement.movement_date.slice(0, 10) }}</td>
                    <td>{{ 'RTI.V.MOVEMENT.' + movement.movement_type | translate }}</td>
                    <td>{{ movement.container_type_code }}</td>
                    <td>{{ movement.serial_number ?? '—' }}</td>
                    <td>{{ movement.counterparty_name ?? '—' }}</td>
                    <td class="num">{{ label(movement.quantity) }}</td>
                    <td class="num">{{ label(movement.remaining_open_quantity) }}</td>
                    <td>{{ movement.free_until_date ?? '—' }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-spin>
        </ng-template>
      </nz-tab>
    </nz-tabs>
  `,
})
export class RtiCustodyComponent implements OnInit {
  protected readonly store = inject(RtiCustodyStore);

  protected readonly modes: Mode[] = ['dispatch', 'return', 'transfer', 'lost', 'adjust'];
  protected readonly counterpartyTypes = RTI_COUNTERPARTY_TYPES;
  protected readonly movementTypes = RTI_MOVEMENT_TYPES;

  protected readonly mode = signal<Mode>('dispatch');
  protected readonly counterpartyType = signal<RtiCounterpartyType>('customer');
  protected readonly counterpartyId = signal<string | null>(null);
  protected readonly warehouseId = signal<string | null>(null);
  protected readonly date = signal<Date | null>(null);
  protected readonly hazardClass = signal('');
  protected readonly allergens = signal('');
  protected readonly foodContact = signal(false);
  protected readonly quarantine = signal(false);
  protected readonly notes = signal('');
  protected readonly adjustType = signal<string | null>(null);
  protected readonly delta = signal<number | null>(null);
  protected readonly waive = signal(false);

  protected readonly scanText = signal('');
  protected readonly scanned = signal<ScannedCode[]>([]);
  protected readonly poolLines = signal<PoolLineInput[]>([
    { container_type_id: null, quantity: null },
  ]);

  protected readonly saving = signal(false);
  protected readonly problem = signal<RtiProblem | null>(null);
  protected readonly result = signal<number | null>(null);

  protected readonly ledgerType = signal<string | null>(null);
  protected readonly ledgerSearch = signal('');
  protected readonly ledgerOpen = signal(false);

  protected readonly blockedCodes = computed(() =>
    this.scanned().filter((entry) => entry.scan !== null && !entry.scan.can_dispatch),
  );
  protected readonly complianceBlock = computed(() => isComplianceBlock(this.problem()));
  protected readonly blockedStatus = computed(() => blockedStatusOf(this.problem()));
  protected readonly reason = computed(() => {
    const reason = this.problem()?.context['reason'];
    return typeof reason === 'string' ? reason : null;
  });
  protected readonly statusColor = unitStatusColor;

  protected readonly canSubmit = computed(() => {
    const codes = this.scanned().map((entry) => entry.code);
    const items = movementItems(codes, this.poolLines());
    switch (this.mode()) {
      case 'adjust':
        return adjustmentValid({
          counterparty_type: this.counterpartyType(),
          counterparty_id: this.counterpartyId() ?? undefined,
          container_type_id: this.adjustType() ?? undefined,
          delta: this.delta() ?? undefined,
          notes: this.notes(),
        });
      case 'dispatch':
        return items.length > 0 && !!this.counterpartyId() && this.blockedCodes().length === 0;
      case 'transfer':
        return items.length > 0 && !!this.warehouseId();
      case 'return':
      case 'lost':
        return items.length > 0 && (this.scanned().length > 0 || !!this.counterpartyId());
    }
  });

  ngOnInit(): void {
    void this.store.load();
  }

  protected label(value: number): string {
    return quantityLabel(value);
  }

  protected onTab(index: number): void {
    if (index === 1) {
      void this.loadLedger();
    }
  }

  protected setMode(mode: Mode): void {
    this.mode.set(mode);
    this.problem.set(null);
    this.result.set(null);
  }

  protected async addCode(): Promise<void> {
    const code = this.scanText().trim();
    this.scanText.set('');
    if (code === '' || this.scanned().some((entry) => entry.code === code)) {
      return;
    }
    this.scanned.update((list) => [...list, { code, scan: null, problem: null }]);
    const outcome = await this.store.scan(code);
    this.scanned.update((list) =>
      list.map((entry) =>
        entry.code === code ? { code, scan: outcome.value, problem: outcome.problem } : entry,
      ),
    );
  }

  protected removeCode(code: string): void {
    this.scanned.update((list) => list.filter((entry) => entry.code !== code));
  }

  protected addPool(): void {
    this.poolLines.update((lines) => [...lines, { container_type_id: null, quantity: null }]);
  }

  protected removePool(index: number): void {
    this.poolLines.update((lines) =>
      lines.length === 1
        ? [{ container_type_id: null, quantity: null }]
        : lines.filter((_, i) => i !== index),
    );
  }

  protected setPool(index: number, patch: Partial<PoolLineInput>): void {
    this.poolLines.update((lines) =>
      lines.map((line, i) => (i === index ? { ...line, ...patch } : line)),
    );
  }

  protected reset(): void {
    this.scanned.set([]);
    this.poolLines.set([{ container_type_id: null, quantity: null }]);
    this.notes.set('');
    this.problem.set(null);
    this.result.set(null);
    this.delta.set(null);
  }

  protected async submit(): Promise<void> {
    this.saving.set(true);
    this.problem.set(null);
    this.result.set(null);
    const outcome = await this.run();
    this.saving.set(false);
    this.problem.set(outcome.problem);
    if (outcome.ok) {
      this.reset();
      this.result.set(outcome.count);
    }
  }

  private async run(): Promise<{ ok: boolean; problem: RtiProblem | null; count: number }> {
    const codes = this.scanned().map((entry) => entry.code);
    const items = movementItems(codes, this.poolLines());
    const header = {
      warehouse_id: this.warehouseId(),
      movement_date: this.date() ? isoDate(this.date() as Date) : null,
      notes: this.notes().trim() === '' ? null : this.notes(),
    };
    const counterparty = this.counterpartyId()
      ? {
          counterparty_type: this.counterpartyType(),
          counterparty_id: this.counterpartyId() as string,
        }
      : {};

    switch (this.mode()) {
      case 'dispatch': {
        const outcome = await this.store.dispatch({
          ...header,
          counterparty_type: this.counterpartyType(),
          counterparty_id: this.counterpartyId() as string,
          hazard_class: this.hazardClass().trim() === '' ? null : this.hazardClass(),
          allergen_flags: parseAllergens(this.allergens()),
          food_contact: this.foodContact(),
          items,
        });
        return { ok: outcome.ok, problem: outcome.problem, count: outcome.value?.length ?? 0 };
      }
      case 'return': {
        const quarantine = this.quarantine();
        const outcome = await this.store.receive({
          ...header,
          ...counterparty,
          items: items.map((item) =>
            item.unit && quarantine ? { ...item, quarantine: true } : item,
          ),
        });
        return { ok: outcome.ok, problem: outcome.problem, count: outcome.value?.length ?? 0 };
      }
      case 'transfer': {
        const outcome = await this.store.transfer({
          warehouse_id: this.warehouseId() as string,
          movement_date: header.movement_date,
          notes: header.notes,
          items,
        });
        return { ok: outcome.ok, problem: outcome.problem, count: outcome.value?.length ?? 0 };
      }
      case 'lost': {
        const outcome = await this.store.declareLost({
          ...counterparty,
          movement_date: header.movement_date,
          notes: header.notes,
          items,
        });
        return { ok: outcome.ok, problem: outcome.problem, count: outcome.value?.length ?? 0 };
      }
      case 'adjust': {
        const outcome = await this.store.adjust({
          counterparty_type: this.counterpartyType(),
          counterparty_id: this.counterpartyId() as string,
          container_type_id: this.adjustType() as string,
          delta: this.delta() as number,
          waive_demurrage: this.waive(),
          movement_date: header.movement_date,
          notes: this.notes(),
        });
        return { ok: outcome.ok, problem: outcome.problem, count: outcome.value?.length ?? 0 };
      }
    }
  }

  protected loadLedger(): void {
    void this.store.load(
      activeFilters({
        movement_type: this.ledgerType() ?? undefined,
        search: this.ledgerSearch(),
        open_only: this.ledgerOpen() || undefined,
      }),
    );
  }

  protected ledgerPage(index: number): void {
    void this.store.load({ ...this.store.filters(), page: index });
  }
}
