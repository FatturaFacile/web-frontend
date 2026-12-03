import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ADR_LANGUAGES,
  AdrDriverCertificate,
  AdrVehicleProfile,
  DangerousGoodsApiService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { firstValueFrom } from 'rxjs';
import { AdrProductSelectComponent } from './adr-product-select.component';
import { AdrSimulatorStore } from './dangerous-goods.stores';
import { gaugeOf, numberText, tunnelColor, usedCategories } from './dangerous-goods.util';

/** What-if of the 1,000 point rule (ADR 1.1.3.6) on lines typed by the planner: the same calculation of the delivery notes, nothing is saved. */
@Component({
  selector: 'app-adr-simulator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AdrProductSelectComponent,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzProgressModule,
    NzSelectModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [AdrSimulatorStore],
  styleUrl: './dangerous-goods.scss',
  template: `
    <app-page-header
      [title]="'ADR.UI.simulator_title' | translate"
      [subtitle]="'ADR.UI.simulator_hint' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="sim-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('ADR.UI.load_error' | translate)"
      ></nz-alert>
    }

    <h3 class="section-title">{{ 'ADR.UI.lines_title' | translate }}</h3>
    @for (line of store.lines(); track $index) {
      <div class="toolbar">
        <div class="field grow">
          <span>{{ 'ADR.UI.line_product' | translate }}</span>
          <app-adr-product-select
            [testId]="'sim-product-' + $index"
            [value]="line.product_id"
            (valueChange)="store.updateLine($index, { product_id: $event })"
          />
        </div>
        <label class="field">
          <span>{{ 'ADR.UI.line_quantity' | translate }}</span>
          <nz-input-number
            [nzMin]="0"
            [ngModel]="line.quantity"
            (ngModelChange)="store.updateLine($index, { quantity: $event })"
          ></nz-input-number>
        </label>
        <label class="field">
          <span>{{ 'ADR.UI.line_unit' | translate }}</span>
          <input
            nz-input
            [ngModel]="line.unit"
            (ngModelChange)="store.updateLine($index, { unit: $event })"
          />
        </label>
        <button nz-button nzDanger type="button" (click)="store.removeLine($index)">
          {{ 'ADR.UI.delete' | translate }}
        </button>
      </div>
    }
    <div class="toolbar">
      <button nz-button type="button" data-test="add-line" (click)="store.addLine()">
        {{ 'ADR.UI.add_line' | translate }}
      </button>
      <label class="field">
        <span>{{ 'ADR.UI.driver_select' | translate }}</span>
        <nz-select
          nzAllowClear
          [ngModel]="store.driverId()"
          (ngModelChange)="store.patch({ driverId: $event ?? null })"
        >
          @for (driver of drivers(); track driver.id) {
            <nz-option [nzValue]="driver.id" [nzLabel]="driver.driver_name"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'ADR.UI.vehicle_select' | translate }}</span>
        <nz-select
          nzAllowClear
          [ngModel]="store.vehicleId()"
          (ngModelChange)="store.patch({ vehicleId: $event ?? null })"
        >
          @for (vehicle of vehicles(); track vehicle.id) {
            <nz-option [nzValue]="vehicle.id" [nzLabel]="vehicle.license_plate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'ADR.UI.transport_date' | translate }}</span>
        <nz-date-picker
          [ngModel]="store.date()"
          (ngModelChange)="store.patch({ date: $event ?? null })"
        ></nz-date-picker>
      </label>
      <label class="field">
        <span>{{ 'ADR.UI.language' | translate }}</span>
        <nz-select [ngModel]="store.language()" (ngModelChange)="store.patch({ language: $event })">
          @for (code of languages; track code) {
            <nz-option
              [nzValue]="code"
              [nzLabel]="'ADR.V.LANGUAGE.' + code | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="run"
        [disabled]="!store.canRun()"
        [nzLoading]="store.running()"
        (click)="store.run()"
      >
        {{ 'ADR.UI.run' | translate }}
      </button>
    </div>

    @if (store.result(); as result) {
      <section class="adr-panel" data-test="sim-result">
        <div class="gauge">
          <nz-progress
            nzType="circle"
            [nzPercent]="gauge().percent"
            [nzStrokeColor]="stroke()"
          ></nz-progress>
          <div class="gauge-numbers">
            <span class="points">{{ numberText(result.points.total_points) }}</span>
            <span class="hint">{{
              'ADR.UI.points_of'
                | translate
                  : {
                      points: numberText(result.points.total_points),
                      threshold: result.points.threshold,
                    }
            }}</span>
            <div class="badges">
              <nz-tag [nzColor]="gauge().overThreshold ? 'red' : 'green'">
                {{ (gauge().overThreshold ? 'ADR.UI.full_adr' : 'ADR.UI.exempt') | translate }}
              </nz-tag>
              @if (result.points.restrictive_tunnel_code; as code) {
                <nz-tag [nzColor]="tunnelColor(code)"
                  >{{ 'ADR.UI.tunnel_code' | translate }}: {{ code }}</nz-tag
                >
              }
            </div>
          </div>
        </div>
        @for (row of categories(); track row.category) {
          <div>
            {{ 'ADR.UI.col_category' | translate }} {{ row.category }} ×
            {{ row.multiplier ?? '∞' }} = {{ numberText(row.points) }}
          </div>
        }
        @for (warning of result.warnings; track warning.code) {
          <nz-alert
            class="feedback"
            nzShowIcon
            [nzType]="warning.severity === 'error' ? 'error' : 'warning'"
            [nzMessage]="warning.text"
          ></nz-alert>
        }
      </section>
    }
  `,
})
export class AdrSimulatorComponent implements OnInit {
  protected readonly store = inject(AdrSimulatorStore);
  private readonly api = inject(DangerousGoodsApiService);

  protected readonly languages = ADR_LANGUAGES;
  protected readonly numberText = numberText;
  protected readonly tunnelColor = tunnelColor;
  protected readonly drivers = signal<AdrDriverCertificate[]>([]);
  protected readonly vehicles = signal<AdrVehicleProfile[]>([]);

  protected readonly gauge = computed(() => {
    const points = this.store.result()?.points;
    return gaugeOf(
      points?.total_points ?? 0,
      points?.threshold,
      points?.requires_full_adr ?? false,
    );
  });
  protected readonly categories = computed(() =>
    usedCategories(this.store.result()?.points.category_breakdown ?? []),
  );
  protected readonly stroke = computed(
    () => ({ green: '#52c41a', orange: '#fa8c16', red: '#f5222d' })[this.gauge().color],
  );

  async ngOnInit(): Promise<void> {
    try {
      const [drivers, vehicles] = await Promise.all([
        firstValueFrom(this.api.listDrivers()),
        firstValueFrom(this.api.listVehicles()),
      ]);
      this.drivers.set(drivers.data);
      this.vehicles.set(vehicles.data);
    } catch {
      this.drivers.set([]);
      this.vehicles.set([]);
    }
  }
}
