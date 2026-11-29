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
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PermissionsService,
  SoCampaign,
  SoCampaignType,
  SoCleaningMethod,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PlantPickerComponent } from './plant-picker.component';
import { SolarChartComponent } from './solar-chart.component';
import { SolarOmContactSelectComponent } from './solar-om-contact-select.component';
import { SOLAR_OM_STYLES } from './solar-om.styles';
import { SolarOmStore } from './solar-om.store';
import {
  campaignColor,
  ChartLabels,
  dateParam,
  paybackDays,
  percent,
  SOLAR_OM_BILLING_MODULE,
  SOLAR_OM_MODULE,
  signedPercent,
  soilingChart,
} from './solar-om.util';

interface Dialog {
  kind: 'create' | 'plan' | 'execute' | 'invoice';
  campaign: SoCampaign | null;
}

/**
 * Module washing (soiling optimisation) and vegetation mowing planner (Mod 397): the soiling curve under comparable irradiance,
 * the ROI calculator and the break-even alert (the daily soiling loss against the washing cost), the campaign planner and execution
 * log with the demineralised water conductivity, the 7 day pre against post washing performance ratio (certified yield gain) and
 * the invoicing of the campaign.
 */
@Component({
  selector: 'app-solar-washing',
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
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [SolarOmStore],
  styles: [SOLAR_OM_STYLES],
  template: `
    <app-page-header [title]="'PAGE_TITLE.SOLAR_OM_WASHING' | translate"></app-page-header>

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
        (changed)="selectPlant($event)"
      ></app-solar-plant-picker>
      @if (canWrite) {
        <button nz-button nzType="primary" type="button" (click)="open('create', null)">
          {{ 'solarOm.action.newCampaign' | translate }}
        </button>
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.soiling(); as soiling) {
        @if (soiling.break_even) {
          <nz-alert
            class="feedback"
            nzType="warning"
            nzShowIcon
            data-testid="break-even"
            [nzMessage]="'solarOm.soiling.breakEven' | translate"
            [nzDescription]="
              'solarOm.soiling.breakEvenDetail'
                | translate
                  : {
                      loss: soiling.cumulative_loss_cost,
                      cost: soiling.washing_cost,
                      currency: soiling.currency,
                    }
            "
          ></nz-alert>
        } @else if (soiling.days_to_break_even !== null) {
          <nz-alert
            class="feedback"
            nzType="info"
            nzShowIcon
            [nzMessage]="
              'solarOm.soiling.projection' | translate: { days: soiling.days_to_break_even }
            "
          ></nz-alert>
        }

        <div class="summary">
          <nz-card nzSize="small"
            ><nz-statistic
              [nzTitle]="'solarOm.soiling.baseline' | translate"
              [nzValue]="pct(soiling.baseline_pr)"
            ></nz-statistic
          ></nz-card>
          <nz-card nzSize="small"
            ><nz-statistic
              [nzTitle]="'solarOm.soiling.current' | translate"
              [nzValue]="pct(soiling.current_pr)"
            ></nz-statistic
          ></nz-card>
          <nz-card nzSize="small"
            ><nz-statistic
              [nzTitle]="'solarOm.soiling.index' | translate"
              [nzValue]="pct(soiling.soiling_index_percent)"
            ></nz-statistic
          ></nz-card>
          <nz-card nzSize="small"
            ><nz-statistic
              [nzTitle]="'solarOm.soiling.cumulativeLoss' | translate"
              [nzValue]="soiling.cumulative_loss_cost"
              [nzSuffix]="soiling.currency"
            ></nz-statistic
          ></nz-card>
          <nz-card nzSize="small"
            ><nz-statistic
              [nzTitle]="'solarOm.soiling.washingCost' | translate"
              [nzValue]="soiling.washing_cost"
              [nzSuffix]="soiling.currency"
            ></nz-statistic
          ></nz-card>
        </div>

        <div class="charts">
          <app-solar-chart
            [option]="curve()"
            [label]="'solarOm.chart.soilingCurve' | translate"
            testId="chart-soiling"
          ></app-solar-chart>

          <nz-card nzSize="small" [nzTitle]="'solarOm.roi.title' | translate">
            <div class="grid">
              <label class="field">
                <span>{{ 'solarOm.roi.cost' | translate }}</span>
                <nz-input-number
                  [nzMin]="0"
                  [ngModel]="roiCost() ?? soiling.washing_cost"
                  (ngModelChange)="roiCost.set($event)"
                ></nz-input-number>
              </label>
              <label class="field">
                <span>{{ 'solarOm.roi.dailyLoss' | translate }}</span>
                <nz-input-number
                  [nzMin]="0"
                  [ngModel]="roiLoss() ?? soiling.daily_loss_cost"
                  (ngModelChange)="roiLoss.set($event)"
                ></nz-input-number>
              </label>
            </div>
            <p data-testid="roi-result">
              @if (payback(); as days) {
                {{ 'solarOm.roi.payback' | translate: { days } }}
              } @else {
                {{ 'solarOm.roi.noLoss' | translate }}
              }
            </p>
          </nz-card>
        </div>
      }

      <h3 class="section">{{ 'solarOm.section.campaigns' | translate }}</h3>
      @if (store.campaigns().length === 0) {
        <nz-empty [nzNotFoundContent]="'solarOm.empty.campaigns' | translate"></nz-empty>
      } @else {
        <nz-table
          #table
          nzSize="small"
          [nzData]="store.campaigns()"
          [nzPageSize]="10"
          data-testid="campaigns"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'solarOm.field.code' | translate }}</th>
              <th scope="col">{{ 'solarOm.field.campaignType' | translate }}</th>
              <th scope="col">{{ 'solarOm.field.method' | translate }}</th>
              <th scope="col">{{ 'solarOm.column.status' | translate }}</th>
              <th scope="col">{{ 'solarOm.field.scheduledDate' | translate }}</th>
              <th scope="col">{{ 'solarOm.field.executedOn' | translate }}</th>
              <th scope="col">µS/cm</th>
              <th scope="col">PR 7d pre → post</th>
              <th scope="col">{{ 'solarOm.column.gain' | translate }}</th>
              <th scope="col">{{ 'solarOm.column.recovered' | translate }}</th>
              <th scope="col">{{ 'solarOm.column.cost' | translate }}</th>
              <th scope="col">{{ 'solarOm.column.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (campaign of table.data; track campaign.id) {
              <tr>
                <td>{{ campaign.code }}</td>
                <td>{{ 'solarOm.campaignType.' + campaign.campaign_type | translate }}</td>
                <td>
                  {{
                    campaign.cleaning_method
                      ? ('solarOm.cleaningMethod.' + campaign.cleaning_method | translate)
                      : '—'
                  }}
                </td>
                <td>
                  <nz-tag [nzColor]="campaignColor(campaign.status)">{{
                    'solarOm.campaignStatus.' + campaign.status | translate
                  }}</nz-tag>
                  @if (
                    campaign.proposal_reason === 'soiling_break_even' &&
                    campaign.status === 'proposed'
                  ) {
                    <nz-tag nzColor="gold">{{ 'solarOm.badge.proposal' | translate }}</nz-tag>
                  }
                </td>
                <td>{{ campaign.scheduled_date ?? '—' }}</td>
                <td>{{ campaign.executed_on ?? '—' }}</td>
                <td>
                  @if (campaign.water_conductivity_us_cm !== null) {
                    <nz-tag [nzColor]="campaign.water_quality_ok ? 'green' : 'red'">{{
                      campaign.water_conductivity_us_cm
                    }}</nz-tag>
                  } @else {
                    —
                  }
                </td>
                <td>
                  {{ pct(campaign.pr_7d_pre_cleaning) }} → {{ pct(campaign.pr_7d_post_cleaning) }}
                </td>
                <td data-testid="gain">
                  @if (campaign.pr_gain_percent !== null) {
                    <nz-tag nzColor="green">{{ signed(campaign.pr_gain_percent) }}</nz-tag>
                  } @else {
                    —
                  }
                </td>
                <td>{{ campaign.recovered_kwh ?? '—' }}</td>
                <td>{{ campaign.cost }} {{ campaign.currency }}</td>
                <td>
                  @if (canWrite) {
                    @if (campaign.status === 'proposed' || campaign.status === 'scheduled') {
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        (click)="open('plan', campaign)"
                      >
                        {{ 'solarOm.action.plan' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        nzType="primary"
                        type="button"
                        (click)="open('execute', campaign)"
                      >
                        {{ 'solarOm.action.execute' | translate }}
                      </button>
                    }
                    @if (
                      campaign.status === 'executed' && campaign.campaign_type === 'panel_washing'
                    ) {
                      <button
                        nz-button
                        nzSize="small"
                        nzType="primary"
                        type="button"
                        data-testid="certify"
                        (click)="certify(campaign)"
                      >
                        {{ 'solarOm.action.certify' | translate }}
                      </button>
                    }
                    @if (
                      canBill &&
                      (campaign.status === 'executed' || campaign.status === 'certified') &&
                      campaign.invoice_id === null
                    ) {
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        (click)="open('invoice', campaign)"
                      >
                        {{ 'solarOm.action.invoice' | translate }}
                      </button>
                    }
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>

    <nz-modal
      [nzVisible]="dialog() !== null"
      [nzTitle]="'solarOm.dialog.' + (dialog()?.kind ?? 'create') | translate"
      [nzOkText]="'solarOm.action.save' | translate"
      [nzOkLoading]="store.saving()"
      (nzOnOk)="submit()"
      (nzOnCancel)="dialog.set(null)"
    >
      <ng-container *nzModalContent>
        <div class="grid">
          @if (dialog()?.kind === 'create') {
            <label class="field">
              <span>{{ 'solarOm.field.campaignType' | translate }}</span>
              <nz-select [ngModel]="type()" (ngModelChange)="type.set($event)">
                @for (value of store.lookups()?.campaign_type ?? []; track value) {
                  <nz-option
                    [nzValue]="value"
                    [nzLabel]="'solarOm.campaignType.' + value | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
          }
          @if (
            dialog()?.kind === 'create' || dialog()?.kind === 'plan' || dialog()?.kind === 'execute'
          ) {
            <label class="field">
              <span>{{ 'solarOm.field.method' | translate }}</span>
              <nz-select
                nzAllowClear
                [ngModel]="method()"
                (ngModelChange)="method.set($event ?? null)"
              >
                @for (value of store.lookups()?.cleaning_method ?? []; track value) {
                  <nz-option
                    [nzValue]="value"
                    [nzLabel]="'solarOm.cleaningMethod.' + value | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
          }
          @if (dialog()?.kind === 'create' || dialog()?.kind === 'plan') {
            <label class="field">
              <span>{{ 'solarOm.field.scheduledDate' | translate }}</span>
              <nz-date-picker
                [ngModel]="date()"
                (ngModelChange)="date.set($event)"
              ></nz-date-picker>
            </label>
          }
          @if (dialog()?.kind === 'execute') {
            <label class="field">
              <span>{{ 'solarOm.field.executedOn' | translate }}</span>
              <nz-date-picker
                [ngModel]="date()"
                (ngModelChange)="date.set($event)"
              ></nz-date-picker>
            </label>
            <label class="field">
              <span>{{ 'solarOm.field.conductivity' | translate }}</span>
              <nz-input-number
                [nzMin]="0"
                [ngModel]="conductivity()"
                (ngModelChange)="conductivity.set($event)"
              ></nz-input-number>
            </label>
          }
          @if (dialog()?.kind === 'create' || dialog()?.kind === 'execute') {
            <label class="field">
              <span>{{ 'solarOm.column.cost' | translate }}</span>
              <nz-input-number
                [nzMin]="0"
                [ngModel]="cost()"
                (ngModelChange)="cost.set($event)"
              ></nz-input-number>
            </label>
          }
          @if (dialog()?.kind === 'invoice') {
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label class="field">
              <span>{{ 'solarOm.field.customer' | translate }}</span>
              <app-solar-om-contact-select [(value)]="contactId"></app-solar-om-contact-select>
            </label>
          }
        </div>
        @if (dialogError(); as key) {
          <nz-alert
            class="section"
            nzType="error"
            nzShowIcon
            [nzMessage]="key | translate: dialogContext()"
          ></nz-alert>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class WashingComponent implements OnInit {
  protected readonly store = inject(SolarOmStore);
  private readonly permissions = inject(PermissionsService);
  private readonly route = inject(ActivatedRoute);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = this.permissions.canWrite(SOLAR_OM_MODULE);
  protected readonly canBill = this.permissions.canWrite(SOLAR_OM_BILLING_MODULE);
  protected readonly campaignColor = campaignColor;

  protected readonly dialog = signal<Dialog | null>(null);
  protected readonly dialogError = signal<string | null>(null);
  protected readonly dialogContext = signal<Record<string, string | number>>({});
  protected readonly type = signal<SoCampaignType>('panel_washing');
  protected readonly method = signal<SoCleaningMethod | null>('ro_water_rotating_brushes');
  protected readonly date = signal<Date>(new Date());
  protected readonly cost = signal<number | null>(null);
  protected readonly conductivity = signal<number | null>(null);
  protected readonly contactId = signal<string | null>(null);
  protected readonly roiCost = signal<number | null>(null);
  protected readonly roiLoss = signal<number | null>(null);

  protected readonly curve = computed(() => {
    const soiling = this.store.soiling();
    if (soiling === null || soiling.curve.length === 0) {
      return null;
    }
    const t = (key: string): string => this.i18n.translate(key);
    const labels = {
      pr: t('solarOm.chart.baseline'),
      prCorrected: t('solarOm.chart.prCorrected'),
    } as ChartLabels;

    return soilingChart(soiling, labels);
  });
  protected readonly payback = computed(() => {
    const soiling = this.store.soiling();

    return paybackDays(
      this.roiCost() ?? soiling?.washing_cost ?? null,
      this.roiLoss() ?? soiling?.daily_loss_cost ?? null,
    );
  });

  async ngOnInit(): Promise<void> {
    await this.store.loadLookups();
    await this.store.loadPlants();
    const requested = this.route.snapshot.queryParamMap.get('plant');
    if (requested) {
      this.store.selectPlant(requested);
    }
    await this.reload();
  }

  protected async selectPlant(plantId: string | null): Promise<void> {
    this.store.selectPlant(plantId);
    this.roiCost.set(null);
    this.roiLoss.set(null);
    await this.reload();
  }

  protected open(kind: Dialog['kind'], campaign: SoCampaign | null): void {
    this.dialogError.set(null);
    this.date.set(campaign?.scheduled_date ? new Date(campaign.scheduled_date) : new Date());
    this.cost.set(campaign?.cost ?? null);
    this.conductivity.set(null);
    this.method.set(campaign?.cleaning_method ?? 'ro_water_rotating_brushes');
    this.contactId.set(this.store.plant()?.customer_contact_id ?? null);
    this.dialog.set({ kind, campaign });
  }

  protected async submit(): Promise<void> {
    const dialog = this.dialog();
    if (dialog === null) {
      return;
    }
    const campaign = dialog.campaign;
    const date = dateParam(this.date());
    let result;

    switch (dialog.kind) {
      case 'create':
        result = await this.store.createCampaign({
          campaign_type: this.type(),
          cleaning_method: this.type() === 'panel_washing' ? this.method() : null,
          scheduled_date: date,
          cost: this.cost(),
        });
        break;
      case 'plan':
        result = await this.store.planCampaign(campaign?.id ?? '', date);
        break;
      case 'execute':
        result = await this.store.executeCampaign(campaign?.id ?? '', {
          executed_on: date,
          cleaning_method: this.method(),
          water_conductivity_us_cm: this.conductivity(),
          cost: this.cost(),
        });
        break;
      default:
        result = await this.store.invoice(this.store.plantId() ?? '', {
          source: 'washing_campaign',
          source_id: campaign?.id ?? null,
          contact_id: this.contactId(),
        });
    }

    if (result.ok) {
      this.dialog.set(null);
      this.message.success(this.i18n.translate('solarOm.message.saved'));
    } else {
      this.dialogError.set(result.errorKey);
      this.dialogContext.set(result.context);
    }
  }

  protected async certify(campaign: SoCampaign): Promise<void> {
    const result = await this.store.certifyCampaign(campaign.id);
    if (result.ok) {
      this.message.success(this.i18n.translate('solarOm.message.certified'));
    } else {
      this.message.error(
        this.i18n.translate(result.errorKey ?? 'solarOm.error.generic', result.context),
      );
    }
  }

  protected pct(value: number | null): string {
    return percent(value, 2);
  }

  protected signed(value: number | null): string {
    return signedPercent(value, 1);
  }

  private async reload(): Promise<void> {
    await Promise.all([this.store.loadSoiling(), this.store.loadCampaigns()]);
  }
}
