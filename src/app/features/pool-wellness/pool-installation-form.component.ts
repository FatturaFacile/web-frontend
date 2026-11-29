import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import {
  PW_CIRCULATION_TYPES,
  PW_COUNTRIES,
  PW_DISINFECTION_SYSTEMS,
  PW_FILTER_MEDIA,
  PW_INSTALLATION_TYPES,
  PW_LINING_TYPES,
  PW_SPA_FEATURES,
  PW_STANDARD_PROFILES,
  PwCirculationType,
  PwCountry,
  PwDisinfectionSystem,
  PwDosingControllerMetadata,
  PwFilterMedia,
  PwInstallation,
  PwInstallationPayload,
  PwInstallationType,
  PwLiningType,
  PwSpaFeature,
  PwStandardProfile,
} from '@core';
import { TranslatePipe } from '@shared';
import { PoolContactSelectComponent } from './pool-contact-select.component';
import { PoolWellnessLookupStore } from './pool-wellness.stores';
import { blankToNull, PwFeedback } from './pool-wellness.util';

/** What the installation form holds (the numbers are null while the field is empty). */
export interface PwInstallationDraft {
  name: string;
  installation_type: PwInstallationType | null;
  customer_id: string | null;
  address_line: string;
  postal_code: string;
  municipality: string;
  province_or_canton: string;
  country: PwCountry;
  zone: string;
  latitude: number | null;
  longitude: number | null;
  default_technician_id: string | null;
  crew_label: string;
  volume_cubic_meters: number | null;
  surface_square_meters: number | null;
  min_depth_m: number | null;
  max_depth_m: number | null;
  target_water_temperature_celsius: number | null;
  lining_type: PwLiningType | null;
  circulation_type: PwCirculationType | null;
  spa_features: PwSpaFeature[];
  filter_diameter_mm: number | null;
  filter_media: PwFilterMedia | null;
  filter_media_replacement_due: string;
  pump_flow_rate_m3h: number | null;
  disinfection_system: PwDisinfectionSystem | null;
  has_heat_pump: boolean;
  has_winter_cover: boolean;
  has_dosing_control_unit: boolean;
  controller_model: string;
  redox_probe: string;
  ph_probe: string;
  amperometric_probe: string;
  telemetry_endpoint: string;
  standard_profile: PwStandardProfile | null;
  is_active: boolean;
  notes: string;
}

export function blankInstallation(): PwInstallationDraft {
  return {
    name: '',
    installation_type: null,
    customer_id: null,
    address_line: '',
    postal_code: '',
    municipality: '',
    province_or_canton: '',
    country: 'IT',
    zone: '',
    latitude: null,
    longitude: null,
    default_technician_id: null,
    crew_label: '',
    volume_cubic_meters: null,
    surface_square_meters: null,
    min_depth_m: null,
    max_depth_m: null,
    target_water_temperature_celsius: null,
    lining_type: null,
    circulation_type: null,
    spa_features: [],
    filter_diameter_mm: null,
    filter_media: null,
    filter_media_replacement_due: '',
    pump_flow_rate_m3h: null,
    disinfection_system: null,
    has_heat_pump: false,
    has_winter_cover: false,
    has_dosing_control_unit: false,
    controller_model: '',
    redox_probe: '',
    ph_probe: '',
    amperometric_probe: '',
    telemetry_endpoint: '',
    standard_profile: 'NONE_PRIVATE',
    is_active: true,
    notes: '',
  };
}

export function draftOfInstallation(installation: PwInstallation | null): PwInstallationDraft {
  if (installation === null) {
    return blankInstallation();
  }
  const controller = installation.dosing_controller_metadata;
  return {
    name: installation.name,
    installation_type: installation.installation_type,
    customer_id: installation.customer_id,
    address_line: installation.address_line ?? '',
    postal_code: installation.postal_code ?? '',
    municipality: installation.municipality ?? '',
    province_or_canton: installation.province_or_canton ?? '',
    country: installation.country,
    zone: installation.zone ?? '',
    latitude: installation.latitude,
    longitude: installation.longitude,
    default_technician_id: installation.default_technician_id,
    crew_label: installation.crew_label ?? '',
    volume_cubic_meters: installation.volume_cubic_meters,
    surface_square_meters: installation.surface_square_meters,
    min_depth_m: installation.min_depth_m,
    max_depth_m: installation.max_depth_m,
    target_water_temperature_celsius: installation.target_water_temperature_celsius,
    lining_type: installation.lining_type,
    circulation_type: installation.circulation_type,
    spa_features: [...installation.spa_features],
    filter_diameter_mm: installation.filter_diameter_mm,
    filter_media: installation.filter_media,
    filter_media_replacement_due: installation.filter_media_replacement_due ?? '',
    pump_flow_rate_m3h: installation.pump_flow_rate_m3h,
    disinfection_system: installation.disinfection_system,
    has_heat_pump: installation.has_heat_pump,
    has_winter_cover: installation.has_winter_cover,
    has_dosing_control_unit: installation.has_dosing_control_unit,
    controller_model: controller?.controller_model ?? '',
    redox_probe: controller?.redox_probe ?? '',
    ph_probe: controller?.ph_probe ?? '',
    amperometric_probe: controller?.amperometric_probe ?? '',
    telemetry_endpoint: controller?.telemetry_endpoint ?? '',
    standard_profile: installation.standard_profile,
    is_active: installation.is_active,
    notes: installation.notes ?? '',
  };
}

/** The controller metadata object: only the filled fields, null when the installation has no dosing control unit or none is filled. */
export function controllerMetadataOf(
  draft: PwInstallationDraft,
): PwDosingControllerMetadata | null {
  if (!draft.has_dosing_control_unit) {
    return null;
  }
  const entries: [keyof PwDosingControllerMetadata, string | null][] = [
    ['controller_model', blankToNull(draft.controller_model)],
    ['redox_probe', blankToNull(draft.redox_probe)],
    ['ph_probe', blankToNull(draft.ph_probe)],
    ['amperometric_probe', blankToNull(draft.amperometric_probe)],
    ['telemetry_endpoint', blankToNull(draft.telemetry_endpoint)],
  ];
  const metadata: PwDosingControllerMetadata = {};
  for (const [key, value] of entries) {
    if (value !== null) {
      metadata[key] = value;
    }
  }
  return Object.keys(metadata).length === 0 ? null : metadata;
}

/** The required fields the draft still lacks. */
export function installationErrors(draft: PwInstallationDraft): string[] {
  const missing: string[] = [];
  if (draft.name.trim() === '') {
    missing.push('name');
  }
  if (draft.installation_type === null) {
    missing.push('installation_type');
  }
  if (draft.volume_cubic_meters === null || draft.volume_cubic_meters <= 0) {
    missing.push('volume_cubic_meters');
  }
  if (draft.standard_profile === null) {
    missing.push('standard_profile');
  }
  return missing;
}

/** The write payload; null while a required field is missing. Cleared optional fields are sent as null so an update can empty them. */
export function installationPayloadOf(draft: PwInstallationDraft): PwInstallationPayload | null {
  if (
    installationErrors(draft).length > 0 ||
    draft.installation_type === null ||
    draft.standard_profile === null ||
    draft.volume_cubic_meters === null
  ) {
    return null;
  }
  return {
    name: draft.name.trim(),
    installation_type: draft.installation_type,
    customer_id: draft.customer_id,
    address_line: blankToNull(draft.address_line),
    postal_code: blankToNull(draft.postal_code),
    municipality: blankToNull(draft.municipality),
    province_or_canton: blankToNull(draft.province_or_canton),
    country: draft.country,
    zone: blankToNull(draft.zone),
    latitude: draft.latitude,
    longitude: draft.longitude,
    default_technician_id: draft.default_technician_id,
    crew_label: blankToNull(draft.crew_label),
    volume_cubic_meters: draft.volume_cubic_meters,
    surface_square_meters: draft.surface_square_meters,
    min_depth_m: draft.min_depth_m,
    max_depth_m: draft.max_depth_m,
    target_water_temperature_celsius: draft.target_water_temperature_celsius,
    lining_type: draft.lining_type,
    circulation_type: draft.circulation_type,
    spa_features: draft.spa_features,
    filter_diameter_mm: draft.filter_diameter_mm,
    filter_media: draft.filter_media,
    filter_media_replacement_due: blankToNull(draft.filter_media_replacement_due),
    pump_flow_rate_m3h: draft.pump_flow_rate_m3h,
    disinfection_system: draft.disinfection_system,
    has_heat_pump: draft.has_heat_pump,
    has_winter_cover: draft.has_winter_cover,
    has_dosing_control_unit: draft.has_dosing_control_unit,
    dosing_controller_metadata: controllerMetadataOf(draft),
    standard_profile: draft.standard_profile,
    is_active: draft.is_active,
    notes: blankToNull(draft.notes),
  };
}

/** Create and edit drawer of an installation: customer, address and route zone, hydraulics, equipment and the standard it is checked against. */
@Component({
  selector: 'app-pool-installation-form',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    PoolContactSelectComponent,
    TranslatePipe,
  ],
  styleUrl: './pool-wellness.scss',
  template: `
    <nz-drawer
      nzPlacement="right"
      [nzWidth]="720"
      [nzVisible]="open()"
      [nzTitle]="
        (installation() === null ? 'POOL.UI.installation.new' : 'POOL.UI.installation.edit')
          | translate
      "
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (feedback(); as f) {
          <nz-alert
            class="feedback"
            data-test="form-error"
            [nzType]="f.type"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate: f.params)"
          ></nz-alert>
        }

        @if (showErrors() && errors().length > 0) {
          <nz-alert
            class="feedback"
            data-test="required-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="'POOL.UI.installation.requiredFields' | translate"
          ></nz-alert>
        }

        <h4 class="section-title">{{ 'POOL.UI.installation.sectionGeneral' | translate }}</h4>
        <div class="form-grid">
          <label class="field" for="pw-inst-name">
            <span>{{ 'POOL.UI.field.name' | translate }} *</span>
            <input
              nz-input
              id="pw-inst-name"
              data-test="inst-name"
              required
              [ngModel]="draft().name"
              (ngModelChange)="patch({ name: $event })"
            />
          </label>
          <label class="field" for="pw-inst-type">
            <span>{{ 'POOL.UI.field.installationType' | translate }} *</span>
            <nz-select
              nzId="pw-inst-type"
              data-test="inst-type"
              [ngModel]="draft().installation_type"
              (ngModelChange)="patch({ installation_type: $event ?? null })"
            >
              @for (type of types; track type) {
                <nz-option [nzValue]="type" [nzLabel]="'POOL.V.' + type | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-inst-customer">
            <span>{{ 'POOL.UI.field.customer' | translate }}</span>
            <app-pool-contact-select
              inputId="pw-inst-customer"
              [value]="draft().customer_id"
              (valueChange)="patch({ customer_id: $event })"
            ></app-pool-contact-select>
          </label>
          <label class="field" for="pw-inst-standard">
            <span>{{ 'POOL.UI.field.standardProfile' | translate }} *</span>
            <nz-select
              nzId="pw-inst-standard"
              data-test="inst-standard"
              [ngModel]="draft().standard_profile"
              (ngModelChange)="patch({ standard_profile: $event ?? null })"
            >
              @for (profile of profiles; track profile) {
                <nz-option
                  [nzValue]="profile"
                  [nzLabel]="'POOL.V.' + profile | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
        </div>

        <h4 class="section-title">{{ 'POOL.UI.installation.sectionLocation' | translate }}</h4>
        <div class="form-grid">
          <label class="field" for="pw-inst-address">
            <span>{{ 'POOL.UI.field.addressLine' | translate }}</span>
            <input
              nz-input
              id="pw-inst-address"
              [ngModel]="draft().address_line"
              (ngModelChange)="patch({ address_line: $event })"
            />
          </label>
          <label class="field" for="pw-inst-postal">
            <span>{{ 'POOL.UI.field.postalCode' | translate }}</span>
            <input
              nz-input
              id="pw-inst-postal"
              [ngModel]="draft().postal_code"
              (ngModelChange)="patch({ postal_code: $event })"
            />
          </label>
          <label class="field" for="pw-inst-municipality">
            <span>{{ 'POOL.UI.field.municipality' | translate }}</span>
            <input
              nz-input
              id="pw-inst-municipality"
              [ngModel]="draft().municipality"
              (ngModelChange)="patch({ municipality: $event })"
            />
          </label>
          <label class="field" for="pw-inst-province">
            <span>{{ 'POOL.UI.field.provinceOrCanton' | translate }}</span>
            <input
              nz-input
              id="pw-inst-province"
              [ngModel]="draft().province_or_canton"
              (ngModelChange)="patch({ province_or_canton: $event })"
            />
          </label>
          <label class="field" for="pw-inst-country">
            <span>{{ 'POOL.UI.field.country' | translate }} *</span>
            <nz-select
              nzId="pw-inst-country"
              data-test="inst-country"
              [ngModel]="draft().country"
              (ngModelChange)="patch({ country: $event })"
            >
              @for (country of countries; track country) {
                <nz-option
                  [nzValue]="country"
                  [nzLabel]="'POOL.UI.country.' + country | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-inst-zone">
            <span>{{ 'POOL.UI.field.zone' | translate }}</span>
            <input
              nz-input
              id="pw-inst-zone"
              [ngModel]="draft().zone"
              (ngModelChange)="patch({ zone: $event })"
            />
          </label>
          <label class="field" for="pw-inst-lat">
            <span>{{ 'POOL.UI.field.latitude' | translate }}</span>
            <nz-input-number
              nzId="pw-inst-lat"
              [nzMin]="-90"
              [nzMax]="90"
              [nzStep]="0.0001"
              [ngModel]="draft().latitude"
              (ngModelChange)="patch({ latitude: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="pw-inst-lng">
            <span>{{ 'POOL.UI.field.longitude' | translate }}</span>
            <nz-input-number
              nzId="pw-inst-lng"
              [nzMin]="-180"
              [nzMax]="180"
              [nzStep]="0.0001"
              [ngModel]="draft().longitude"
              (ngModelChange)="patch({ longitude: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="pw-inst-technician">
            <span>{{ 'POOL.UI.field.defaultTechnician' | translate }}</span>
            <nz-select
              nzAllowClear
              nzShowSearch
              nzId="pw-inst-technician"
              [ngModel]="draft().default_technician_id"
              (ngModelChange)="patch({ default_technician_id: $event ?? null })"
            >
              @for (technician of lookup.technicians(); track technician.id) {
                <nz-option [nzValue]="technician.id" [nzLabel]="technician.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-inst-crew">
            <span>{{ 'POOL.UI.field.crewLabel' | translate }}</span>
            <input
              nz-input
              id="pw-inst-crew"
              [ngModel]="draft().crew_label"
              (ngModelChange)="patch({ crew_label: $event })"
            />
          </label>
        </div>

        <h4 class="section-title">{{ 'POOL.UI.installation.sectionBasin' | translate }}</h4>
        <div class="form-grid">
          <label class="field" for="pw-inst-volume">
            <span>{{ 'POOL.UI.field.volume' | translate }} *</span>
            <nz-input-number
              nzId="pw-inst-volume"
              data-test="inst-volume"
              [nzMin]="0"
              [nzStep]="1"
              [ngModel]="draft().volume_cubic_meters"
              (ngModelChange)="patch({ volume_cubic_meters: $event })"
            ></nz-input-number>
            @if (showErrors() && errors().includes('volume_cubic_meters')) {
              <small class="error" data-test="volume-error">{{
                'POOL.UI.installation.volumeRequired' | translate
              }}</small>
            }
          </label>
          <label class="field" for="pw-inst-surface">
            <span>{{ 'POOL.UI.field.surface' | translate }}</span>
            <nz-input-number
              nzId="pw-inst-surface"
              [nzMin]="0"
              [nzStep]="1"
              [ngModel]="draft().surface_square_meters"
              (ngModelChange)="patch({ surface_square_meters: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="pw-inst-min-depth">
            <span>{{ 'POOL.UI.field.minDepth' | translate }}</span>
            <nz-input-number
              nzId="pw-inst-min-depth"
              [nzMin]="0"
              [nzStep]="0.1"
              [ngModel]="draft().min_depth_m"
              (ngModelChange)="patch({ min_depth_m: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="pw-inst-max-depth">
            <span>{{ 'POOL.UI.field.maxDepth' | translate }}</span>
            <nz-input-number
              nzId="pw-inst-max-depth"
              [nzMin]="0"
              [nzStep]="0.1"
              [ngModel]="draft().max_depth_m"
              (ngModelChange)="patch({ max_depth_m: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="pw-inst-target-temp">
            <span>{{ 'POOL.UI.field.targetTemperature' | translate }}</span>
            <nz-input-number
              nzId="pw-inst-target-temp"
              [nzMin]="0"
              [nzMax]="45"
              [nzStep]="0.5"
              [ngModel]="draft().target_water_temperature_celsius"
              (ngModelChange)="patch({ target_water_temperature_celsius: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="pw-inst-lining">
            <span>{{ 'POOL.UI.field.lining' | translate }}</span>
            <nz-select
              nzAllowClear
              nzId="pw-inst-lining"
              [ngModel]="draft().lining_type"
              (ngModelChange)="patch({ lining_type: $event ?? null })"
            >
              @for (lining of linings; track lining) {
                <nz-option
                  [nzValue]="lining"
                  [nzLabel]="'POOL.V.' + lining | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-inst-circulation">
            <span>{{ 'POOL.UI.field.circulation' | translate }}</span>
            <nz-select
              nzAllowClear
              nzId="pw-inst-circulation"
              [ngModel]="draft().circulation_type"
              (ngModelChange)="patch({ circulation_type: $event ?? null })"
            >
              @for (circulation of circulations; track circulation) {
                <nz-option
                  [nzValue]="circulation"
                  [nzLabel]="'POOL.V.' + circulation | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-inst-spa">
            <span>{{ 'POOL.UI.field.spaFeatures' | translate }}</span>
            <nz-select
              nzMode="multiple"
              nzId="pw-inst-spa"
              [ngModel]="draft().spa_features"
              (ngModelChange)="patch({ spa_features: $event })"
            >
              @for (feature of spaFeatures; track feature) {
                <nz-option
                  [nzValue]="feature"
                  [nzLabel]="'POOL.V.' + feature | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
        </div>

        <h4 class="section-title">{{ 'POOL.UI.installation.sectionEquipment' | translate }}</h4>
        <div class="form-grid">
          <label class="field" for="pw-inst-filter-diameter">
            <span>{{ 'POOL.UI.field.filterDiameter' | translate }}</span>
            <nz-input-number
              nzId="pw-inst-filter-diameter"
              [nzMin]="0"
              [nzStep]="10"
              [ngModel]="draft().filter_diameter_mm"
              (ngModelChange)="patch({ filter_diameter_mm: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="pw-inst-filter-media">
            <span>{{ 'POOL.UI.field.filterMedia' | translate }}</span>
            <nz-select
              nzAllowClear
              nzId="pw-inst-filter-media"
              [ngModel]="draft().filter_media"
              (ngModelChange)="patch({ filter_media: $event ?? null })"
            >
              @for (media of filterMedia; track media) {
                <nz-option [nzValue]="media" [nzLabel]="'POOL.V.' + media | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-inst-media-due">
            <span>{{ 'POOL.UI.field.filterMediaDue' | translate }}</span>
            <input
              nz-input
              id="pw-inst-media-due"
              type="date"
              [ngModel]="draft().filter_media_replacement_due"
              (ngModelChange)="patch({ filter_media_replacement_due: $event })"
            />
          </label>
          <label class="field" for="pw-inst-pump">
            <span>{{ 'POOL.UI.field.pumpFlow' | translate }}</span>
            <nz-input-number
              nzId="pw-inst-pump"
              [nzMin]="0"
              [nzStep]="0.5"
              [ngModel]="draft().pump_flow_rate_m3h"
              (ngModelChange)="patch({ pump_flow_rate_m3h: $event })"
            ></nz-input-number>
            @if (installation()?.turnover_hours; as turnover) {
              <small class="hint" data-test="turnover">{{
                'POOL.UI.field.turnoverHint' | translate: { hours: turnover }
              }}</small>
            }
          </label>
          <label class="field" for="pw-inst-disinfection">
            <span>{{ 'POOL.UI.field.disinfection' | translate }}</span>
            <nz-select
              nzAllowClear
              nzId="pw-inst-disinfection"
              [ngModel]="draft().disinfection_system"
              (ngModelChange)="patch({ disinfection_system: $event ?? null })"
            >
              @for (system of systems; track system) {
                <nz-option
                  [nzValue]="system"
                  [nzLabel]="'POOL.V.' + system | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <div class="field">
            <span id="pw-inst-switches">{{ 'POOL.UI.field.equipment' | translate }}</span>
            <div role="group" aria-labelledby="pw-inst-switches" class="form-grid single">
              <label for="pw-inst-heat-pump">
                <nz-switch
                  nzId="pw-inst-heat-pump"
                  [ngModel]="draft().has_heat_pump"
                  (ngModelChange)="patch({ has_heat_pump: $event })"
                ></nz-switch>
                {{ 'POOL.UI.field.hasHeatPump' | translate }}
              </label>
              <label for="pw-inst-cover">
                <nz-switch
                  nzId="pw-inst-cover"
                  [ngModel]="draft().has_winter_cover"
                  (ngModelChange)="patch({ has_winter_cover: $event })"
                ></nz-switch>
                {{ 'POOL.UI.field.hasWinterCover' | translate }}
              </label>
              <label for="pw-inst-dosing-unit">
                <nz-switch
                  nzId="pw-inst-dosing-unit"
                  data-test="inst-dosing-unit"
                  [ngModel]="draft().has_dosing_control_unit"
                  (ngModelChange)="patch({ has_dosing_control_unit: $event })"
                ></nz-switch>
                {{ 'POOL.UI.field.hasDosingUnit' | translate }}
              </label>
            </div>
          </div>
        </div>

        @if (draft().has_dosing_control_unit) {
          <h4 class="section-title">{{ 'POOL.UI.installation.sectionController' | translate }}</h4>
          <div class="form-grid" data-test="controller-fields">
            <label class="field" for="pw-inst-controller-model">
              <span>{{ 'POOL.UI.field.controllerModel' | translate }}</span>
              <input
                nz-input
                id="pw-inst-controller-model"
                [ngModel]="draft().controller_model"
                (ngModelChange)="patch({ controller_model: $event })"
              />
            </label>
            <label class="field" for="pw-inst-redox">
              <span>{{ 'POOL.UI.field.redoxProbe' | translate }}</span>
              <input
                nz-input
                id="pw-inst-redox"
                [ngModel]="draft().redox_probe"
                (ngModelChange)="patch({ redox_probe: $event })"
              />
            </label>
            <label class="field" for="pw-inst-ph-probe">
              <span>{{ 'POOL.UI.field.phProbe' | translate }}</span>
              <input
                nz-input
                id="pw-inst-ph-probe"
                [ngModel]="draft().ph_probe"
                (ngModelChange)="patch({ ph_probe: $event })"
              />
            </label>
            <label class="field" for="pw-inst-amperometric">
              <span>{{ 'POOL.UI.field.amperometricProbe' | translate }}</span>
              <input
                nz-input
                id="pw-inst-amperometric"
                [ngModel]="draft().amperometric_probe"
                (ngModelChange)="patch({ amperometric_probe: $event })"
              />
            </label>
            <label class="field" for="pw-inst-telemetry">
              <span>{{ 'POOL.UI.field.telemetryEndpoint' | translate }}</span>
              <input
                nz-input
                id="pw-inst-telemetry"
                type="url"
                [ngModel]="draft().telemetry_endpoint"
                (ngModelChange)="patch({ telemetry_endpoint: $event })"
              />
            </label>
          </div>
        }

        <h4 class="section-title">{{ 'POOL.UI.installation.sectionOther' | translate }}</h4>
        <div class="form-grid single">
          <label for="pw-inst-active">
            <nz-switch
              nzId="pw-inst-active"
              [ngModel]="draft().is_active"
              (ngModelChange)="patch({ is_active: $event })"
            ></nz-switch>
            {{ 'POOL.UI.field.isActive' | translate }}
          </label>
          <label class="field" for="pw-inst-notes">
            <span>{{ 'POOL.UI.field.notes' | translate }}</span>
            <textarea
              nz-input
              id="pw-inst-notes"
              rows="3"
              [ngModel]="draft().notes"
              (ngModelChange)="patch({ notes: $event })"
            ></textarea>
          </label>
        </div>

        <div class="toolbar section-title">
          <button
            nz-button
            nzType="primary"
            data-test="inst-save"
            [nzLoading]="saving()"
            (click)="submit()"
          >
            {{ 'POOL.UI.action.save' | translate }}
          </button>
          <button nz-button (click)="closed.emit()">
            {{ 'POOL.UI.action.cancel' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
})
export class PoolInstallationFormComponent {
  protected readonly lookup = inject(PoolWellnessLookupStore);

  readonly open = input(false);
  /** The installation being edited, null to create one. */
  readonly installation = input<PwInstallation | null>(null);
  readonly saving = input(false);
  readonly feedback = input<PwFeedback | null>(null);
  readonly save = output<PwInstallationPayload>();
  readonly closed = output<void>();

  protected readonly types = PW_INSTALLATION_TYPES;
  protected readonly profiles = PW_STANDARD_PROFILES;
  protected readonly countries = PW_COUNTRIES;
  protected readonly linings = PW_LINING_TYPES;
  protected readonly circulations = PW_CIRCULATION_TYPES;
  protected readonly spaFeatures = PW_SPA_FEATURES;
  protected readonly filterMedia = PW_FILTER_MEDIA;
  protected readonly systems = PW_DISINFECTION_SYSTEMS;

  protected readonly draft = signal<PwInstallationDraft>(blankInstallation());
  protected readonly showErrors = signal(false);
  protected readonly errors = computed(() => installationErrors(this.draft()));

  constructor() {
    // The form starts from the installation each time the drawer opens (or the installation changes).
    effect(() => {
      const installation = this.installation();
      if (this.open()) {
        untracked(() => {
          this.draft.set(draftOfInstallation(installation));
          this.showErrors.set(false);
        });
      }
    });
  }

  protected patch(change: Partial<PwInstallationDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  protected submit(): void {
    const payload = installationPayloadOf(this.draft());
    if (payload === null) {
      this.showErrors.set(true);
      return;
    }
    this.save.emit(payload);
  }
}
