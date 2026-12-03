import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  I18nService,
  PLG_CATEGORIES,
  PlgCatalogPlugin,
  PlgCategory,
  PluginsApiService,
} from '@core';
import { ModalComponent, PageHeaderComponent, ToastService, TranslatePipe } from '@shared';
import { firstValueFrom } from 'rxjs';
import {
  PlgReviewMode,
  PlgReviewResult,
  PluginPermissionReviewModalComponent,
} from './plugin-permission-review-modal.component';
import { InstalledPluginsStore, PluginsCatalogStore } from './plugins.stores';
import {
  categoryKey,
  errorText,
  extensionKey,
  hookKey,
  permissionKey,
  riskColor,
  riskKey,
  slotKey,
} from './plugins.util';

type InstalledFilter = '' | 'yes' | 'no';

/**
 * The marketplace: a searchable catalog of signed plugins with category tabs, verified badge, SemVer tag and the installed / update available state of the
 * company. The detail drawer shows the README, the author, the license, the compatible core versions, the requested permissions, the outbound domains and
 * the extension points; installing or upgrading goes through the permission review, which asks for the explicit consent of the administrator.
 */
@Component({
  selector: 'app-marketplace-catalog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ModalComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputModule,
    NzPaginationModule,
    NzRadioModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTagModule,
    PageHeaderComponent,
    PluginPermissionReviewModalComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [PluginsCatalogStore, InstalledPluginsStore],
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.PLUGINS_CATALOG' | translate"
      [subtitle]="'PLUGINS.CAT.subtitle' | translate"
    ></app-page-header>

    <div class="toolbar" data-test="toolbar">
      <input
        nz-input
        class="search"
        type="search"
        data-test="search"
        [ngModel]="searchText()"
        (ngModelChange)="onSearch($event)"
        [placeholder]="'PLUGINS.CAT.search_placeholder' | translate"
      />
      <nz-select
        class="installed-filter"
        data-test="installed-filter"
        [ngModel]="installedFilter()"
        (ngModelChange)="onInstalled($event)"
        [nzPlaceHolder]="'PLUGINS.CAT.filter_installed' | translate"
      >
        <nz-option nzValue="" [nzLabel]="'PLUGINS.CAT.installed_any' | translate" />
        <nz-option nzValue="yes" [nzLabel]="'PLUGINS.CAT.installed_yes' | translate" />
        <nz-option nzValue="no" [nzLabel]="'PLUGINS.CAT.installed_no' | translate" />
      </nz-select>
      <label class="verified-only">
        <nz-switch
          data-test="verified-only"
          [ngModel]="store.filters().verified === true"
          (ngModelChange)="onVerified($event)"
        />
        {{ 'PLUGINS.CAT.filter_verified' | translate }}
      </label>
      <a nz-button routerLink="/plugins/installed" data-test="open-installed">
        {{ 'NAV.PLUGINS_INSTALLED' | translate }}
      </a>
    </div>

    <nz-radio-group
      class="tabs"
      data-test="category-tabs"
      nzButtonStyle="solid"
      [ngModel]="store.filters().category ?? ''"
      (ngModelChange)="onCategory($event)"
    >
      <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
      <label nz-radio-button nzValue="">{{ 'PLUGINS.CAT.tab_all' | translate }}</label>
      @for (category of categories; track category) {
        <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
        <label nz-radio-button [nzValue]="category" [attr.data-test]="'tab-' + category">{{
          categoryLabel(category) | translate
        }}</label>
      }
    </nz-radio-group>

    @if (store.error(); as failure) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="'PLUGINS.CAT.load_error' | translate"
        [nzDescription]="describe(failure)"
      />
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.items().length === 0 && !store.loading() && !store.error()) {
        <nz-empty data-test="empty" [nzNotFoundContent]="'PLUGINS.CAT.empty' | translate" />
      }

      <div class="grid" data-test="catalog-grid">
        @for (plugin of store.items(); track plugin.plugin_id) {
          <nz-card class="plugin-card" [attr.data-test]="'plugin-' + plugin.plugin_id">
            <h3 class="name">{{ plugin.name }}</h3>
            <div class="tags">
              @if (plugin.is_verified) {
                <nz-tag nzColor="blue" data-test="verified-badge">
                  <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
                  {{ 'PLUGINS.CAT.verified' | translate }}
                </nz-tag>
              } @else {
                <nz-tag data-test="community-badge">{{
                  'PLUGINS.CAT.community' | translate
                }}</nz-tag>
              }
              <nz-tag data-test="version-tag">
                {{ 'PLUGINS.CAT.version' | translate: { version: plugin.version } }}
              </nz-tag>
              <nz-tag>{{ categoryLabel(plugin.category) | translate }}</nz-tag>
              @if (plugin.installed) {
                <nz-tag nzColor="green" data-test="installed-badge">
                  {{ 'PLUGINS.CAT.installed' | translate }}
                </nz-tag>
              }
              @if (plugin.update_available) {
                <nz-tag nzColor="orange" data-test="update-badge">
                  {{ 'PLUGINS.CAT.update_available' | translate }}
                </nz-tag>
              }
            </div>
            <p class="author">
              {{ 'PLUGINS.CAT.by_author' | translate: { author: plugin.author } }}
            </p>
            <p class="description">{{ plugin.description }}</p>
            <div class="actions">
              <button nz-button type="button" data-test="details" (click)="openDetail(plugin)">
                {{ 'PLUGINS.CAT.details' | translate }}
              </button>
              @if (!plugin.installed) {
                <button
                  nz-button
                  nzType="primary"
                  type="button"
                  data-test="install"
                  (click)="startReview(plugin, 'install')"
                >
                  {{ 'PLUGINS.CAT.install' | translate }}
                </button>
              } @else if (plugin.update_available) {
                <button
                  nz-button
                  nzType="primary"
                  type="button"
                  data-test="upgrade"
                  (click)="startReview(plugin, 'upgrade')"
                >
                  {{ 'PLUGINS.CAT.upgrade' | translate }}
                </button>
              }
            </div>
          </nz-card>
        }
      </div>
    </nz-spin>

    <nz-pagination
      class="pagination"
      data-test="pagination"
      [nzHideOnSinglePage]="true"
      [nzTotal]="store.total()"
      [nzPageIndex]="store.page()"
      [nzPageSize]="store.pageSize()"
      (nzPageIndexChange)="store.setFilters({ page: $event })"
    />

    <app-modal [(open)]="detailOpen" [heading]="detail()?.name ?? ''" placement="end">
      @if (detail(); as plugin) {
        <article class="detail" data-test="detail">
          <p>{{ plugin.description }}</p>
          <dl>
            <dt>{{ 'PLUGINS.DETAIL.author' | translate }}</dt>
            <dd>{{ plugin.author }}</dd>
            <dt>{{ 'PLUGINS.DETAIL.license' | translate }}</dt>
            <dd data-test="license">{{ plugin.license }}</dd>
            <dt>{{ 'PLUGINS.DETAIL.core_range' | translate }}</dt>
            <dd>
              {{
                'PLUGINS.DETAIL.core_range_value'
                  | translate: { min: plugin.min_core_version, max: plugin.max_core_version ?? '∞' }
              }}
            </dd>
            <dt>{{ 'PLUGINS.DETAIL.checksum' | translate }}</dt>
            <dd>
              <code>{{ plugin.package_sha256 }}</code>
            </dd>
            <dt>{{ 'PLUGINS.DETAIL.signing_key' | translate }}</dt>
            <dd>
              <code>{{ plugin.signing_key_fingerprint }}</code>
            </dd>
            <dt>{{ 'PLUGINS.DETAIL.permissions' | translate }}</dt>
            <dd data-test="detail-permissions">
              @for (permission of plugin.required_permissions; track permission.scope) {
                <nz-tag [nzColor]="color(permission.risk)">
                  {{ permissionLabel(permission.scope) | translate }}
                  ({{ riskLabel(permission.risk) | translate }})
                </nz-tag>
              } @empty {
                {{ 'PLUGINS.DETAIL.none' | translate }}
              }
            </dd>
            <dt>{{ 'PLUGINS.DETAIL.domains' | translate }}</dt>
            <dd data-test="detail-domains">
              @for (domain of plugin.allowed_outbound_domains; track domain) {
                <code class="domain">https://{{ domain }}</code>
              } @empty {
                {{ 'PLUGINS.DETAIL.none' | translate }}
              }
            </dd>
            <dt>{{ 'PLUGINS.DETAIL.extension_points' | translate }}</dt>
            <dd data-test="detail-extension-points">
              @for (point of plugin.extension_points; track point) {
                <nz-tag>{{ extensionLabel(point) | translate }}</nz-tag>
              } @empty {
                {{ 'PLUGINS.DETAIL.none' | translate }}
              }
            </dd>
            <dt>{{ 'PLUGINS.DETAIL.hooks' | translate }}</dt>
            <dd>
              @for (hook of plugin.hooks; track hook) {
                <nz-tag>{{ hookLabel(hook) | translate }}</nz-tag>
              } @empty {
                {{ 'PLUGINS.DETAIL.none' | translate }}
              }
            </dd>
            <dt>{{ 'PLUGINS.DETAIL.ui_slots' | translate }}</dt>
            <dd>
              @for (slot of plugin.ui_slots; track slot) {
                <nz-tag>{{ slotLabel(slot) | translate }}</nz-tag>
              } @empty {
                {{ 'PLUGINS.DETAIL.none' | translate }}
              }
            </dd>
            <dt>{{ 'PLUGINS.DETAIL.locales' | translate }}</dt>
            <dd>{{ plugin.locales.join(', ') }}</dd>
            @if (plugin.has_migrations) {
              <dt>{{ 'PLUGINS.DETAIL.migrations' | translate }}</dt>
              <dd><i class="fa-solid fa-database" aria-hidden="true"></i></dd>
            }
          </dl>
          <h3>{{ 'PLUGINS.DETAIL.readme' | translate }}</h3>
          @if (plugin.readme) {
            <pre class="readme" data-test="readme">{{ plugin.readme }}</pre>
          } @else {
            <p>{{ 'PLUGINS.DETAIL.no_readme' | translate }}</p>
          }
        </article>
      }
      <div appModalFooter>
        <button nz-button type="button" (click)="detailOpen.set(false)">
          {{ 'PLUGINS.DETAIL.close' | translate }}
        </button>
      </div>
    </app-modal>

    <app-plugin-permission-review-modal
      [(open)]="reviewOpen"
      [plugin]="reviewPlugin()"
      [mode]="reviewMode()"
      [installedVersion]="reviewPlugin()?.installed?.installed_version ?? null"
      [busy]="reviewBusy()"
      [error]="reviewError()"
      (confirmed)="onConfirmed($event)"
    />
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
    }

    .search {
      max-width: 360px;
    }

    .installed-filter {
      min-width: 180px;
    }

    .verified-only {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .tabs,
    .feedback {
      margin-bottom: 16px;
    }

    .grid {
      display: grid;
      gap: 16px;
      grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
      min-height: 120px;
    }

    .name {
      margin: 0 0 8px;
    }

    .description {
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .actions {
      display: flex;
      gap: 8px;
    }

    .pagination {
      margin-top: 16px;
      text-align: right;
    }

    dt {
      margin-top: 12px;
      font-weight: 600;
    }

    dd {
      margin: 4px 0 0;
    }

    .domain {
      display: block;
    }

    .readme {
      white-space: pre-wrap;
    }
  `,
})
export class MarketplaceCatalogComponent implements OnInit, OnDestroy {
  protected readonly store = inject(PluginsCatalogStore);
  private readonly installed = inject(InstalledPluginsStore);
  private readonly api = inject(PluginsApiService);
  private readonly i18n = inject(I18nService);
  private readonly toast = inject(ToastService);

  protected readonly categories = PLG_CATEGORIES;
  protected readonly color = riskColor;
  protected readonly categoryLabel = categoryKey;
  protected readonly permissionLabel = permissionKey;
  protected readonly riskLabel = riskKey;
  protected readonly extensionLabel = extensionKey;
  protected readonly hookLabel = hookKey;
  protected readonly slotLabel = slotKey;

  protected readonly searchText = signal('');
  protected readonly installedFilter = signal<InstalledFilter>('');
  protected readonly detail = signal<PlgCatalogPlugin | null>(null);
  protected readonly detailOpen = signal(false);
  protected readonly reviewOpen = signal(false);
  protected readonly reviewPlugin = signal<PlgCatalogPlugin | null>(null);
  protected readonly reviewMode = signal<PlgReviewMode>('install');
  protected readonly reviewBusy = signal(false);
  protected readonly reviewError = signal<string | null>(null);

  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    void this.store.load();
  }

  ngOnDestroy(): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
  }

  protected describe(failure: Parameters<typeof errorText>[0]): string {
    return errorText(failure, (key, params) => this.i18n.translate(key, params));
  }

  protected onSearch(text: string): void {
    this.searchText.set(text);

    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }

    this.searchTimer = setTimeout(
      () => void this.store.setFilters({ search: text.trim() === '' ? null : text.trim() }),
      300,
    );
  }

  protected onCategory(category: PlgCategory | ''): void {
    void this.store.setFilters({ category: category === '' ? null : category });
  }

  protected onVerified(verifiedOnly: boolean): void {
    void this.store.setFilters({ verified: verifiedOnly ? true : null });
  }

  protected onInstalled(value: InstalledFilter): void {
    this.installedFilter.set(value);
    void this.store.setFilters({ installed: value === '' ? null : value === 'yes' });
  }

  protected async openDetail(plugin: PlgCatalogPlugin): Promise<void> {
    this.detail.set(plugin);
    this.detailOpen.set(true);

    try {
      // The list leaves the README out: the detail asks for the full record.
      const response = await firstValueFrom(this.api.getCatalogPlugin(plugin.plugin_id));
      this.detail.set(response.data);
    } catch {
      // The summary of the list stays on screen.
    }
  }

  protected startReview(plugin: PlgCatalogPlugin, mode: PlgReviewMode): void {
    this.reviewPlugin.set(plugin);
    this.reviewMode.set(mode);
    this.reviewError.set(null);
    this.reviewOpen.set(true);
  }

  protected async onConfirmed(result: PlgReviewResult): Promise<void> {
    const plugin = this.reviewPlugin();

    if (!plugin) {
      return;
    }

    this.reviewBusy.set(true);
    this.reviewError.set(null);

    const installedId = plugin.installed?.id;
    const outcome =
      this.reviewMode() === 'upgrade' && installedId
        ? await this.installed.upgrade(installedId, {
            ...result.consent,
            accept_breaking: result.acceptBreaking,
            settings: result.settings,
          })
        : await this.installed.install({
            plugin_id: plugin.plugin_id,
            ...result.consent,
            settings: result.settings,
          });

    this.reviewBusy.set(false);

    if (!outcome.ok) {
      this.reviewError.set(errorText(outcome, (key, params) => this.i18n.translate(key, params)));
      return;
    }

    this.reviewOpen.set(false);
    this.toast.show(
      this.i18n.translate(
        this.reviewMode() === 'upgrade' ? 'PLUGINS.MSG.upgraded' : 'PLUGINS.MSG.installed',
      ),
      { tone: 'success' },
    );
    await this.store.refreshItem(plugin.plugin_id);
  }
}
