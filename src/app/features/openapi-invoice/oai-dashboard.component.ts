import { DatePipe } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { OAI_INVOICE_STATES } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { OaiSettingsStore } from './oai-settings.store';
import { invoiceStateColor } from './openapi-invoice.util';

/** Overview of the OpenAPI.com Invoice integration: connection, invoices in flight and failed, receipts, callbacks and API calls. */
@Component({
  selector: 'app-oai-dashboard',
  imports: [
    DatePipe,
    NzAlertModule,
    NzButtonModule,
    NzSpinModule,
    NzStatisticModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [OaiSettingsStore],
  styleUrl: './openapi-invoice.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.OPENAPI_INVOICE_DASHBOARD' | translate"
      [subtitle]="'openapiInvoice.hint.dashboard' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.settings(); as settings) {
        @if (!settings.is_enabled || !settings.has_api_token) {
          <nz-alert
            class="feedback"
            nzType="info"
            nzShowIcon
            data-test="not-configured"
            [nzMessage]="'openapiInvoice.empty.notConfigured' | translate"
            [nzAction]="configure"
          ></nz-alert>
          <ng-template #configure>
            <a nz-button nzSize="small" routerLink="/openapi-invoice/settings">
              {{ 'openapiInvoice.action.configure' | translate }}
            </a>
          </ng-template>
        }

        <section class="panel">
          <h3>{{ 'openapiInvoice.section.connection' | translate }}</h3>
          <div class="connection">
            <nz-tag [nzColor]="settings.environment === 'production' ? 'red' : 'gold'">
              {{ 'openapiInvoice.environment.' + settings.environment | translate }}
            </nz-tag>
            <nz-tag
              [nzColor]="
                settings.connection_status === 'connected'
                  ? 'green'
                  : settings.connection_status === 'failed'
                    ? 'red'
                    : 'default'
              "
            >
              {{ 'openapiInvoice.connection.' + settings.connection_status | translate }}
            </nz-tag>
            @if (settings.last_connection_tested_at) {
              <span class="hint">{{ settings.last_connection_tested_at | date: 'short' }}</span>
            }
          </div>
        </section>
      }

      @if (store.dashboard(); as kpis) {
        <div class="kpi-grid">
          <div class="kpi" data-test="kpi-in-flight">
            <nz-statistic
              [nzValue]="kpis.invoices_in_flight"
              [nzTitle]="'openapiInvoice.kpi.inFlight' | translate"
            ></nz-statistic>
          </div>
          <div class="kpi" data-test="kpi-failed">
            <nz-statistic
              [nzValue]="kpis.invoices_failed"
              [nzTitle]="'openapiInvoice.kpi.failed' | translate"
            ></nz-statistic>
          </div>
          <div class="kpi">
            <nz-statistic
              [nzValue]="kpis.configurations"
              [nzTitle]="'openapiInvoice.kpi.configurations' | translate"
            ></nz-statistic>
          </div>
          <div class="kpi">
            <nz-statistic
              [nzValue]="kpis.cashiers"
              [nzTitle]="'openapiInvoice.kpi.cashiers' | translate"
            ></nz-statistic>
          </div>
          <div class="kpi">
            <nz-statistic
              [nzValue]="kpis.webhooks_received"
              [nzTitle]="'openapiInvoice.kpi.webhooks' | translate"
            ></nz-statistic>
            <div class="kpi-sub">
              {{ 'openapiInvoice.kpi.webhooksFailed' | translate }}: {{ kpis.webhooks_failed }}
            </div>
          </div>
          <div class="kpi">
            <nz-statistic
              [nzValue]="kpis.api_calls_24h"
              [nzTitle]="'openapiInvoice.kpi.apiCalls' | translate"
            ></nz-statistic>
            <div class="kpi-sub">
              {{ 'openapiInvoice.kpi.apiCallsFailed' | translate }}: {{ kpis.api_calls_failed_24h }}
            </div>
          </div>
        </div>

        <section class="panel">
          <h3>{{ 'openapiInvoice.section.invoicesByState' | translate }}</h3>
          <div class="inline">
            @for (state of states; track state) {
              <nz-tag [nzColor]="color(state)">
                {{ 'openapiInvoice.state.' + state | translate }}:
                {{ kpis.invoices_by_state[state] ?? 0 }}
              </nz-tag>
            }
          </div>
        </section>

        <section class="panel">
          <h3>{{ 'openapiInvoice.section.receiptsByStatus' | translate }}</h3>
          <div class="inline">
            @for (entry of receiptStatuses(kpis.receipts_by_status); track entry[0]) {
              <nz-tag
                >{{ 'openapiInvoice.receiptStatus.' + entry[0] | translate }}:
                {{ entry[1] }}</nz-tag
              >
            } @empty {
              <span class="hint">{{ 'openapiInvoice.empty.receipts' | translate }}</span>
            }
          </div>
        </section>
      }
    </nz-spin>
  `,
})
export class OaiDashboardComponent implements OnInit {
  protected readonly store = inject(OaiSettingsStore);
  protected readonly states = OAI_INVOICE_STATES;
  protected readonly color = invoiceStateColor;

  ngOnInit(): void {
    void this.store.loadDashboard();
  }

  protected receiptStatuses(counts: Record<string, number>): [string, number][] {
    return Object.entries(counts);
  }
}
