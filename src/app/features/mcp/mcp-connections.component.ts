import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  I18nService,
  McpCallStatus,
  McpClientType,
  McpConnection,
  McpConnectionRequest,
  McpConnectionStatus,
  McpIssuedConnection,
  McpSnippet,
  McpTool,
  PermissionsService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ToastService } from '@shared/ui/toast/toast.service';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { McpStore } from './mcp.store';

export const MCP_CLIENT_TYPES: readonly McpClientType[] = ['claude_desktop', 'claude_code', 'cursor', 'custom'];

export const MCP_STATUS_COLORS: Record<McpConnectionStatus, string> = {
  active: 'green',
  revoked: 'red',
  expired: 'orange',
};

export const MCP_CALL_COLORS: Record<McpCallStatus, string> = {
  ok: 'green',
  error: 'red',
  denied: 'orange',
};

/** Translation key of the name or the description of a tool (`MCP.TOOL.<NAME>.TITLE|DESC`). */
export function mcpToolKey(name: string, part: 'TITLE' | 'DESC'): string {
  return `MCP.TOOL.${name.toUpperCase()}.${part}`;
}

interface ConnectionForm {
  id: string | null;
  name: string;
  clientType: McpClientType;
  write: boolean;
  tools: string[];
  expires: Date | null;
}

const emptyForm = (tools: string[]): ConnectionForm => ({
  id: null,
  name: '',
  clientType: 'claude_desktop',
  write: false,
  tools,
  expires: null,
});

/**
 * MCP connections of the company: AI clients (Claude Desktop, Claude Code, Cursor, custom agents) that may call the MCP
 * server. Create or edit a connection with its permissions and allowed tools, copy the one-time token and the ready-made
 * client configuration, rotate or revoke it, browse the tool catalogue and the audit log of the calls.
 */
@Component({
  selector: 'app-mcp-connections',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [McpStore],
  imports: [
    DatePipe,
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  template: `
    <app-page-header [title]="'MCP.TITLE' | translate" [subtitle]="'MCP.SUBTITLE' | translate">
      <ng-container ngProjectAs="[header-actions]">
        @if (canWrite()) {
          <button nz-button nzType="primary" type="button" (click)="openCreate()">
            {{ 'MCP.NEW_CONNECTION' | translate }}
          </button>
        }
      </ng-container>
    </app-page-header>

    <nz-alert class="card" nzType="info" nzShowIcon [nzMessage]="'MCP.SECURITY_NOTE' | translate"></nz-alert>

    @if (store.error(); as error) {
      <nz-alert class="card" nzType="error" nzShowIcon [nzMessage]="error | translate"></nz-alert>
    }

    @if (store.catalog(); as catalog) {
      <p class="endpoint">
        <strong>{{ 'MCP.ENDPOINT' | translate }}:</strong> <code>{{ catalog.endpoint }}</code>
        <button nz-button nzSize="small" nzType="link" type="button" (click)="copy(catalog.endpoint)">
          {{ 'MCP.COPY' | translate }}
        </button>
      </p>
    }

    <nz-tabs (nzSelectedIndexChange)="onTab($event)">
      <nz-tab [nzTitle]="'MCP.TAB_CONNECTIONS' | translate">
        <nz-spin [nzSpinning]="store.loading()">
          <nz-table #connectionsTable nzSize="small" [nzData]="store.connections()" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'MCP.COL_NAME' | translate }}</th>
                <th>{{ 'MCP.COL_CLIENT' | translate }}</th>
                <th>{{ 'MCP.COL_SCOPES' | translate }}</th>
                <th>{{ 'MCP.COL_TOOLS' | translate }}</th>
                <th>{{ 'MCP.COL_STATUS' | translate }}</th>
                <th>{{ 'MCP.COL_LAST_CONNECTED' | translate }}</th>
                <th>{{ 'MCP.COL_EXPIRES' | translate }}</th>
                <th>{{ 'MCP.COL_ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (connection of connectionsTable.data; track connection.id) {
                <tr>
                  <td>
                    {{ connection.name }}<br />
                    <small><code>{{ connection.token_prefix }}…</code></small>
                  </td>
                  <td>{{ clientLabel(connection.client_type) | translate }}</td>
                  <td>
                    @for (scope of connection.scopes; track scope) {
                      <nz-tag>{{ scopeLabel(scope) | translate }}</nz-tag>
                    }
                  </td>
                  <td>{{ connection.allowed_tools.length }}</td>
                  <td>
                    <nz-tag [nzColor]="statusColor(connection.status)">{{ statusLabel(connection.status) | translate }}</nz-tag>
                  </td>
                  <td>
                    @if (connection.last_connected_at) {
                      {{ connection.last_connected_at | date: 'short' }}
                    } @else {
                      {{ 'MCP.NEVER' | translate }}
                    }
                  </td>
                  <td>
                    @if (connection.expires_at) {
                      {{ connection.expires_at | date: 'shortDate' }}
                    } @else {
                      {{ 'MCP.NO_EXPIRY' | translate }}
                    }
                  </td>
                  <td>
                    @if (canWrite() && connection.status !== 'revoked') {
                      <button nz-button nzSize="small" type="button" (click)="openEdit(connection)">
                        {{ 'MCP.EDIT' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'MCP.ROTATE_CONFIRM' | translate"
                        (nzOnConfirm)="rotate(connection)"
                      >
                        {{ 'MCP.ROTATE' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        type="button"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'MCP.REVOKE_CONFIRM' | translate"
                        (nzOnConfirm)="revoke(connection)"
                      >
                        {{ 'MCP.REVOKE' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="8"><nz-empty [nzNotFoundContent]="'MCP.EMPTY' | translate"></nz-empty></td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'MCP.TAB_TOOLS' | translate">
        @if (store.catalog(); as catalog) {
          <h3>{{ 'MCP.TOOLS' | translate }}</h3>
          <nz-table nzSize="small" [nzData]="catalog.tools" [nzShowPagination]="false">
            <tbody>
              @for (tool of catalog.tools; track tool.name) {
                <tr>
                  <td>
                    <strong>{{ toolKey(tool, 'TITLE') | translate }}</strong><br />
                    <small>{{ toolKey(tool, 'DESC') | translate }}</small>
                  </td>
                  <td><code>{{ tool.name }}</code></td>
                  <td>
                    <nz-tag [nzColor]="tool.is_write ? 'orange' : 'blue'">
                      {{ (tool.is_write ? 'MCP.TOOL_WRITE' : 'MCP.TOOL_READ') | translate }}
                    </nz-tag>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          <h3>{{ 'MCP.RESOURCES' | translate }}</h3>
          <nz-table nzSize="small" [nzData]="catalog.resources" [nzShowPagination]="false">
            <tbody>
              @for (resource of catalog.resources; track resource.uri) {
                <tr>
                  <td>{{ resource.name }}<br /><small>{{ resource.description }}</small></td>
                  <td><code>{{ resource.uri }}</code></td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </nz-tab>

      <nz-tab [nzTitle]="'MCP.TAB_AUDIT' | translate">
        <div class="filters" role="search">
          <nz-select
            style="min-width: 220px"
            nzAllowClear
            [nzPlaceHolder]="'MCP.FILTER_CONNECTION' | translate"
            [ngModel]="store.callsFilters().connection_id ?? null"
            (ngModelChange)="store.setCallsFilter({ connection_id: $event ?? undefined })"
          >
            @for (connection of store.connections(); track connection.id) {
              <nz-option [nzValue]="connection.id" [nzLabel]="connection.name"></nz-option>
            }
          </nz-select>
          <nz-select
            style="min-width: 180px"
            nzAllowClear
            [nzPlaceHolder]="'MCP.FILTER_STATUS' | translate"
            [ngModel]="store.callsFilters().status ?? null"
            (ngModelChange)="store.setCallsFilter({ status: $event ?? undefined })"
          >
            @for (status of callStatuses; track status) {
              <nz-option [nzValue]="status" [nzLabel]="callLabel(status) | translate"></nz-option>
            }
          </nz-select>
        </div>
        <nz-spin [nzSpinning]="store.loadingCalls()">
          <nz-table
            #callsTable
            nzSize="small"
            [nzFrontPagination]="false"
            [nzData]="store.calls()"
            [nzTotal]="store.callsMeta()?.total ?? 0"
            [nzPageIndex]="store.callsMeta()?.current_page ?? 1"
            [nzPageSize]="store.callsMeta()?.per_page ?? 20"
            (nzPageIndexChange)="store.setCallsPage($event)"
          >
            <thead>
              <tr>
                <th>{{ 'MCP.AUDIT_COL_TIME' | translate }}</th>
                <th>{{ 'MCP.AUDIT_COL_CONNECTION' | translate }}</th>
                <th>{{ 'MCP.AUDIT_COL_METHOD' | translate }}</th>
                <th>{{ 'MCP.AUDIT_COL_TOOL' | translate }}</th>
                <th>{{ 'MCP.AUDIT_COL_STATUS' | translate }}</th>
                <th>{{ 'MCP.AUDIT_COL_DURATION' | translate }}</th>
                <th>{{ 'MCP.AUDIT_COL_DETAIL' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (call of callsTable.data; track call.id) {
                <tr>
                  <td>{{ call.created_at | date: 'medium' }}</td>
                  <td>{{ call.connection_name }}</td>
                  <td><code>{{ call.rpc_method }}</code></td>
                  <td>{{ call.tool_name }}</td>
                  <td><nz-tag [nzColor]="callColor(call.status)">{{ callLabel(call.status) | translate }}</nz-tag></td>
                  <td>{{ call.duration_ms }} ms</td>
                  <td>
                    @if (call.error_message) {
                      <small>{{ call.error_message }}</small>
                    } @else if (call.arguments) {
                      <small><code>{{ stringify(call.arguments) }}</code></small>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7"><nz-empty [nzNotFoundContent]="'MCP.AUDIT_EMPTY' | translate"></nz-empty></td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>
    </nz-tabs>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      [nzWidth]="520"
      [nzTitle]="(form().id ? 'MCP.EDIT_CONNECTION' : 'MCP.NEW_CONNECTION') | translate"
      (nzOnClose)="closeDrawer()"
    >
      <ng-container *nzDrawerContent>
        <div class="field">
          <label for="mcp-name">{{ 'MCP.FIELD_NAME' | translate }}</label>
          <input
            id="mcp-name"
            nz-input
            maxlength="100"
            [placeholder]="'MCP.FIELD_NAME_PLACEHOLDER' | translate"
            [ngModel]="form().name"
            (ngModelChange)="patchForm({ name: $event })"
          />
        </div>

        @if (!form().id) {
          <div class="field">
            <label for="mcp-client">{{ 'MCP.FIELD_CLIENT' | translate }}</label>
            <nz-select
              nzId="mcp-client"
              style="width: 100%"
              [ngModel]="form().clientType"
              (ngModelChange)="patchForm({ clientType: $event })"
            >
              @for (type of clientTypes; track type) {
                <nz-option [nzValue]="type" [nzLabel]="clientLabel(type) | translate"></nz-option>
              }
            </nz-select>
          </div>
        }

        <div class="field">
          <span class="label">{{ 'MCP.FIELD_SCOPES' | translate }}</span>
          <div>
            <label for="mcp-scope-read" nzId="mcp-scope-read" nz-checkbox [ngModel]="true" [nzDisabled]="true">{{ 'MCP.SCOPE_READ' | translate }}</label>
          </div>
          <div>
            <label for="mcp-scope-write" nzId="mcp-scope-write" nz-checkbox [ngModel]="form().write" (ngModelChange)="setWrite($event)">{{
              'MCP.SCOPE_WRITE' | translate
            }}</label>
          </div>
        </div>

        <div class="field">
          <span class="label">{{ 'MCP.FIELD_EXPIRES' | translate }}</span>
          <nz-date-picker
            style="width: 100%"
            [ngModel]="form().expires"
            (ngModelChange)="patchForm({ expires: $event })"
          ></nz-date-picker>
        </div>

        <div class="field">
          <span class="label">{{ 'MCP.FIELD_TOOLS' | translate }}</span>
          <p><small>{{ 'MCP.TOOLS_HELP' | translate }}</small></p>
          @for (tool of tools(); track tool.name) {
            <div class="tool-row">
              <nz-switch
                [ngModel]="form().tools.includes(tool.name)"
                [nzDisabled]="tool.is_write && !form().write"
                (ngModelChange)="toggleTool(tool.name, $event)"
              ></nz-switch>
              <span>
                {{ toolKey(tool, 'TITLE') | translate }}
                <nz-tag [nzColor]="tool.is_write ? 'orange' : 'blue'">
                  {{ (tool.is_write ? 'MCP.TOOL_WRITE' : 'MCP.TOOL_READ') | translate }}
                </nz-tag>
              </span>
            </div>
          }
        </div>

        <div class="drawer-footer">
          <button nz-button type="button" (click)="closeDrawer()">{{ 'MCP.CANCEL' | translate }}</button>
          <button
            nz-button
            nzType="primary"
            type="button"
            [nzLoading]="store.saving()"
            [disabled]="form().name.trim() === ''"
            (click)="save()"
          >
            {{ (form().id ? 'MCP.SAVE' : 'MCP.CREATE') | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="store.issued() !== null"
      [nzTitle]="'MCP.TOKEN_TITLE' | translate"
      [nzWidth]="720"
      [nzMaskClosable]="false"
      [nzFooter]="modalFooter"
      (nzOnCancel)="store.dismissIssued()"
    >
      <ng-container *nzModalContent>
        @if (store.issued(); as issued) {
          <nz-alert nzType="warning" nzShowIcon [nzMessage]="'MCP.TOKEN_WARNING' | translate"></nz-alert>
          <div class="field">
            <label for="mcp-token">{{ 'MCP.TOKEN_LABEL' | translate }}</label>
            <input id="mcp-token" nz-input readonly [value]="issued.token" />
            <button nz-button type="button" (click)="copy(issued.token)">{{ 'MCP.COPY' | translate }}</button>
          </div>
          <p>{{ 'MCP.SNIPPET_HINT' | translate }}</p>
          <nz-tabs>
            @for (entry of snippetsOf(issued); track entry.key) {
              <nz-tab [nzTitle]="entry.snippet.label">
                @if (entry.snippet.file) {
                  <p>
                    <small>{{ 'MCP.SNIPPET_FILE' | translate }}: <code>{{ entry.snippet.file }}</code></small>
                  </p>
                }
                <pre class="snippet">{{ entry.snippet.content }}</pre>
                <button nz-button type="button" (click)="copy(entry.snippet.content)">{{ 'MCP.COPY' | translate }}</button>
              </nz-tab>
            }
          </nz-tabs>
        }
      </ng-container>
      <ng-template #modalFooter>
        <button nz-button nzType="primary" type="button" (click)="store.dismissIssued()">
          {{ 'MCP.CLOSE' | translate }}
        </button>
      </ng-template>
    </nz-modal>
  `,
  styles: `
    .endpoint {
      margin: 12px 0;
    }
    .filters {
      display: flex;
      flex-wrap: wrap;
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
    .tool-row {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 8px;
    }
    .drawer-footer {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .snippet {
      max-height: 280px;
      overflow: auto;
      padding: 12px;
      white-space: pre-wrap;
      word-break: break-all;
      background: rgba(0, 0, 0, 0.04);
    }
  `,
})
export class McpConnectionsComponent implements OnInit {
  protected readonly store = inject(McpStore);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  protected readonly clientTypes = MCP_CLIENT_TYPES;
  protected readonly callStatuses: readonly McpCallStatus[] = ['ok', 'error', 'denied'];
  protected readonly canWrite = computed(() => this.permissions.canWrite('mcp_server'));
  protected readonly tools = computed<McpTool[]>(() => this.store.catalog()?.tools ?? []);
  protected readonly drawerOpen = signal(false);
  protected readonly form = signal<ConnectionForm>(emptyForm([]));

  ngOnInit(): void {
    void this.store.load();
  }

  protected onTab(index: number): void {
    if (index === 2 && this.store.callsMeta() === null) {
      void this.store.loadCalls();
    }
  }

  protected openCreate(): void {
    this.form.set(emptyForm(this.tools().filter((t) => !t.is_write).map((t) => t.name)));
    this.drawerOpen.set(true);
  }

  protected openEdit(connection: McpConnection): void {
    this.form.set({
      id: connection.id,
      name: connection.name,
      clientType: connection.client_type,
      write: connection.scopes.includes('write'),
      tools: [...connection.allowed_tools],
      expires: connection.expires_at ? new Date(connection.expires_at) : null,
    });
    this.drawerOpen.set(true);
  }

  protected closeDrawer(): void {
    this.drawerOpen.set(false);
  }

  protected patchForm(patch: Partial<ConnectionForm>): void {
    this.form.update((current) => ({ ...current, ...patch }));
  }

  /** Turning the write permission off also switches the write tools off. */
  protected setWrite(write: boolean): void {
    const writeTools = new Set(this.tools().filter((t) => t.is_write).map((t) => t.name));
    this.form.update((current) => ({
      ...current,
      write,
      tools: write ? current.tools : current.tools.filter((name) => !writeTools.has(name)),
    }));
  }

  protected toggleTool(name: string, enabled: boolean): void {
    this.form.update((current) => ({
      ...current,
      tools: enabled ? [...new Set([...current.tools, name])] : current.tools.filter((t) => t !== name),
    }));
  }

  protected async save(): Promise<void> {
    const form = this.form();
    const payload: McpConnectionRequest = {
      name: form.name.trim(),
      scopes: form.write ? ['read', 'write'] : ['read'],
      allowed_tools: form.tools,
      expires_at: form.expires ? form.expires.toISOString() : null,
    };
    const ok = form.id
      ? await this.store.update(form.id, payload)
      : await this.store.create({ ...payload, client_type: form.clientType });
    if (ok) {
      this.drawerOpen.set(false);
      this.toast.success(this.i18n.translate(form.id ? 'MCP.SAVED' : 'MCP.CREATED'));
    }
  }

  protected async rotate(connection: McpConnection): Promise<void> {
    if (await this.store.rotate(connection.id)) {
      this.toast.success(this.i18n.translate('MCP.ROTATED'));
    }
  }

  protected async revoke(connection: McpConnection): Promise<void> {
    if (await this.store.revoke(connection.id)) {
      this.toast.success(this.i18n.translate('MCP.REVOKED'));
    }
  }

  protected async copy(text: string): Promise<void> {
    await navigator.clipboard.writeText(text);
    this.toast.success(this.i18n.translate('MCP.COPIED'));
  }

  protected snippetsOf(issued: McpIssuedConnection): { key: string; snippet: McpSnippet }[] {
    return Object.entries(issued.snippets).map(([key, snippet]) => ({ key, snippet }));
  }

  protected clientLabel(type: McpClientType): string {
    return `MCP.CLIENT_${type.toUpperCase()}`;
  }

  protected scopeLabel(scope: string): string {
    return scope === 'write' ? 'MCP.SCOPE_WRITE' : 'MCP.SCOPE_READ';
  }

  protected statusLabel(status: McpConnectionStatus): string {
    return `MCP.STATUS_${status.toUpperCase()}`;
  }

  protected statusColor(status: McpConnectionStatus): string {
    return MCP_STATUS_COLORS[status];
  }

  protected callLabel(status: McpCallStatus): string {
    return `MCP.AUDIT_STATUS_${status.toUpperCase()}`;
  }

  protected callColor(status: McpCallStatus): string {
    return MCP_CALL_COLORS[status];
  }

  protected toolKey(tool: McpTool, part: 'TITLE' | 'DESC'): string {
    return mcpToolKey(tool.name, part);
  }

  protected stringify(value: Record<string, unknown>): string {
    return JSON.stringify(value);
  }
}
