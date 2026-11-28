import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { DairyVatBatch, PermissionsService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { DAIRY_CHEESE_MODULE, enumKey, statusColor } from './dairy-cheese.util';
import { DairyLookupsStore } from './lookups.store';
import { VatBatchesStore } from './vat-batches.store';
import { VatWizardComponent } from './vat-wizard.component';

/**
 * Vat batch production (Mod 298): the list of the batches (kettle lots) with their yields and plaque ranges, the wizard that
 * creates a batch, logs the make and completes it with the aging wheels, and the detail with the breeder composition.
 */
@Component({
  selector: 'app-dairy-vat-batches',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    PageHeaderComponent,
    TranslatePipe,
    VatWizardComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [VatBatchesStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.DAIRY_VAT_BATCHES' | translate"></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="gap"
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="error | translate"
        (nzOnClose)="store.clearError()"
      ></nz-alert>
    }

    <nz-card [nzTitle]="'DAIRY.VAT.LIST' | translate" nzSize="small" [nzExtra]="extra">
      <nz-table
        #batchTable
        nzSize="small"
        [nzLoading]="store.loading()"
        [nzData]="store.batches()"
        [nzPageSize]="15"
      >
        <thead>
          <tr>
            <th>{{ 'DAIRY.FIELD.CODE' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.CHEESE_TYPE' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.PRODUCTION_DATE' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.VAT_NUMBER' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.MILK_KG' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.YIELD_24H_PCT' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.FINAL_YIELD_PCT' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.WHEELS' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.STATUS' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (batch of batchTable.data; track batch.id) {
            <tr>
              <td>{{ batch.code }}</td>
              <td>{{ cheeseKey(batch.cheese_type) | translate }}</td>
              <td>{{ batch.production_date }}</td>
              <td>{{ batch.vat_number }}</td>
              <td>{{ batch.milk_kg | number: '1.0-0' }}</td>
              <td>
                {{ batch.fresh_yield_24h_pct ? (batch.fresh_yield_24h_pct | number: '1.2-2') : '' }}
              </td>
              <td>
                {{
                  batch.final_aged_yield_pct ? (batch.final_aged_yield_pct | number: '1.2-2') : ''
                }}
              </td>
              <td>{{ batch.wheels_count }}</td>
              <td>
                <nz-tag [nzColor]="color(batch.status)">{{
                  statusKey(batch.status) | translate
                }}</nz-tag>
              </td>
              <td>
                <button nz-button nzType="link" (click)="store.loadDetail(batch.id)">
                  {{ 'DAIRY.ACTION.DETAIL' | translate }}
                </button>
                @if (canWrite && (batch.status === 'open' || batch.status === 'in_production')) {
                  <button nz-button nzType="link" (click)="continueBatch(batch)">
                    {{ 'DAIRY.VAT.CONTINUE' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>
    <ng-template #extra>
      @if (canWrite) {
        <button nz-button nzType="primary" nzSize="small" (click)="newBatch()">
          {{ 'DAIRY.VAT.NEW' | translate }}
        </button>
      }
    </ng-template>

    <app-dairy-vat-wizard [open]="wizardOpen()" (closed)="closeWizard()"></app-dairy-vat-wizard>

    <nz-drawer
      [nzVisible]="store.detail() !== null"
      [nzTitle]="store.detail()?.code ?? ''"
      nzWidth="620"
      (nzOnClose)="store.closeDetail()"
    >
      <ng-container *nzDrawerContent>
        @if (store.detail(); as batch) {
          <p>
            {{ cheeseKey(batch.cheese_type) | translate }} · {{ batch.production_date }} ·
            {{ batch.milk_kg | number: '1.0-0' }} kg
          </p>
          <h4>{{ 'DAIRY.VAT.COMPOSITION' | translate }}</h4>
          <nz-table nzSize="small" [nzData]="batch.composition" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'DAIRY.FIELD.BREEDER' | translate }}</th>
                <th>{{ 'DAIRY.FIELD.KG' | translate }}</th>
                <th>%</th>
              </tr>
            </thead>
            <tbody>
              @for (entry of batch.composition; track entry.breeder_id) {
                <tr>
                  <td>{{ entry.breeder_name }}</td>
                  <td>{{ entry.kg | number: '1.0-1' }}</td>
                  <td>{{ entry.pct | number: '1.1-1' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
          <h4 class="gap">{{ 'DAIRY.VAT.TANK_USAGES' | translate }}</h4>
          <nz-table nzSize="small" [nzData]="batch.tank_usages" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'DAIRY.FIELD.TANK' | translate }}</th>
                <th>{{ 'DAIRY.FIELD.LITERS' | translate }}</th>
                <th>{{ 'DAIRY.FIELD.KG' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (usage of batch.tank_usages; track usage.tank_id) {
                <tr>
                  <td>{{ usage.tank_code }}</td>
                  <td>{{ usage.liters | number: '1.0-0' }}</td>
                  <td>{{ usage.kg | number: '1.0-0' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
          <h4 class="gap">{{ 'DAIRY.VAT.PROCESS_LOG' | translate }}</h4>
          <p>
            {{ 'DAIRY.FIELD.STARTER_CULTURE' | translate }}: {{ batch.starter_culture ?? '' }}
            {{ batch.starter_amount ?? '' }}<br />
            {{ 'DAIRY.FIELD.RENNET_TYPE' | translate }}: {{ batch.rennet_type ?? '' }}
            {{ batch.rennet_ml ?? '' }}<br />
            {{ 'DAIRY.FIELD.CURD_YIELD' | translate }}: {{ batch.curd_yield_kg ?? '' }}<br />
            {{ 'DAIRY.FIELD.FRESH_YIELD_24H' | translate }}: {{ batch.fresh_yield_24h_kg ?? ''
            }}<br />
            {{ 'DAIRY.FIELD.PLAQUE_RANGE' | translate }}: {{ batch.plaque_prefix ?? ''
            }}{{ batch.plaque_from ?? '' }} – {{ batch.plaque_prefix ?? ''
            }}{{ batch.plaque_to ?? '' }}
          </p>
          @if (batch.ph_log.length > 0) {
            <nz-table nzSize="small" [nzData]="batch.ph_log" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th>{{ 'DAIRY.FIELD.TIME' | translate }}</th>
                  <th>pH</th>
                  <th>{{ 'DAIRY.FIELD.TEMPERATURE' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (point of batch.ph_log; track point.at) {
                  <tr>
                    <td>{{ point.at }}</td>
                    <td>{{ point.ph }}</td>
                    <td>{{ point.temperature_c }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .gap {
      margin-top: 16px;
    }
  `,
})
export class VatBatchesComponent implements OnInit {
  readonly store = inject(VatBatchesStore);
  private readonly lookups = inject(DairyLookupsStore);

  readonly canWrite = inject(PermissionsService).canWrite(DAIRY_CHEESE_MODULE);
  protected readonly wizardOpen = signal(false);

  ngOnInit(): void {
    void this.lookups.load(true);
    void this.store.load();
  }

  protected cheeseKey(type: string): string {
    return enumKey('cheese_type', type);
  }

  protected statusKey(status: string): string {
    return enumKey('vat_batch_status', status);
  }

  protected color(status: string): string {
    return statusColor(status);
  }

  protected newBatch(): void {
    this.store.startWizard(null);
    this.wizardOpen.set(true);
  }

  protected continueBatch(batch: DairyVatBatch): void {
    this.store.startWizard(batch);
    this.wizardOpen.set(true);
  }

  protected closeWizard(): void {
    this.wizardOpen.set(false);
    void this.store.load();
  }
}
