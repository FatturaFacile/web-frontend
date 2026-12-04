import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiKeyRecord, I18nService, PermissionsService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ToastService } from '@shared/ui/toast/toast.service';
import { environment } from '@env';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzCollapseModule } from 'ng-zorro-antd/collapse';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { DeveloperStore } from './developer.store';
import { buildCurl, ExplorerOperation, METHOD_COLORS, operationSecurity } from './openapi.util';

export type KeyStatus = 'active' | 'revoked' | 'expired';

/** Status of an API key from its dates. */
export function keyStatus(key: ApiKeyRecord, now: Date = new Date()): KeyStatus {
  if (key.revoked_at !== null) {
    return 'revoked';
  }
  return key.expires_at !== null && new Date(key.expires_at).getTime() <= now.getTime() ? 'expired' : 'active';
}

const STATUS_COLORS: Record<KeyStatus, string> = { active: 'green', revoked: 'red', expired: 'orange' };

/**
 * Developer portal: API keys of the company (create with scopes and expiry, copy the token once, rotate, revoke, see the
 * request limits and the last use) and an endpoint explorer over the OpenAPI 3.1 document of the API, with a ready-to-run
 * curl command per endpoint.
 */
@Component({
  selector: 'app-developer-portal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [DeveloperStore],
  imports: [
    DatePipe,
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzCollapseModule,
    NzDatePickerModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  template: `
    <app-page-header [title]="'DEV.TITLE' | translate" [subtitle]="'DEV.SUBTITLE' | translate">
      <ng-container ngProjectAs="[header-actions]">
        @if (canWrite()) {
          <button nz-button nzType="primary" type="button" (click)="openCreate()">{{ 'DEV.NEW_KEY' | translate }}</button>
        }
      </ng-container>
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert class="card" nzType="error" nzShowIcon [nzMessage]="error | translate"></nz-alert>
    }

    <nz-tabs (nzSelectedIndexChange)="onTab($event)">
      <nz-tab [nzTitle]="'DEV.TAB_KEYS' | translate">
        @if (store.scopesInfo(); as info) {
          <nz-alert
            class="card"
            nzType="info"
            nzShowIcon
            [nzMessage]="'DEV.LIMITS' | translate: { key: info.rate_limit_per_minute, tenant: info.tenant_rate_limit_per_minute }"
            [nzDescription]="'DEV.AUTH_HINT' | translate"
          ></nz-alert>
        }
        <nz-spin [nzSpinning]="store.loadingKeys()">
          <nz-table #keysTable nzSize="small" [nzData]="store.keys()" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'DEV.COL_NAME' | translate }}</th>
                <th>{{ 'DEV.COL_PREFIX' | translate }}</th>
                <th>{{ 'DEV.COL_SCOPES' | translate }}</th>
                <th>{{ 'DEV.COL_STATUS' | translate }}</th>
                <th>{{ 'DEV.COL_LAST_USED' | translate }}</th>
                <th>{{ 'DEV.COL_EXPIRES' | translate }}</th>
                <th>{{ 'DEV.COL_ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (key of keysTable.data; track key.id) {
                <tr>
                  <td>{{ key.name }}</td>
                  <td><code>{{ key.prefix }}…</code></td>
                  <td>
                    @for (scope of key.scopes; track scope) {
                      <nz-tag>{{ scope }}</nz-tag>
                    }
                  </td>
                  <td>
                    <nz-tag [nzColor]="statusColor(key)">{{ statusLabel(key) | translate }}</nz-tag>
                  </td>
                  <td>
                    @if (key.last_used_at) {
                      {{ key.last_used_at | date: 'short' }}
                    } @else {
                      {{ 'DEV.NEVER_USED' | translate }}
                    }
                  </td>
                  <td>
                    @if (key.expires_at) {
                      {{ key.expires_at | date: 'shortDate' }}
                    } @else {
                      {{ 'DEV.NO_EXPIRY' | translate }}
                    }
                  </td>
                  <td>
                    @if (canWrite() && status(key) === 'active') {
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'DEV.ROTATE_CONFIRM' | translate"
                        (nzOnConfirm)="rotate(key)"
                      >
                        {{ 'DEV.ROTATE' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        type="button"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'DEV.REVOKE_CONFIRM' | translate"
                        (nzOnConfirm)="revoke(key)"
                      >
                        {{ 'DEV.REVOKE' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7"><nz-empty [nzNotFoundContent]="'DEV.KEYS_EMPTY' | translate"></nz-empty></td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'DEV.TAB_DOCS' | translate">
        <nz-spin [nzSpinning]="store.loadingDocument()">
          @if (store.documentError(); as documentError) {
            <nz-alert nzType="warning" nzShowIcon [nzMessage]="documentError | translate"></nz-alert>
          }
          @if (store.document(); as document) {
            <p>
              <strong>{{ document.info.title }}</strong> · v{{ document.info.version }} · OpenAPI {{ document.openapi }} ·
              <code>{{ baseUrl }}</code>
            </p>
            <div class="filters" role="search">
              <input
                nz-input
                style="max-width: 360px"
                [placeholder]="'DEV.SEARCH' | translate"
                [attr.aria-label]="'DEV.SEARCH' | translate"
                [ngModel]="store.search()"
                (ngModelChange)="store.setSearch($event)"
              />
              <nz-select
                style="min-width: 220px"
                nzAllowClear
                [nzPlaceHolder]="'DEV.FILTER_TAG' | translate"
                [ngModel]="store.tag()"
                (ngModelChange)="store.setTag($event ?? null)"
              >
                @for (tag of store.tags(); track tag) {
                  <nz-option [nzValue]="tag" [nzLabel]="tag"></nz-option>
                }
              </nz-select>
              <span>{{ 'DEV.RESULTS' | translate: { count: store.filtered().length } }}</span>
            </div>

            <nz-collapse>
              @for (group of store.groups(); track group.tag) {
                <nz-collapse-panel [nzHeader]="group.tag + ' (' + group.operations.length + ')'">
                  @if (group.description) {
                    <p>{{ group.description }}</p>
                  }
                  <nz-collapse nzGhost>
                    @for (entry of group.operations; track entry.key) {
                      <nz-collapse-panel [nzHeader]="operationHeader" nzShowArrow>
                        <ng-template #operationHeader>
                          <nz-tag [nzColor]="methodColor(entry)">{{ entry.method.toUpperCase() }}</nz-tag>
                          <code>{{ entry.path }}</code>
                          <span class="summary">{{ entry.summary }}</span>
                          @if (entry.operation.deprecated) {
                            <nz-tag nzColor="default">{{ 'DEV.DEPRECATED' | translate }}</nz-tag>
                          }
                        </ng-template>
                        @if (entry.operation.description) {
                          <p>{{ entry.operation.description }}</p>
                        }
                        @if (security(entry).length > 0) {
                          <p>
                            <strong>{{ 'DEV.SECURITY' | translate }}:</strong>
                            @for (scheme of security(entry); track scheme) {
                              <nz-tag>{{ scheme }}</nz-tag>
                            }
                          </p>
                        }
                        @if ((entry.operation.parameters ?? []).length > 0) {
                          <h4>{{ 'DEV.PARAMETERS' | translate }}</h4>
                          <nz-table nzSize="small" [nzData]="entry.operation.parameters ?? []" [nzShowPagination]="false">
                            <tbody>
                              @for (parameter of entry.operation.parameters ?? []; track parameter.name + parameter.in) {
                                <tr>
                                  <td><code>{{ parameter.name }}</code></td>
                                  <td>{{ parameter.in }}</td>
                                  <td>{{ parameter.schema?.type }}</td>
                                  <td>
                                    @if (parameter.required) {
                                      <nz-tag nzColor="red">{{ 'DEV.REQUIRED' | translate }}</nz-tag>
                                    }
                                  </td>
                                  <td>{{ parameter.description }}</td>
                                </tr>
                              }
                            </tbody>
                          </nz-table>
                        }
                        <h4>{{ 'DEV.RESPONSES' | translate }}</h4>
                        @for (response of responsesOf(entry); track response.code) {
                          <p>
                            <nz-tag [nzColor]="responseColor(response.code)">{{ response.code }}</nz-tag>
                            {{ response.description }}
                          </p>
                        }
                        <h4>{{ 'DEV.CURL' | translate }}</h4>
                        <pre class="snippet">{{ curl(entry) }}</pre>
                        <button nz-button nzSize="small" type="button" (click)="copy(curl(entry))">
                          {{ 'DEV.COPY' | translate }}
                        </button>
                      </nz-collapse-panel>
                    }
                  </nz-collapse>
                </nz-collapse-panel>
              } @empty {
                <nz-empty [nzNotFoundContent]="'DEV.DOCS_EMPTY' | translate"></nz-empty>
              }
            </nz-collapse>
          }
        </nz-spin>
      </nz-tab>
    </nz-tabs>

    <nz-modal
      [nzVisible]="createOpen()"
      [nzTitle]="'DEV.NEW_KEY' | translate"
      [nzOkText]="'DEV.CREATE' | translate"
      [nzCancelText]="'DEV.CANCEL' | translate"
      [nzOkDisabled]="name().trim() === '' || selectedScopes().length === 0"
      [nzOkLoading]="store.saving()"
      (nzOnOk)="create()"
      (nzOnCancel)="createOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <div class="field">
          <label for="dev-key-name">{{ 'DEV.FIELD_NAME' | translate }}</label>
          <input id="dev-key-name" nz-input maxlength="100" [ngModel]="name()" (ngModelChange)="name.set($event)" />
        </div>
        <div class="field">
          <span class="label">{{ 'DEV.FIELD_SCOPES' | translate }}</span>
          @for (scope of store.scopesInfo()?.scopes ?? []; track scope) {
            <div>
              <label [attr.for]="'dev-scope-' + scope" [nzId]="'dev-scope-' + scope" nz-checkbox [ngModel]="selectedScopes().includes(scope)" (ngModelChange)="toggleScope(scope, $event)">{{ scope }}</label>
            </div>
          }
        </div>
        <div class="field">
          <span class="label">{{ 'DEV.FIELD_EXPIRES' | translate }}</span>
          <nz-date-picker style="width: 100%" [ngModel]="expires()" (ngModelChange)="expires.set($event)"></nz-date-picker>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="store.issued() !== null"
      [nzTitle]="'DEV.TOKEN_TITLE' | translate"
      [nzMaskClosable]="false"
      [nzFooter]="issuedFooter"
      (nzOnCancel)="store.dismissIssued()"
    >
      <ng-container *nzModalContent>
        @if (store.issued(); as issued) {
          <nz-alert nzType="warning" nzShowIcon [nzMessage]="'DEV.TOKEN_WARNING' | translate"></nz-alert>
          <div class="field">
            <label for="dev-token">{{ 'DEV.TOKEN_LABEL' | translate }}</label>
            <input id="dev-token" nz-input readonly [value]="issued.token" />
            <button nz-button type="button" (click)="copy(issued.token)">{{ 'DEV.COPY' | translate }}</button>
          </div>
        }
      </ng-container>
      <ng-template #issuedFooter>
        <button nz-button nzType="primary" type="button" (click)="store.dismissIssued()">{{ 'DEV.CLOSE' | translate }}</button>
      </ng-template>
    </nz-modal>
  `,
  styles: `
    .filters {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
    }
    .field {
      margin-bottom: 16px;
    }
    .field > label,
    .field > .label {
      display: block;
      margin-bottom: 4px;
      font-weight: 500;
    }
    .summary {
      margin-left: 8px;
    }
    .snippet {
      max-height: 240px;
      overflow: auto;
      padding: 12px;
      white-space: pre-wrap;
      word-break: break-all;
      background: rgba(0, 0, 0, 0.04);
    }
  `,
})
export class DeveloperPortalComponent implements OnInit {
  protected readonly store = inject(DeveloperStore);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  protected readonly baseUrl = environment.apiBaseUrl;
  /** Origin the documented paths (which start with /api/v1) are relative to. */
  private readonly origin = this.baseUrl.startsWith('http') ? new URL(this.baseUrl).origin : window.location.origin;
  protected readonly canWrite = computed(() => this.permissions.canWrite('integrations'));
  protected readonly createOpen = signal(false);
  protected readonly name = signal('');
  protected readonly selectedScopes = signal<string[]>([]);
  protected readonly expires = signal<Date | null>(null);

  ngOnInit(): void {
    void this.store.loadKeys();
  }

  protected onTab(index: number): void {
    if (index === 1 && this.store.document() === null && !this.store.loadingDocument()) {
      void this.store.loadDocument();
    }
  }

  protected openCreate(): void {
    this.name.set('');
    this.selectedScopes.set([...(this.store.scopesInfo()?.scopes ?? [])]);
    this.expires.set(null);
    this.createOpen.set(true);
  }

  protected toggleScope(scope: string, enabled: boolean): void {
    this.selectedScopes.update((scopes) => (enabled ? [...new Set([...scopes, scope])] : scopes.filter((s) => s !== scope)));
  }

  protected async create(): Promise<void> {
    const expires = this.expires();
    const ok = await this.store.createKey({
      name: this.name().trim(),
      scopes: this.selectedScopes(),
      expires_at: expires ? expires.toISOString() : null,
    });
    if (ok) {
      this.createOpen.set(false);
      this.toast.success(this.i18n.translate('DEV.CREATED'));
    }
  }

  protected async rotate(key: ApiKeyRecord): Promise<void> {
    if (await this.store.rotateKey(key.id)) {
      this.toast.success(this.i18n.translate('DEV.ROTATED'));
    }
  }

  protected async revoke(key: ApiKeyRecord): Promise<void> {
    if (await this.store.revokeKey(key.id)) {
      this.toast.success(this.i18n.translate('DEV.REVOKED'));
    }
  }

  protected async copy(text: string): Promise<void> {
    await navigator.clipboard.writeText(text);
    this.toast.success(this.i18n.translate('DEV.COPIED'));
  }

  protected status(key: ApiKeyRecord): KeyStatus {
    return keyStatus(key);
  }

  protected statusLabel(key: ApiKeyRecord): string {
    return `DEV.STATUS_${keyStatus(key).toUpperCase()}`;
  }

  protected statusColor(key: ApiKeyRecord): string {
    return STATUS_COLORS[keyStatus(key)];
  }

  protected methodColor(entry: ExplorerOperation): string {
    return METHOD_COLORS[entry.method];
  }

  protected security(entry: ExplorerOperation): string[] {
    return operationSecurity(entry);
  }

  protected responsesOf(entry: ExplorerOperation): { code: string; description: string }[] {
    return Object.entries(entry.operation.responses ?? {}).map(([code, response]) => ({ code, description: response.description ?? '' }));
  }

  protected responseColor(code: string): string {
    return code.startsWith('2') ? 'green' : code.startsWith('4') ? 'orange' : code.startsWith('5') ? 'red' : 'default';
  }

  protected curl(entry: ExplorerOperation): string {
    return buildCurl(this.origin, entry);
  }
}
