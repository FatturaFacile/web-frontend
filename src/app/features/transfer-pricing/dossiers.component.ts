import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  AuthStore,
  PermissionsService,
  TP_DOSSIER_STATUSES,
  TP_EXPORT_FORMATS,
  TpDossier,
  TpExportFormat,
  TpExportSection,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { DossiersStore } from './dossiers.store';
import {
  canExportDossier,
  corridorStatusColor,
  formatIndicator,
  TRANSFER_PRICING_MODULE,
  toNumber,
} from './transfer-pricing.util';

/**
 * Country file (IT) and ESTV benefit test (CH) dossier center (Mod 226): the Italian Documentazione Nazionale tables (Provv. AdE 23/11/2020: entity structure,
 * intercompany transactions, cost plus base reconciliation, PLI benchmark positioning) and the Swiss ESTV / AFC arm's length and benefit test dossier with the
 * defense against the 35% Verrechnungssteuer requalification; verify the dossier and export it (CSV, XLSX, PDF, JSON) or its invoice schedules.
 */
@Component({
  selector: 'app-tp-dossiers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  providers: [DossiersStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.TP_DOSSIERS' | translate"></app-page-header>

    @if (store.error(); as key) {
      <nz-alert
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="key | translate"
        (nzOnClose)="store.clearError()"
      ></nz-alert>
    }

    <div class="toolbar">
      <nz-select
        nzAllowClear
        [nzPlaceHolder]="'tp.field.status' | translate"
        [ngModel]="store.filters().status ?? null"
        (ngModelChange)="store.setFilters({ status: $event ?? null })"
      >
        @for (status of statuses; track status) {
          <nz-option
            [nzValue]="status"
            [nzLabel]="'tp.enum.DossierStatus.' + status | translate"
          ></nz-option>
        }
      </nz-select>
      <input
        nz-input
        type="number"
        [placeholder]="'tp.field.fiscalYear' | translate"
        [ngModel]="store.filters().fiscal_year ?? null"
        (ngModelChange)="store.setFilters({ fiscal_year: $event ? +$event : null })"
      />
      <span class="spacer"></span>
      <input
        nz-input
        type="number"
        [attr.aria-label]="'tp.field.fiscalYear' | translate"
        [ngModel]="year()"
        (ngModelChange)="year.set(toNum($event))"
      />
      <button nz-button (click)="previewYear()">
        {{ 'tp.action.previewFiscalYear' | translate }}
      </button>
      @if (canWrite()) {
        <button nz-button nzType="primary" (click)="generateYear()">
          {{ 'tp.action.generateFiscalYear' | translate }}
        </button>
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.rows().length === 0 && !store.loading()) {
        <nz-empty [nzNotFoundContent]="'tp.dossiers.empty' | translate"></nz-empty>
      } @else {
        <nz-table
          #table
          nzSize="small"
          [nzData]="store.rows()"
          [nzFrontPagination]="false"
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          [nzPageSize]="store.meta()?.per_page ?? 20"
          (nzPageIndexChange)="store.setPage($event)"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'tp.field.fiscalYear' | translate }}</th>
              <th scope="col">{{ 'tp.field.scope' | translate }}</th>
              <th scope="col">{{ 'tp.field.runCode' | translate }}</th>
              <th scope="col">{{ 'tp.field.generatedAt' | translate }}</th>
              <th scope="col">{{ 'tp.field.status' | translate }}</th>
              <th scope="col"></th>
            </tr>
          </thead>
          <tbody>
            @for (dossier of table.data; track dossier.id) {
              <tr>
                <td>{{ dossier.fiscal_year }}</td>
                <td>{{ 'tp.enum.DossierScope.' + dossier.scope | translate }}</td>
                <td>{{ dossier.run_code ?? '—' }}</td>
                <td>{{ dossier.generated_at }}</td>
                <td>
                  <nz-tag [nzColor]="dossier.status === 'GENERATED' ? 'default' : 'green'">{{
                    'tp.enum.DossierStatus.' + dossier.status | translate
                  }}</nz-tag>
                </td>
                <td>
                  <button nz-button nzSize="small" (click)="open(dossier.id)">
                    {{ 'tp.action.open' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>

    @if (store.selected(); as dossier) {
      <nz-card
        class="detail"
        [nzTitle]="('tp.dossiers.detail' | translate) + ' · ' + dossier.fiscal_year"
        [nzExtra]="tools"
      >
        <nz-descriptions nzSize="small" [nzColumn]="3">
          <nz-descriptions-item [nzTitle]="'tp.field.status' | translate">{{
            'tp.enum.DossierStatus.' + dossier.status | translate
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'tp.field.generatedAt' | translate">{{
            dossier.generated_at
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'tp.field.checksum' | translate"
            ><code>{{ dossier.checksum }}</code></nz-descriptions-item
          >
          @if (dossier.verified_at) {
            <nz-descriptions-item [nzTitle]="'tp.field.verifiedAt' | translate">{{
              dossier.verified_at
            }}</nz-descriptions-item>
          }
          @if (dossier.verification_note) {
            <nz-descriptions-item [nzTitle]="'tp.field.notes' | translate">{{
              dossier.verification_note
            }}</nz-descriptions-item>
          }
          @if (dossier.locked_at) {
            <nz-descriptions-item [nzTitle]="'tp.field.lockedAt' | translate">{{
              dossier.locked_at
            }}</nz-descriptions-item>
          }
        </nz-descriptions>
        <ng-template #tools>
          @if (canExport()) {
            @for (format of formats; track format) {
              <button nz-button nzSize="small" (click)="download(dossier, format, 'all')">
                {{ 'tp.export.' + format | translate }}
              </button>
            }
            <button nz-button nzSize="small" (click)="download(dossier, 'csv', 'schedule')">
              {{ 'tp.export.schedule' | translate }}
            </button>
          }
          @if (canWrite() && dossier.status === 'GENERATED' && dossier.run_id !== null) {
            <input
              nz-input
              class="note"
              [placeholder]="'tp.field.verificationNote' | translate"
              [ngModel]="note()"
              (ngModelChange)="note.set($event)"
            />
            <button nz-button nzSize="small" nzType="primary" (click)="verify(dossier)">
              {{ 'tp.action.verifyDossier' | translate }}
            </button>
          }
          <button nz-button nzSize="small" (click)="store.close()">
            {{ 'tp.action.close' | translate }}
          </button>
        </ng-template>

        <nz-tabs>
          <nz-tab [nzTitle]="'tp.dossiers.tabIt' | translate">
            <p class="meta">{{ 'tp.dossiers.itNote' | translate }}</p>
            <h4>{{ 'tp.dossiers.entityStructure' | translate }}</h4>
            <nz-table
              nzSize="small"
              [nzData]="dossier.it_country_file.entity_structure"
              [nzShowPagination]="false"
            >
              <thead>
                <tr>
                  <th scope="col">{{ 'tp.dossiers.role' | translate }}</th>
                  <th scope="col">{{ 'tp.field.name' | translate }}</th>
                  <th scope="col">{{ 'tp.field.country' | translate }}</th>
                  <th scope="col">{{ 'tp.field.currency' | translate }}</th>
                  <th scope="col">{{ 'tp.field.vatNumber' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (
                  entity of dossier.it_country_file.entity_structure;
                  track entity.tenant_id + entity.role
                ) {
                  <tr>
                    <td>{{ 'tp.dossiers.role.' + entity.role | translate }}</td>
                    <td>{{ entity.name }}</td>
                    <td>{{ entity.country ?? '—' }}</td>
                    <td>{{ entity.currency ?? '—' }}</td>
                    <td>{{ entity.vat_number ?? '—' }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <h4>{{ 'tp.dossiers.transactions' | translate }}</h4>
            <nz-table
              nzSize="small"
              [nzData]="dossier.it_country_file.transactions"
              [nzShowPagination]="false"
            >
              <thead>
                <tr>
                  <th scope="col">{{ 'tp.field.contractCode' | translate }}</th>
                  <th scope="col">{{ 'tp.field.serviceCategory' | translate }}</th>
                  <th scope="col">{{ 'tp.field.method' | translate }}</th>
                  <th scope="col">{{ 'tp.field.axis' | translate }}</th>
                  <th scope="col">{{ 'tp.field.markup' | translate }}</th>
                  <th scope="col">{{ 'tp.field.amount' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of dossier.it_country_file.transactions; track row.agreement_id) {
                  <tr>
                    <td>{{ row.contract_code }} · {{ row.title }}</td>
                    <td>{{ 'tp.enum.ServiceCategory.' + row.service_category | translate }}</td>
                    <td>{{ 'tp.enum.TpMethod.' + row.tp_method | translate }}</td>
                    <td>{{ 'tp.enum.JurisdictionAxis.' + row.jurisdiction_axis | translate }}</td>
                    <td>{{ row.markup_percentage }} %</td>
                    <td>{{ row.recharge_amount }} {{ row.currency }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <h4>{{ 'tp.dossiers.reconciliation' | translate }}</h4>
            <nz-table
              nzSize="small"
              [nzData]="dossier.it_country_file.cost_base_reconciliation"
              [nzShowPagination]="false"
            >
              <thead>
                <tr>
                  <th scope="col">{{ 'tp.field.contractCode' | translate }}</th>
                  <th scope="col">{{ 'tp.waterfall.total_raw_costs' | translate }}</th>
                  <th scope="col">{{ 'tp.waterfall.excluded_shareholder_costs' | translate }}</th>
                  <th scope="col">{{ 'tp.waterfall.passthrough_costs' | translate }}</th>
                  <th scope="col">{{ 'tp.waterfall.eligible_cost_base' | translate }}</th>
                  <th scope="col">{{ 'tp.waterfall.applied_markup_amount' | translate }}</th>
                  <th scope="col">{{ 'tp.waterfall.total_recharge_amount' | translate }}</th>
                  <th scope="col">{{ 'tp.field.driver' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (
                  row of dossier.it_country_file.cost_base_reconciliation;
                  track row.agreement_id
                ) {
                  <tr>
                    <td>{{ row.contract_code }}</td>
                    <td>{{ row.total_costs }}</td>
                    <td>{{ row.excluded_shareholder }}</td>
                    <td>{{ row.pass_through }}</td>
                    <td>{{ row.eligible_base }}</td>
                    <td>{{ row.markup }}</td>
                    <td>{{ row.recharge }}</td>
                    <td>
                      {{ 'tp.enum.AllocationDriver.' + row.driver | translate }} ·
                      {{ row.driver_share_pct }} %
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <h4>{{ 'tp.dossiers.pli' | translate }}</h4>
            <nz-table
              nzSize="small"
              [nzData]="dossier.it_country_file.pli_benchmarks"
              [nzShowPagination]="false"
            >
              <thead>
                <tr>
                  <th scope="col">{{ 'tp.field.contractCode' | translate }}</th>
                  <th scope="col">{{ 'tp.field.indicator' | translate }}</th>
                  <th scope="col">{{ 'tp.monitor.value' | translate }}</th>
                  <th scope="col">{{ 'tp.corridor.q1' | translate }}</th>
                  <th scope="col">{{ 'tp.corridor.median' | translate }}</th>
                  <th scope="col">{{ 'tp.corridor.q3' | translate }}</th>
                  <th scope="col">{{ 'tp.field.status' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (
                  row of dossier.it_country_file.pli_benchmarks;
                  track row.agreement_id + row.indicator
                ) {
                  <tr>
                    <td>{{ row.contract_code }}</td>
                    <td>{{ 'tp.enum.ProfitLevelIndicator.' + row.indicator | translate }}</td>
                    <td>{{ show(row.indicator, row.value) }}</td>
                    <td>{{ show(row.indicator, row.q1) }}</td>
                    <td>{{ show(row.indicator, row.median) }}</td>
                    <td>{{ show(row.indicator, row.q3) }}</td>
                    <td>
                      <nz-tag [nzColor]="statusColor(row.status)">{{
                        'tp.enum.CorridorStatus.' + row.status | translate
                      }}</nz-tag>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>

          <nz-tab [nzTitle]="'tp.dossiers.tabCh' | translate">
            <p class="meta">{{ 'tp.dossiers.chNote' | translate }}</p>
            @let risk = dossier.ch_estv_dossier.withholding_tax_risk;
            <nz-alert
              [nzType]="risk.reasons.length > 0 ? 'error' : 'success'"
              nzShowIcon
              [nzMessage]="
                (risk.reasons.length > 0 ? 'tp.dossiers.riskTitle' : 'tp.dossiers.riskNone')
                  | translate: { rate: risk.rate }
              "
              [nzDescription]="riskText(dossier)"
            ></nz-alert>
            <h4>{{ 'tp.dossiers.benefitTest' | translate }}</h4>
            @for (test of dossier.ch_estv_dossier.benefit_test; track test.agreement_id) {
              <nz-card nzSize="small" [nzTitle]="test.contract_code" [nzExtra]="verifiedTag">
                <ng-template #verifiedTag>
                  <nz-tag [nzColor]="test.verified ? 'green' : 'orange'">{{
                    (test.verified ? 'tp.benefit.verified' : 'tp.benefit.pending') | translate
                  }}</nz-tag>
                </ng-template>
                <p>{{ test.description }}</p>
                <ul>
                  @for (item of test.checklist; track item.key) {
                    <li>
                      <nz-tag [nzColor]="item.checked ? 'green' : 'red'">{{
                        (item.checked ? 'tp.dossiers.yes' : 'tp.dossiers.no') | translate
                      }}</nz-tag>
                      {{ 'tp.check.' + item.key | translate }}
                      @if (item.evidence_note) {
                        <small class="meta"> — {{ item.evidence_note }}</small>
                      }
                    </li>
                  }
                </ul>
              </nz-card>
            }
            <h4>{{ 'tp.dossiers.serviceDelivery' | translate }}</h4>
            <nz-table
              nzSize="small"
              [nzData]="dossier.ch_estv_dossier.service_delivery"
              [nzShowPagination]="false"
            >
              <thead>
                <tr>
                  <th scope="col">{{ 'tp.field.contractCode' | translate }}</th>
                  <th scope="col">{{ 'tp.field.period' | translate }}</th>
                  <th scope="col">{{ 'tp.dossiers.costEntries' | translate }}</th>
                  <th scope="col">{{ 'tp.dossiers.costSources' | translate }}</th>
                  <th scope="col">{{ 'tp.waterfall.total_raw_costs' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of dossier.ch_estv_dossier.service_delivery; track row.agreement_id) {
                  <tr>
                    <td>{{ row.contract_code }}</td>
                    <td>{{ row.period_start }} → {{ row.period_end }}</td>
                    <td>{{ row.cost_entries }}</td>
                    <td>{{ row.cost_sources.join(', ') }}</td>
                    <td>{{ row.total_costs }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <h4>{{ 'tp.dossiers.duplicates' | translate }}</h4>
            @if (dossier.ch_estv_dossier.duplicate_services.length === 0) {
              <nz-alert
                nzType="success"
                nzShowIcon
                [nzMessage]="'tp.dossiers.noDuplicates' | translate"
              ></nz-alert>
            } @else {
              <nz-table
                nzSize="small"
                [nzData]="dossier.ch_estv_dossier.duplicate_services"
                [nzShowPagination]="false"
              >
                <thead>
                  <tr>
                    <th scope="col">{{ 'tp.field.contractCode' | translate }}</th>
                    <th scope="col">{{ 'tp.field.source' | translate }}</th>
                    <th scope="col">{{ 'tp.field.runCode' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (
                    row of dossier.ch_estv_dossier.duplicate_services;
                    track row.source_reference_id + row.agreement_id
                  ) {
                    <tr>
                      <td>{{ row.contract_code }}</td>
                      <td>{{ row.source_reference_id }}</td>
                      <td>{{ row.other_run_code }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
            <h4>{{ 'tp.dossiers.armLength' | translate }}</h4>
            <nz-table
              nzSize="small"
              [nzData]="dossier.ch_estv_dossier.arm_length_defense"
              [nzShowPagination]="false"
            >
              <thead>
                <tr>
                  <th scope="col">{{ 'tp.field.contractCode' | translate }}</th>
                  <th scope="col">{{ 'tp.field.indicator' | translate }}</th>
                  <th scope="col">{{ 'tp.field.markup' | translate }}</th>
                  <th scope="col">{{ 'tp.monitor.value' | translate }}</th>
                  <th scope="col">{{ 'tp.corridor.q1' | translate }}</th>
                  <th scope="col">{{ 'tp.corridor.median' | translate }}</th>
                  <th scope="col">{{ 'tp.corridor.q3' | translate }}</th>
                  <th scope="col">{{ 'tp.field.status' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (
                  row of dossier.ch_estv_dossier.arm_length_defense;
                  track row.agreement_id + row.indicator
                ) {
                  <tr>
                    <td>{{ row.contract_code }}</td>
                    <td>{{ 'tp.enum.ProfitLevelIndicator.' + row.indicator | translate }}</td>
                    <td>{{ row.markup_percentage }} %</td>
                    <td>{{ show(row.indicator, row.value) }}</td>
                    <td>{{ show(row.indicator, row.q1) }}</td>
                    <td>{{ show(row.indicator, row.median) }}</td>
                    <td>{{ show(row.indicator, row.q3) }}</td>
                    <td>
                      <nz-tag [nzColor]="statusColor(row.status)">{{
                        'tp.enum.CorridorStatus.' + row.status | translate
                      }}</nz-tag>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>
        </nz-tabs>
      </nz-card>
    }
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 16px;
      align-items: center;
    }
    .toolbar nz-select,
    .toolbar input {
      min-width: 160px;
      width: auto;
    }
    .spacer {
      flex: 1;
    }
    .detail {
      margin-top: 16px;
    }
    .meta {
      color: #8c8c8c;
    }
    .note {
      width: 200px;
      display: inline-block;
    }
    h4 {
      margin-top: 16px;
    }
  `,
})
export class DossiersComponent implements OnInit {
  protected readonly store = inject(DossiersStore);
  private readonly route = inject(ActivatedRoute);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly permissions = inject(PermissionsService);
  private readonly authStore = inject(AuthStore);

  protected readonly statuses = TP_DOSSIER_STATUSES;
  protected readonly formats = TP_EXPORT_FORMATS;
  protected readonly statusColor = corridorStatusColor;
  protected readonly toNum = toNumber;
  protected readonly year = signal(new Date().getFullYear());
  protected readonly note = signal('');

  protected readonly canWrite = computed(() => this.permissions.canWrite(TRANSFER_PRICING_MODULE));
  protected readonly canExport = computed(() =>
    canExportDossier(this.canWrite(), this.authStore.userPermissions()),
  );

  ngOnInit(): void {
    void this.store.load();
    const id = this.route.snapshot.queryParamMap.get('id');
    if (id) {
      void this.open(id);
    }
  }

  protected show(indicator: string, value: number | null): string {
    return formatIndicator(indicator as never, value);
  }

  protected riskText(dossier: TpDossier): string {
    const risk = dossier.ch_estv_dossier.withholding_tax_risk;
    const reasons = risk.reasons
      .map((reason) => {
        const key = `tp.dossiers.reason.${reason}`;
        const text = this.translate.instant(key);
        return text === key ? reason : text;
      })
      .join(' · ');
    return `${this.translate.instant('tp.dossiers.atRisk')}: ${risk.at_risk_amount} ${risk.currency} · ${this.translate.instant('tp.dossiers.exposure')}: ${risk.exposure_amount} ${risk.currency}${reasons === '' ? '' : ` · ${reasons}`}`;
  }

  private async report(
    action: Promise<{ ok: boolean; errorKey: string | null }>,
    successKey: string | null,
  ): Promise<void> {
    const outcome = await action;
    if (outcome.ok) {
      if (successKey !== null) {
        this.message.success(this.translate.instant(successKey));
      }
    } else {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'tp.error.generic'));
    }
  }

  protected open(id: string): Promise<void> {
    return this.report(this.store.select(id), null);
  }

  protected previewYear(): Promise<void> {
    return this.report(this.store.previewFiscalYear(this.year()), null);
  }

  protected generateYear(): Promise<void> {
    return this.report(this.store.generateFiscalYear(this.year()), 'tp.message.dossierGenerated');
  }

  protected verify(dossier: TpDossier): Promise<void> {
    const note = this.note().trim();
    return this.report(
      this.store.verify(dossier.id, note === '' ? null : note),
      'tp.message.dossierVerified',
    );
  }

  protected download(
    dossier: TpDossier,
    format: TpExportFormat,
    section: TpExportSection,
  ): Promise<void> {
    return this.report(this.store.download(dossier, format, section), null);
  }
}
