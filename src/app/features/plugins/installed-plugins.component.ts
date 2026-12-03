import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import {
  I18nService,
  PlgCatalogPlugin,
  PlgInstalledPlugin,
  PlgSettings,
  PluginsApiService,
} from '@core';
import { ModalComponent, PageHeaderComponent, ToastService, TranslatePipe } from '@shared';
import { PluginDynamicConfigComponent } from './plugin-dynamic-config.component';
import { PluginHealthMonitorComponent } from './plugin-health-monitor.component';
import {
  PlgReviewResult,
  PluginPermissionReviewModalComponent,
} from './plugin-permission-review-modal.component';
import { InstalledPluginsStore } from './plugins.stores';
import { circuitKey, errorText, failureOf, healthColor, PlgOutcome } from './plugins.util';

/**
 * The plugins installed by the company: version and update flag, circuit breaker health, the enable switch and the actions: configure (the dynamic settings
 * form), monitor (health and execution audit) and upgrade (the permission review again, with the new consent).
 */
@Component({
  selector: 'app-installed-plugins',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ModalComponent,
    NzAlertModule,
    NzButtonModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    PluginDynamicConfigComponent,
    PluginHealthMonitorComponent,
    PluginPermissionReviewModalComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [InstalledPluginsStore],
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.PLUGINS_INSTALLED' | translate"
      [subtitle]="'PLUGINS.INST.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as failure) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="'PLUGINS.INST.load_error' | translate"
        [nzDescription]="describe(failure)"
      />
    }

    <nz-table
      #table
      data-test="installed-table"
      [nzData]="store.items()"
      [nzLoading]="store.loading()"
      [nzShowPagination]="false"
      [nzNoResult]="emptyTemplate"
    >
      <thead>
        <tr>
          <th>{{ 'PLUGINS.INST.col_plugin' | translate }}</th>
          <th>{{ 'PLUGINS.INST.col_version' | translate }}</th>
          <th>{{ 'PLUGINS.INST.col_health' | translate }}</th>
          <th>{{ 'PLUGINS.INST.col_enabled' | translate }}</th>
          <th>{{ 'PLUGINS.INST.col_actions' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (plugin of table.data; track plugin.id) {
          <tr [attr.data-test]="'installed-' + plugin.plugin_id">
            <td>
              <strong>{{ plugin.name ?? plugin.plugin_id }}</strong>
              @if (plugin.is_verified) {
                <nz-tag nzColor="blue">{{ 'PLUGINS.CAT.verified' | translate }}</nz-tag>
              }
              <div class="id">
                <code>{{ plugin.plugin_id }}</code>
              </div>
            </td>
            <td>
              <nz-tag data-test="version-tag">{{ plugin.installed_version }}</nz-tag>
              @if (plugin.update_available) {
                <nz-tag nzColor="orange" data-test="update-badge">
                  {{ 'PLUGINS.CAT.update_available' | translate }}
                </nz-tag>
              }
            </td>
            <td>
              <nz-tag
                data-test="health-tag"
                [attr.data-health]="plugin.health"
                [nzColor]="color(plugin.health)"
              >
                {{ stateKey(plugin) | translate }}
              </nz-tag>
            </td>
            <td>
              <nz-switch
                data-test="enabled-switch"
                [ngModel]="plugin.is_enabled"
                [nzLoading]="store.busyId() === plugin.id"
                (ngModelChange)="toggle(plugin, $event)"
              />
            </td>
            <td class="actions">
              <button nz-button type="button" data-test="configure" (click)="openConfig(plugin)">
                {{ 'PLUGINS.INST.configure' | translate }}
              </button>
              <button nz-button type="button" data-test="monitor" (click)="openMonitor(plugin)">
                {{ 'PLUGINS.INST.monitor' | translate }}
              </button>
              @if (plugin.update_available) {
                <button
                  nz-button
                  nzType="primary"
                  type="button"
                  data-test="upgrade"
                  (click)="startUpgrade(plugin)"
                >
                  {{
                    'PLUGINS.INST.upgrade' | translate: { version: plugin.catalog_version ?? '' }
                  }}
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <ng-template #emptyTemplate>
      <p data-test="empty">{{ 'PLUGINS.INST.empty' | translate }}</p>
      <a nz-button nzType="primary" routerLink="/plugins">{{
        'PLUGINS.INST.open_catalog' | translate
      }}</a>
    </ng-template>

    <app-modal [(open)]="configOpen" [heading]="configTarget()?.name ?? ''" placement="end">
      @if (configTarget(); as plugin) {
        @if (configError(); as message) {
          <nz-alert
            class="feedback"
            data-test="config-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="message"
          />
        }
        <app-plugin-dynamic-config
          [schema]="plugin.config_schema"
          [i18nPrefix]="plugin.i18n_prefix"
          [initial]="plugin.settings"
          [busy]="store.busyId() === plugin.id"
          (submitted)="saveSettings($event)"
        />
      }
    </app-modal>

    <app-modal [(open)]="monitorOpen" [heading]="monitorTarget()?.name ?? ''" placement="end">
      @if (monitorTarget(); as plugin) {
        <app-plugin-health-monitor
          [plugin]="plugin"
          (enabledChange)="toggle(plugin, $event)"
          (resetRequested)="reset(plugin)"
        />
      }
    </app-modal>

    <app-plugin-permission-review-modal
      [(open)]="reviewOpen"
      mode="upgrade"
      [plugin]="reviewPlugin()"
      [installedVersion]="upgradeTarget()?.installed_version ?? null"
      [currentSettings]="upgradeTarget()?.settings ?? {}"
      [busy]="reviewBusy()"
      [error]="reviewError()"
      (confirmed)="onUpgradeConfirmed($event)"
    />
  `,
  styles: `
    .feedback {
      margin-bottom: 16px;
    }

    .id {
      color: var(--ff-color-text-muted, #6b7280);
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
  `,
})
export class InstalledPluginsComponent implements OnInit {
  protected readonly store = inject(InstalledPluginsStore);
  private readonly api = inject(PluginsApiService);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);

  protected readonly color = healthColor;

  protected readonly configOpen = signal(false);
  protected readonly configTarget = signal<PlgInstalledPlugin | null>(null);
  protected readonly configError = signal<string | null>(null);
  protected readonly monitorOpen = signal(false);
  protected readonly monitorTarget = signal<PlgInstalledPlugin | null>(null);
  protected readonly reviewOpen = signal(false);
  protected readonly reviewPlugin = signal<PlgCatalogPlugin | null>(null);
  protected readonly upgradeTarget = signal<PlgInstalledPlugin | null>(null);
  protected readonly reviewBusy = signal(false);
  protected readonly reviewError = signal<string | null>(null);

  ngOnInit(): void {
    void this.store.load();
  }

  protected stateKey(plugin: PlgInstalledPlugin): string {
    return circuitKey(plugin.circuit_breaker_state);
  }

  protected describe(failure: PlgOutcome): string {
    return errorText(failure, (key, params) => this.i18n.translate(key, params));
  }

  /** The row as the store holds it now: the drawers open on a copy that the writes refresh. */
  private current(id: string): PlgInstalledPlugin | null {
    return this.store.items().find((item) => item.id === id) ?? null;
  }

  protected openConfig(plugin: PlgInstalledPlugin): void {
    this.configTarget.set(plugin);
    this.configError.set(null);
    this.configOpen.set(true);
  }

  protected openMonitor(plugin: PlgInstalledPlugin): void {
    this.monitorTarget.set(plugin);
    this.monitorOpen.set(true);
  }

  protected async saveSettings(settings: PlgSettings): Promise<void> {
    const target = this.configTarget();

    if (!target) {
      return;
    }

    this.configError.set(null);
    const outcome = await this.store.configure(target.id, settings);

    if (!outcome.ok) {
      this.configError.set(this.describe(outcome));
      return;
    }

    this.configOpen.set(false);
    this.toast.show(this.i18n.translate('PLUGINS.MSG.configured'), { tone: 'success' });
  }

  protected async toggle(plugin: PlgInstalledPlugin, enabled: boolean): Promise<void> {
    const outcome = await this.store.setEnabled(plugin.id, enabled);
    this.refreshMonitor(plugin.id);
    this.report(outcome, enabled ? 'PLUGINS.MSG.enabled' : 'PLUGINS.MSG.disabled');
  }

  protected async reset(plugin: PlgInstalledPlugin): Promise<void> {
    const outcome = await this.store.resetCircuitBreaker(plugin.id);
    this.refreshMonitor(plugin.id);
    this.report(outcome, 'PLUGINS.MSG.circuit_reset');
  }

  private refreshMonitor(id: string): void {
    if (this.monitorTarget()?.id === id) {
      this.monitorTarget.set(this.current(id));
    }
  }

  private report(outcome: PlgOutcome, successKey: string): void {
    this.toast.show(outcome.ok ? this.i18n.translate(successKey) : this.describe(outcome), {
      tone: outcome.ok ? 'success' : 'danger',
    });
  }

  protected async startUpgrade(plugin: PlgInstalledPlugin): Promise<void> {
    try {
      const response = await firstValueFrom(this.api.getCatalogPlugin(plugin.plugin_id));
      this.upgradeTarget.set(plugin);
      this.reviewPlugin.set(response.data);
      this.reviewError.set(null);
      this.reviewOpen.set(true);
    } catch (error) {
      this.toast.show(this.describe(failureOf(error)), { tone: 'danger' });
    }
  }

  protected async onUpgradeConfirmed(result: PlgReviewResult): Promise<void> {
    const target = this.upgradeTarget();

    if (!target) {
      return;
    }

    this.reviewBusy.set(true);
    this.reviewError.set(null);
    const outcome = await this.store.upgrade(target.id, {
      ...result.consent,
      accept_breaking: result.acceptBreaking,
      settings: result.settings,
    });
    this.reviewBusy.set(false);

    if (!outcome.ok) {
      this.reviewError.set(this.describe(outcome));
      return;
    }

    this.reviewOpen.set(false);
    this.toast.show(this.i18n.translate('PLUGINS.MSG.upgraded'), { tone: 'success' });
  }
}
