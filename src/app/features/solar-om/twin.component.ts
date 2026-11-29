import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzFormatEmitEvent, NzTreeModule, NzTreeNodeOptions } from 'ng-zorro-antd/tree';
import {
  PermissionsService,
  SoBillingSource,
  SoSeriesPoint,
  SoTwin,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PlantPickerComponent } from './plant-picker.component';
import { SolarChartComponent } from './solar-chart.component';
import { SolarOmContactSelectComponent } from './solar-om-contact-select.component';
import { SOLAR_OM_STYLES } from './solar-om.styles';
import { SolarOmStore } from './solar-om.store';
import {
  availabilityChart,
  ChartLabels,
  dateParam,
  energyChart,
  percent,
  prChart,
  SOLAR_OM_BILLING_MODULE,
  SOLAR_OM_MODULE,
} from './solar-om.util';

/** The twin as the nodes of the tree: subfield -> MV/LV cabin -> inverter -> MPPT -> string. */
export function twinTreeNodes(twin: SoTwin | null): NzTreeNodeOptions[] {
  if (twin === null) {
    return [];
  }

  const strings = (mppt: SoTwin['subfields'][number]['inverters'][number]['mppts'][number]) =>
    mppt.strings.map((string) => ({
      title: string.code,
      key: `string:${string.id}`,
      isLeaf: true,
      kind: 'string',
      status: string.status,
    }));
  const inverter = (item: SoTwin['subfields'][number]['inverters'][number]): NzTreeNodeOptions => ({
    title: item.code,
    key: `inverter:${item.id}`,
    kind: 'inverter',
    status: item.status,
    children: item.mppts.map((mppt) => ({
      title: mppt.code,
      key: `mppt:${mppt.id}`,
      kind: 'mppt',
      status: mppt.status,
      children: strings(mppt),
    })),
  });

  return twin.subfields.map((subfield) => ({
    title: `${subfield.code} — ${subfield.name}`,
    key: `subfield:${subfield.id}`,
    kind: 'subfield',
    expanded: true,
    children: [
      ...subfield.inverters.map(inverter),
      ...subfield.cabins.map((cabin) => ({
        title: `${cabin.code} — ${cabin.name}`,
        key: `cabin:${cabin.id}`,
        kind: 'cabin',
        children: cabin.inverters.map(inverter),
      })),
    ],
  }));
}

/**
 * Plant digital twin and telemetry (Mod 397): the hierarchy down to the module serial number and its flash test, the IEC 61724-1
 * series (irradiation, expected against actual energy, temperature corrected PR, soiling, availability with the DSO curtailment
 * carve-out), the SLA bonus / penalty of the chosen period, the real-time loss and the billing of the O&M fee and the SLA settlement.
 */
@Component({
  selector: 'app-solar-twin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    PageHeaderComponent,
    PlantPickerComponent,
    SolarChartComponent,
    SolarOmContactSelectComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzEmptyModule,
    NzInputNumberModule,
    NzModalModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    NzTreeModule,
  ],
  providers: [SolarOmStore],
  styles: [SOLAR_OM_STYLES],
  template: `
    <app-page-header [title]="'PAGE_TITLE.SOLAR_OM_TWIN' | translate"></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <div class="toolbar">
      <app-solar-plant-picker
        [plants]="store.plants()"
        [value]="store.plantId()"
        (changed)="select($event)"
      ></app-solar-plant-picker>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-tabs>
        <nz-tab [nzTitle]="'solarOm.tab.hierarchy' | translate">
          @if (store.twin(); as twin) {
            <div class="grid">
              <nz-card nzSize="small" [nzTitle]="'solarOm.section.hierarchy' | translate">
                <nz-tree
                  data-testid="twin-tree"
                  [nzData]="nodes()"
                  [nzTreeTemplate]="nodeTemplate"
                  (nzClick)="onNode($event)"
                ></nz-tree>
                <ng-template #nodeTemplate let-node>
                  <span>{{ node.title }}</span>
                  @if (node.origin['status']; as status) {
                    <nz-tag
                      [nzColor]="
                        status === 'operational' ? 'green' : status === 'fault' ? 'red' : 'orange'
                      "
                    >
                      {{ 'solarOm.elementStatus.' + status | translate }}
                    </nz-tag>
                  }
                </ng-template>
              </nz-card>

              <nz-card nzSize="small" [nzTitle]="'solarOm.section.modules' | translate">
                @if (store.modules().length === 0) {
                  <nz-empty [nzNotFoundContent]="'solarOm.empty.modules' | translate"></nz-empty>
                } @else {
                  <nz-table
                    #modulesTable
                    nzSize="small"
                    [nzData]="store.modules()"
                    [nzPageSize]="14"
                    data-testid="modules"
                  >
                    <thead>
                      <tr>
                        <th scope="col">{{ 'solarOm.field.table' | translate }}</th>
                        <th scope="col">#</th>
                        <th scope="col">{{ 'solarOm.field.serial' | translate }}</th>
                        <th scope="col">Pmax Wp</th>
                        <th scope="col">Voc</th>
                        <th scope="col">Isc</th>
                        <th scope="col">Vmpp</th>
                        <th scope="col">Impp</th>
                        <th scope="col">RMA</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (module of modulesTable.data; track module.id) {
                        <tr>
                          <td>{{ module.table_code }}</td>
                          <td>{{ module.module_position_number }}</td>
                          <td class="mono">{{ module.serial_number }}</td>
                          <td>{{ module.flash_test_pmax_wp }}</td>
                          <td>{{ module.flash_test_voc }}</td>
                          <td>{{ module.flash_test_isc }}</td>
                          <td>{{ module.flash_test_vmpp }}</td>
                          <td>{{ module.flash_test_impp }}</td>
                          <td>{{ 'solarOm.rmaStatus.' + module.rma_status | translate }}</td>
                        </tr>
                      }
                    </tbody>
                  </nz-table>
                }
              </nz-card>
            </div>

            <h3 class="section">{{ 'solarOm.section.liveLoss' | translate }}</h3>
            @if (twin.live_loss.anomalies.length === 0) {
              <nz-alert
                nzType="success"
                nzShowIcon
                [nzMessage]="'solarOm.liveLoss.none' | translate"
              ></nz-alert>
            } @else {
              <nz-alert
                nzType="warning"
                nzShowIcon
                data-testid="live-loss"
                [nzMessage]="
                  'solarOm.liveLoss.summary'
                    | translate
                      : {
                          kw: twin.live_loss.lost_kw,
                          cost: twin.live_loss.loss_per_hour,
                          currency: twin.live_loss.currency,
                        }
                "
              ></nz-alert>
              <nz-table
                nzSize="small"
                [nzData]="twin.live_loss.anomalies"
                [nzShowPagination]="false"
              >
                <thead>
                  <tr>
                    <th scope="col">{{ 'solarOm.field.string' | translate }}</th>
                    <th scope="col">{{ 'solarOm.field.inverter' | translate }}</th>
                    <th scope="col">{{ 'solarOm.column.reason' | translate }}</th>
                    <th scope="col">{{ 'solarOm.column.deviation' | translate }}</th>
                    <th scope="col">kW</th>
                  </tr>
                </thead>
                <tbody>
                  @for (anomaly of twin.live_loss.anomalies; track anomaly.string_id) {
                    <tr>
                      <td>{{ anomaly.code }}</td>
                      <td>{{ anomaly.inverter_code }}</td>
                      <td>{{ 'solarOm.liveReason.' + anomaly.reason | translate }}</td>
                      <td>{{ anomaly.deviation_percent }}%</td>
                      <td>{{ anomaly.lost_kw }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
          } @else {
            <nz-empty [nzNotFoundContent]="'solarOm.empty.twin' | translate"></nz-empty>
          }
        </nz-tab>

        <nz-tab [nzTitle]="'solarOm.tab.telemetry' | translate" (nzClick)="loadSeries()">
          <div class="toolbar">
            <label class="field">
              <span>{{ 'solarOm.field.period' | translate }}</span>
              <nz-range-picker
                [ngModel]="range()"
                (ngModelChange)="range.set($event)"
              ></nz-range-picker>
            </label>
            <button nz-button nzType="primary" type="button" (click)="loadSeries()">
              {{ 'solarOm.action.apply' | translate }}
            </button>
            @if (canWrite) {
              <button nz-button type="button" [disabled]="store.saving()" (click)="recompute()">
                {{ 'solarOm.action.recompute' | translate }}
              </button>
            }
          </div>

          @if (store.series(); as data) {
            <nz-card
              nzSize="small"
              class="section"
              [nzTitle]="'solarOm.section.sla' | translate"
              data-testid="sla"
            >
              <div class="grid">
                <nz-statistic
                  [nzTitle]="'solarOm.sla.achieved' | translate"
                  [nzValue]="pct(data.sla.availability_percent)"
                ></nz-statistic>
                <nz-statistic
                  [nzTitle]="'solarOm.sla.guaranteed' | translate"
                  [nzValue]="pct(data.sla.guaranteed_percent)"
                ></nz-statistic>
                <nz-statistic
                  [nzTitle]="'solarOm.sla.curtailment' | translate"
                  [nzValue]="data.sla.dso_curtailment_hours"
                  nzSuffix="h"
                ></nz-statistic>
                <div>
                  <nz-tag
                    [nzColor]="
                      data.sla.kind === 'penalty'
                        ? 'red'
                        : data.sla.kind === 'bonus'
                          ? 'green'
                          : 'default'
                    "
                  >
                    {{ 'solarOm.slaKind.' + data.sla.kind | translate }}
                  </nz-tag>
                  <strong>{{ data.sla.amount }} {{ data.sla.currency }}</strong>
                </div>
              </div>
              @if (canBill) {
                <div class="actions">
                  <button nz-button type="button" (click)="openBilling('om_fee')">
                    {{ 'solarOm.action.invoiceOmFee' | translate }}
                  </button>
                  <button
                    nz-button
                    type="button"
                    [disabled]="data.sla.kind === 'none'"
                    (click)="openBilling('sla_settlement')"
                  >
                    {{ 'solarOm.action.invoiceSla' | translate }}
                  </button>
                </div>
              }
            </nz-card>

            <div class="charts">
              <app-solar-chart
                [option]="energy()"
                [label]="'solarOm.chart.energy' | translate"
                testId="chart-energy"
              ></app-solar-chart>
              <app-solar-chart
                [option]="ratio()"
                [label]="'solarOm.chart.pr' | translate"
                testId="chart-pr"
              ></app-solar-chart>
              <app-solar-chart
                [option]="availability()"
                [label]="'solarOm.chart.availability' | translate"
                testId="chart-availability"
              ></app-solar-chart>
            </div>
          } @else {
            <nz-empty [nzNotFoundContent]="'solarOm.empty.series' | translate"></nz-empty>
          }
        </nz-tab>
      </nz-tabs>
    </nz-spin>

    <nz-modal
      [nzVisible]="billing() !== null"
      [nzTitle]="'solarOm.billing.title' | translate"
      [nzOkText]="'solarOm.action.generate' | translate"
      [nzOkLoading]="store.saving()"
      (nzOnOk)="invoice()"
      (nzOnCancel)="billing.set(null)"
    >
      <ng-container *nzModalContent>
        <p>{{ 'solarOm.billing.' + (billing() ?? 'om_fee') | translate }}</p>
        <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
        <label class="field">
          <span>{{ 'solarOm.field.customer' | translate }}</span>
          <app-solar-om-contact-select [(value)]="contactId"></app-solar-om-contact-select>
        </label>
        @if (billing() === 'om_fee') {
          <label class="field">
            <span>{{ 'solarOm.field.months' | translate }}</span>
            <nz-input-number
              [nzMin]="1"
              [nzMax]="12"
              [ngModel]="months()"
              (ngModelChange)="months.set($event ?? 1)"
            ></nz-input-number>
          </label>
        }
        @if (billingError(); as key) {
          <nz-alert nzType="error" nzShowIcon [nzMessage]="key | translate"></nz-alert>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class TwinComponent implements OnInit {
  protected readonly store = inject(SolarOmStore);
  private readonly permissions = inject(PermissionsService);
  private readonly route = inject(ActivatedRoute);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = this.permissions.canWrite(SOLAR_OM_MODULE);
  protected readonly canBill = this.permissions.canWrite(SOLAR_OM_BILLING_MODULE);
  protected readonly range = signal<Date[]>([
    new Date(this.store.from()),
    new Date(this.store.to()),
  ]);
  protected readonly billing = signal<SoBillingSource | null>(null);
  protected readonly billingError = signal<string | null>(null);
  protected readonly months = signal(1);
  protected readonly contactId = signal<string | null>(null);

  protected readonly nodes = computed(() => twinTreeNodes(this.store.twin()));
  protected readonly energy = computed(() =>
    this.chart((series, labels) => energyChart(series, labels)),
  );
  protected readonly ratio = computed(() =>
    this.chart((series, labels) => prChart(series, labels)),
  );
  protected readonly availability = computed(() =>
    this.chart((series, labels, guaranteed) => availabilityChart(series, guaranteed, labels)),
  );

  async ngOnInit(): Promise<void> {
    await this.store.loadPlants();
    const requested = this.route.snapshot.queryParamMap.get('plant');
    if (requested) {
      this.store.selectPlant(requested);
    }
    await this.store.loadTwin();
  }

  protected async select(plantId: string | null): Promise<void> {
    this.store.selectPlant(plantId);
    await this.store.loadTwin();
  }

  protected onNode(event: NzFormatEmitEvent): void {
    const key = String(event.node?.key ?? '');
    if (key.startsWith('string:')) {
      void this.store.openString(key.slice('string:'.length));
    }
  }

  protected async loadSeries(): Promise<void> {
    const [from, to] = this.range();
    if (from && to) {
      this.store.setRange(dateParam(from), dateParam(to));
    }
    await this.store.loadSeries();
  }

  protected async recompute(): Promise<void> {
    const result = await this.store.recompute();
    if (result.ok) {
      this.message.success(this.i18n.translate('solarOm.message.recomputed'));
    } else {
      this.message.error(
        this.i18n.translate(result.errorKey ?? 'solarOm.error.generic', result.context),
      );
    }
  }

  protected openBilling(source: SoBillingSource): void {
    this.billingError.set(null);
    this.contactId.set(this.store.plant()?.customer_contact_id ?? null);
    this.billing.set(source);
  }

  protected async invoice(): Promise<void> {
    const source = this.billing();
    const plantId = this.store.plantId();
    if (source === null || plantId === null) {
      return;
    }
    const result = await this.store.invoice(plantId, {
      source,
      contact_id: this.contactId(),
      months: source === 'om_fee' ? this.months() : null,
      from: source === 'sla_settlement' ? this.store.from() : null,
      to: this.store.to(),
    });
    if (result.ok) {
      this.billing.set(null);
      this.message.success(this.i18n.translate('solarOm.message.invoiced'));
    } else {
      this.billingError.set(result.errorKey);
    }
  }

  protected pct(value: number | null): string {
    return percent(value, 2);
  }

  private chart<T>(
    build: (series: SoSeriesPoint[], labels: ChartLabels, guaranteed: number) => T,
  ): T | null {
    const data = this.store.series();
    if (data === null) {
      return null;
    }
    const t = (key: string): string => this.i18n.translate(key);
    const labels: ChartLabels = {
      hPoa: t('solarOm.chart.hPoa'),
      expected: t('solarOm.chart.expected'),
      actual: t('solarOm.chart.actual'),
      pr: t('solarOm.chart.prSeries'),
      prCorrected: t('solarOm.chart.prCorrected'),
      soiling: t('solarOm.chart.soiling'),
      availability: t('solarOm.chart.availabilitySeries'),
      curtailment: t('solarOm.chart.curtailment'),
      guarantee: t('solarOm.chart.guarantee'),
    };

    return build(data.series, labels, data.sla.guaranteed_percent);
  }
}
