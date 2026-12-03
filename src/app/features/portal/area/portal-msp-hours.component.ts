import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { firstValueFrom } from 'rxjs';
import { MspContract, MspDeduction, MspPageMeta, MspPortalApiService } from '@core';
import { TranslatePipe } from '@shared';
import { MspHoursBarComponent } from '../../msp/components/msp-hours-bar.component';
import { errorKey, failureOf, formatHours, signedHours } from '../../msp/msp.util';

/** `/portal/msp-hours`: the Monte Ore balance of the customer and the detailed consumption ledger of each contract. */
@Component({
  selector: 'app-portal-msp-hours',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    MspHoursBarComponent,
    NzAlertModule,
    NzCardModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    TranslatePipe,
  ],
  template: `
    <h2>{{ 'MSP.PORTAL.hoursTitle' | translate }}</h2>
    @if (error(); as key) {
      <nz-alert nzType="error" nzShowIcon data-test="portal-error" [nzMessage]="key | translate" />
    }
    <nz-spin [nzSpinning]="loading()">
      @for (contract of contracts(); track contract.id) {
        <nz-card class="gap" data-test="portal-contract" [nzTitle]="contract.name">
          <app-msp-hours-bar [contract]="contract"></app-msp-hours-bar>
          <p class="hint">
            {{
              'MSP.PORTAL.hoursSummary'
                | translate
                  : {
                      consumed: format(contract.consumed_hours),
                      purchased: format(contract.total_hours),
                    }
            }}
          </p>
        </nz-card>
      } @empty {
        @if (!loading() && error() === null) {
          <p data-test="portal-empty">{{ 'MSP.PORTAL.hoursEmpty' | translate }}</p>
        }
      }

      @if (contracts().length > 0) {
        <h3>{{ 'MSP.PORTAL.ledgerTitle' | translate }}</h3>
        @if (contracts().length > 1) {
          <label for="portal-msp-contract">{{ 'MSP.PORTAL.contract' | translate }}</label>
          <nz-select
            nzId="portal-msp-contract"
            class="contract-select"
            [ngModel]="selectedId()"
            (ngModelChange)="select($event)"
          >
            @for (contract of contracts(); track contract.id) {
              <nz-option [nzValue]="contract.id" [nzLabel]="contract.name"></nz-option>
            }
          </nz-select>
        }
        <nz-table
          #ledger
          nzSize="small"
          nzFrontPagination="false"
          [nzData]="entries()"
          [nzTotal]="meta()?.total ?? 0"
          [nzPageSize]="meta()?.per_page ?? 25"
          [nzPageIndex]="meta()?.current_page ?? 1"
          (nzPageIndexChange)="loadLedger($event)"
        >
          <thead>
            <tr>
              <th>{{ 'MSP.PORTAL.workedAt' | translate }}</th>
              <th>{{ 'MSP.PORTAL.ticket' | translate }}</th>
              <th>{{ 'MSP.PORTAL.description' | translate }}</th>
              <th>{{ 'MSP.PORTAL.multiplier' | translate }}</th>
              <th>{{ 'MSP.PORTAL.hours' | translate }}</th>
              <th>{{ 'MSP.PORTAL.balanceAfter' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (entry of ledger.data; track entry.id) {
              <tr data-test="portal-ledger-row">
                <td>{{ entry.worked_at ?? entry.created_at | date: 'short' }}</td>
                <td>{{ entry.ticket_number ?? '–' }}</td>
                <td>{{ entry.description ?? ('MSP.V.ledger_kind.' + entry.kind | translate) }}</td>
                <td>
                  @if (entry.multiplier !== null) {
                    ×{{ entry.multiplier | number: '1.0-2' }}
                  }
                </td>
                <td>{{ signed(entry) }}</td>
                <td>{{ entry.balance_after | number: '1.0-2' }}</td>
              </tr>
            } @empty {
              <tr>
                <td colspan="6">{{ 'MSP.PORTAL.ledgerEmpty' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>
  `,
  styles: `
    .gap {
      margin-bottom: 16px;
      display: block;
    }
    .hint {
      color: #666;
      margin: 8px 0 0;
    }
    .contract-select {
      min-width: 240px;
      margin: 0 0 12px 8px;
    }
  `,
})
export class PortalMspHoursComponent implements OnInit {
  private readonly api = inject(MspPortalApiService);

  protected readonly contracts = signal<MspContract[]>([]);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly entries = signal<MspDeduction[]>([]);
  protected readonly meta = signal<MspPageMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly format = formatHours;
  protected readonly signed = signedHours;

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      const overview = (await firstValueFrom(this.api.getOverview())).data;
      this.contracts.set(overview.contracts);
      this.selectedId.set(overview.contracts[0]?.id ?? null);
    } catch (failure) {
      this.error.set(errorKey(failureOf(failure).code));
    }
    await this.loadLedger(1);
    this.loading.set(false);
  }

  protected select(id: string | null): void {
    this.selectedId.set(id);
    void this.loadLedger(1);
  }

  protected async loadLedger(page: number): Promise<void> {
    const id = this.selectedId();
    if (id === null) {
      this.entries.set([]);
      return;
    }
    try {
      const response = await firstValueFrom(this.api.listLedger(id, page));
      this.entries.set(response.data);
      this.meta.set(response.meta ?? null);
    } catch (failure) {
      this.entries.set([]);
      this.error.set(errorKey(failureOf(failure).code));
    }
  }
}
