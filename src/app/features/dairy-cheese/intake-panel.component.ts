import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { DAIRY_SESSIONS, DairySession } from '@core';
import { TranslatePipe } from '@shared';
import { CollectionStore } from './collection.store';
import {
  emptyIntakeRow,
  enumKey,
  intakePayloads,
  IntakeRow,
  isIntakeRowComplete,
  litersToKg,
  statusColor,
  today,
} from './dairy-cheese.util';
import { DairyFeedback } from './dairy-feedback';
import { DairyLookupsStore } from './lookups.store';

/**
 * Daily intake ledger (Mod 298): a quick-entry grid (one line per farmer and session, tank allocation, pickup temperature) and
 * the ledger of the registered deliveries with its filters. The mass of a delivery is liters times density.
 */
@Component({
  selector: 'app-dairy-intake-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <nz-card [nzTitle]="'DAIRY.INTAKE.QUICK_ENTRY' | translate" nzSize="small">
      @if (canWrite()) {
        <div class="toolbar">
          <label class="field" for="dairy-intake-date">
            <span>{{ 'DAIRY.FIELD.COLLECTION_DATE' | translate }}</span>
            <input
              nz-input
              id="dairy-intake-date"
              type="date"
              [ngModel]="date()"
              (ngModelChange)="date.set($event)"
            />
          </label>
          <label class="field" for="dairy-intake-route">
            <span>{{ 'DAIRY.FIELD.ROUTE_CODE' | translate }}</span>
            <input
              nz-input
              id="dairy-intake-route"
              [ngModel]="routeCode()"
              (ngModelChange)="routeCode.set($event)"
            />
          </label>
          <label class="field" for="dairy-intake-plate">
            <span>{{ 'DAIRY.FIELD.TANKER_PLATE' | translate }}</span>
            <input
              nz-input
              id="dairy-intake-plate"
              [ngModel]="tankerPlate()"
              (ngModelChange)="tankerPlate.set($event)"
            />
          </label>
        </div>

        <nz-table #grid nzSize="small" [nzData]="rows()" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'DAIRY.FIELD.BREEDER' | translate }}</th>
              <th>{{ 'DAIRY.FIELD.TANK' | translate }}</th>
              <th>{{ 'DAIRY.FIELD.SESSION' | translate }}</th>
              <th>{{ 'DAIRY.FIELD.LITERS' | translate }}</th>
              <th>{{ 'DAIRY.FIELD.KG' | translate }}</th>
              <th>{{ 'DAIRY.FIELD.TEMPERATURE' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (row of grid.data; track $index; let index = $index) {
              <tr>
                <td>
                  <nz-select
                    class="wide"
                    nzShowSearch
                    [ngModel]="row.breederId"
                    (ngModelChange)="setRow(index, { breederId: $event })"
                  >
                    @for (breeder of lookups.breeders(); track breeder.id) {
                      <nz-option
                        [nzValue]="breeder.id"
                        [nzLabel]="breeder.code + ' · ' + breeder.name"
                      ></nz-option>
                    }
                  </nz-select>
                </td>
                <td>
                  <nz-select
                    class="medium"
                    [ngModel]="row.tankId"
                    (ngModelChange)="setRow(index, { tankId: $event })"
                  >
                    @for (tank of lookups.tanks(); track tank.id) {
                      <nz-option [nzValue]="tank.id" [nzLabel]="tank.code"></nz-option>
                    }
                  </nz-select>
                </td>
                <td>
                  <nz-select
                    class="medium"
                    [ngModel]="row.session"
                    (ngModelChange)="setRow(index, { session: $event })"
                  >
                    @for (session of sessions; track session) {
                      <nz-option
                        [nzValue]="session"
                        [nzLabel]="sessionKey(session) | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </td>
                <td>
                  <nz-input-number
                    [nzMin]="0"
                    [nzStep]="10"
                    [ngModel]="row.liters"
                    (ngModelChange)="setRow(index, { liters: $event })"
                  ></nz-input-number>
                </td>
                <td>{{ kg(row) | number: '1.0-1' }}</td>
                <td>
                  <nz-input-number
                    [nzMin]="0"
                    [nzMax]="40"
                    [nzStep]="0.5"
                    [ngModel]="row.temperatureC"
                    (ngModelChange)="setRow(index, { temperatureC: $event })"
                  ></nz-input-number>
                </td>
                <td>
                  <button nz-button nzType="link" nzDanger (click)="removeRow(index)">
                    {{ 'DAIRY.ACTION.REMOVE' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>

        <div class="actions">
          <button nz-button (click)="addRow()">{{ 'DAIRY.ACTION.ADD_ROW' | translate }}</button>
          <button
            nz-button
            nzType="primary"
            [disabled]="completeCount() === 0 || store.saving()"
            [nzLoading]="store.saving()"
            (click)="save()"
          >
            {{ 'DAIRY.INTAKE.SAVE_ROWS' | translate: { count: completeCount() } }}
          </button>
        </div>

        @if (store.bulkResult(); as result) {
          @if (result.rejected.length > 0) {
            <nz-alert
              nzType="warning"
              nzShowIcon
              [nzMessage]="'DAIRY.INTAKE.REJECTED' | translate: { count: result.rejected.length }"
              [nzDescription]="rejectedText(result.rejected)"
              nzCloseable
              (nzOnClose)="store.clearBulkResult()"
            ></nz-alert>
          }
        }
      } @else {
        <nz-alert
          nzType="info"
          nzShowIcon
          [nzMessage]="'DAIRY.MSG.READ_ONLY' | translate"
        ></nz-alert>
      }
    </nz-card>

    <nz-card class="ledger" [nzTitle]="'DAIRY.INTAKE.LEDGER' | translate" nzSize="small">
      <div class="toolbar">
        <label class="field" for="dairy-led-from">
          <span>{{ 'DAIRY.FIELD.DATE_FROM' | translate }}</span>
          <input
            nz-input
            id="dairy-led-from"
            type="date"
            [ngModel]="store.filterFrom()"
            (ngModelChange)="store.setDeliveryFilters({ filterFrom: $event || null })"
          />
        </label>
        <label class="field" for="dairy-led-to">
          <span>{{ 'DAIRY.FIELD.DATE_TO' | translate }}</span>
          <input
            nz-input
            id="dairy-led-to"
            type="date"
            [ngModel]="store.filterTo()"
            (ngModelChange)="store.setDeliveryFilters({ filterTo: $event || null })"
          />
        </label>
        <label class="field" for="dairy-led-breeder">
          <span>{{ 'DAIRY.FIELD.BREEDER' | translate }}</span>
          <nz-select
            nzId="dairy-led-breeder"
            class="wide"
            nzAllowClear
            nzShowSearch
            [nzPlaceHolder]="'DAIRY.ACTION.ALL' | translate"
            [ngModel]="store.filterBreeder()"
            (ngModelChange)="store.setDeliveryFilters({ filterBreeder: $event ?? null })"
          >
            @for (breeder of lookups.breeders(); track breeder.id) {
              <nz-option [nzValue]="breeder.id" [nzLabel]="breeder.name"></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="dairy-led-tank">
          <span>{{ 'DAIRY.FIELD.TANK' | translate }}</span>
          <nz-select
            nzId="dairy-led-tank"
            class="medium"
            nzAllowClear
            [nzPlaceHolder]="'DAIRY.ACTION.ALL' | translate"
            [ngModel]="store.filterTank()"
            (ngModelChange)="store.setDeliveryFilters({ filterTank: $event ?? null })"
          >
            @for (tank of lookups.tanks(); track tank.id) {
              <nz-option [nzValue]="tank.id" [nzLabel]="tank.code"></nz-option>
            }
          </nz-select>
        </label>
      </div>

      <nz-table
        #ledgerTable
        nzSize="small"
        [nzLoading]="store.loading()"
        [nzData]="store.deliveries()"
        [nzFrontPagination]="false"
        [nzTotal]="store.deliveryMeta()?.total ?? 0"
        [nzPageIndex]="store.deliveryPage()"
        [nzPageSize]="store.deliveryMeta()?.per_page ?? 50"
        (nzPageIndexChange)="store.loadDeliveries($event)"
      >
        <thead>
          <tr>
            <th>{{ 'DAIRY.FIELD.COLLECTION_DATE' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.SESSION' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.BREEDER' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.TANK' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.LITERS' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.KG' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.TEMPERATURE' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.STATUS' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (delivery of ledgerTable.data; track delivery.id) {
            <tr>
              <td>{{ delivery.collection_date }}</td>
              <td>{{ sessionKey(delivery.session) | translate }}</td>
              <td>{{ delivery.breeder_name }}</td>
              <td>{{ delivery.tank_code }}</td>
              <td>{{ delivery.liters | number: '1.0-1' }}</td>
              <td>{{ delivery.kg | number: '1.0-1' }}</td>
              <td>{{ delivery.temperature_c ?? '' }}</td>
              <td>
                <nz-tag [nzColor]="color(delivery.status)">{{
                  statusKey(delivery.status) | translate
                }}</nz-tag>
              </td>
              <td>
                @if (canWrite() && !delivery.monthly_settlement_id) {
                  <button
                    nz-button
                    nzType="link"
                    nzDanger
                    nz-popconfirm
                    [nzPopconfirmTitle]="'DAIRY.INTAKE.CONFIRM_DELETE' | translate"
                    (nzOnConfirm)="remove(delivery.id)"
                  >
                    {{ 'DAIRY.ACTION.DELETE' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
        <tfoot nzSummary>
          <tr>
            <td colspan="4">
              <strong>{{ 'DAIRY.FIELD.TOTAL' | translate }}</strong>
            </td>
            <td>
              <strong>{{ store.deliveryTotals().liters | number: '1.0-1' }}</strong>
            </td>
            <td>
              <strong>{{ store.deliveryTotals().kg | number: '1.0-1' }}</strong>
            </td>
            <td colspan="3"></td>
          </tr>
        </tfoot>
      </nz-table>
    </nz-card>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 12px;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }

    .wide {
      min-width: 200px;
    }

    .medium {
      min-width: 120px;
    }

    .actions {
      display: flex;
      gap: 8px;
      margin-top: 12px;
    }

    .ledger {
      margin-top: 16px;
    }
  `,
})
export class IntakePanelComponent {
  readonly canWrite = input.required<boolean>();

  readonly store = inject(CollectionStore);
  readonly lookups = inject(DairyLookupsStore);
  private readonly feedback = inject(DairyFeedback);

  protected readonly sessions = DAIRY_SESSIONS;
  protected readonly date = signal(today());
  protected readonly routeCode = signal('');
  protected readonly tankerPlate = signal('');
  protected readonly rows = signal<IntakeRow[]>([emptyIntakeRow()]);
  protected readonly completeCount = computed(
    () => this.rows().filter((row) => isIntakeRowComplete(row)).length,
  );

  protected addRow(): void {
    const last = this.rows()[this.rows().length - 1];
    this.rows.update((rows) => [...rows, emptyIntakeRow(last?.session, last?.tankId)]);
  }

  protected removeRow(index: number): void {
    this.rows.update((rows) => {
      const next = rows.filter((_, position) => position !== index);
      return next.length > 0 ? next : [emptyIntakeRow()];
    });
  }

  protected setRow(index: number, change: Partial<IntakeRow>): void {
    this.rows.update((rows) =>
      rows.map((row, position) => (position === index ? { ...row, ...change } : row)),
    );
  }

  protected kg(row: IntakeRow): number {
    return litersToKg(row.liters, null);
  }

  protected sessionKey(session: DairySession): string {
    return enumKey('session', session);
  }

  protected statusKey(status: string): string {
    return enumKey('delivery_status', status);
  }

  protected color(status: string): string {
    return statusColor(status);
  }

  protected rejectedText(rejected: { index: number; errors: string[] }[]): string {
    return rejected.map((entry) => `#${entry.index + 1}: ${entry.errors.join(', ')}`).join(' · ');
  }

  protected async save(): Promise<void> {
    const payloads = intakePayloads(this.rows(), {
      date: this.date(),
      routeCode: this.routeCode(),
      tankerPlate: this.tankerPlate(),
    });
    const outcome = await this.store.saveBulk(payloads);
    const rejected = this.store.bulkResult()?.rejected.length ?? 0;
    if (this.feedback.report(outcome, 'DAIRY.MSG.SAVED') && rejected === 0) {
      this.rows.set([emptyIntakeRow(this.rows()[0]?.session)]);
      await this.lookups.load(true);
    }
  }

  protected async remove(id: string): Promise<void> {
    this.feedback.report(await this.store.removeDelivery(id), 'DAIRY.MSG.DELETED');
  }
}
