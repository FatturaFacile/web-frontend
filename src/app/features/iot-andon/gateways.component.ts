import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  IOT_NODE_MAPPING_KEYS,
  IotGateway,
  IotGatewayPayload,
  IotMappingValidation,
  IotNodeMappings,
  IotProtocol,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { reportOutcome } from './iot-andon.notify';
import { IotStore } from './iot-andon.store';
import { blankToNull, dispatchColor, toNumber } from './iot-andon.util';

interface GatewayForm {
  id: string | null;
  name: string;
  code: string;
  protocol_type: IotProtocol;
  endpoint: string;
  work_center_id: string | null;
  micro_stop_threshold_seconds: number;
  nominal_cycle_time_seconds: number;
  kwh_unit_cost_rate: number;
  is_active: boolean;
  authUser: string;
  authSecret: string;
  hasAuth: boolean;
  mappings: Record<string, string>;
}

function blankForm(): GatewayForm {
  return {
    id: null,
    name: '',
    code: '',
    protocol_type: 'OPC_UA',
    endpoint: '',
    work_center_id: null,
    micro_stop_threshold_seconds: 180,
    nominal_cycle_time_seconds: 60,
    kwh_unit_cost_rate: 0,
    is_active: true,
    authUser: '',
    authSecret: '',
    hasAuth: false,
    mappings: {},
  };
}

/**
 * IoT gateways and PLC node mapping (Mod 163): master list, drawer to configure a CNC/PLC gateway (protocol, endpoint, write-only credentials,
 * thresholds, energy rate, the nine node / register mappings), connection test, mapping validation and the recent downlink / uplink logs.
 */
@Component({
  selector: 'app-iot-gateways',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    <div class="toolbar">
      <input
        nz-input
        class="search"
        data-test="search"
        [placeholder]="'iot.action.search' | translate"
        [ngModel]="search()"
        (ngModelChange)="search.set($event)"
        (keydown.enter)="applySearch()"
      />
      <nz-select class="select" nzAllowClear [nzPlaceHolder]="'iot.field.protocol' | translate" [ngModel]="protocolFilter()" (ngModelChange)="protocolFilter.set($event); applySearch()">
        @for (protocol of protocols(); track protocol) {
          <nz-option [nzValue]="protocol" [nzLabel]="'iot.enum.protocol.' + protocol | translate"></nz-option>
        }
      </nz-select>
      <button nz-button nzType="primary" type="button" data-test="new-gateway" (click)="open(null)">
        {{ 'iot.action.newGateway' | translate }}
      </button>
    </div>

    @if (store.error(); as key) {
      <nz-alert nzType="error" nzShowIcon nzCloseable [nzMessage]="key | translate" (nzOnClose)="store.clearError()"></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        [nzData]="store.gateways()"
        nzSize="small"
        [nzFrontPagination]="false"
        [nzTotal]="store.gatewayTotal()"
        [nzPageIndex]="store.gatewayPage()"
        [nzPageSize]="store.gatewayPageSize()"
        (nzPageIndexChange)="store.setGatewayPage($event, store.gatewayPageSize())"
        (nzPageSizeChange)="store.setGatewayPage(1, $event)"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'iot.field.code' | translate }}</th>
            <th scope="col">{{ 'iot.field.name' | translate }}</th>
            <th scope="col">{{ 'iot.field.protocol' | translate }}</th>
            <th scope="col">{{ 'iot.field.workCenter' | translate }}</th>
            <th scope="col">{{ 'iot.field.heartbeat' | translate }}</th>
            <th scope="col">{{ 'iot.field.active' | translate }}</th>
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody>
          @for (gateway of table.data; track gateway.id) {
            <tr [attr.data-gateway]="gateway.id">
              <td>{{ gateway.code }}</td>
              <td>{{ gateway.name }}</td>
              <td>{{ 'iot.enum.protocol.' + gateway.protocol_type | translate }}</td>
              <td>{{ gateway.work_center?.name }}</td>
              <td>
                <nz-tag [nzColor]="heartbeatColor(gateway.heartbeat_status)">{{ 'iot.enum.heartbeat.' + gateway.heartbeat_status | translate }}</nz-tag>
              </td>
              <td>{{ (gateway.is_active ? 'iot.common.yes' : 'iot.common.no') | translate }}</td>
              <td>
                <button nz-button nzSize="small" type="button" data-test="edit" (click)="open(gateway)">{{ 'iot.action.edit' | translate }}</button>
                <button nz-button nzSize="small" nzDanger type="button" data-test="delete" (click)="remove(gateway)">{{ 'iot.action.delete' | translate }}</button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-drawer
      [nzVisible]="form() !== null"
      [nzWidth]="760"
      [nzTitle]="(form()?.id ? 'iot.gateway.edit' : 'iot.gateway.new') | translate"
      (nzOnClose)="close()"
    >
      <ng-container *nzDrawerContent>
        @if (form(); as f) {
          <div class="grid">
            <div class="field">
              <label for="iot-g-name">{{ 'iot.field.name' | translate }}</label>
              <input nz-input id="iot-g-name" data-test="name" [ngModel]="f.name" (ngModelChange)="patch({ name: $event })" />
            </div>
            <div class="field">
              <label for="iot-g-code">{{ 'iot.field.code' | translate }}</label>
              <input nz-input id="iot-g-code" data-test="code" [ngModel]="f.code" (ngModelChange)="patch({ code: $event })" />
            </div>
            <div class="field">
              <label for="iot-g-protocol">{{ 'iot.field.protocol' | translate }}</label>
              <nz-select id="iot-g-protocol" class="full" [ngModel]="f.protocol_type" (ngModelChange)="patch({ protocol_type: $event })">
                @for (protocol of protocols(); track protocol) {
                  <nz-option [nzValue]="protocol" [nzLabel]="'iot.enum.protocol.' + protocol | translate"></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="iot-g-wc">{{ 'iot.field.workCenter' | translate }}</label>
              <nz-select id="iot-g-wc" class="full" nzAllowClear [ngModel]="f.work_center_id" (ngModelChange)="patch({ work_center_id: $event })">
                @for (wc of store.lookups()?.work_centers ?? []; track wc.id) {
                  <nz-option [nzValue]="wc.id" [nzLabel]="wc.code + ' · ' + wc.name"></nz-option>
                }
              </nz-select>
            </div>
            <div class="field wide">
              <label for="iot-g-endpoint">{{ 'iot.field.endpoint' | translate }}</label>
              <input nz-input id="iot-g-endpoint" data-test="endpoint" [ngModel]="f.endpoint" (ngModelChange)="patch({ endpoint: $event })" />
            </div>
            <div class="field">
              <label for="iot-g-user">{{ 'iot.field.authUser' | translate }}</label>
              <input nz-input id="iot-g-user" autocomplete="off" [ngModel]="f.authUser" (ngModelChange)="patch({ authUser: $event })" />
            </div>
            <div class="field">
              <label for="iot-g-secret">{{ 'iot.field.authSecret' | translate }}</label>
              <input
                nz-input
                id="iot-g-secret"
                type="password"
                autocomplete="new-password"
                [placeholder]="(f.hasAuth ? 'iot.gateway.authKept' : 'iot.gateway.authNone') | translate"
                [ngModel]="f.authSecret"
                (ngModelChange)="patch({ authSecret: $event })"
              />
            </div>
            <div class="field">
              <label for="iot-g-micro">{{ 'iot.field.microStopThreshold' | translate }}</label>
              <nz-input-number id="iot-g-micro" class="full" [nzMin]="1" [ngModel]="f.micro_stop_threshold_seconds" (ngModelChange)="patch({ micro_stop_threshold_seconds: $event })"></nz-input-number>
            </div>
            <div class="field">
              <label for="iot-g-cycle">{{ 'iot.field.nominalCycleTime' | translate }}</label>
              <nz-input-number id="iot-g-cycle" class="full" [nzMin]="0" [ngModel]="f.nominal_cycle_time_seconds" (ngModelChange)="patch({ nominal_cycle_time_seconds: $event })"></nz-input-number>
            </div>
            <div class="field">
              <label for="iot-g-rate">{{ 'iot.field.kwhRate' | translate }}</label>
              <nz-input-number id="iot-g-rate" class="full" [nzMin]="0" [nzStep]="0.01" [ngModel]="f.kwh_unit_cost_rate" (ngModelChange)="patch({ kwh_unit_cost_rate: $event })"></nz-input-number>
            </div>
            <div class="field">
              <label for="iot-g-active">{{ 'iot.field.active' | translate }}</label>
              <nz-switch id="iot-g-active" [ngModel]="f.is_active" (ngModelChange)="patch({ is_active: $event })"></nz-switch>
            </div>
          </div>

          <h4>{{ 'iot.gateway.mappings' | translate }}</h4>
          <div class="grid">
            @for (key of mappingKeys; track key) {
              <div class="field">
                <label [for]="'iot-g-map-' + key">{{ 'iot.mapping.' + key | translate }}</label>
                <input nz-input [id]="'iot-g-map-' + key" [attr.data-mapping]="key" [ngModel]="f.mappings[key] ?? ''" (ngModelChange)="patchMapping(key, $event)" />
                @for (code of validation()?.errors?.[key] ?? []; track code) {
                  <div class="invalid">{{ 'iot.mappingError.' + code | translate }}</div>
                }
              </div>
            }
          </div>

          <div class="buttons">
            <button nz-button type="button" data-test="validate" (click)="validate()">{{ 'iot.action.validateMappings' | translate }}</button>
            <button nz-button type="button" data-test="test" [disabled]="f.id === null" [nzLoading]="store.saving()" (click)="testConnection()">{{ 'iot.action.testConnection' | translate }}</button>
            <button nz-button nzType="primary" type="button" data-test="save" [disabled]="!canSave()" [nzLoading]="store.saving()" (click)="save()">{{ 'iot.action.save' | translate }}</button>
          </div>

          @if (validation(); as result) {
            <nz-alert
              class="gap"
              [nzType]="result.valid ? 'success' : 'warning'"
              nzShowIcon
              [nzMessage]="(result.valid ? 'iot.gateway.mappingsValid' : 'iot.gateway.mappingsInvalid') | translate"
            ></nz-alert>
          }

          @if (store.connectionTest(); as test) {
            <nz-alert
              class="gap"
              data-test="connection-result"
              [nzType]="test.reachable ? 'success' : 'error'"
              nzShowIcon
              [nzMessage]="(test.reachable ? 'iot.gateway.reachable' : 'iot.gateway.unreachable') | translate"
              [nzDescription]="describeTest(test.latency_ms, test.issues)"
            ></nz-alert>
          }

          @if (f.id !== null && store.logs(); as logs) {
            <h4>{{ 'iot.gateway.downlinks' | translate }}</h4>
            <nz-table [nzData]="logs.downlinks" nzSize="small" [nzFrontPagination]="false">
              <thead>
                <tr>
                  <th scope="col">{{ 'iot.field.dispatchedAt' | translate }}</th>
                  <th scope="col">{{ 'iot.field.partProgram' | translate }}</th>
                  <th scope="col">{{ 'iot.field.targetQuantity' | translate }}</th>
                  <th scope="col">{{ 'iot.field.status' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of logs.downlinks; track row.id) {
                  <tr>
                    <td>{{ row.dispatched_at }}</td>
                    <td>{{ row.part_program_code }}</td>
                    <td>{{ row.target_quantity }}</td>
                    <td><nz-tag [nzColor]="dispatchColor(row.dispatch_status)">{{ 'iot.enum.dispatchStatus.' + row.dispatch_status | translate }}</nz-tag></td>
                  </tr>
                }
              </tbody>
            </nz-table>

            <h4>{{ 'iot.gateway.uplinks' | translate }}</h4>
            <nz-table [nzData]="logs.uplinks" nzSize="small" [nzFrontPagination]="false">
              <thead>
                <tr>
                  <th scope="col">{{ 'iot.field.recordedAt' | translate }}</th>
                  <th scope="col">{{ 'iot.field.status' | translate }}</th>
                  <th scope="col">{{ 'iot.metric.goodParts' | translate }}</th>
                  <th scope="col">{{ 'iot.metric.scrapParts' | translate }}</th>
                  <th scope="col">{{ 'iot.metric.power' | translate }}</th>
                  <th scope="col">{{ 'iot.field.alarm' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of logs.uplinks; track row.id) {
                  <tr>
                    <td>{{ row.recorded_at }}</td>
                    <td>{{ 'iot.enum.status.' + row.machine_status | translate }}</td>
                    <td>{{ row.good_parts_delta }}</td>
                    <td>{{ row.scrap_parts_delta }}</td>
                    <td>{{ row.instant_power_kw ?? '–' }}</td>
                    <td>{{ row.alarm_code ?? '' }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 16px;
    }
    .search {
      width: 260px;
    }
    .select {
      min-width: 200px;
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px 16px;
    }
    .field label {
      display: block;
      font-weight: 600;
      margin-bottom: 2px;
    }
    .wide {
      grid-column: 1 / -1;
    }
    .full {
      width: 100%;
    }
    .invalid {
      color: #cf1322;
      font-size: 12px;
    }
    .buttons {
      display: flex;
      gap: 8px;
      margin-top: 16px;
    }
    .gap {
      margin-top: 12px;
    }
  `,
})
export class GatewaysComponent implements OnInit {
  protected readonly store = inject(IotStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  protected readonly mappingKeys = IOT_NODE_MAPPING_KEYS;
  protected readonly form = signal<GatewayForm | null>(null);
  protected readonly validation = signal<IotMappingValidation | null>(null);
  protected readonly search = signal('');
  protected readonly protocolFilter = signal<string | null>(null);

  protected readonly protocols = computed(() => this.store.dictionary()?.protocol_types ?? []);
  protected readonly canSave = computed(() => {
    const f = this.form();
    return f !== null && f.name.trim() !== '' && f.code.trim() !== '' && f.endpoint.trim() !== '';
  });

  protected readonly dispatchColor = dispatchColor;

  ngOnInit(): void {
    void this.store.loadGateways();
  }

  protected heartbeatColor(status: string): string {
    return status === 'ONLINE' ? 'green' : status === 'DEGRADED' ? 'orange' : 'red';
  }

  protected applySearch(): void {
    void this.store.setGatewayFilters({
      search: blankToNull(this.search()) ?? undefined,
      protocol_type: this.protocolFilter() ?? undefined,
    });
  }

  protected open(gateway: IotGateway | null): void {
    this.validation.set(null);
    this.store.clearGatewayDetail();
    if (gateway === null) {
      this.form.set(blankForm());
      return;
    }
    this.form.set({
      id: gateway.id,
      name: gateway.name,
      code: gateway.code,
      protocol_type: gateway.protocol_type,
      endpoint: gateway.endpoint_url_or_topic,
      work_center_id: gateway.work_center_id,
      micro_stop_threshold_seconds: gateway.micro_stop_threshold_seconds,
      nominal_cycle_time_seconds: toNumber(gateway.nominal_cycle_time_seconds),
      kwh_unit_cost_rate: toNumber(gateway.kwh_unit_cost_rate),
      is_active: gateway.is_active,
      authUser: '',
      authSecret: '',
      hasAuth: gateway.has_auth_config,
      mappings: Object.fromEntries(
        Object.entries(gateway.node_mappings).map(([key, value]) => [key, value ?? '']),
      ),
    });
    void this.store.loadLogs(gateway.id);
  }

  protected close(): void {
    this.form.set(null);
    this.store.clearGatewayDetail();
  }

  protected patch(change: Partial<GatewayForm>): void {
    this.form.update((f) => (f === null ? f : { ...f, ...change }));
  }

  protected patchMapping(key: string, value: string): void {
    this.form.update((f) => (f === null ? f : { ...f, mappings: { ...f.mappings, [key]: value } }));
  }

  protected async validate(): Promise<void> {
    const f = this.form();
    if (f !== null) {
      this.validation.set(await this.store.validateMappings(f.protocol_type, this.mappingsOf(f)));
    }
  }

  protected async testConnection(): Promise<void> {
    const f = this.form();
    if (f?.id) {
      const outcome = await this.store.testConnection(f.id);
      if (!outcome.ok) {
        reportOutcome(this.message, this.translate, outcome, 'iot.message.tested');
      }
    }
  }

  protected describeTest(latency: number | null, issues: string[]): string {
    const parts = issues.map((code) => this.translate.instant(`iot.issue.${code}`));
    if (latency !== null) {
      parts.unshift(`${latency} ms`);
    }
    return parts.join(' · ');
  }

  protected async save(): Promise<void> {
    const f = this.form();
    if (f === null) {
      return;
    }
    const outcome = await this.store.saveGateway(f.id, this.payloadOf(f));
    if (reportOutcome(this.message, this.translate, outcome, 'iot.message.gatewaySaved')) {
      this.close();
    }
  }

  protected async remove(gateway: IotGateway): Promise<void> {
    const outcome = await this.store.deleteGateway(gateway.id);
    reportOutcome(this.message, this.translate, outcome, 'iot.message.gatewayDeleted');
  }

  private mappingsOf(f: GatewayForm): Partial<IotNodeMappings> {
    const mappings: Partial<IotNodeMappings> = {};
    for (const key of IOT_NODE_MAPPING_KEYS) {
      mappings[key] = blankToNull(f.mappings[key]);
    }
    return mappings;
  }

  private payloadOf(f: GatewayForm): IotGatewayPayload {
    const payload: IotGatewayPayload = {
      work_center_id: f.work_center_id,
      name: f.name.trim(),
      code: f.code.trim(),
      protocol_type: f.protocol_type,
      endpoint_url_or_topic: f.endpoint.trim(),
      node_mappings: this.mappingsOf(f),
      micro_stop_threshold_seconds: f.micro_stop_threshold_seconds,
      nominal_cycle_time_seconds: f.nominal_cycle_time_seconds,
      kwh_unit_cost_rate: f.kwh_unit_cost_rate,
      is_active: f.is_active,
    };
    // The credentials are write-only: they are sent only when the operator typed them, otherwise the stored ones stay.
    if (f.authUser.trim() !== '' || f.authSecret !== '') {
      payload.auth_config = { username: f.authUser.trim(), secret: f.authSecret };
    }
    return payload;
  }
}
