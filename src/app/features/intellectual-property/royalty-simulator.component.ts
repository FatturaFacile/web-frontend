import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  IP_STATEMENT_STATUSES,
  IpStatement,
  IpStatementStatus,
  PermissionsService,
  TranslateService,
} from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { INTELLECTUAL_PROPERTY_MODULE, quarterOptions } from './intellectual-property.util';
import { RoyaltyOverrides, RoyaltySimulatorStore } from './royalty-simulator.store';

const STATUS_COLOR: Record<IpStatementStatus, string> = {
  DRAFT: 'default',
  CONFIRMED: 'blue',
  INVOICED: 'cyan',
  SETTLED: 'green',
  DISPUTED: 'red',
};

/**
 * Royalty statement simulator and generator (Mod 384): pick an agreement and a quarter, optionally type the figures reported by the
 * counterparty, read the aggregation, tier breakdown, advance recoupment, minimum guarantee shortfall, withholding and net
 * settlement, then save a draft, confirm it (generates the invoice), dispute or settle it.
 */
@Component({
  selector: 'app-ip-royalty-simulator',
  imports: [
    FormsModule,
    MoneyPipe,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [RoyaltySimulatorStore],
  styleUrl: './ip-forms.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.INTELLECTUAL_PROPERTY_ROYALTIES' | translate"
    ></app-page-header>

    <nz-card
      nzSize="small"
      class="block"
      [nzTitle]="'intellectualProperty.royalty.simulator' | translate"
    >
      <div class="grid wide">
        <label class="field" for="iprs-agreement">
          <span>{{ 'intellectualProperty.field.agreement' | translate }}</span>
          <nz-select
            nzId="iprs-agreement"
            nzShowSearch
            nzAllowClear
            [ngModel]="store.agreementId()"
            (ngModelChange)="store.pickAgreement($event ?? null)"
          >
            @for (agreement of store.agreements(); track agreement.id) {
              <nz-option
                [nzValue]="agreement.id"
                [nzLabel]="agreement.contract_code + ' ' + agreement.title"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="iprs-quarter">
          <span>{{ 'intellectualProperty.field.period' | translate }}</span>
          <nz-select
            nzId="iprs-quarter"
            [ngModel]="store.quarter().value"
            (ngModelChange)="pickQuarter($event)"
          >
            @for (option of quarters; track option.value) {
              <nz-option
                [nzValue]="option.value"
                [nzLabel]="option.year + ' Q' + option.quarter"
              ></nz-option>
            }
          </nz-select>
        </label>
      </div>

      <div class="section-title">{{ 'intellectualProperty.royalty.overrides' | translate }}</div>
      <p class="muted">{{ 'intellectualProperty.royalty.overridesHint' | translate }}</p>
      <div class="grid">
        @for (field of overrideFields; track field.key) {
          <label class="field" [for]="'iprs-' + field.key">
            <span>{{ 'intellectualProperty.royalty.override.' + field.key | translate }}</span>
            <nz-input-number
              [nzId]="'iprs-' + field.key"
              [nzMin]="0"
              [ngModel]="store.overrides()[field.key]"
              (ngModelChange)="setOverride(field.key, $event)"
            ></nz-input-number>
          </label>
        }
      </div>
      <div class="footer">
        <button nz-button type="button" (click)="store.clearOverrides()">
          {{ 'intellectualProperty.action.clearOverrides' | translate }}
        </button>
        @if (canWrite) {
          <button
            nz-button
            nzType="primary"
            type="button"
            [disabled]="!store.preview()?.statement || store.saving()"
            (click)="store.saveDraft()"
          >
            {{ 'intellectualProperty.action.saveDraft' | translate }}
          </button>
        }
      </div>

      @if (store.error(); as error) {
        <nz-alert
          class="feedback"
          nzType="error"
          nzShowIcon
          [nzMessage]="error | translate"
        ></nz-alert>
      }

      <nz-spin [nzSpinning]="store.loading()">
        @if (store.preview(); as preview) {
          @if (preview.statement; as result) {
            <div class="summary">
              <div class="cell">
                <span>{{ 'intellectualProperty.royalty.gross' | translate }}</span>
                <strong>{{ result.gross_sales_amount | money: currency() }}</strong>
              </div>
              <div class="cell">
                <span>{{ 'intellectualProperty.royalty.deductions' | translate }}</span>
                <strong>{{ result.deductions_amount | money: currency() }}</strong>
              </div>
              <div class="cell">
                <span>{{ 'intellectualProperty.royalty.netBase' | translate }}</span>
                <strong>{{ result.net_royalty_base_amount | money: currency() }}</strong>
              </div>
              <div class="cell">
                <span>{{ 'intellectualProperty.royalty.calculated' | translate }}</span>
                <strong>{{ result.calculated_royalty_amount | money: currency() }}</strong>
              </div>
              <div class="cell">
                <span>{{ 'intellectualProperty.royalty.advanceRecouped' | translate }}</span>
                <strong>{{ result.advance_recouped_amount | money: currency() }}</strong>
              </div>
              <div class="cell" [class.strong]="store.hasShortfall()">
                <span>{{ 'intellectualProperty.royalty.shortfall' | translate }}</span>
                <strong>{{ result.minimum_guarantee_shortfall_amount | money: currency() }}</strong>
              </div>
              <div class="cell">
                <span>{{ 'intellectualProperty.royalty.totalGross' | translate }}</span>
                <strong>{{ result.total_payable_or_receivable_gross | money: currency() }}</strong>
              </div>
              <div class="cell">
                <span
                  >{{ 'intellectualProperty.royalty.withholding' | translate }} ({{
                    result.withholding_tax_rate
                  }}%)</span
                >
                <strong>{{ result.withholding_tax_amount | money: currency() }}</strong>
              </div>
              <div class="cell strong">
                <span>{{ 'intellectualProperty.royalty.netSettlement' | translate }}</span>
                <strong>{{ result.net_settlement_amount | money: currency() }}</strong>
              </div>
            </div>

            @if (preview.source_data; as source) {
              <div class="section-title">
                {{ 'intellectualProperty.royalty.aggregation' | translate }}
              </div>
              <table class="aggregation">
                <thead>
                  <tr>
                    <th scope="col"></th>
                    <th scope="col" class="num">
                      {{ 'intellectualProperty.royalty.erp' | translate }}
                    </th>
                    <th scope="col" class="num">
                      {{ 'intellectualProperty.royalty.reported' | translate }}
                    </th>
                    <th scope="col" class="num">
                      {{ 'intellectualProperty.royalty.used' | translate }}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  @for (key of figureKeys; track key) {
                    <tr>
                      <th scope="row">
                        {{ 'intellectualProperty.royalty.figure.' + key | translate }}
                      </th>
                      <td class="num">{{ source.erp[key] }}</td>
                      <td class="num">{{ source.reported[key] ?? '' }}</td>
                      <td class="num">{{ source.used[key] }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }

            <div class="section-title">
              {{ 'intellectualProperty.royalty.tierBreakdown' | translate }}
            </div>
            <nz-table nzSize="small" [nzData]="result.tier_breakdown" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th scope="col" class="num">
                    {{ 'intellectualProperty.column.tier' | translate }}
                  </th>
                  <th scope="col" class="num">
                    {{ 'intellectualProperty.field.tierMin' | translate }}
                  </th>
                  <th scope="col" class="num">
                    {{ 'intellectualProperty.field.tierMax' | translate }}
                  </th>
                  <th scope="col" class="num">
                    {{ 'intellectualProperty.column.base' | translate }}
                  </th>
                  <th scope="col" class="num">
                    {{ 'intellectualProperty.column.rate' | translate }}
                  </th>
                  <th scope="col" class="num">
                    {{ 'intellectualProperty.column.amount' | translate }}
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (row of result.tier_breakdown; track row.tier) {
                  <tr>
                    <td class="num">{{ row.tier }}</td>
                    <td class="num">{{ row.from }}</td>
                    <td class="num">{{ row.to ?? '' }}</td>
                    <td class="num">{{ row.base }}</td>
                    <td class="num">
                      {{
                        row.rate_percent !== null ? row.rate_percent + '%' : row.fixed_unit_amount
                      }}
                    </td>
                    <td class="num">{{ row.amount | money: currency() }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          } @else {
            <nz-empty
              [nzNotFoundContent]="'intellectualProperty.royalty.noResult' | translate"
            ></nz-empty>
          }
        } @else if (!store.loading()) {
          <nz-empty
            [nzNotFoundContent]="'intellectualProperty.royalty.pickAgreement' | translate"
          ></nz-empty>
        }
      </nz-spin>
    </nz-card>

    <nz-card
      nzSize="small"
      class="block"
      [nzTitle]="'intellectualProperty.royalty.statements' | translate"
    >
      <div class="toolbar">
        <label class="field" for="iprs-filter-agreement">
          <span>{{ 'intellectualProperty.field.agreement' | translate }}</span>
          <nz-select
            nzId="iprs-filter-agreement"
            nzAllowClear
            [nzPlaceHolder]="'intellectualProperty.action.all' | translate"
            [ngModel]="store.agreementFilter()"
            (ngModelChange)="store.setStatementFilters({ agreementFilter: $event ?? null })"
          >
            @for (agreement of store.agreements(); track agreement.id) {
              <nz-option [nzValue]="agreement.id" [nzLabel]="agreement.contract_code"></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="iprs-filter-status">
          <span>{{ 'intellectualProperty.field.status' | translate }}</span>
          <nz-select
            nzId="iprs-filter-status"
            nzAllowClear
            [nzPlaceHolder]="'intellectualProperty.action.all' | translate"
            [ngModel]="store.statusFilter()"
            (ngModelChange)="store.setStatementFilters({ statusFilter: $event ?? null })"
          >
            @for (item of statuses; track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'intellectualProperty.statementStatus.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
      </div>
      <nz-table #table nzSize="small" [nzData]="store.statements()" [nzPageSize]="10">
        <thead>
          <tr>
            <th scope="col">{{ 'intellectualProperty.column.statement' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.field.agreement' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.field.period' | translate }}</th>
            <th scope="col" class="num">
              {{ 'intellectualProperty.royalty.netSettlement' | translate }}
            </th>
            <th scope="col">{{ 'intellectualProperty.column.status' | translate }}</th>
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr>
              <th scope="row">{{ row.statement_number }}</th>
              <td>{{ agreementCode(row.agreement_id) }}</td>
              <td>{{ row.period_start }} / {{ row.period_end }}</td>
              <td class="num">{{ row.net_settlement_amount | money: row.currency }}</td>
              <td>
                <nz-tag [nzColor]="color(row.status)">{{
                  'intellectualProperty.statementStatus.' + row.status | translate
                }}</nz-tag>
              </td>
              <td class="actions">
                @if (canWrite) {
                  @if (row.status === 'DRAFT') {
                    <button
                      nz-button
                      nzSize="small"
                      nzType="primary"
                      type="button"
                      (click)="confirm(row)"
                    >
                      {{ 'intellectualProperty.action.confirm' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      (click)="confirmDelete(row)"
                    >
                      {{ 'intellectualProperty.action.delete' | translate }}
                    </button>
                  }
                  @if (row.status === 'CONFIRMED' || row.status === 'INVOICED') {
                    <button nz-button nzSize="small" type="button" (click)="store.dispute(row.id)">
                      {{ 'intellectualProperty.action.dispute' | translate }}
                    </button>
                  }
                  @if (
                    row.status === 'CONFIRMED' ||
                    row.status === 'INVOICED' ||
                    row.status === 'DISPUTED'
                  ) {
                    <button
                      nz-button
                      nzSize="small"
                      nzType="primary"
                      type="button"
                      (click)="store.settle(row.id)"
                    >
                      {{ 'intellectualProperty.action.settle' | translate }}
                    </button>
                  }
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>
  `,
})
export class RoyaltySimulatorComponent implements OnInit, OnDestroy {
  readonly store = inject(RoyaltySimulatorStore);
  private readonly modal = inject(NzModalService);
  private readonly translate = inject(TranslateService);

  readonly canWrite = inject(PermissionsService).canWrite(INTELLECTUAL_PROPERTY_MODULE);
  readonly quarters = quarterOptions(12);
  readonly statuses = IP_STATEMENT_STATUSES;
  readonly overrideFields: { key: keyof RoyaltyOverrides }[] = [
    { key: 'gross_sales_amount' },
    { key: 'returns' },
    { key: 'unconditional_discounts' },
    { key: 'freight' },
    { key: 'units_sold' },
  ];
  readonly figureKeys = ['gross', 'returns', 'discounts', 'freight', 'units'] as const;

  ngOnInit(): void {
    void this.store.init();
  }

  ngOnDestroy(): void {
    this.store.dispose();
  }

  currency(): string {
    return this.store.agreement()?.currency ?? 'EUR';
  }

  color(status: IpStatementStatus): string {
    return STATUS_COLOR[status];
  }

  agreementCode(id: string): string {
    return this.store.agreements().find((entry) => entry.id === id)?.contract_code ?? '';
  }

  setOverride(key: keyof RoyaltyOverrides, value: number | null): void {
    this.store.setOverride({ [key]: value ?? null });
  }

  pickQuarter(value: string): void {
    const option = this.quarters.find((entry) => entry.value === value);
    if (option) {
      this.store.pickQuarter(option);
    }
  }

  confirm(row: IpStatement): void {
    this.modal.confirm({
      nzTitle: this.translate.instant('intellectualProperty.royalty.confirmTitle', {
        number: row.statement_number,
      }),
      nzContent: this.translate.instant('intellectualProperty.royalty.confirmHint'),
      nzOkText: this.translate.instant('intellectualProperty.action.confirm'),
      nzCancelText: this.translate.instant('intellectualProperty.action.cancel'),
      nzOnOk: () => this.store.confirm(row.id),
    });
  }

  confirmDelete(row: IpStatement): void {
    this.modal.confirm({
      nzTitle: this.translate.instant('intellectualProperty.royalty.deleteTitle', {
        number: row.statement_number,
      }),
      nzContent: this.translate.instant('intellectualProperty.royalty.deleteHint'),
      nzOkDanger: true,
      nzOkText: this.translate.instant('intellectualProperty.action.delete'),
      nzCancelText: this.translate.instant('intellectualProperty.action.cancel'),
      nzOnOk: () => this.store.remove(row.id),
    });
  }
}
