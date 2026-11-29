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
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PermissionsService, SoCompliance, SoComplianceStatus, TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PlantPickerComponent } from './plant-picker.component';
import { SolarOmContactSelectComponent } from './solar-om-contact-select.component';
import { SOLAR_OM_STYLES } from './solar-om.styles';
import { SolarOmStore } from './solar-om.store';
import {
  complianceColor,
  dateParam,
  isAdmDeclaration,
  saveFile,
  SOLAR_OM_BILLING_MODULE,
  SOLAR_OM_MODULE,
} from './solar-om.util';

interface Dialog {
  kind: 'complete' | 'submit' | 'adm' | 'invoice';
  item: SoCompliance;
}

/**
 * Regulatory compliance calendar and ADM / SPI / OIBT cockpit (Mod 397): the 5 year SPI relay test (CEI 0-16 / 0-21, DSO and
 * GAUDI upload), the ADM officina elettrica annual declaration (31 March, pre-filled kWh summary) and licence fee (16 December),
 * the 3 year fiscal meter calibration, GSE, and the Swiss OIBT / ESTI and Pronovo checks, with urgency badges and countdowns,
 * the recording of the certificates and the generation of the FatturaPA / QR-bill invoice.
 */
@Component({
  selector: 'app-solar-compliance',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    PageHeaderComponent,
    PlantPickerComponent,
    SolarOmContactSelectComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzDescriptionsModule,
    NzEmptyModule,
    NzInputModule,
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
    <app-page-header [title]="'PAGE_TITLE.SOLAR_OM_COMPLIANCE' | translate"></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <div class="summary" data-testid="summary">
      @for (status of statuses; track status) {
        <nz-card nzSize="small" class="stat">
          <nz-statistic
            [nzTitle]="'solarOm.complianceStatus.' + status | translate"
            [nzValue]="counts()[status]"
          ></nz-statistic>
        </nz-card>
      }
    </div>

    <div class="toolbar">
      <app-solar-plant-picker
        [allowClear]="true"
        [plants]="store.plants()"
        [value]="store.plantId()"
        (changed)="selectPlant($event)"
      ></app-solar-plant-picker>
      <label class="field">
        <span>{{ 'solarOm.column.status' | translate }}</span>
        <nz-select nzAllowClear [ngModel]="status()" (ngModelChange)="setStatus($event ?? null)">
          @for (value of statuses; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'solarOm.complianceStatus.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
      <label nz-checkbox [ngModel]="completed()" (ngModelChange)="setCompleted($event)">
        {{ 'solarOm.field.showCompleted' | translate }}
      </label>
      @if (canWrite && store.plantId() !== null) {
        <button
          nz-button
          type="button"
          data-testid="generate"
          [disabled]="store.saving()"
          (click)="generate()"
        >
          {{ 'solarOm.action.generateCalendar' | translate }}
        </button>
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.compliance().length === 0) {
        <nz-empty [nzNotFoundContent]="'solarOm.empty.compliance' | translate"></nz-empty>
      } @else {
        <nz-table
          #table
          nzSize="small"
          [nzData]="store.compliance()"
          [nzPageSize]="15"
          data-testid="obligations"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'solarOm.field.plant' | translate }}</th>
              <th scope="col">{{ 'solarOm.field.obligation' | translate }}</th>
              <th scope="col">{{ 'solarOm.field.dueDate' | translate }}</th>
              <th scope="col">{{ 'solarOm.column.status' | translate }}</th>
              <th scope="col">{{ 'solarOm.field.lastCompleted' | translate }}</th>
              <th scope="col">{{ 'solarOm.field.certificate' | translate }}</th>
              <th scope="col">{{ 'solarOm.field.portalReference' | translate }}</th>
              <th scope="col">{{ 'solarOm.column.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (item of table.data; track item.id) {
              <tr>
                <td>{{ item.plant?.code }}</td>
                <td>{{ 'solarOm.complianceType.' + item.compliance_type | translate }}</td>
                <td>
                  {{ item.due_date }}
                  @if (item.completed_on === null) {
                    <nz-tag
                      [nzColor]="item.days_left < 0 ? 'red' : 'default'"
                      data-testid="countdown"
                    >
                      {{
                        'solarOm.countdown.' + (item.days_left < 0 ? 'overdue' : 'left')
                          | translate: { days: abs(item.days_left) }
                      }}
                    </nz-tag>
                  }
                </td>
                <td>
                  <nz-tag [nzColor]="complianceColor(item.status)">{{
                    'solarOm.complianceStatus.' + item.status | translate
                  }}</nz-tag>
                  @if (item.completed_on !== null) {
                    <nz-tag nzColor="green">{{ 'solarOm.badge.completed' | translate }}</nz-tag>
                  }
                </td>
                <td>{{ item.last_completed_date ?? '—' }}</td>
                <td>{{ item.certificate_number ?? '—' }}</td>
                <td>{{ item.portal_reference ?? '—' }}</td>
                <td>
                  @if (canWrite) {
                    @if (item.completed_on === null) {
                      <button
                        nz-button
                        nzSize="small"
                        nzType="primary"
                        type="button"
                        data-testid="complete"
                        (click)="open('complete', item)"
                      >
                        {{ 'solarOm.action.recordCertificate' | translate }}
                      </button>
                      <button nz-button nzSize="small" type="button" (click)="open('submit', item)">
                        {{ 'solarOm.action.markSubmitted' | translate }}
                      </button>
                    }
                    @if (isAdm(item)) {
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        data-testid="adm"
                        (click)="open('adm', item)"
                      >
                        {{ 'solarOm.action.exportAdm' | translate }}
                      </button>
                    }
                    @if (canBill && item.completed_on !== null && item.invoice_id === null) {
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        (click)="open('invoice', item)"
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
      [nzTitle]="'solarOm.dialog.' + (dialog()?.kind ?? 'complete') | translate"
      [nzOkText]="
        (dialog()?.kind === 'adm' ? 'solarOm.action.download' : 'solarOm.action.save') | translate
      "
      [nzOkLoading]="store.saving()"
      (nzOnOk)="submit()"
      (nzOnCancel)="dialog.set(null)"
    >
      <ng-container *nzModalContent>
        @if (dialog(); as current) {
          <p>
            {{ 'solarOm.complianceType.' + current.item.compliance_type | translate }} —
            {{ current.item.plant?.code }}
          </p>
          <div class="grid">
            @if (current.kind === 'complete') {
              <label class="field">
                <span>{{ 'solarOm.field.completedOn' | translate }}</span>
                <nz-date-picker
                  [ngModel]="date()"
                  (ngModelChange)="date.set($event)"
                ></nz-date-picker>
              </label>
              <label class="field">
                <span>{{ 'solarOm.field.certificate' | translate }}</span>
                <input
                  nz-input
                  data-testid="certificate"
                  [ngModel]="text()"
                  (ngModelChange)="text.set($event)"
                />
              </label>
              <label class="field">
                <span>{{ 'solarOm.field.technician' | translate }}</span>
                <input nz-input [ngModel]="technician()" (ngModelChange)="technician.set($event)" />
              </label>
            }
            @if (current.kind === 'submit') {
              <label class="field">
                <span>{{ 'solarOm.field.portalReference' | translate }}</span>
                <input nz-input [ngModel]="text()" (ngModelChange)="text.set($event)" />
              </label>
            }
            @if (current.kind === 'adm') {
              <label class="field">
                <span>{{ 'solarOm.field.year' | translate }}</span>
                <nz-input-number
                  [nzMin]="2000"
                  [nzMax]="2100"
                  [ngModel]="year()"
                  (ngModelChange)="changeYear($event)"
                ></nz-input-number>
              </label>
            }
            @if (current.kind === 'invoice') {
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label class="field">
                <span>{{ 'solarOm.field.customer' | translate }}</span>
                <app-solar-om-contact-select [(value)]="contactId"></app-solar-om-contact-select>
              </label>
              <label class="field">
                <span>{{ 'solarOm.field.amount' | translate }}</span>
                <nz-input-number
                  [nzMin]="0"
                  [ngModel]="amount()"
                  (ngModelChange)="amount.set($event)"
                ></nz-input-number>
              </label>
            }
          </div>
          @if (current.kind === 'adm' && store.adm(); as adm) {
            <nz-descriptions
              class="section"
              nzBordered
              nzSize="small"
              [nzColumn]="1"
              data-testid="adm-figures"
            >
              <nz-descriptions-item [nzTitle]="'solarOm.adm.produced' | translate"
                >{{ adm.produced_kwh }} kWh</nz-descriptions-item
              >
              <nz-descriptions-item [nzTitle]="'solarOm.adm.selfConsumed' | translate"
                >{{ adm.self_consumed_kwh }} kWh</nz-descriptions-item
              >
              <nz-descriptions-item [nzTitle]="'solarOm.adm.injected' | translate"
                >{{ adm.grid_injected_kwh }} kWh</nz-descriptions-item
              >
              <nz-descriptions-item [nzTitle]="'solarOm.adm.days' | translate">{{
                adm.days_with_data
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'solarOm.field.dueDate' | translate">{{
                adm.due_date
              }}</nz-descriptions-item>
            </nz-descriptions>
          }
        }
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
export class ComplianceComponent implements OnInit {
  protected readonly store = inject(SolarOmStore);
  private readonly permissions = inject(PermissionsService);
  private readonly route = inject(ActivatedRoute);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = this.permissions.canWrite(SOLAR_OM_MODULE);
  protected readonly canBill = this.permissions.canWrite(SOLAR_OM_BILLING_MODULE);
  protected readonly statuses: SoComplianceStatus[] = [
    'overdue',
    'expiring_soon',
    'compliant',
    'submitted',
  ];
  protected readonly complianceColor = complianceColor;
  protected readonly isAdm = isAdmDeclaration;

  protected readonly status = signal<string | null>(null);
  protected readonly completed = signal(false);
  protected readonly dialog = signal<Dialog | null>(null);
  protected readonly dialogError = signal<string | null>(null);
  protected readonly dialogContext = signal<Record<string, string | number>>({});
  protected readonly date = signal<Date>(new Date());
  protected readonly text = signal('');
  protected readonly technician = signal('');
  protected readonly contactId = signal<string | null>(null);
  protected readonly amount = signal<number | null>(null);
  protected readonly year = signal(new Date().getFullYear() - 1);

  protected readonly counts = computed(() => {
    const counts: Record<SoComplianceStatus, number> = {
      overdue: 0,
      expiring_soon: 0,
      compliant: 0,
      submitted: 0,
    };
    for (const item of this.store.compliance()) {
      if (item.completed_on === null) {
        counts[item.status]++;
      }
    }

    return counts;
  });

  async ngOnInit(): Promise<void> {
    await this.store.loadPlants();
    const requested = this.route.snapshot.queryParamMap.get('plant');
    this.store.selectPlant(requested);
    await this.reload();
  }

  protected async selectPlant(plantId: string | null): Promise<void> {
    this.store.selectPlant(plantId);
    await this.reload();
  }

  protected async setStatus(status: string | null): Promise<void> {
    this.status.set(status);
    await this.reload();
  }

  protected async setCompleted(value: boolean): Promise<void> {
    this.completed.set(value);
    await this.reload();
  }

  protected async generate(): Promise<void> {
    const result = await this.store.generateCompliance();
    this.notify(result.ok, 'solarOm.message.calendarGenerated', result.errorKey, result.context);
    if (result.ok) {
      await this.reload();
    }
  }

  protected open(kind: Dialog['kind'], item: SoCompliance): void {
    this.dialogError.set(null);
    this.date.set(new Date());
    this.text.set(kind === 'submit' ? (item.portal_reference ?? '') : '');
    this.technician.set(item.assigned_technician ?? '');
    this.amount.set(null);
    this.contactId.set(
      this.store.plants().find((plant) => plant.id === item.plant_id)?.customer_contact_id ?? null,
    );
    this.dialog.set({ kind, item });
    if (kind === 'adm') {
      void this.store.loadAdm(item.plant_id, this.year());
    }
  }

  protected async changeYear(year: number | null): Promise<void> {
    const value = year ?? this.year();
    this.year.set(value);
    const current = this.dialog();
    if (current !== null) {
      await this.store.loadAdm(current.item.plant_id, value);
    }
  }

  protected async submit(): Promise<void> {
    const current = this.dialog();
    if (current === null) {
      return;
    }
    const item = current.item;
    let result;

    switch (current.kind) {
      case 'complete':
        result = await this.store.completeCompliance(item.id, {
          completed_on: dateParam(this.date()),
          certificate_number: this.text(),
          assigned_technician: this.technician() || null,
        });
        break;
      case 'submit':
        result = await this.store.submitCompliance(item.id, this.text() || null);
        break;
      case 'adm': {
        result = await this.store.exportAdm(item.plant_id, this.year());
        if (result.ok && result.value) {
          saveFile(result.value, `adm-declaration-${this.year()}.csv`);
        }
        break;
      }
      default:
        result = await this.store.invoice(item.plant_id, {
          source: 'compliance_service',
          source_id: item.id,
          contact_id: this.contactId(),
          amount: this.amount(),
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

  protected abs(value: number): number {
    return Math.abs(value);
  }

  private reload(): Promise<void> {
    return this.store.loadCompliance(this.status(), this.completed());
  }

  private notify(
    ok: boolean,
    successKey: string,
    errorKey: string | null,
    context: Record<string, string | number>,
  ): void {
    if (ok) {
      this.message.success(this.i18n.translate(successKey));
    } else {
      this.message.error(this.i18n.translate(errorKey ?? 'solarOm.error.generic', context));
    }
  }
}
