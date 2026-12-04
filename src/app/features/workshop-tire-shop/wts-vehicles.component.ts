import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import {
  WorkshopTireShopApiService,
  WTS_COUNTRIES,
  WTS_VEHICLE_CLASSES,
  WtsCountry,
  WtsRegulatoryPreview,
  WtsVehicleClass,
  WtsVehiclePayload,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WtsVehiclesStore } from './workshop-tire-shop.stores';
import {
  blankToNull,
  feedbackOf,
  normalizePlate,
  ruleKeyOf,
  T,
  WtsFeedback,
  ymd,
} from './workshop-tire-shop.util';
import { WtsContactSelectComponent } from './wts-contact-select.component';
import { WtsFeedbackComponent } from './wts-feedback.component';
import { WtsInspectionBadgeComponent } from './wts-inspection-badge.component';

interface VehicleForm {
  plate: string;
  vin: string;
  typeApproval: string;
  country: WtsCountry;
  vehicleClass: WtsVehicleClass;
  make: string;
  model: string;
  version: string;
  engineCode: string;
  fuel: string;
  power: number | null;
  firstRegistration: Date | null;
  mileage: number | null;
  tireSizes: string[];
  customerId: string | null;
}

function blankForm(plate = ''): VehicleForm {
  return {
    plate,
    vin: '',
    typeApproval: '',
    country: 'CH',
    vehicleClass: 'passenger',
    make: '',
    model: '',
    version: '',
    engineCode: '',
    fuel: '',
    power: null,
    firstRegistration: null,
    mileage: null,
    tireSizes: [],
    customerId: null,
  };
}

/**
 * Vehicle registry with the quick lookup: one field for plate, VIN or Typenschein asks the registry connector (cached), shows what it found and
 * creates the vehicle from the result; the list below carries the inspection countdown of every vehicle.
 */
@Component({
  selector: 'app-wts-vehicles',
  imports: [
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzDescriptionsModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    WtsContactSelectComponent,
    WtsFeedbackComponent,
    WtsInspectionBadgeComponent,
  ],
  providers: [WtsVehiclesStore],
  styleUrl: './workshop-tire-shop.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.WTS_VEHICLES' | translate"></app-page-header>
    <app-wts-feedback [feedback]="feedback()"></app-wts-feedback>

    <nz-card class="section">
      <div class="toolbar">
        <label class="field grow">
          <span>{{ T + '.btn.lookup' | translate }}</span>
          <input
            nz-input
            data-test="lookup-input"
            [placeholder]="T + '.vehicle.lookupPlaceholder' | translate"
            [ngModel]="query()"
            (ngModelChange)="query.set($event)"
            (keyup.enter)="lookup()"
          />
        </label>
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="lookup-run"
          [nzLoading]="store.looking()"
          [disabled]="query().trim() === ''"
          (click)="lookup()"
        >
          {{ T + '.btn.lookup' | translate }}
        </button>
        <button
          nz-button
          type="button"
          data-test="new-vehicle"
          (click)="openForm(blankForm(plateOfQuery()))"
        >
          {{ T + '.btn.newVehicle' | translate }}
        </button>
      </div>

      @if (searched()) {
        @if (store.lookupResult(); as result) {
          @if (result.found && result.vehicle; as spec) {
            <div class="lookup-result" data-test="lookup-result">
              <nz-alert
                nzShowIcon
                nzType="success"
                [nzMessage]="
                  T + '.vehicle.lookupFound'
                    | translate: { make: spec.make ?? '', model: spec.model ?? '' }
                "
              ></nz-alert>
              @if (spec.is_mock) {
                <nz-alert
                  class="gap"
                  nzShowIcon
                  nzType="warning"
                  data-test="mock-note"
                  [nzMessage]="T + '.general.mockData' | translate"
                ></nz-alert>
              }
              <nz-descriptions
                class="gap"
                nzBordered
                nzSize="small"
                [nzColumn]="{ xs: 1, md: 2, xl: 3 }"
              >
                <nz-descriptions-item [nzTitle]="T + '.vehicle.plate' | translate">{{
                  spec.license_plate
                }}</nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="T + '.vehicle.vin' | translate">{{
                  spec.vin_number
                }}</nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="T + '.vehicle.typeApproval' | translate">
                  {{ spec.swiss_type_approval_code }}
                  @if (result.type_approval; as approval) {
                    @for (issue of approval.issues; track issue) {
                      <nz-tag nzColor="red">{{ T + '.typeApproval.' + issue | translate }}</nz-tag>
                    }
                  }
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="T + '.vehicle.make' | translate"
                  >{{ spec.make }} {{ spec.model }} {{ spec.version }}</nz-descriptions-item
                >
                <nz-descriptions-item [nzTitle]="T + '.vehicle.engineCode' | translate">{{
                  spec.engine_code
                }}</nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="T + '.vehicle.fuel' | translate"
                  >{{ spec.fuel_type }} {{ spec.kw_power }}</nz-descriptions-item
                >
                <nz-descriptions-item [nzTitle]="T + '.vehicle.tireSizes' | translate">
                  @for (size of spec.approved_tire_sizes; track size) {
                    <nz-tag>{{ size }}</nz-tag>
                  }
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="T + '.general.source' | translate">
                  {{ spec.source }}
                  @if (result.from_cache) {
                    <nz-tag data-test="from-cache">{{
                      T + '.general.fromCache' | translate
                    }}</nz-tag>
                  }
                </nz-descriptions-item>
              </nz-descriptions>
              <div class="actions gap">
                @if (result.existing_vehicle_id; as existing) {
                  <nz-alert
                    nzShowIcon
                    nzType="info"
                    data-test="already-registered"
                    [nzMessage]="T + '.vehicle.alreadyRegistered' | translate"
                  ></nz-alert>
                  <a
                    nz-button
                    nzType="primary"
                    [routerLink]="['/workshop-tire-shop/vehicles', existing]"
                    >{{ 'NAV.WTS_VEHICLE' | translate }}</a
                  >
                } @else {
                  <button
                    nz-button
                    nzType="primary"
                    type="button"
                    data-test="create-from-lookup"
                    [disabled]="store.looking()"
                    (click)="createFromLookup()"
                  >
                    {{ T + '.btn.create' | translate }}
                  </button>
                }
              </div>
            </div>
          } @else {
            <nz-alert
              nzShowIcon
              nzType="info"
              data-test="lookup-empty"
              [nzMessage]="T + '.vehicle.lookupNotFound' | translate"
            ></nz-alert>
          }
        }
      }
    </nz-card>

    <nz-card class="section">
      <div class="toolbar">
        <label class="field grow">
          <span>{{ T + '.btn.search' | translate }}</span>
          <input
            nz-input
            data-test="vehicle-search"
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
            (keyup.enter)="reload()"
          />
        </label>
        <button nz-button type="button" data-test="vehicle-reload" (click)="reload()">
          {{ T + '.btn.search' | translate }}
        </button>
      </div>
      <nz-spin [nzSpinning]="store.loading()">
        <nz-table
          #table
          nzSize="small"
          data-test="vehicles"
          [nzData]="store.vehicles()"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>{{ T + '.vehicle.plate' | translate }}</th>
              <th>{{ T + '.vehicle.make' | translate }}</th>
              <th>{{ T + '.vehicle.customer' | translate }}</th>
              <th>{{ T + '.vehicle.class' | translate }}</th>
              <th>{{ T + '.vehicle.mileage' | translate }}</th>
              <th>{{ T + '.vehicle.nextInspection' | translate }}</th>
              <th>{{ T + '.general.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (vehicle of table.data; track vehicle.id) {
              <tr [attr.data-test]="'vehicle-' + vehicle.license_plate">
                <td>{{ vehicle.license_plate }}</td>
                <td>{{ vehicle.make }} {{ vehicle.model }}</td>
                <td>{{ vehicle.customer_name }}</td>
                <td>{{ T + '.enum.VEHICLE_CLASS.' + vehicle.vehicle_class | translate }}</td>
                <td>{{ vehicle.current_mileage_km }}</td>
                <td>
                  <app-wts-inspection-badge
                    [dueDate]="vehicle.next_inspection_due_date"
                    [ruleCode]="vehicle.next_inspection_rule"
                    [country]="vehicle.country_code"
                  ></app-wts-inspection-badge>
                </td>
                <td>
                  <a
                    nz-button
                    nzSize="small"
                    [routerLink]="['/workshop-tire-shop/vehicles', vehicle.id]"
                    >{{ 'NAV.WTS_VEHICLE' | translate }}</a
                  >
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7">{{ T + '.general.noResults' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-spin>
    </nz-card>

    <nz-modal
      [nzVisible]="form() !== null"
      [nzTitle]="T + '.btn.newVehicle' | translate"
      [nzOkText]="T + '.btn.save' | translate"
      [nzCancelText]="T + '.btn.cancel' | translate"
      [nzOkDisabled]="!formValid()"
      [nzWidth]="760"
      (nzOnOk)="save()"
      (nzOnCancel)="form.set(null)"
    >
      <ng-container *nzModalContent>
        @if (form(); as v) {
          <app-wts-feedback [feedback]="formFeedback()"></app-wts-feedback>
          <div class="form-grid">
            <label class="field">
              <span>{{ T + '.vehicle.plate' | translate }}</span>
              <input
                nz-input
                data-test="f-plate"
                [ngModel]="v.plate"
                (ngModelChange)="patch({ plate: $event })"
              />
            </label>
            <label class="field">
              <span>{{ T + '.vehicle.vin' | translate }}</span>
              <input
                nz-input
                maxlength="17"
                data-test="f-vin"
                [ngModel]="v.vin"
                (ngModelChange)="patch({ vin: $event })"
              />
            </label>
            <label class="field">
              <span>{{ T + '.vehicle.typeApproval' | translate }}</span>
              <input
                nz-input
                data-test="f-type-approval"
                [ngModel]="v.typeApproval"
                (ngModelChange)="patch({ typeApproval: $event })"
              />
              <small class="hint">{{ T + '.vehicle.typeApprovalHint' | translate }}</small>
            </label>
            <label class="field">
              <span>{{ T + '.vehicle.country' | translate }}</span>
              <nz-select
                [ngModel]="v.country"
                (ngModelChange)="patch({ country: $event })"
                data-test="f-country"
              >
                @for (country of countries; track country) {
                  <nz-option
                    [nzValue]="country"
                    [nzLabel]="T + '.enum.COUNTRY_CODE.' + country | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ T + '.vehicle.class' | translate }}</span>
              <nz-select
                [ngModel]="v.vehicleClass"
                (ngModelChange)="patch({ vehicleClass: $event })"
                data-test="f-class"
              >
                @for (item of classes; track item) {
                  <nz-option
                    [nzValue]="item"
                    [nzLabel]="T + '.enum.VEHICLE_CLASS.' + item | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ T + '.vehicle.firstRegistration' | translate }}</span>
              <nz-date-picker
                [ngModel]="v.firstRegistration"
                (ngModelChange)="patch({ firstRegistration: $event })"
                data-test="f-first-registration"
              ></nz-date-picker>
            </label>
            <label class="field">
              <span>{{ T + '.vehicle.make' | translate }}</span>
              <input
                nz-input
                data-test="f-make"
                [ngModel]="v.make"
                (ngModelChange)="patch({ make: $event })"
              />
            </label>
            <label class="field">
              <span>{{ T + '.vehicle.model' | translate }}</span>
              <input
                nz-input
                data-test="f-model"
                [ngModel]="v.model"
                (ngModelChange)="patch({ model: $event })"
              />
            </label>
            <label class="field">
              <span>{{ T + '.vehicle.version' | translate }}</span>
              <input nz-input [ngModel]="v.version" (ngModelChange)="patch({ version: $event })" />
            </label>
            <label class="field">
              <span>{{ T + '.vehicle.engineCode' | translate }}</span>
              <input
                nz-input
                [ngModel]="v.engineCode"
                (ngModelChange)="patch({ engineCode: $event })"
              />
            </label>
            <label class="field">
              <span>{{ T + '.vehicle.fuel' | translate }}</span>
              <input nz-input [ngModel]="v.fuel" (ngModelChange)="patch({ fuel: $event })" />
            </label>
            <label class="field">
              <span>{{ T + '.vehicle.power' | translate }}</span>
              <nz-input-number
                [nzMin]="0"
                [ngModel]="v.power"
                (ngModelChange)="patch({ power: $event })"
              ></nz-input-number>
            </label>
            <label class="field">
              <span>{{ T + '.vehicle.mileage' | translate }}</span>
              <nz-input-number
                [nzMin]="0"
                [ngModel]="v.mileage"
                (ngModelChange)="patch({ mileage: $event })"
              ></nz-input-number>
            </label>
            <label class="field wide">
              <span>{{ T + '.vehicle.tireSizes' | translate }}</span>
              <nz-select
                nzMode="tags"
                [ngModel]="v.tireSizes"
                (ngModelChange)="patch({ tireSizes: $event })"
                data-test="f-tire-sizes"
              ></nz-select>
            </label>
            <div class="field wide">
              <span>{{ T + '.vehicle.customer' | translate }}</span>
              <app-wts-contact-select
                inputId="wts-vehicle-customer"
                [value]="v.customerId"
                (valueChange)="patch({ customerId: $event })"
              ></app-wts-contact-select>
            </div>
          </div>
          @if (preview(); as rule) {
            <p class="hint" data-test="rule-preview">
              {{ T + '.vehicle.inspectionRule' | translate }}: {{ ruleText(rule) | translate }}
              @if (rule.next_inspection_due_date) {
                · {{ T + '.vehicle.nextInspection' | translate }}:
                {{ rule.next_inspection_due_date }}
              }
            </p>
          }
        }
      </ng-container>
    </nz-modal>
  `,
})
export class WtsVehiclesComponent implements OnInit {
  protected readonly store = inject(WtsVehiclesStore);
  private readonly api = inject(WorkshopTireShopApiService);
  private readonly router = inject(Router);

  protected readonly T = T;
  protected readonly countries = WTS_COUNTRIES;
  protected readonly classes = WTS_VEHICLE_CLASSES;
  protected readonly blankForm = blankForm;

  protected readonly query = signal('');
  protected readonly search = signal('');
  protected readonly searched = signal(false);
  protected readonly feedback = signal<WtsFeedback | null>(null);
  protected readonly formFeedback = signal<WtsFeedback | null>(null);
  protected readonly form = signal<VehicleForm | null>(null);
  protected readonly preview = signal<WtsRegulatoryPreview | null>(null);

  protected readonly plateOfQuery = computed(() => normalizePlate(this.query()));
  protected readonly formValid = computed(() => {
    const v = this.form();
    return v !== null && normalizePlate(v.plate) !== '' && (v.vin === '' || v.vin.length === 17);
  });

  ngOnInit(): void {
    void this.store.load();
  }

  protected reload(): Promise<void> {
    return this.store.load({ ...this.store.filters(), search: this.search().trim(), page: 1 });
  }

  protected async lookup(): Promise<void> {
    const outcome = await this.store.lookup(this.query().trim());
    this.searched.set(true);
    this.feedback.set(outcome.ok ? null : feedbackOf(outcome, ''));
  }

  protected async createFromLookup(): Promise<void> {
    const outcome = await this.store.createFromLookup(this.query());
    this.feedback.set(feedbackOf(outcome, `${T}.message.vehicle_saved`));
    if (outcome.ok && outcome.vehicle) {
      await this.router.navigate(['/workshop-tire-shop/vehicles', outcome.vehicle.id]);
    }
  }

  protected openForm(form: VehicleForm): void {
    this.formFeedback.set(null);
    this.preview.set(null);
    this.form.set(form);
  }

  protected patch(change: Partial<VehicleForm>): void {
    this.form.update((form) => (form ? { ...form, ...change } : form));
    if ('country' in change || 'vehicleClass' in change || 'firstRegistration' in change) {
      void this.refreshPreview();
    }
  }

  /** The inspection rule and the next date of the country, as the API computes them for the data typed so far. */
  private async refreshPreview(): Promise<void> {
    const v = this.form();
    if (!v) {
      return;
    }
    try {
      const response = await firstValueFrom(
        this.api.regulatoryPreview({
          country_code: v.country,
          vehicle_class: v.vehicleClass,
          first_registration_date: v.firstRegistration ? ymd(v.firstRegistration) : undefined,
        }),
      );
      this.preview.set(response.data);
    } catch {
      this.preview.set(null);
    }
  }

  protected ruleText(rule: WtsRegulatoryPreview): string {
    return ruleKeyOf(rule.rule_code, rule.rule_label_key) ?? '';
  }

  protected async save(): Promise<void> {
    const v = this.form();
    if (!v || !this.formValid()) {
      return;
    }
    const payload: WtsVehiclePayload = {
      license_plate: normalizePlate(v.plate),
      customer_id: v.customerId,
      vin_number: blankToNull(v.vin),
      swiss_type_approval_code: blankToNull(v.typeApproval),
      country_code: v.country,
      vehicle_class: v.vehicleClass,
      make: blankToNull(v.make),
      model: blankToNull(v.model),
      version: blankToNull(v.version),
      engine_code: blankToNull(v.engineCode),
      fuel_type: blankToNull(v.fuel),
      kw_power: v.power,
      first_registration_date: v.firstRegistration ? ymd(v.firstRegistration) : null,
      current_mileage_km: v.mileage,
      approved_tire_sizes: v.tireSizes,
    };
    const outcome = await this.store.create(payload);
    if (outcome.ok) {
      this.form.set(null);
      this.feedback.set(feedbackOf(outcome, `${T}.message.vehicle_saved`));
    } else {
      this.formFeedback.set(feedbackOf(outcome, ''));
    }
  }
}
