import { DatePipe, JsonPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18nService, PermissionsService, WebhookEndpointRequest } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ToastService } from '@shared/ui/toast/toast.service';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { WebhooksStore } from './webhooks.store';
import {
  canRedeliver,
  DELIVERY_COLORS,
  DeliveryStatus,
  EndpointForm,
  groupEventsByModule,
  httpColor,
  maskSecret,
  WebhookDelivery,
  WebhookEndpoint,
} from './webhooks.types';

export const DELIVERY_STATUSES: readonly DeliveryStatus[] = ['pending', 'retrying', 'succeeded', 'dead'];

const emptyForm = (): EndpointForm => ({ id: null, name: '', url: '', description: '', events: [] });

/**
 * Outbound webhooks: endpoints with a drawer to pick the subscribed events by module, the signing secret shown once with
 * copy and rotation, test events, and a delivery log whose rows expand into the JSON that was sent, every attempt with
 * its HTTP status, latency and response excerpt, and a manual retry.
 */
@Component({
  selector: 'app-webhooks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [WebhooksStore],
  imports: [
    DatePipe,
    FormsModule,
    JsonPipe,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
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
    <app-page-header [title]="'WEBHOOKS.TITLE' | translate" [subtitle]="'WEBHOOKS.SUBTITLE' | translate">
      <ng-container ngProjectAs="[header-actions]">
        @if (canWrite()) {
          <button nz-button nzType="primary" type="button" (click)="openCreate()">{{ 'WEBHOOKS.UI.NEW_ENDPOINT' | translate }}</button>
        }
      </ng-container>
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert class="card" nzType="error" nzShowIcon [nzMessage]="error | translate"></nz-alert>
    }

    <nz-tabs (nzSelectedIndexChange)="onTab($event)">
      <nz-tab [nzTitle]="'WEBHOOKS.TAB_ENDPOINTS' | translate">
        <nz-spin [nzSpinning]="store.loading()">
          <nz-table #endpointsTable nzSize="small" [nzData]="store.endpoints()" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'WEBHOOKS.UI.COL_NAME' | translate }}</th>
                <th>{{ 'WEBHOOKS.UI.COL_URL' | translate }}</th>
                <th>{{ 'WEBHOOKS.UI.COL_EVENTS' | translate }}</th>
                <th>{{ 'WEBHOOKS.UI.COL_SECRET' | translate }}</th>
                <th>{{ 'WEBHOOKS.UI.COL_STATUS' | translate }}</th>
                <th>{{ 'WEBHOOKS.UI.COL_FAILURES' | translate }}</th>
                <th>{{ 'WEBHOOKS.UI.COL_LAST_SUCCESS' | translate }}</th>
                <th>{{ 'WEBHOOKS.UI.COL_ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (endpoint of endpointsTable.data; track endpoint.id) {
                <tr>
                  <td>
                    {{ endpoint.name }}
                    @if (endpoint.description) {
                      <br /><small>{{ endpoint.description }}</small>
                    }
                  </td>
                  <td><code>{{ endpoint.url }}</code></td>
                  <td>{{ endpoint.events.length }}</td>
                  <td><code>{{ mask(endpoint) }}</code></td>
                  <td>
                    <nz-tag [nzColor]="endpoint.status === 'active' ? 'green' : 'red'">
                      {{ (endpoint.status === 'active' ? 'WEBHOOKS.UI.STATUS_ACTIVE' : 'WEBHOOKS.UI.STATUS_DISABLED') | translate }}
                    </nz-tag>
                    @if (endpoint.disabled_reason) {
                      <br /><small>{{ 'WEBHOOKS.UI.DISABLED_REASON' | translate }}: {{ endpoint.disabled_reason }}</small>
                    }
                  </td>
                  <td>{{ endpoint.consecutive_failures }}</td>
                  <td>
                    @if (endpoint.last_success_at) {
                      {{ endpoint.last_success_at | date: 'short' }}
                    } @else {
                      {{ 'WEBHOOKS.UI.NEVER' | translate }}
                    }
                  </td>
                  <td>
                    @if (canWrite()) {
                      <button nz-button nzSize="small" type="button" (click)="openEdit(endpoint)">{{ 'WEBHOOKS.UI.EDIT' | translate }}</button>
                      <button nz-button nzSize="small" type="button" (click)="test(endpoint)">{{ 'WEBHOOKS.SEND_TEST' | translate }}</button>
                      <button nz-button nzSize="small" type="button" (click)="toggle(endpoint)">
                        {{ (endpoint.status === 'active' ? 'WEBHOOKS.DISABLE' : 'WEBHOOKS.ENABLE') | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'WEBHOOKS.UI.ROTATE_CONFIRM' | translate"
                        (nzOnConfirm)="rotate(endpoint)"
                      >
                        {{ 'WEBHOOKS.ROTATE_SECRET' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        type="button"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'WEBHOOKS.UI.DELETE_CONFIRM' | translate"
                        (nzOnConfirm)="remove(endpoint)"
                      >
                        {{ 'WEBHOOKS.UI.DELETE' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="8"><nz-empty [nzNotFoundContent]="'WEBHOOKS.UI.ENDPOINTS_EMPTY' | translate"></nz-empty></td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'WEBHOOKS.TAB_DELIVERIES' | translate">
        <div class="filters" role="search">
          <nz-select
            style="min-width: 220px"
            nzAllowClear
            [nzPlaceHolder]="'WEBHOOKS.UI.FILTER_ENDPOINT' | translate"
            [ngModel]="store.filters().endpoint_id ?? null"
            (ngModelChange)="store.setDeliveryFilter({ endpoint_id: $event ?? undefined })"
          >
            @for (endpoint of store.endpoints(); track endpoint.id) {
              <nz-option [nzValue]="endpoint.id" [nzLabel]="endpoint.name"></nz-option>
            }
          </nz-select>
          <nz-select
            style="min-width: 180px"
            nzAllowClear
            [nzPlaceHolder]="'WEBHOOKS.UI.FILTER_STATUS' | translate"
            [ngModel]="store.filters().status ?? null"
            (ngModelChange)="store.setDeliveryFilter({ status: $event ?? undefined })"
          >
            @for (status of statuses; track status) {
              <nz-option [nzValue]="status" [nzLabel]="statusLabel(status) | translate"></nz-option>
            }
          </nz-select>
          <input
            #eventFilter
            nz-input
            style="max-width: 260px"
            [placeholder]="'WEBHOOKS.UI.FILTER_EVENT' | translate"
            [attr.aria-label]="'WEBHOOKS.UI.FILTER_EVENT' | translate"
            [value]="store.filters().event_name ?? ''"
            (keyup.enter)="store.setDeliveryFilter({ event_name: eventFilter.value.trim() || undefined })"
          />
        </div>
        <nz-spin [nzSpinning]="store.loadingDeliveries()">
          <nz-table
            #deliveriesTable
            nzSize="small"
            [nzFrontPagination]="false"
            [nzData]="store.deliveries()"
            [nzTotal]="store.deliveriesMeta()?.total ?? 0"
            [nzPageIndex]="store.deliveriesMeta()?.current_page ?? 1"
            [nzPageSize]="store.deliveriesMeta()?.per_page ?? 20"
            (nzPageIndexChange)="onDeliveriesPageChange($event)"
          >
            <thead>
              <tr>
                <th></th>
                <th>{{ 'WEBHOOKS.UI.DEL_COL_TIME' | translate }}</th>
                <th>{{ 'WEBHOOKS.UI.DEL_COL_EVENT' | translate }}</th>
                <th>{{ 'WEBHOOKS.UI.DEL_COL_ENDPOINT' | translate }}</th>
                <th>{{ 'WEBHOOKS.UI.DEL_COL_STATUS' | translate }}</th>
                <th>{{ 'WEBHOOKS.UI.DEL_COL_ATTEMPTS' | translate }}</th>
                <th>{{ 'WEBHOOKS.UI.DEL_COL_HTTP' | translate }}</th>
                <th>{{ 'WEBHOOKS.UI.DEL_COL_DURATION' | translate }}</th>
                <th>{{ 'WEBHOOKS.UI.DEL_COL_ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (delivery of deliveriesTable.data; track delivery.id) {
                <tr>
                  <td [nzExpand]="isExpanded(delivery.id)" (nzExpandChange)="toggleExpanded(delivery.id, $event)"></td>
                  <td>{{ delivery.created_at | date: 'medium' }}</td>
                  <td>
                    <code>{{ delivery.event_name }}</code>
                    @if (delivery.is_test) {
                      <nz-tag>{{ 'WEBHOOKS.UI.TEST_BADGE' | translate }}</nz-tag>
                    }
                  </td>
                  <td>{{ endpointName(delivery.webhook_endpoint_id) }}</td>
                  <td>
                    <nz-tag [nzColor]="deliveryColor(delivery.status)">{{ statusLabel(delivery.status) | translate }}</nz-tag>
                  </td>
                  <td>{{ delivery.attempts }}</td>
                  <td>
                    @if (delivery.last_response_code !== null) {
                      <nz-tag [nzColor]="httpColor(delivery.last_response_code)">{{ delivery.last_response_code }}</nz-tag>
                    }
                  </td>
                  <td>
                    @if (delivery.last_duration_ms !== null) {
                      {{ delivery.last_duration_ms }} ms
                    }
                  </td>
                  <td>
                    @if (canWrite() && redeliverable(delivery)) {
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'WEBHOOKS.UI.RETRY_CONFIRM' | translate"
                        (nzOnConfirm)="retry(delivery)"
                      >
                        {{ 'WEBHOOKS.UI.RETRY' | translate }}
                      </button>
                    }
                  </td>
                </tr>
                <tr [nzExpand]="isExpanded(delivery.id)">
                  @if (store.details()[delivery.id]; as detail) {
                    <td colspan="9">
                      <h4>{{ 'WEBHOOKS.UI.REQUEST_PAYLOAD' | translate }}</h4>
                      <pre class="json">{{ detail.payload | json }}</pre>
                      <h4>{{ 'WEBHOOKS.UI.ATTEMPTS_LOG' | translate }}</h4>
                      <nz-table nzSize="small" [nzData]="detail.attempt_log" [nzShowPagination]="false">
                        <thead>
                          <tr>
                            <th>{{ 'WEBHOOKS.UI.ATT_COL_NUMBER' | translate }}</th>
                            <th>{{ 'WEBHOOKS.UI.ATT_COL_RESULT' | translate }}</th>
                            <th>{{ 'WEBHOOKS.UI.ATT_COL_CODE' | translate }}</th>
                            <th>{{ 'WEBHOOKS.UI.ATT_COL_DURATION' | translate }}</th>
                            <th>{{ 'WEBHOOKS.UI.ATT_COL_ERROR' | translate }}</th>
                            <th>{{ 'WEBHOOKS.UI.ATT_COL_RESPONSE' | translate }}</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (attempt of detail.attempt_log; track attempt.attempt_number) {
                            <tr>
                              <td>{{ attempt.attempt_number }}</td>
                              <td>
                                <nz-tag [nzColor]="attempt.succeeded ? 'green' : 'red'">
                                  {{ (attempt.succeeded ? 'WEBHOOKS.UI.ATT_OK' : 'WEBHOOKS.UI.ATT_FAILED') | translate }}
                                </nz-tag>
                              </td>
                              <td>
                                @if (attempt.response_code !== null) {
                                  <nz-tag [nzColor]="httpColor(attempt.response_code)">{{ attempt.response_code }}</nz-tag>
                                }
                              </td>
                              <td>{{ attempt.duration_ms }} ms</td>
                              <td>{{ attempt.error }}</td>
                              <td>
                                @if (attempt.response_excerpt) {
                                  <pre class="json">{{ attempt.response_excerpt }}</pre>
                                }
                              </td>
                            </tr>
                          } @empty {
                            <tr>
                              <td colspan="6">{{ 'WEBHOOKS.UI.NO_ATTEMPTS' | translate }}</td>
                            </tr>
                          }
                        </tbody>
                      </nz-table>
                    </td>
                  }
                </tr>
              } @empty {
                <tr>
                  <td colspan="9"><nz-empty [nzNotFoundContent]="'WEBHOOKS.UI.DELIVERIES_EMPTY' | translate"></nz-empty></td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'WEBHOOKS.UI.TAB_CATALOG' | translate">
        @if (store.catalog(); as catalog) {
          <nz-alert
            nzType="info"
            nzShowIcon
            [nzMessage]="'WEBHOOKS.UI.SIGNATURE_TITLE' | translate"
            [nzDescription]="signatureHint"
          ></nz-alert>
          <ng-template #signatureHint>
            {{ 'WEBHOOKS.UI.SIGNATURE_HINT' | translate }}
            <code>{{ catalog.signature.header }}</code>
            @if (catalog.signature.plain_signature; as plain) {
              , <code>{{ plain.header }}</code>
            }
          </ng-template>
          <p>{{ 'WEBHOOKS.UI.CATALOG_HINT' | translate }}</p>
          <nz-table nzSize="small" [nzData]="catalog.events" [nzShowPagination]="false">
            <tbody>
              @for (event of catalog.events; track event.name) {
                <tr>
                  <td>
                    <strong>{{ event.label }}</strong><br /><small>{{ event.description }}</small>
                  </td>
                  <td><code>{{ event.name }}</code></td>
                  <td>{{ event.module }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </nz-tab>
    </nz-tabs>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      [nzWidth]="560"
      [nzTitle]="(form().id ? 'WEBHOOKS.UI.EDIT_ENDPOINT' : 'WEBHOOKS.UI.NEW_ENDPOINT') | translate"
      (nzOnClose)="closeDrawer()"
    >
      <ng-container *nzDrawerContent>
        <div class="field">
          <label for="wh-name">{{ 'WEBHOOKS.UI.FIELD_NAME' | translate }}</label>
          <input id="wh-name" nz-input maxlength="120" [ngModel]="form().name" (ngModelChange)="patchForm({ name: $event })" />
        </div>
        <div class="field">
          <label for="wh-url">{{ 'WEBHOOKS.UI.FIELD_URL' | translate }}</label>
          <input id="wh-url" nz-input placeholder="https://" [ngModel]="form().url" (ngModelChange)="patchForm({ url: $event })" />
          <small>{{ 'WEBHOOKS.UI.FIELD_URL_HINT' | translate }}</small>
        </div>
        <div class="field">
          <label for="wh-description">{{ 'WEBHOOKS.UI.FIELD_DESCRIPTION' | translate }}</label>
          <textarea id="wh-description" nz-input rows="2" [ngModel]="form().description" (ngModelChange)="patchForm({ description: $event })"></textarea>
        </div>
        <div class="field">
          <span class="label">{{ 'WEBHOOKS.UI.FIELD_EVENTS' | translate }}</span>
          <p>
            <small>{{ 'WEBHOOKS.UI.EVENTS_HELP' | translate }}</small>
            <br />
            <small>{{ 'WEBHOOKS.UI.EVENTS_SELECTED' | translate: { count: form().events.length } }}</small>
            <button nz-button nzType="link" nzSize="small" type="button" (click)="selectEvents(allEventNames())">{{ 'WEBHOOKS.UI.SELECT_ALL' | translate }}</button>
            <button nz-button nzType="link" nzSize="small" type="button" (click)="selectEvents([])">{{ 'WEBHOOKS.UI.CLEAR_ALL' | translate }}</button>
          </p>
          @for (group of eventGroups(); track group.module) {
            <div class="event-group">
              <label
                [attr.for]="'wh-group-' + group.module"
                [nzId]="'wh-group-' + group.module"
                nz-checkbox
                [ngModel]="groupChecked(group.module)"
                [nzIndeterminate]="groupIndeterminate(group.module)"
                (ngModelChange)="toggleGroup(group.module, $event)"
              >
                <strong>{{ group.module }}</strong>
              </label>
              @for (event of group.events; track event.name) {
                <div class="event-row">
                  <label [attr.for]="'wh-event-' + event.name" [nzId]="'wh-event-' + event.name" nz-checkbox [ngModel]="form().events.includes(event.name)" (ngModelChange)="toggleEvent(event.name, $event)">
                    {{ event.label }} <code>{{ event.name }}</code>
                  </label>
                </div>
              }
            </div>
          }
        </div>
        <div class="drawer-footer">
          <button nz-button type="button" (click)="closeDrawer()">{{ 'WEBHOOKS.UI.CANCEL' | translate }}</button>
          <button nz-button nzType="primary" type="button" [nzLoading]="store.saving()" [disabled]="!canSave()" (click)="save()">
            {{ 'WEBHOOKS.UI.SAVE' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="store.issued() !== null"
      [nzTitle]="'WEBHOOKS.UI.SECRET_TITLE' | translate"
      [nzMaskClosable]="false"
      [nzFooter]="secretFooter"
      (nzOnCancel)="closeSecret()"
    >
      <ng-container *nzModalContent>
        @if (store.issued(); as issued) {
          <nz-alert nzType="warning" nzShowIcon [nzMessage]="'WEBHOOKS.UI.SECRET_WARNING' | translate"></nz-alert>
          <div class="field">
            <label for="wh-secret">{{ issued.endpointName }} · {{ 'WEBHOOKS.UI.SECRET_LABEL' | translate }}</label>
            <input id="wh-secret" nz-input readonly [type]="secretVisible() ? 'text' : 'password'" [value]="issued.secret" />
            <button nz-button type="button" (click)="secretVisible.set(!secretVisible())">
              {{ (secretVisible() ? 'WEBHOOKS.UI.HIDE' : 'WEBHOOKS.UI.SHOW') | translate }}
            </button>
            <button nz-button type="button" (click)="copy(issued.secret)">{{ 'WEBHOOKS.UI.COPY' | translate }}</button>
          </div>
        }
      </ng-container>
      <ng-template #secretFooter>
        <button nz-button nzType="primary" type="button" (click)="closeSecret()">{{ 'WEBHOOKS.UI.CLOSE' | translate }}</button>
      </ng-template>
    </nz-modal>
  `,
  styles: `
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
    .event-group {
      margin-bottom: 12px;
    }
    .event-row {
      margin-left: 24px;
    }
    .drawer-footer {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .json {
      max-height: 260px;
      overflow: auto;
      padding: 12px;
      white-space: pre-wrap;
      word-break: break-all;
      background: rgba(0, 0, 0, 0.04);
    }
  `,
})
export class WebhooksComponent implements OnInit {
  protected readonly store = inject(WebhooksStore);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);

  protected readonly statuses = DELIVERY_STATUSES;
  protected readonly canWrite = computed(() => this.permissions.canWrite('integrations'));
  protected readonly drawerOpen = signal(false);
  protected readonly form = signal<EndpointForm>(emptyForm());
  protected readonly secretVisible = signal(false);
  protected readonly expanded = signal<ReadonlySet<string>>(new Set());
  protected readonly eventGroups = computed(() => groupEventsByModule(this.store.catalog()?.events ?? []));
  protected readonly allEventNames = computed(() => (this.store.catalog()?.events ?? []).map((e) => e.name));
  protected readonly canSave = computed(() => {
    const form = this.form();
    return form.name.trim() !== '' && /^https:\/\/.+/i.test(form.url.trim()) && form.events.length > 0;
  });

  ngOnInit(): void {
    void this.store.load();
  }

  protected onTab(index: number): void {
    if (index === 1 && this.store.deliveriesMeta() === null) {
      void this.store.loadDeliveries();
    }
  }

  protected openCreate(): void {
    this.form.set(emptyForm());
    this.drawerOpen.set(true);
  }

  protected openEdit(endpoint: WebhookEndpoint): void {
    this.form.set({
      id: endpoint.id,
      name: endpoint.name,
      url: endpoint.url,
      description: endpoint.description ?? '',
      events: [...endpoint.events],
    });
    this.drawerOpen.set(true);
  }

  protected closeDrawer(): void {
    this.drawerOpen.set(false);
  }

  protected patchForm(patch: Partial<EndpointForm>): void {
    this.form.update((current) => ({ ...current, ...patch }));
  }

  protected selectEvents(events: string[]): void {
    this.patchForm({ events: [...events] });
  }

  protected toggleEvent(name: string, enabled: boolean): void {
    this.form.update((current) => ({
      ...current,
      events: enabled ? [...new Set([...current.events, name])] : current.events.filter((e) => e !== name),
    }));
  }

  protected groupEvents(module: string): string[] {
    return this.eventGroups().find((g) => g.module === module)?.events.map((e) => e.name) ?? [];
  }

  protected groupChecked(module: string): boolean {
    const names = this.groupEvents(module);
    return names.length > 0 && names.every((name) => this.form().events.includes(name));
  }

  protected groupIndeterminate(module: string): boolean {
    const names = this.groupEvents(module);
    const selected = names.filter((name) => this.form().events.includes(name)).length;
    return selected > 0 && selected < names.length;
  }

  protected toggleGroup(module: string, enabled: boolean): void {
    const names = new Set(this.groupEvents(module));
    this.form.update((current) => ({
      ...current,
      events: enabled ? [...new Set([...current.events, ...names])] : current.events.filter((e) => !names.has(e)),
    }));
  }

  protected async save(): Promise<void> {
    const form = this.form();
    const payload: WebhookEndpointRequest = {
      name: form.name.trim(),
      url: form.url.trim(),
      description: form.description.trim() === '' ? null : form.description.trim(),
      events: form.events,
    };
    if (await this.store.save(form.id, payload)) {
      this.drawerOpen.set(false);
      this.secretVisible.set(false);
      this.toast.success(this.i18n.translate(form.id ? 'WEBHOOKS.UI.SAVED' : 'WEBHOOKS.UI.CREATED'));
    }
  }

  protected async rotate(endpoint: WebhookEndpoint): Promise<void> {
    if (await this.store.rotate(endpoint)) {
      this.secretVisible.set(false);
      this.toast.success(this.i18n.translate('WEBHOOKS.UI.ROTATED'));
    }
  }

  protected async toggle(endpoint: WebhookEndpoint): Promise<void> {
    if (await this.store.setEnabled(endpoint, endpoint.status !== 'active')) {
      this.toast.success(this.i18n.translate('WEBHOOKS.UI.TOGGLED'));
    }
  }

  protected async test(endpoint: WebhookEndpoint): Promise<void> {
    if (await this.store.test(endpoint)) {
      this.toast.success(this.i18n.translate('WEBHOOKS.UI.TEST_QUEUED'));
    }
  }

  protected async remove(endpoint: WebhookEndpoint): Promise<void> {
    if (await this.store.remove(endpoint)) {
      this.toast.success(this.i18n.translate('WEBHOOKS.UI.DELETED'));
    }
  }

  protected closeSecret(): void {
    this.secretVisible.set(false);
    this.store.dismissIssued();
  }

  protected async copy(text: string): Promise<void> {
    await navigator.clipboard.writeText(text);
    this.toast.success(this.i18n.translate('WEBHOOKS.UI.COPIED'));
  }

  protected isExpanded(id: string): boolean {
    return this.expanded().has(id);
  }

  protected toggleExpanded(id: string, open: boolean): void {
    this.expanded.update((current) => {
      const next = new Set(current);
      if (open) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
    if (open) {
      void this.store.openDelivery(id);
    }
  }

  protected onDeliveriesPageChange(page: number): void {
    if (page === (this.store.deliveriesMeta()?.current_page ?? 1)) {
      return;
    }
    void this.store.setDeliveriesPage(page);
  }

  protected async retry(delivery: WebhookDelivery): Promise<void> {
    if (await this.store.redeliver(delivery.id)) {
      this.toast.success(this.i18n.translate('WEBHOOKS.UI.REDELIVERED'));
    }
  }

  protected endpointName(id: string): string {
    return this.store.endpoints().find((e) => e.id === id)?.name ?? id;
  }

  protected mask(endpoint: WebhookEndpoint): string {
    return maskSecret(endpoint.secret_hint);
  }

  protected statusLabel(status: DeliveryStatus): string {
    return `WEBHOOKS.STATUS_${status.toUpperCase()}`;
  }

  protected deliveryColor(status: DeliveryStatus): string {
    return DELIVERY_COLORS[status];
  }

  protected redeliverable(delivery: WebhookDelivery): boolean {
    return canRedeliver(delivery);
  }

  protected httpColor(code: number | null): string {
    return httpColor(code);
  }
}
