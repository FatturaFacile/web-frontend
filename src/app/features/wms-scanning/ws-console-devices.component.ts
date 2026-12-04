import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import {
  WS_AUDIO_CUES,
  WS_CONFLICT_POLICIES,
  WS_DEVICE_STATUSES,
  WS_DRIVERS,
  WS_LED_COLORS,
  WS_SIGNALS,
  WsConflictPolicy,
  WsDevice,
  WsDeviceStatus,
  WsDriver,
  WsFeedbackRule,
  WsFeedbackRules,
  WsProfile,
  WsProfileConfig,
  WsProvisioning,
  WsSignal,
} from '@core';
import { TranslatePipe } from '@shared';
import { WsLabelPipe, WsNoticeComponent, WsTagComponent } from './ws-shared.components';
import { WsConsoleStore } from './ws.stores';
import {
  cleanProfileConfig,
  describeAge,
  DRIVER_ICON,
  formatVibration,
  heartbeatAgeSeconds,
  HeartbeatAge,
  parseVibration,
  prettyJson,
  PROFILE_FIELDS,
  ProfileField,
} from './ws.util';

interface DeviceForm {
  id: string | null;
  device_uid: string;
  name: string;
  vendor_driver: WsDriver;
  model: string;
  os_version: string;
  app_version: string;
  warehouse_id: string | null;
  profile_id: string | null;
  status: WsDeviceStatus;
}

interface RuleForm {
  beep: string | null;
  vibrate: string;
  led: string | null;
  duration_ms: number | null;
}

interface ProfileForm {
  id: string | null;
  code: string;
  name: string;
  vendor_driver: WsDriver;
  description: string;
  config: Record<string, unknown>;
  symbologies: string[];
  feedback: Record<WsSignal, RuleForm>;
  wedge: {
    prefix: string;
    suffix: string;
    inter_char_ms: number | null;
    min_length: number | null;
  };
  /** Null follows the company-wide policy. */
  conflict_policy: WsConflictPolicy | null;
  is_default: boolean;
  is_active: boolean;
}

function emptyDevice(): DeviceForm {
  return {
    id: null,
    device_uid: '',
    name: '',
    vendor_driver: 'zebra_datawedge',
    model: '',
    os_version: '',
    app_version: '',
    warehouse_id: null,
    profile_id: null,
    status: 'active',
  };
}

function ruleForm(rule: WsFeedbackRule | undefined): RuleForm {
  return {
    beep: rule?.beep ?? null,
    vibrate: formatVibration(rule?.vibrate_ms),
    led: rule?.led ?? null,
    duration_ms: rule?.duration_ms ?? null,
  };
}

function profileForm(profile: WsProfile | null): ProfileForm {
  return {
    id: profile?.id ?? null,
    code: profile?.code ?? '',
    name: profile?.name ?? '',
    vendor_driver: profile?.vendor_driver ?? 'zebra_datawedge',
    description: profile?.description ?? '',
    config: { ...(profile?.config ?? {}) },
    symbologies: [...(profile?.symbologies ?? [])],
    feedback: {
      success: ruleForm(profile?.feedback_rules.success),
      warning: ruleForm(profile?.feedback_rules.warning),
      error: ruleForm(profile?.feedback_rules.error),
    },
    wedge: {
      prefix: profile?.wedge.prefix ?? '',
      suffix: profile?.wedge.suffix ?? '',
      inter_char_ms: profile?.wedge.inter_char_ms ?? null,
      min_length: profile?.wedge.min_length ?? null,
    },
    conflict_policy: profile?.conflict_policy ?? null,
    is_default: profile?.is_default ?? false,
    is_active: profile?.is_active ?? true,
  };
}

/** Scanning devices (registry, battery, heartbeat, provisioning) and the hardware profiles they share. */
@Component({
  selector: 'app-ws-console-devices',
  imports: [
    DatePipe,
    FormsModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    TranslatePipe,
    WsLabelPipe,
    WsNoticeComponent,
    WsTagComponent,
  ],
  styleUrl: './ws.scss',
  template: `
    <app-ws-notice [notice]="store.feedback()" (closed)="store.clearFeedback()"></app-ws-notice>

    <div class="toolbar">
      <h3 style="margin: 0">{{ 'WMSSCAN.UI.dev.devices' | translate }}</h3>
      <span class="spacer"></span>
      <button type="button" nz-button (click)="store.loadDevices()">
        <i class="fa-solid fa-rotate" aria-hidden="true"></i>
        {{ 'WMSSCAN.UI.act.refresh' | translate }}
      </button>
      <button type="button" nz-button nzType="primary" (click)="newDevice()">
        <i class="fa-solid fa-plus" aria-hidden="true"></i>
        {{ 'WMSSCAN.UI.dev.register' | translate }}
      </button>
    </div>

    <nz-table
      #devicesTable
      nzSize="small"
      [nzData]="store.devices()"
      [nzLoading]="store.loading()"
      [nzPageSize]="15"
    >
      <thead>
        <tr>
          <th>{{ 'WMSSCAN.UI.dev.name' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.dev.driver' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.dev.status' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.dev.link' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.dev.battery' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.dev.heartbeat' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.dev.profile' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.dev.warehouse' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (device of devicesTable.data; track device.id) {
          <tr>
            <td>
              {{ device.name }}
              <div class="hint mono">{{ device.device_uid }}</div>
            </td>
            <td>
              <app-ws-tag
                [value]="device.vendor_driver"
                group="driver"
                [icon]="driverIcon(device.vendor_driver)"
              ></app-ws-tag>
              @if (device.model) {
                <div class="hint">{{ device.model }}</div>
              }
            </td>
            <td>
              <app-ws-tag
                [value]="device.status"
                group="status"
                [color]="device.status === 'active' ? 'green' : 'default'"
              ></app-ws-tag>
            </td>
            <td>
              <app-ws-tag
                [value]="device.is_online ? 'online' : 'offline'"
                group="link"
                [color]="device.is_online ? 'green' : 'orange'"
                [icon]="device.is_online ? 'fa-solid fa-wifi' : 'fa-solid fa-plane'"
              ></app-ws-tag>
            </td>
            <td>
              @if (device.battery_level !== null) {
                <i [class]="batteryIcon(device.battery_level)" aria-hidden="true"></i>
                {{ device.battery_level }} %
                @if (device.is_charging) {
                  <i class="fa-solid fa-bolt" aria-hidden="true"></i>
                  <span class="hint">{{ 'WMSSCAN.UI.dev.charging' | translate }}</span>
                }
              } @else {
                <span class="hint">—</span>
              }
            </td>
            <td>
              @if (ageOf(device); as age) {
                {{ 'WMSSCAN.UI.dev.age_' + age.unit | translate: { value: age.value } }}
                <div class="hint">{{ device.last_heartbeat_at | date: 'short' }}</div>
              } @else {
                <span class="hint">{{ 'WMSSCAN.UI.dev.never' | translate }}</span>
              }
            </td>
            <td>{{ device.profile?.code ?? '' }}</td>
            <td>{{ device.warehouse?.name ?? '' }}</td>
            <td>
              <div class="ws-actions" style="margin: 0">
                <button type="button" nz-button nzSize="small" (click)="editDevice(device)">
                  {{ 'WMSSCAN.UI.common.edit' | translate }}
                </button>
                <button type="button" nz-button nzSize="small" (click)="showProvisioning(device)">
                  {{ 'WMSSCAN.UI.dev.provisioning' | translate }}
                </button>
                <button
                  type="button"
                  nz-button
                  nzSize="small"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'WMSSCAN.UI.dev.confirmRetire' | translate"
                  [disabled]="device.status === 'retired' || store.busy()"
                  (nzOnConfirm)="store.retireDevice(device)"
                >
                  {{ 'WMSSCAN.UI.dev.retire' | translate }}
                </button>
                <button
                  type="button"
                  nz-button
                  nzSize="small"
                  nzDanger
                  nz-popconfirm
                  [nzPopconfirmTitle]="'WMSSCAN.UI.dev.confirmDelete' | translate"
                  [disabled]="store.busy()"
                  (nzOnConfirm)="store.deleteDevice(device.id)"
                >
                  {{ 'WMSSCAN.UI.common.delete' | translate }}
                </button>
              </div>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
    @if (store.devices().length === 0 && !store.loading()) {
      <p class="hint">{{ 'WMSSCAN.UI.dev.empty' | translate }}</p>
    }

    <div class="toolbar" style="margin-top: 32px">
      <h3 style="margin: 0">{{ 'WMSSCAN.UI.prof.profiles' | translate }}</h3>
      <span class="spacer"></span>
      <button type="button" nz-button nzType="primary" (click)="newProfile()">
        <i class="fa-solid fa-plus" aria-hidden="true"></i>
        {{ 'WMSSCAN.UI.prof.create' | translate }}
      </button>
    </div>

    <nz-table #profilesTable nzSize="small" [nzData]="store.profiles()" [nzPageSize]="15">
      <thead>
        <tr>
          <th>{{ 'WMSSCAN.UI.prof.code' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.prof.name' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.dev.driver' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.prof.flags' | translate }}</th>
          <th>{{ 'WMSSCAN.UI.prof.devices' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (profile of profilesTable.data; track profile.id) {
          <tr>
            <td class="mono">{{ profile.code }}</td>
            <td>{{ profile.name }}</td>
            <td>
              <app-ws-tag
                [value]="profile.vendor_driver"
                group="driver"
                [icon]="driverIcon(profile.vendor_driver)"
              ></app-ws-tag>
            </td>
            <td>
              @if (profile.is_default) {
                <app-ws-tag
                  value="default"
                  group="flag"
                  color="blue"
                  icon="fa-solid fa-star"
                ></app-ws-tag>
              }
              <app-ws-tag
                [value]="profile.is_active ? 'active' : 'inactive'"
                group="flag"
                [color]="profile.is_active ? 'green' : 'default'"
              ></app-ws-tag>
            </td>
            <td>{{ profile.devices_count ?? 0 }}</td>
            <td>
              <div class="ws-actions" style="margin: 0">
                <button type="button" nz-button nzSize="small" (click)="editProfile(profile)">
                  {{ 'WMSSCAN.UI.common.edit' | translate }}
                </button>
                <button
                  type="button"
                  nz-button
                  nzSize="small"
                  nzDanger
                  nz-popconfirm
                  [nzPopconfirmTitle]="'WMSSCAN.UI.prof.confirmDelete' | translate"
                  [disabled]="store.busy()"
                  (nzOnConfirm)="store.deleteProfile(profile.id)"
                >
                  {{ 'WMSSCAN.UI.common.delete' | translate }}
                </button>
              </div>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
    @if (store.profiles().length === 0) {
      <p class="hint">{{ 'WMSSCAN.UI.prof.empty' | translate }}</p>
    }

    <nz-modal
      [nzVisible]="deviceForm() !== null"
      [nzTitle]="'WMSSCAN.UI.dev.formTitle' | translate"
      [nzOkText]="'WMSSCAN.UI.common.save' | translate"
      [nzCancelText]="'WMSSCAN.UI.common.cancel' | translate"
      [nzOkLoading]="store.busy()"
      (nzOnCancel)="deviceForm.set(null)"
      (nzOnOk)="saveDevice()"
    >
      <ng-container *nzModalContent>
        @if (deviceForm(); as form) {
          <div class="form-grid">
            <div class="field">
              <label for="ws-dev-uid">{{ 'WMSSCAN.UI.dev.uid' | translate }}</label>
              <input
                id="ws-dev-uid"
                nz-input
                [disabled]="form.id !== null"
                [(ngModel)]="form.device_uid"
              />
            </div>
            <div class="field">
              <label for="ws-dev-name">{{ 'WMSSCAN.UI.dev.name' | translate }}</label>
              <input id="ws-dev-name" nz-input [(ngModel)]="form.name" />
            </div>
            <div class="field">
              <label for="ws-dev-driver">{{ 'WMSSCAN.UI.dev.driver' | translate }}</label>
              <nz-select nzId="ws-dev-driver" [(ngModel)]="form.vendor_driver">
                @for (driver of drivers; track driver) {
                  <nz-option [nzValue]="driver" [nzLabel]="driver | wsLabel: 'driver'"></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="ws-dev-model">{{ 'WMSSCAN.UI.dev.model' | translate }}</label>
              <input id="ws-dev-model" nz-input [(ngModel)]="form.model" />
            </div>
            <div class="field">
              <label for="ws-dev-os">{{ 'WMSSCAN.UI.dev.os' | translate }}</label>
              <input id="ws-dev-os" nz-input [(ngModel)]="form.os_version" />
            </div>
            <div class="field">
              <label for="ws-dev-app">{{ 'WMSSCAN.UI.dev.app' | translate }}</label>
              <input id="ws-dev-app" nz-input [(ngModel)]="form.app_version" />
            </div>
            <div class="field">
              <label for="ws-dev-warehouse">{{ 'WMSSCAN.UI.dev.warehouse' | translate }}</label>
              <nz-select nzId="ws-dev-warehouse" nzAllowClear [(ngModel)]="form.warehouse_id">
                @for (option of store.warehouses(); track option.id) {
                  <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="ws-dev-profile">{{ 'WMSSCAN.UI.dev.profile' | translate }}</label>
              <nz-select nzId="ws-dev-profile" nzAllowClear [(ngModel)]="form.profile_id">
                @for (profile of profilesFor(form.vendor_driver); track profile.id) {
                  <nz-option
                    [nzValue]="profile.id"
                    [nzLabel]="profile.code + ' · ' + profile.name"
                  ></nz-option>
                }
              </nz-select>
            </div>
            @if (form.id !== null) {
              <div class="field">
                <label for="ws-dev-status">{{ 'WMSSCAN.UI.dev.status' | translate }}</label>
                <nz-select nzId="ws-dev-status" [(ngModel)]="form.status">
                  @for (status of statuses; track status) {
                    <nz-option
                      [nzValue]="status"
                      [nzLabel]="status | wsLabel: 'status'"
                    ></nz-option>
                  }
                </nz-select>
              </div>
            }
          </div>
        }
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="profileEditor() !== null"
      [nzTitle]="'WMSSCAN.UI.prof.formTitle' | translate"
      [nzWidth]="860"
      [nzOkText]="'WMSSCAN.UI.common.save' | translate"
      [nzCancelText]="'WMSSCAN.UI.common.cancel' | translate"
      [nzOkLoading]="store.busy()"
      (nzOnCancel)="profileEditor.set(null)"
      (nzOnOk)="saveProfile()"
    >
      <ng-container *nzModalContent>
        @if (profileEditor(); as form) {
          <div class="form-grid">
            <div class="field">
              <label for="ws-prof-code">{{ 'WMSSCAN.UI.prof.code' | translate }}</label>
              <input id="ws-prof-code" nz-input [(ngModel)]="form.code" />
            </div>
            <div class="field">
              <label for="ws-prof-name">{{ 'WMSSCAN.UI.prof.name' | translate }}</label>
              <input id="ws-prof-name" nz-input [(ngModel)]="form.name" />
            </div>
            <div class="field">
              <label for="ws-prof-driver">{{ 'WMSSCAN.UI.dev.driver' | translate }}</label>
              <nz-select nzId="ws-prof-driver" [(ngModel)]="form.vendor_driver">
                @for (driver of drivers; track driver) {
                  <nz-option [nzValue]="driver" [nzLabel]="driver | wsLabel: 'driver'"></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="ws-prof-desc">{{ 'WMSSCAN.UI.prof.description' | translate }}</label>
              <input id="ws-prof-desc" nz-input [(ngModel)]="form.description" />
            </div>
            <div class="field">
              <label for="ws-prof-default">{{ 'WMSSCAN.UI.prof.isDefault' | translate }}</label>
              <nz-switch nzId="ws-prof-default" [(ngModel)]="form.is_default"></nz-switch>
            </div>
            <div class="field">
              <label for="ws-prof-active">{{ 'WMSSCAN.UI.prof.isActive' | translate }}</label>
              <nz-switch nzId="ws-prof-active" [(ngModel)]="form.is_active"></nz-switch>
            </div>
            <div class="field">
              <label for="ws-prof-policy">{{ 'WMSSCAN.UI.prof.conflictPolicy' | translate }}</label>
              <nz-select
                nzId="ws-prof-policy"
                nzAllowClear
                [nzPlaceHolder]="'WMSSCAN.UI.prof.policyInherit' | translate"
                [(ngModel)]="form.conflict_policy"
              >
                @for (policy of policies; track policy) {
                  <nz-option [nzValue]="policy" [nzLabel]="policy | wsLabel: 'policy'"></nz-option>
                }
              </nz-select>
            </div>
          </div>

          <div class="toolbar" style="margin-top: 16px">
            <h4 style="margin: 0">{{ 'WMSSCAN.UI.prof.driverSettings' | translate }}</h4>
            <span class="spacer"></span>
            <button type="button" nz-button nzSize="small" (click)="applyDefaults()">
              {{ 'WMSSCAN.UI.prof.useDefaults' | translate }}
            </button>
          </div>
          @if (fieldsOf(form.vendor_driver).length === 0) {
            <p class="hint">{{ 'WMSSCAN.UI.prof.noDriverSettings' | translate }}</p>
          }
          <div class="form-grid">
            @for (field of fieldsOf(form.vendor_driver); track field.name) {
              <div class="field">
                <label [for]="'ws-prof-cfg-' + field.name">{{
                  'WMSSCAN.UI.prof.field_' + field.name | translate
                }}</label>
                @switch (field.type) {
                  @case ('switch') {
                    <nz-switch
                      [nzId]="'ws-prof-cfg-' + field.name"
                      [(ngModel)]="form.config[field.name]"
                    ></nz-switch>
                  }
                  @case ('select') {
                    <nz-select
                      [nzId]="'ws-prof-cfg-' + field.name"
                      nzAllowClear
                      [(ngModel)]="form.config[field.name]"
                    >
                      @for (option of field.options ?? []; track option) {
                        <nz-option [nzValue]="option" [nzLabel]="option"></nz-option>
                      }
                    </nz-select>
                  }
                  @case ('number') {
                    <input
                      [id]="'ws-prof-cfg-' + field.name"
                      nz-input
                      type="number"
                      [attr.min]="field.min"
                      [attr.max]="field.max"
                      [placeholder]="placeholder(form.vendor_driver, field)"
                      [(ngModel)]="form.config[field.name]"
                    />
                  }
                  @default {
                    <input
                      [id]="'ws-prof-cfg-' + field.name"
                      nz-input
                      [placeholder]="placeholder(form.vendor_driver, field)"
                      [(ngModel)]="form.config[field.name]"
                    />
                  }
                }
              </div>
            }
          </div>

          <h4 style="margin-top: 16px">{{ 'WMSSCAN.UI.prof.symbologies' | translate }}</h4>
          <nz-select
            nzMode="multiple"
            style="width: 100%"
            nzId="ws-prof-symbologies"
            [attr.aria-label]="'WMSSCAN.UI.prof.symbologies' | translate"
            [(ngModel)]="form.symbologies"
          >
            @for (symbology of symbologies(); track symbology) {
              <nz-option [nzValue]="symbology" [nzLabel]="symbology"></nz-option>
            }
          </nz-select>

          <h4 style="margin-top: 16px">{{ 'WMSSCAN.UI.prof.feedback' | translate }}</h4>
          @for (signal of signals; track signal) {
            <div class="form-grid" style="margin-bottom: 8px">
              <div class="field">
                <label [for]="'ws-prof-beep-' + signal"
                  >{{ signal | wsLabel: 'signal' }} ·
                  {{ 'WMSSCAN.UI.prof.beep' | translate }}</label
                >
                <nz-select
                  [nzId]="'ws-prof-beep-' + signal"
                  nzAllowClear
                  [(ngModel)]="form.feedback[signal].beep"
                >
                  @for (cue of cues; track cue) {
                    <nz-option [nzValue]="cue" [nzLabel]="cue | wsLabel: 'cue'"></nz-option>
                  }
                </nz-select>
              </div>
              <div class="field">
                <label [for]="'ws-prof-vib-' + signal">{{
                  'WMSSCAN.UI.prof.vibrate' | translate
                }}</label>
                <input
                  [id]="'ws-prof-vib-' + signal"
                  nz-input
                  [(ngModel)]="form.feedback[signal].vibrate"
                />
              </div>
              <div class="field">
                <label [for]="'ws-prof-led-' + signal">{{
                  'WMSSCAN.UI.prof.led' | translate
                }}</label>
                <nz-select
                  [nzId]="'ws-prof-led-' + signal"
                  nzAllowClear
                  [(ngModel)]="form.feedback[signal].led"
                >
                  @for (led of leds; track led) {
                    <nz-option [nzValue]="led" [nzLabel]="led | wsLabel: 'led'"></nz-option>
                  }
                </nz-select>
              </div>
              <div class="field">
                <label [for]="'ws-prof-dur-' + signal">{{
                  'WMSSCAN.UI.prof.duration' | translate
                }}</label>
                <input
                  [id]="'ws-prof-dur-' + signal"
                  nz-input
                  type="number"
                  min="0"
                  max="5000"
                  [(ngModel)]="form.feedback[signal].duration_ms"
                />
              </div>
            </div>
          }

          <h4 style="margin-top: 16px">{{ 'WMSSCAN.UI.prof.wedge' | translate }}</h4>
          <div class="form-grid">
            <div class="field">
              <label for="ws-prof-prefix">{{ 'WMSSCAN.UI.set.prefix' | translate }}</label>
              <input id="ws-prof-prefix" nz-input [(ngModel)]="form.wedge.prefix" />
            </div>
            <div class="field">
              <label for="ws-prof-suffix">{{ 'WMSSCAN.UI.set.suffix' | translate }}</label>
              <input id="ws-prof-suffix" nz-input [(ngModel)]="form.wedge.suffix" />
            </div>
            <div class="field">
              <label for="ws-prof-gap">{{ 'WMSSCAN.UI.set.interChar' | translate }}</label>
              <input
                id="ws-prof-gap"
                nz-input
                type="number"
                min="5"
                max="500"
                [(ngModel)]="form.wedge.inter_char_ms"
              />
            </div>
            <div class="field">
              <label for="ws-prof-min">{{ 'WMSSCAN.UI.set.minLength' | translate }}</label>
              <input
                id="ws-prof-min"
                nz-input
                type="number"
                min="1"
                max="50"
                [(ngModel)]="form.wedge.min_length"
              />
            </div>
          </div>
        }
      </ng-container>
    </nz-modal>

    <nz-drawer
      [nzVisible]="provisioning() !== null"
      nzPlacement="right"
      [nzWidth]="620"
      [nzTitle]="'WMSSCAN.UI.dev.provisioningTitle' | translate"
      (nzOnClose)="closeProvisioning()"
    >
      <ng-container *nzDrawerContent>
        @if (provisioning(); as current) {
          <dl class="ws-facts">
            <div>
              <dt>{{ 'WMSSCAN.UI.dev.driver' | translate }}</dt>
              <dd>{{ current.driver | wsLabel: 'driver' }}</dd>
            </div>
            <div>
              <dt>{{ 'WMSSCAN.UI.dev.format' | translate }}</dt>
              <dd class="mono">{{ current.format }}</dd>
            </div>
            <div>
              <dt>{{ 'WMSSCAN.UI.dev.file' | translate }}</dt>
              <dd class="mono">{{ current.filename }}</dd>
            </div>
            <div>
              <dt>{{ 'WMSSCAN.UI.dev.checksum' | translate }}</dt>
              <dd class="mono">{{ current.checksum }}</dd>
            </div>
          </dl>
          <div class="ws-actions">
            <button type="button" nz-button nzType="primary" (click)="copyProvisioning()">
              <i class="fa-regular fa-copy" aria-hidden="true"></i>
              {{ 'WMSSCAN.UI.dev.copy' | translate }}
            </button>
            <button type="button" nz-button (click)="downloadProvisioning()">
              <i class="fa-solid fa-download" aria-hidden="true"></i>
              {{ 'WMSSCAN.UI.dev.download' | translate }}
            </button>
          </div>
          <pre class="ws-json mono" tabindex="0">{{ provisioningText() }}</pre>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class WsConsoleDevicesComponent implements OnInit {
  protected readonly store = inject(WsConsoleStore);

  protected readonly drivers = WS_DRIVERS;
  protected readonly policies = WS_CONFLICT_POLICIES;
  protected readonly statuses = WS_DEVICE_STATUSES;
  protected readonly signals = WS_SIGNALS;
  protected readonly cues = WS_AUDIO_CUES;
  protected readonly leds = WS_LED_COLORS;

  protected readonly deviceForm = signal<DeviceForm | null>(null);
  protected readonly profileEditor = signal<ProfileForm | null>(null);
  protected readonly provisioning = signal<WsProvisioning | null>(null);
  private provisioningDeviceId: string | null = null;

  protected readonly symbologies = computed(() => this.store.reference()?.symbologies ?? []);
  protected readonly provisioningText = computed(() => {
    const current = this.provisioning();
    return current === null ? '' : prettyJson(current.payload);
  });

  ngOnInit(): void {
    void Promise.all([
      this.store.loadReference(),
      this.store.loadWarehouses(),
      this.store.loadDevices(),
      this.store.loadProfiles(),
    ]);
  }

  protected driverIcon(driver: WsDriver): string {
    return DRIVER_ICON[driver];
  }

  protected ageOf(device: WsDevice): HeartbeatAge | null {
    const seconds = heartbeatAgeSeconds(device.last_heartbeat_at);
    return seconds === null ? null : describeAge(seconds);
  }

  protected batteryIcon(level: number): string {
    if (level >= 88) {
      return 'fa-solid fa-battery-full';
    }
    if (level >= 63) {
      return 'fa-solid fa-battery-three-quarters';
    }
    if (level >= 38) {
      return 'fa-solid fa-battery-half';
    }
    return level >= 13 ? 'fa-solid fa-battery-quarter' : 'fa-solid fa-battery-empty';
  }

  protected profilesFor(driver: WsDriver): WsProfile[] {
    return this.store.profiles().filter((profile) => profile.vendor_driver === driver);
  }

  protected fieldsOf(driver: WsDriver): readonly ProfileField[] {
    return PROFILE_FIELDS[driver];
  }

  /** The default of the driver, shown as the hint of an empty setting. */
  protected placeholder(driver: WsDriver, field: ProfileField): string {
    const value = this.store.reference()?.drivers.find((entry) => entry.driver === driver)
      ?.defaults[field.name];
    return value === undefined || value === null ? '' : String(value);
  }

  // --- Devices ---

  protected newDevice(): void {
    this.deviceForm.set(emptyDevice());
  }

  protected editDevice(device: WsDevice): void {
    this.deviceForm.set({
      id: device.id,
      device_uid: device.device_uid,
      name: device.name,
      vendor_driver: device.vendor_driver,
      model: device.model ?? '',
      os_version: device.os_version ?? '',
      app_version: device.app_version ?? '',
      warehouse_id: device.warehouse_id,
      profile_id: device.profile_id,
      status: device.status,
    });
  }

  protected async saveDevice(): Promise<void> {
    const form = this.deviceForm();
    if (form === null) {
      return;
    }
    const saved = await this.store.saveDevice(form.id, {
      ...(form.id === null ? { device_uid: form.device_uid.trim() } : { status: form.status }),
      name: form.name.trim() || null,
      vendor_driver: form.vendor_driver,
      model: form.model.trim() || null,
      os_version: form.os_version.trim() || null,
      app_version: form.app_version.trim() || null,
      warehouse_id: form.warehouse_id,
      profile_id: form.profile_id,
    });
    if (saved !== null) {
      this.deviceForm.set(null);
    }
  }

  protected async showProvisioning(device: WsDevice): Promise<void> {
    const payload = await this.store.getProvisioning(device.id);
    if (payload !== null) {
      this.provisioningDeviceId = device.id;
      this.provisioning.set(payload);
    }
  }

  protected closeProvisioning(): void {
    this.provisioning.set(null);
    this.provisioningDeviceId = null;
  }

  protected async copyProvisioning(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.provisioningText());
    } catch {
      // The preview stays selectable when the browser refuses the clipboard.
    }
  }

  protected async downloadProvisioning(): Promise<void> {
    const current = this.provisioning();
    if (current !== null && this.provisioningDeviceId !== null) {
      await this.store.downloadProvisioning(this.provisioningDeviceId, current.filename);
    }
  }

  // --- Profiles ---

  protected newProfile(): void {
    this.profileEditor.set(profileForm(null));
  }

  protected editProfile(profile: WsProfile): void {
    this.profileEditor.set(profileForm(profile));
  }

  /** Fills the settings, symbologies and feedback rules with what the API proposes for the driver. */
  protected applyDefaults(): void {
    const form = this.profileEditor();
    const reference = this.store.reference();
    if (form === null || reference === null) {
      return;
    }
    const driver = reference.drivers.find((entry) => entry.driver === form.vendor_driver);
    const defaults: WsFeedbackRules = reference.feedback_defaults;
    this.profileEditor.set({
      ...form,
      config: { ...(driver?.defaults ?? {}) } as Record<string, unknown>,
      symbologies: [...reference.default_symbologies],
      feedback: {
        success: ruleForm(defaults.success),
        warning: ruleForm(defaults.warning),
        error: ruleForm(defaults.error),
      },
    });
  }

  protected async saveProfile(): Promise<void> {
    const form = this.profileEditor();
    if (form === null) {
      return;
    }
    const feedbackRules: WsFeedbackRules = {};
    for (const signal of this.signals) {
      const rule = form.feedback[signal];
      feedbackRules[signal] = {
        beep: rule.beep,
        vibrate_ms: parseVibration(rule.vibrate),
        led: rule.led as WsFeedbackRule['led'],
        duration_ms: rule.duration_ms === null ? null : Number(rule.duration_ms),
      };
    }
    const saved = await this.store.saveProfile(form.id, {
      code: form.code.trim(),
      name: form.name.trim(),
      vendor_driver: form.vendor_driver,
      description: form.description.trim() || null,
      config: cleanProfileConfig(form.vendor_driver, form.config) as WsProfileConfig,
      symbologies: form.symbologies,
      feedback_rules: feedbackRules,
      wedge: {
        prefix: form.wedge.prefix || null,
        suffix: form.wedge.suffix || null,
        inter_char_ms: form.wedge.inter_char_ms === null ? null : Number(form.wedge.inter_char_ms),
        min_length: form.wedge.min_length === null ? null : Number(form.wedge.min_length),
      },
      conflict_policy: form.conflict_policy ?? null,
      is_default: form.is_default,
      is_active: form.is_active,
    });
    if (saved !== null) {
      this.profileEditor.set(null);
    }
  }
}
