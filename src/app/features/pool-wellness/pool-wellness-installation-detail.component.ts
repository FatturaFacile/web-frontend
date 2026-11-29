import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PwAsset, PwAssetPayload, PwInstallationPayload } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PoolAssetDrawerComponent } from './pool-asset-drawer.component';
import { PoolInstallationFormComponent } from './pool-installation-form.component';
import { PoolTagComponent } from './pool-status-tag.component';
import { PoolWellnessInstallationsStore, PoolWellnessLookupStore } from './pool-wellness.stores';
import {
  balanceStateColor,
  balanceStateIcon,
  complianceColor,
  complianceIcon,
  contractStatusColor,
  feedbackOf,
  formatReading,
  PwFeedback,
} from './pool-wellness.util';

/**
 * Installation file: the specification of the basin and its equipment, the technical room assets with their warranty and
 * maintenance state, the chemistry history and the contracts of the installation.
 */
@Component({
  selector: 'app-pool-wellness-installation-detail',
  imports: [
    DatePipe,
    DecimalPipe,
    NzAlertModule,
    NzButtonModule,
    NzDescriptionsModule,
    NzModalModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    PoolAssetDrawerComponent,
    PoolInstallationFormComponent,
    PoolTagComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [PoolWellnessInstallationsStore],
  styleUrl: './pool-wellness.scss',
  template: `
    @if (store.detail(); as installation) {
      <app-page-header
        [title]="installation.name"
        [subtitle]="'POOL.V.' + installation.installation_type | translate"
      ></app-page-header>
    } @else {
      <app-page-header
        [title]="'PAGE_TITLE.POOL_WELLNESS_INSTALLATION' | translate"
      ></app-page-header>
    }

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('POOL.UI.error.unknown' | translate)"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="detail-feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.text ?? (f.key | translate: f.params)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.detail(); as installation) {
        <div class="toolbar">
          <a nz-button routerLink="/pool-wellness/installations">
            <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
            {{ 'POOL.UI.action.backToList' | translate }}
          </a>
          <a
            nz-button
            data-test="open-calculator"
            routerLink="/pool-wellness/calculator"
            [queryParams]="{ installation: installation.id }"
          >
            {{ 'NAV.POOL_WELLNESS_CALCULATOR' | translate }}
          </a>
          <span class="spacer"></span>
          <button nz-button data-test="edit-installation" (click)="openForm()">
            {{ 'POOL.UI.action.edit' | translate }}
          </button>
          <button nz-button nzDanger data-test="delete-installation" (click)="deleteOpen.set(true)">
            {{ 'POOL.UI.action.delete' | translate }}
          </button>
        </div>

        <nz-tabs>
          <nz-tab [nzTitle]="'POOL.UI.detail.tabOverview' | translate">
            <nz-descriptions nzBordered nzSize="small" [nzColumn]="2" data-test="overview">
              <nz-descriptions-item [nzTitle]="'POOL.UI.field.customer' | translate">
                {{ installation.customer_name ?? '—' }}
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'POOL.UI.field.standardProfile' | translate">
                {{ 'POOL.V.' + installation.standard_profile | translate }}
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'POOL.UI.field.addressLine' | translate">
                {{ installation.address_line ?? '—' }}, {{ installation.postal_code ?? '' }}
                {{ installation.municipality ?? '' }}
                {{ installation.province_or_canton ?? '' }} ({{
                  'POOL.UI.country.' + installation.country | translate
                }})
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'POOL.UI.field.zone' | translate">
                {{ installation.zone ?? '—' }}
                @if (installation.crew_label) {
                  · {{ installation.crew_label }}
                }
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'POOL.UI.field.volume' | translate">
                {{ installation.volume_cubic_meters | number: '1.0-2' }}
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'POOL.UI.field.turnover' | translate">
                {{ installation.turnover_hours ?? '—' }}
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'POOL.UI.field.surface' | translate">
                {{ installation.surface_square_meters ?? '—' }}
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'POOL.UI.field.depth' | translate">
                {{ installation.min_depth_m ?? '—' }} / {{ installation.max_depth_m ?? '—' }}
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'POOL.UI.field.targetTemperature' | translate">
                {{ installation.target_water_temperature_celsius ?? '—' }}
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'POOL.UI.field.lining' | translate">
                {{
                  installation.lining_type
                    ? ('POOL.V.' + installation.lining_type | translate)
                    : '—'
                }}
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'POOL.UI.field.circulation' | translate">
                {{
                  installation.circulation_type
                    ? ('POOL.V.' + installation.circulation_type | translate)
                    : '—'
                }}
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'POOL.UI.field.disinfection' | translate">
                {{
                  installation.disinfection_system
                    ? ('POOL.V.' + installation.disinfection_system | translate)
                    : '—'
                }}
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'POOL.UI.field.spaFeatures' | translate">
                @for (feature of installation.spa_features; track feature) {
                  <nz-tag>{{ 'POOL.V.' + feature | translate }}</nz-tag>
                } @empty {
                  —
                }
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'POOL.UI.field.filter' | translate">
                {{
                  installation.filter_media
                    ? ('POOL.V.' + installation.filter_media | translate)
                    : '—'
                }}
                @if (installation.filter_diameter_mm) {
                  · {{ installation.filter_diameter_mm }} mm
                }
                @if (installation.filter_media_replacement_due) {
                  ·
                  {{
                    'POOL.UI.field.filterMediaDueShort'
                      | translate
                        : {
                            date:
                              (installation.filter_media_replacement_due | date: 'mediumDate') ??
                              '',
                          }
                  }}
                }
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'POOL.UI.field.pumpFlow' | translate">
                {{ installation.pump_flow_rate_m3h ?? '—' }}
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'POOL.UI.field.equipment' | translate" [nzSpan]="2">
                <nz-tag>{{
                  (installation.has_heat_pump
                    ? 'POOL.UI.field.hasHeatPump'
                    : 'POOL.UI.field.noHeatPump'
                  ) | translate
                }}</nz-tag>
                <nz-tag>{{
                  (installation.has_winter_cover
                    ? 'POOL.UI.field.hasWinterCover'
                    : 'POOL.UI.field.noWinterCover'
                  ) | translate
                }}</nz-tag>
                <nz-tag>{{
                  (installation.has_dosing_control_unit
                    ? 'POOL.UI.field.hasDosingUnit'
                    : 'POOL.UI.field.noDosingUnit'
                  ) | translate
                }}</nz-tag>
              </nz-descriptions-item>
              @if (installation.dosing_controller_metadata; as controller) {
                <nz-descriptions-item
                  [nzTitle]="'POOL.UI.installation.sectionController' | translate"
                  [nzSpan]="2"
                >
                  <span data-test="controller-metadata">
                    {{ controller.controller_model ?? '' }}
                    @if (controller.redox_probe) {
                      · {{ 'POOL.UI.field.redoxProbe' | translate }}: {{ controller.redox_probe }}
                    }
                    @if (controller.ph_probe) {
                      · {{ 'POOL.UI.field.phProbe' | translate }}: {{ controller.ph_probe }}
                    }
                    @if (controller.amperometric_probe) {
                      · {{ 'POOL.UI.field.amperometricProbe' | translate }}:
                      {{ controller.amperometric_probe }}
                    }
                    @if (controller.telemetry_endpoint) {
                      · {{ controller.telemetry_endpoint }}
                    }
                  </span>
                </nz-descriptions-item>
              }
              <nz-descriptions-item [nzTitle]="'POOL.UI.column.state' | translate">
                <app-pool-tag
                  [labelKey]="
                    installation.is_active ? 'POOL.UI.filter.active' : 'POOL.UI.filter.inactive'
                  "
                  [color]="installation.is_active ? 'green' : 'default'"
                  [icon]="installation.is_active ? 'fa-solid fa-circle-check' : 'fa-solid fa-ban'"
                ></app-pool-tag>
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'POOL.UI.column.lastLog' | translate">
                @if (installation.last_log; as log) {
                  <app-pool-tag
                    [value]="log.compliance_status"
                    [color]="complianceColor(log.compliance_status)"
                    [icon]="complianceIcon(log.compliance_status)"
                  ></app-pool-tag>
                  {{ log.logged_at | date: 'short' }}
                } @else {
                  —
                }
              </nz-descriptions-item>
              @if (installation.notes) {
                <nz-descriptions-item [nzTitle]="'POOL.UI.field.notes' | translate" [nzSpan]="2">
                  {{ installation.notes }}
                </nz-descriptions-item>
              }
            </nz-descriptions>
          </nz-tab>

          <nz-tab [nzTitle]="'POOL.UI.detail.tabAssets' | translate">
            <div class="toolbar">
              <span class="spacer"></span>
              <button nz-button nzType="primary" data-test="new-asset" (click)="openAsset(null)">
                {{ 'POOL.UI.asset.new' | translate }}
              </button>
            </div>
            <nz-table
              #assets
              nzSize="small"
              [nzData]="store.assets()"
              [nzShowPagination]="store.assets().length > 20"
              [nzNoResult]="'POOL.UI.empty.assets' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'POOL.UI.field.name' | translate }}</th>
                  <th>{{ 'POOL.UI.field.assetType' | translate }}</th>
                  <th>{{ 'POOL.UI.field.model' | translate }}</th>
                  <th>{{ 'POOL.UI.field.serialNumber' | translate }}</th>
                  <th>{{ 'POOL.UI.field.warranty' | translate }}</th>
                  <th>{{ 'POOL.UI.field.nextMaintenanceDue' | translate }}</th>
                  <th>{{ 'POOL.UI.field.replacementDueOn' | translate }}</th>
                  <th>
                    <span class="visually-hidden">{{ 'POOL.UI.column.actions' | translate }}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (asset of assets.data; track asset.id) {
                  <tr data-test="asset-row">
                    <td>{{ asset.name }}</td>
                    <td>{{ 'POOL.V.' + asset.asset_type | translate }}</td>
                    <td>{{ asset.manufacturer ?? '' }} {{ asset.model ?? '' }}</td>
                    <td>{{ asset.serial_number ?? '—' }}</td>
                    <td data-test="asset-warranty">
                      @if (asset.warranty_expires_on === null) {
                        —
                      } @else if (asset.warranty_active) {
                        <app-pool-tag
                          labelKey="POOL.UI.asset.warrantyActive"
                          color="green"
                          icon="fa-solid fa-shield-halved"
                        ></app-pool-tag>
                        <small class="hint">{{
                          asset.warranty_expires_on | date: 'mediumDate'
                        }}</small>
                      } @else {
                        <app-pool-tag
                          labelKey="POOL.UI.asset.warrantyExpired"
                          icon="fa-solid fa-shield"
                        ></app-pool-tag>
                        <small class="hint">{{
                          asset.warranty_expires_on | date: 'mediumDate'
                        }}</small>
                      }
                    </td>
                    <td>
                      {{
                        asset.next_maintenance_due
                          ? (asset.next_maintenance_due | date: 'mediumDate')
                          : '—'
                      }}
                      @if (asset.maintenance_overdue) {
                        <app-pool-tag
                          labelKey="POOL.UI.asset.maintenanceOverdue"
                          color="red"
                          icon="fa-solid fa-triangle-exclamation"
                        ></app-pool-tag>
                      }
                    </td>
                    <td>
                      {{
                        asset.replacement_due_on
                          ? (asset.replacement_due_on | date: 'mediumDate')
                          : '—'
                      }}
                    </td>
                    <td>
                      <button
                        nz-button
                        nzSize="small"
                        [attr.aria-label]="('POOL.UI.action.edit' | translate) + ' ' + asset.name"
                        (click)="openAsset(asset)"
                      >
                        {{ 'POOL.UI.action.edit' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        data-test="delete-asset"
                        [attr.aria-label]="('POOL.UI.action.delete' | translate) + ' ' + asset.name"
                        (click)="removeAsset(asset)"
                      >
                        {{ 'POOL.UI.action.delete' | translate }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>

          <nz-tab [nzTitle]="'POOL.UI.detail.tabChemistry' | translate">
            <nz-table
              #logs
              nzSize="small"
              [nzData]="store.logs()"
              [nzShowPagination]="store.logs().length > 20"
              [nzNoResult]="'POOL.UI.empty.logs' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'POOL.UI.column.loggedAt' | translate }}</th>
                  <th>{{ 'POOL.UI.column.source' | translate }}</th>
                  <th>{{ 'POOL.PARAM.ph' | translate }}</th>
                  <th>{{ 'POOL.PARAM.free_chlorine_mg_l' | translate }}</th>
                  <th>{{ 'POOL.UI.column.lsi' | translate }}</th>
                  <th>{{ 'POOL.UI.column.status' | translate }}</th>
                  <th>{{ 'POOL.UI.column.operator' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (log of logs.data; track log.id) {
                  <tr data-test="log-row">
                    <td>{{ log.logged_at | date: 'short' }}</td>
                    <td>{{ 'POOL.V.' + log.source | translate }}</td>
                    <td>{{ reading(log.readings['ph'], 2) }}</td>
                    <td>{{ reading(log.readings['free_chlorine_mg_l'], 2) }}</td>
                    <td>
                      {{ reading(log.lsi.value, 2) }}
                      @if (log.lsi.state) {
                        <app-pool-tag
                          [value]="log.lsi.state"
                          [color]="balanceColor(log.lsi.state)"
                          [icon]="balanceIcon(log.lsi.state)"
                        ></app-pool-tag>
                      }
                    </td>
                    <td>
                      <app-pool-tag
                        [value]="log.compliance_status"
                        [color]="complianceColor(log.compliance_status)"
                        [icon]="complianceIcon(log.compliance_status)"
                      ></app-pool-tag>
                    </td>
                    <td>{{ log.operator_name ?? '—' }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>

          <nz-tab [nzTitle]="'POOL.UI.detail.tabContracts' | translate">
            <nz-table
              #contracts
              nzSize="small"
              [nzData]="store.contracts()"
              [nzShowPagination]="false"
              [nzNoResult]="'POOL.UI.empty.contracts' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'POOL.UI.field.contractNumber' | translate }}</th>
                  <th>{{ 'POOL.UI.field.contractTier' | translate }}</th>
                  <th>{{ 'POOL.UI.field.seasonYear' | translate }}</th>
                  <th>{{ 'POOL.UI.column.period' | translate }}</th>
                  <th>{{ 'POOL.UI.field.priceNet' | translate }}</th>
                  <th>{{ 'POOL.UI.column.visits' | translate }}</th>
                  <th>{{ 'POOL.UI.column.status' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (contract of contracts.data; track contract.id) {
                  <tr data-test="contract-row">
                    <td>{{ contract.number }}</td>
                    <td>{{ 'POOL.V.' + contract.contract_tier | translate }}</td>
                    <td>{{ contract.season_year }}</td>
                    <td>
                      {{ contract.starts_on | date: 'mediumDate' }} –
                      {{ contract.ends_on | date: 'mediumDate' }}
                    </td>
                    <td>{{ contract.price_net | number: '1.2-2' }} {{ contract.currency }}</td>
                    <td>{{ contract.visits_completed }} / {{ contract.visits_planned }}</td>
                    <td>
                      <app-pool-tag
                        [value]="contract.status"
                        [color]="contractColor(contract.status)"
                      ></app-pool-tag>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <p>
              <a routerLink="/pool-wellness/contracts">{{
                'NAV.POOL_WELLNESS_CONTRACTS' | translate
              }}</a>
            </p>
          </nz-tab>
        </nz-tabs>

        <app-pool-installation-form
          [open]="formOpen()"
          [installation]="installation"
          [saving]="saving()"
          [feedback]="dialogError()"
          (save)="saveInstallation($event, installation.id)"
          (closed)="formOpen.set(false)"
        ></app-pool-installation-form>
        <app-pool-asset-drawer
          [open]="assetOpen()"
          [asset]="editingAsset()"
          [saving]="saving()"
          [feedback]="dialogError()"
          (save)="saveAsset($event, installation.id)"
          (closed)="assetOpen.set(false)"
        ></app-pool-asset-drawer>

        <nz-modal
          [nzVisible]="deleteOpen()"
          [nzTitle]="'POOL.UI.installation.deleteTitle' | translate"
          [nzOkText]="'POOL.UI.action.delete' | translate"
          [nzCancelText]="'POOL.UI.action.cancel' | translate"
          nzOkDanger
          (nzOnOk)="confirmDelete(installation.id)"
          (nzOnCancel)="deleteOpen.set(false)"
        >
          <ng-container *nzModalContent>
            <p data-test="delete-warning">
              {{ 'POOL.UI.installation.deleteBody' | translate: { name: installation.name } }}
            </p>
          </ng-container>
        </nz-modal>
      }
    </nz-spin>
  `,
})
export class PoolWellnessInstallationDetailComponent implements OnInit {
  protected readonly store = inject(PoolWellnessInstallationsStore);
  private readonly lookup = inject(PoolWellnessLookupStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly formOpen = signal(false);
  protected readonly assetOpen = signal(false);
  protected readonly deleteOpen = signal(false);
  protected readonly editingAsset = signal<PwAsset | null>(null);
  protected readonly saving = signal(false);
  protected readonly dialogError = signal<PwFeedback | null>(null);
  protected readonly feedback = signal<PwFeedback | null>(null);

  protected readonly complianceColor = complianceColor;
  protected readonly complianceIcon = complianceIcon;
  protected readonly contractColor = contractStatusColor;
  protected readonly balanceColor = balanceStateColor;
  protected readonly balanceIcon = balanceStateIcon;

  ngOnInit(): void {
    void this.lookup.load();
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = params.get('id');
      if (id !== null) {
        void this.store.open(id);
      }
    });
  }

  protected reading(value: number | null | undefined, decimals: number): string {
    return formatReading(value, decimals);
  }

  protected openForm(): void {
    this.dialogError.set(null);
    this.formOpen.set(true);
  }

  protected openAsset(asset: PwAsset | null): void {
    this.dialogError.set(null);
    this.editingAsset.set(asset);
    this.assetOpen.set(true);
  }

  protected async saveInstallation(payload: PwInstallationPayload, id: string): Promise<void> {
    this.saving.set(true);
    this.dialogError.set(null);
    const outcome = await this.store.save(payload, id);
    this.saving.set(false);
    if (outcome.ok) {
      this.formOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'POOL.UI.msg.installationSaved'));
      void this.lookup.refreshInstallations();
      return;
    }
    this.dialogError.set(feedbackOf(outcome, 'POOL.UI.msg.installationSaved'));
  }

  protected async saveAsset(payload: PwAssetPayload, installationId: string): Promise<void> {
    this.saving.set(true);
    this.dialogError.set(null);
    const outcome = await this.store.saveAsset(
      installationId,
      payload,
      this.editingAsset()?.id ?? null,
    );
    this.saving.set(false);
    if (outcome.ok) {
      this.assetOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'POOL.UI.msg.assetSaved'));
      return;
    }
    this.dialogError.set(feedbackOf(outcome, 'POOL.UI.msg.assetSaved'));
  }

  protected async removeAsset(asset: PwAsset): Promise<void> {
    const outcome = await this.store.removeAsset(asset.id);
    this.feedback.set(feedbackOf(outcome, 'POOL.UI.msg.assetDeleted'));
  }

  protected async confirmDelete(id: string): Promise<void> {
    const outcome = await this.store.remove(id);
    this.deleteOpen.set(false);
    if (outcome.ok) {
      void this.lookup.refreshInstallations();
      await this.router.navigate(['/pool-wellness/installations']);
      return;
    }
    this.feedback.set(feedbackOf(outcome, 'POOL.UI.msg.installationDeleted'));
  }
}
