import { Component, computed, inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { IP_TAX_REGIMES, IpDossierStatus, IpRecaptureStatus, PermissionsService } from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import {
  INTELLECTUAL_PROPERTY_MODULE,
  nexusColor,
  ratioToPercent,
} from './intellectual-property.util';
import { PatentBoxOverrides, PatentBoxStore } from './patent-box.store';

const RECAPTURE_COLOR: Record<IpRecaptureStatus, string> = {
  ACCUMULATING: 'blue',
  UNLOCKED: 'green',
  EXPIRED: 'default',
};

const DOSSIER_COLOR: Record<IpDossierStatus, string> = {
  NOT_STARTED: 'default',
  IN_PROGRESS: 'blue',
  READY_FOR_TIMESTAMP: 'orange',
  TIMESTAMPED_ARCHIVED: 'green',
};

/**
 * Patent Box compliance cockpit (Mod 384): R&D cost buckets with the OECD nexus gauge, the Swiss relief calculator or the Italian
 * 110% super deduction with its 8-year recapture tracker, the saved ledgers and the penalty protection dossier with its timestamp seal.
 */
@Component({
  selector: 'app-ip-patent-box',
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
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [PatentBoxStore],
  styleUrl: './ip-forms.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.INTELLECTUAL_PROPERTY_PATENT_BOX' | translate"
    ></app-page-header>

    <nz-card
      nzSize="small"
      class="block"
      [nzTitle]="'intellectualProperty.patentBox.cockpit' | translate"
    >
      <div class="grid wide">
        <label class="field" for="ippb-family">
          <span>{{ 'intellectualProperty.field.family' | translate }}</span>
          <nz-select
            nzId="ippb-family"
            nzShowSearch
            nzAllowClear
            [ngModel]="store.familyId()"
            (ngModelChange)="store.setScope({ familyId: $event ?? null })"
          >
            @for (family of store.families(); track family.id) {
              <nz-option
                [nzValue]="family.id"
                [nzLabel]="family.code + ' ' + family.title"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="ippb-year">
          <span>{{ 'intellectualProperty.field.fiscalYear' | translate }}</span>
          <nz-input-number
            nzId="ippb-year"
            [nzMin]="2000"
            [nzMax]="2100"
            [ngModel]="store.fiscalYear()"
            (ngModelChange)="store.setScope({ fiscalYear: $event ?? store.fiscalYear() })"
          ></nz-input-number>
        </label>
        <label class="field" for="ippb-regime">
          <span>{{ 'intellectualProperty.field.taxRegime' | translate }}</span>
          <nz-select
            nzId="ippb-regime"
            [ngModel]="store.regime()"
            (ngModelChange)="store.setScope({ regime: $event })"
          >
            @for (item of regimes; track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'intellectualProperty.taxRegime.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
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
        <div class="section-title">{{ 'intellectualProperty.patentBox.buckets' | translate }}</div>
        <p class="muted">{{ 'intellectualProperty.patentBox.bucketsHint' | translate }}</p>
        <div class="cockpit">
          <div class="grid wide">
            @for (bucket of buckets; track bucket.key) {
              <label class="field" [for]="'ippb-' + bucket.key">
                <span>{{
                  'intellectualProperty.patentBox.bucket.' + bucket.letter | translate
                }}</span>
                <nz-input-number
                  [nzId]="'ippb-' + bucket.key"
                  [nzMin]="0"
                  [nzPlaceHolder]="placeholder(bucket.key)"
                  [ngModel]="store.overrides()[bucket.key]"
                  (ngModelChange)="setOverride(bucket.key, $event)"
                ></nz-input-number>
              </label>
            }
            <label class="field" for="ippb-income">
              <span>{{ 'intellectualProperty.field.eligibleIncome' | translate }}</span>
              <nz-input-number
                nzId="ippb-income"
                [nzMin]="0"
                [nzPlaceHolder]="store.result()?.eligible_ip_gross_income?.toString() ?? ''"
                [ngModel]="store.overrides().eligible_ip_gross_income"
                (ngModelChange)="store.setOverride({ eligible_ip_gross_income: $event ?? null })"
              ></nz-input-number>
            </label>
            <label class="field" for="ippb-profit">
              <span>{{ 'intellectualProperty.field.eligibleProfit' | translate }}</span>
              <nz-input-number
                nzId="ippb-profit"
                [nzMin]="0"
                [nzPlaceHolder]="store.result()?.eligible_ip_net_profit?.toString() ?? ''"
                [ngModel]="store.overrides().eligible_ip_net_profit"
                (ngModelChange)="store.setOverride({ eligible_ip_net_profit: $event ?? null })"
              ></nz-input-number>
            </label>
            @if (store.isSwiss()) {
              <label class="field" for="ippb-relief">
                <span>{{ 'intellectualProperty.field.reliefPercentage' | translate }}</span>
                <nz-input-number
                  nzId="ippb-relief"
                  [nzMin]="0"
                  [nzMax]="maxRelief()"
                  [ngModel]="store.overrides().ch_cantonal_relief_percentage"
                  (ngModelChange)="
                    store.setOverride({ ch_cantonal_relief_percentage: $event ?? null })
                  "
                ></nz-input-number>
                <small class="muted">{{
                  'intellectualProperty.patentBox.reliefCap' | translate: { max: maxRelief() }
                }}</small>
              </label>
            }
          </div>
          <div class="gauge">
            <nz-progress
              nzType="dashboard"
              [nzPercent]="percent()"
              [nzStrokeColor]="color()"
              [nzFormat]="format"
            ></nz-progress>
            <strong>{{ 'intellectualProperty.patentBox.nexus' | translate }}</strong>
            <small class="muted">{{
              'intellectualProperty.patentBox.nexusFormula' | translate
            }}</small>
          </div>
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
              [disabled]="!store.result() || store.saving()"
              (click)="store.saveLedger()"
            >
              {{ 'intellectualProperty.action.saveLedger' | translate }}
            </button>
          }
        </div>

        @if (store.result(); as result) {
          <div class="summary">
            <div class="cell strong">
              <span>{{ 'intellectualProperty.patentBox.taxSaving' | translate }}</span>
              <strong>{{ result.estimated_tax_saving_amount | money: result.currency }}</strong>
            </div>
            <div class="cell">
              <span>{{ 'intellectualProperty.field.eligibleIncome' | translate }}</span>
              <strong>{{ result.eligible_ip_gross_income | money: result.currency }}</strong>
            </div>
            <div class="cell">
              <span>{{ 'intellectualProperty.field.eligibleProfit' | translate }}</span>
              <strong>{{ result.eligible_ip_net_profit | money: result.currency }}</strong>
            </div>
          </div>

          @if (result.ch; as ch) {
            <div class="section-title">
              {{ 'intellectualProperty.patentBox.swiss' | translate }}
            </div>
            <div class="summary">
              <div class="cell">
                <span>{{ 'intellectualProperty.patentBox.qualifyingProfit' | translate }}</span>
                <strong>{{ ch.nexus_qualifying_profit | money: result.currency }}</strong>
              </div>
              <div class="cell">
                <span>{{ 'intellectualProperty.patentBox.reliefApplied' | translate }}</span>
                <strong>{{ ch.relief_pct }}%</strong>
              </div>
              <div class="cell">
                <span>{{ 'intellectualProperty.patentBox.exemptIncome' | translate }}</span>
                <strong>{{ ch.tax_exempt_ip_income | money: result.currency }}</strong>
              </div>
              <div class="cell">
                <span>{{ 'intellectualProperty.patentBox.rdDeductionTotal' | translate }}</span>
                <strong>{{ ch.rd_super_deduction_total | money: result.currency }}</strong>
              </div>
              <div class="cell">
                <span>{{ 'intellectualProperty.patentBox.rdDeductionExtra' | translate }}</span>
                <strong>{{ ch.rd_super_deduction_extra | money: result.currency }}</strong>
              </div>
            </div>
          }

          @if (result.it; as it) {
            <div class="section-title">
              {{ 'intellectualProperty.patentBox.italian' | translate }}
            </div>
            <div class="summary">
              <div class="cell">
                <span>{{ 'intellectualProperty.patentBox.unlockedCosts' | translate }}</span>
                <strong>{{ it.unlocked_costs | money: result.currency }}</strong>
              </div>
              <div class="cell strong">
                <span>{{ 'intellectualProperty.patentBox.superDeduction' | translate }}</span>
                <strong>{{ it.super_deduction_amount | money: result.currency }}</strong>
              </div>
              <div class="cell">
                <span>{{ 'intellectualProperty.patentBox.accumulatingCosts' | translate }}</span>
                <strong>{{ it.accumulating_costs | money: result.currency }}</strong>
              </div>
              <div class="cell">
                <span>{{ 'intellectualProperty.patentBox.expiredCosts' | translate }}</span>
                <strong>{{ it.expired_costs | money: result.currency }}</strong>
              </div>
            </div>
            <div class="section-title">
              {{ 'intellectualProperty.patentBox.recapture' | translate }}
            </div>
            <nz-table nzSize="small" [nzData]="it.tracking" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th scope="col">{{ 'intellectualProperty.field.fiscalYear' | translate }}</th>
                  <th scope="col" class="num">
                    {{ 'intellectualProperty.patentBox.qualifyingCosts' | translate }}
                  </th>
                  <th scope="col">{{ 'intellectualProperty.column.status' | translate }}</th>
                  <th scope="col">{{ 'intellectualProperty.patentBox.unlockYear' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of it.tracking; track row.fiscal_year) {
                  <tr>
                    <td>{{ row.fiscal_year }}</td>
                    <td class="num">{{ row.qualifying_costs | money: result.currency }}</td>
                    <td>
                      <nz-tag [nzColor]="recaptureColor(row.status)">{{
                        'intellectualProperty.recapture.' + row.status | translate
                      }}</nz-tag>
                    </td>
                    <td>{{ row.unlock_year ?? '' }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
        } @else if (!store.loading()) {
          <nz-empty
            [nzNotFoundContent]="'intellectualProperty.patentBox.pickFamily' | translate"
          ></nz-empty>
        }
      </nz-spin>
    </nz-card>

    <nz-card
      nzSize="small"
      class="block"
      [nzTitle]="'intellectualProperty.patentBox.ledgers' | translate"
    >
      <nz-table #table nzSize="small" [nzData]="store.ledgers()" [nzPageSize]="10">
        <thead>
          <tr>
            <th scope="col">{{ 'intellectualProperty.field.family' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.field.fiscalYear' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.field.taxRegime' | translate }}</th>
            <th scope="col" class="num">
              {{ 'intellectualProperty.patentBox.nexus' | translate }}
            </th>
            <th scope="col" class="num">
              {{ 'intellectualProperty.patentBox.taxSaving' | translate }}
            </th>
            <th scope="col">{{ 'intellectualProperty.patentBox.dossier' | translate }}</th>
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr>
              <th scope="row">{{ row.family?.code }}</th>
              <td>{{ row.fiscal_year }}</td>
              <td>{{ 'intellectualProperty.taxRegime.' + row.tax_regime | translate }}</td>
              <td class="num">{{ percentOf(row.oecd_nexus_ratio) }}%</td>
              <td class="num">{{ row.estimated_tax_saving_amount | money: row.currency }}</td>
              <td>
                <nz-tag [nzColor]="dossierColor(row.penalty_protection_dossier_status)">{{
                  'intellectualProperty.dossierStatus.' + row.penalty_protection_dossier_status
                    | translate
                }}</nz-tag>
              </td>
              <td class="actions">
                <button nz-button nzSize="small" type="button" (click)="store.openLedger(row.id)">
                  {{ 'intellectualProperty.action.open' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (store.ledgers().length === 0) {
        <nz-empty
          [nzNotFoundContent]="'intellectualProperty.patentBox.noLedgers' | translate"
        ></nz-empty>
      }
    </nz-card>

    @if (store.ledger(); as ledger) {
      <nz-card
        nzSize="small"
        class="block"
        [nzTitle]="'intellectualProperty.patentBox.dossier' | translate"
      >
        <div class="summary">
          <div class="cell">
            <span>{{ 'intellectualProperty.field.family' | translate }}</span>
            <strong>{{ ledger.family?.code }} {{ ledger.fiscal_year }}</strong>
          </div>
          <div class="cell">
            <span>{{ 'intellectualProperty.column.status' | translate }}</span>
            <nz-tag [nzColor]="dossierColor(ledger.penalty_protection_dossier_status)">{{
              'intellectualProperty.dossierStatus.' + ledger.penalty_protection_dossier_status
                | translate
            }}</nz-tag>
          </div>
          @if (ledger.digital_timestamp_hash) {
            <div class="cell span-all">
              <span>{{ 'intellectualProperty.patentBox.hash' | translate }} (SHA-256)</span>
              <code class="hash">{{ ledger.digital_timestamp_hash }}</code>
            </div>
            <div class="cell">
              <span>{{ 'intellectualProperty.patentBox.timestampAt' | translate }}</span>
              <strong>{{ ledger.digital_timestamp_at ?? '' }}</strong>
            </div>
            <div class="cell">
              <span>{{ 'intellectualProperty.patentBox.provider' | translate }}</span>
              <strong>{{ ledger.digital_timestamp_provider ?? '' }}</strong>
            </div>
            @if (ledger.penalty_protection_dossier_status === 'TIMESTAMPED_ARCHIVED') {
              <div class="cell">
                <span>{{ 'intellectualProperty.patentBox.stampKind' | translate }}</span>
                <nz-tag [nzColor]="ledger.digital_timestamp_qualified ? 'green' : 'orange'">{{
                  (ledger.digital_timestamp_qualified
                    ? 'intellectualProperty.patentBox.stampQualified'
                    : 'intellectualProperty.patentBox.stampLocal'
                  ) | translate
                }}</nz-tag>
              </div>
            }
          }
        </div>
        @if (
          ledger.penalty_protection_dossier_status === 'TIMESTAMPED_ARCHIVED' &&
          !ledger.digital_timestamp_qualified
        ) {
          <nz-alert
            class="feedback"
            nzType="warning"
            nzShowIcon
            [nzMessage]="'intellectualProperty.patentBox.stampLocalHint' | translate"
          ></nz-alert>
        }
        @if (store.verification(); as check) {
          <nz-alert
            class="feedback"
            nzShowIcon
            [nzType]="check.valid ? 'success' : 'error'"
            [nzMessage]="
              (check.valid
                ? 'intellectualProperty.patentBox.verifyOk'
                : 'intellectualProperty.patentBox.verifyFailed'
              ) | translate
            "
          ></nz-alert>
        }
        <div class="footer">
          <button nz-button type="button" (click)="store.closeLedger()">
            {{ 'intellectualProperty.action.close' | translate }}
          </button>
          <button nz-button type="button" (click)="store.verifyDossier()">
            {{ 'intellectualProperty.action.verify' | translate }}
          </button>
          @if (canWrite && ledger.penalty_protection_dossier_status !== 'TIMESTAMPED_ARCHIVED') {
            <button
              nz-button
              type="button"
              [disabled]="store.saving()"
              (click)="store.generateDossier(false)"
            >
              {{ 'intellectualProperty.action.generateDossier' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              type="button"
              [disabled]="
                store.saving() || ledger.penalty_protection_dossier_status !== 'READY_FOR_TIMESTAMP'
              "
              (click)="store.sealDossier()"
            >
              {{ 'intellectualProperty.action.sealDossier' | translate }}
            </button>
          }
        </div>
      </nz-card>
    }
  `,
  styles: `
    .cockpit {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 220px;
      gap: 16px;
      align-items: start;
    }

    .gauge {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
    }

    .hash {
      display: block;
      overflow-wrap: anywhere;
      font-size: 12px;
    }

    @media (max-width: 800px) {
      .cockpit {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class PatentBoxComponent implements OnInit, OnDestroy {
  readonly store = inject(PatentBoxStore);

  readonly canWrite = inject(PermissionsService).canWrite(INTELLECTUAL_PROPERTY_MODULE);
  readonly regimes = IP_TAX_REGIMES;
  readonly buckets: { key: keyof PatentBoxOverrides; letter: string }[] = [
    { key: 'qualifying_rd_internal_costs', letter: 'a' },
    { key: 'qualifying_rd_unrelated_outsourced_costs', letter: 'b' },
    { key: 'non_qualifying_related_party_rd_costs', letter: 'c' },
    { key: 'ip_acquisition_costs', letter: 'd' },
  ];
  readonly percentOf = ratioToPercent;
  readonly recaptureColor = (status: IpRecaptureStatus): string => RECAPTURE_COLOR[status];
  readonly dossierColor = (status: IpDossierStatus): string => DOSSIER_COLOR[status];
  readonly format = (percent: number): string => `${percent}%`;

  readonly percent = computed(() => ratioToPercent(this.store.liveNexus()));
  readonly color = computed(() => nexusColor(this.store.liveNexus()));
  readonly maxRelief = computed(() => this.store.parameters()?.ch_max_relief_pct ?? 90);

  ngOnInit(): void {
    void this.store.init();
  }

  ngOnDestroy(): void {
    this.store.dispose();
  }

  setOverride(key: keyof PatentBoxOverrides, value: number | null): void {
    this.store.setOverride({ [key]: value ?? null });
  }

  /** The automatic value of a bucket, shown while the field is empty. */
  placeholder(key: keyof PatentBoxOverrides): string {
    const costs = this.store.result()?.costs;
    const value = costs ? (costs as unknown as Record<string, number>)[key] : undefined;
    return value === undefined ? '' : String(value);
  }
}
