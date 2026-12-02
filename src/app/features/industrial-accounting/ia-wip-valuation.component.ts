import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import {
  IaExportFormat,
  IaWipItemType,
  IaWipLine,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { IaPeriodBarComponent } from './ia-period-bar.component';
import { IndustrialAccountingStore } from './industrial-accounting.store';
import { IA_MODULE, round, saveBlob } from './industrial-accounting.util';

const FORMATS: IaExportFormat[] = ['csv', 'xlsx', 'pdf'];
const ITEM_TYPES: IaWipItemType[] = ['WIP_SEMILAVORATO', 'FINISHED_GOOD'];

interface WipRow {
  item_type: IaWipItemType;
  product_label: string;
  quantity: number;
  completion_percentage: number;
  direct_cost_unit: number;
  fixed_overhead_unit: number;
  variable_overhead_unit: number;
  capacity_utilization: number;
  admin_commercial_unit: number;
}

function emptyLine(): WipRow {
  return {
    item_type: 'FINISHED_GOOD',
    product_label: '',
    quantity: 0,
    completion_percentage: 100,
    direct_cost_unit: 0,
    fixed_overhead_unit: 0,
    variable_overhead_unit: 0,
    capacity_utilization: 1,
    admin_commercial_unit: 0,
  };
}

/**
 * Year-end valuation of WIP and finished goods. Under OIC 13 the grid shows the sub-activity (idle capacity) cost and the administrative / commercial
 * overhead as excluded columns; under CO / Swiss GAAP FER it reports the Herstellkosten with the Selbstkosten tier excluded. CSV, Excel and PDF export.
 */
@Component({
  selector: 'app-ia-wip-valuation',
  imports: [
    DecimalPipe,
    FormsModule,
    IaPeriodBarComponent,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzTableModule,
  ],
  template: `
    <app-page-header
      [title]="'ica.wip.title' | translate"
      [subtitle]="'ica.wip.subtitle' | translate"
    />

    <app-ia-period-bar (changed)="reload()">
      <button nz-button (click)="addLine()" data-testid="ia-wip-add">
        {{ 'ica.wip.addLine' | translate }}
      </button>
      @if (canWrite) {
        <button
          nz-button
          nzType="primary"
          (click)="generate()"
          [nzLoading]="store.loading()"
          data-testid="ia-wip-generate"
        >
          {{ 'ica.wip.generate' | translate }}
        </button>
      }
      @for (format of formats; track format) {
        <button
          nz-button
          (click)="download(format)"
          [disabled]="store.valuations().length === 0"
          [attr.data-testid]="'ia-export-' + format"
        >
          {{ 'ica.wip.export.' + format | translate }}
        </button>
      }
    </app-ia-period-bar>

    @if (store.error(); as error) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="errorText(error)" data-testid="ia-error" />
    }

    <nz-table
      [nzData]="lines()"
      [nzShowPagination]="false"
      nzSize="small"
      [nzScroll]="{ x: '1100px' }"
    >
      <thead>
        <tr>
          <th>{{ 'ica.wip.line.type' | translate }}</th>
          <th>{{ 'ica.wip.line.label' | translate }}</th>
          <th class="num">{{ 'ica.wip.line.quantity' | translate }}</th>
          <th class="num">{{ 'ica.wip.line.completion' | translate }}</th>
          <th class="num">{{ 'ica.wip.line.direct' | translate }}</th>
          <th class="num">{{ 'ica.wip.line.fixed' | translate }}</th>
          <th class="num">{{ 'ica.wip.line.variable' | translate }}</th>
          <th class="num">{{ 'ica.wip.line.utilization' | translate }}</th>
          <th class="num">{{ 'ica.wip.line.admin' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (line of lines(); track $index) {
          <tr data-testid="ia-wip-line">
            <td>
              <nz-select [(ngModel)]="line.item_type">
                @for (type of itemTypes; track type) {
                  <nz-option [nzValue]="type" [nzLabel]="'ica.itemType.' + type | translate" />
                }
              </nz-select>
            </td>
            <td><input nz-input [(ngModel)]="line.product_label" /></td>
            <td><nz-input-number [(ngModel)]="line.quantity" [nzMin]="0" /></td>
            <td>
              <nz-input-number [(ngModel)]="line.completion_percentage" [nzMin]="0" [nzMax]="100" />
            </td>
            <td><nz-input-number [(ngModel)]="line.direct_cost_unit" [nzMin]="0" /></td>
            <td><nz-input-number [(ngModel)]="line.fixed_overhead_unit" [nzMin]="0" /></td>
            <td><nz-input-number [(ngModel)]="line.variable_overhead_unit" [nzMin]="0" /></td>
            <td>
              <nz-input-number
                [(ngModel)]="line.capacity_utilization"
                [nzMin]="0"
                [nzMax]="10"
                [nzStep]="0.05"
              />
            </td>
            <td><nz-input-number [(ngModel)]="line.admin_commercial_unit" [nzMin]="0" /></td>
          </tr>
        }
      </tbody>
    </nz-table>

    <h3>{{ 'ica.wip.result.' + store.standard() | translate }}</h3>
    <nz-table
      [nzData]="store.valuations()"
      [nzShowPagination]="false"
      nzSize="small"
      [nzScroll]="{ x: '1000px' }"
      data-testid="ia-wip-grid"
    >
      <thead>
        <tr>
          <th>{{ 'ica.wip.line.label' | translate }}</th>
          <th>{{ 'ica.wip.line.type' | translate }}</th>
          <th class="num">{{ 'ica.wip.line.quantity' | translate }}</th>
          <th class="num">{{ 'ica.wip.col.direct' | translate }}</th>
          <th class="num">{{ 'ica.wip.col.overhead' | translate }}</th>
          <th class="num excluded">{{ 'ica.wip.col.subActivity' | translate }}</th>
          <th class="num excluded">{{ 'ica.wip.col.admin.' + store.standard() | translate }}</th>
          <th class="num">{{ 'ica.wip.col.unit' | translate }}</th>
          <th class="num">{{ 'ica.wip.col.total' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (v of store.valuations(); track v.id) {
          <tr data-testid="ia-wip-row">
            <td>{{ v.product_label }}</td>
            <td>{{ 'ica.itemType.' + v.item_type | translate }}</td>
            <td class="num">{{ v.quantity | number: '1.0-2' }}</td>
            <td class="num">{{ v.direct_cost_component | number: '1.2-2' }}</td>
            <td class="num">{{ v.indirect_industrial_overhead_component | number: '1.2-2' }}</td>
            <td class="num excluded">{{ v.excluded_sub_activity_cost | number: '1.2-2' }}</td>
            <td class="num excluded">{{ v.excluded_admin_commercial_cost | number: '1.2-2' }}</td>
            <td class="num">{{ v.unit_valuation | number: '1.2-4' }}</td>
            <td class="num">{{ v.total_valuation | number: '1.2-2' }}</td>
          </tr>
        }
      </tbody>
    </nz-table>
    <p class="ia-total" data-testid="ia-wip-total">
      {{ 'ica.wip.col.total' | translate }}: {{ total() | number: '1.2-2' }}
    </p>
  `,
  styles: [
    '.num{text-align:right}.excluded{color:#8c8c8c;font-style:italic}.ia-total{text-align:right;font-weight:600;margin-top:12px}',
  ],
})
export class IaWipValuationComponent implements OnInit {
  protected readonly store = inject(IndustrialAccountingStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);

  protected readonly canWrite = inject(PermissionsService).canWrite(IA_MODULE);
  protected readonly formats = FORMATS;
  protected readonly itemTypes = ITEM_TYPES;
  protected readonly lines = signal<WipRow[]>([emptyLine()]);

  protected readonly total = computed(() =>
    round(
      this.store.valuations().reduce((sum, v) => sum + v.total_valuation, 0),
      4,
    ),
  );

  ngOnInit(): Promise<void> {
    return this.reload();
  }

  protected reload(): Promise<void> {
    return this.store.loadValuations();
  }

  protected errorText(error: string): string {
    return error.startsWith('ica.') ? this.i18n.translate(error) : error;
  }

  protected addLine(): void {
    this.lines.update((lines) => [...lines, emptyLine()]);
  }

  protected async generate(): Promise<void> {
    const payload: IaWipLine[] = this.lines()
      .filter((line) => line.quantity > 0)
      .map((line) => ({
        ...line,
        product_label: line.product_label === '' ? null : line.product_label,
      }));

    if (await this.store.generateValuation(payload)) {
      this.message.success(this.i18n.translate('ica.message.generated'));
    }
  }

  protected async download(format: IaExportFormat): Promise<void> {
    const blob = await this.store.exportValuation(format);

    if (blob !== null) {
      saveBlob(
        blob,
        `wip-valuation-${this.store.standard().toLowerCase()}-${this.store.year()}-${String(this.store.month()).padStart(2, '0')}.${format}`,
      );
    }
  }
}
