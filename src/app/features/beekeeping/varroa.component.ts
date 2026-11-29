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
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  BE_TREATMENT_PRODUCTS,
  BeTreatmentProduct,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { BEEKEEPING_STYLES } from './beekeeping.styles';
import { BeekeepingStore } from './beekeeping.store';
import {
  BEEKEEPING_MODULE,
  BeOutcome,
  emptyTreatmentForm,
  isTreatmentFormValid,
  saveFile,
  selectableYears,
  todayParam,
  TreatmentFormValue,
  treatmentPayloadOf,
  withdrawalEnd,
} from './beekeeping.util';
import { VarroaStore } from './varroa.store';

/**
 * Veterinary anti-varroa register (Mod 296, BDA / VETINFO and Swiss TAMV): treatment entries with batch, prescription, dosage and
 * the withdrawal period (the end date is calculated). While a hive is inside its withdrawal period the API refuses honey supers
 * and harvests on it: the locked hives are listed here with a lock badge and the days left. Mite drop counts are recorded per
 * hive, and the official register is a PDF.
 */
@Component({
  selector: 'app-bee-varroa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [BeekeepingStore, VarroaStore],
  styles: [BEEKEEPING_STYLES],
  template: `
    <app-page-header [title]="'PAGE_TITLE.BEEKEEPING_VARROA' | translate"></app-page-header>

    <div class="toolbar">
      <label class="field" for="bee-vr-apiary">
        <span>{{ 'beekeeping.field.apiary' | translate }}</span>
        <nz-select
          nzId="bee-vr-apiary"
          nzAllowClear
          [nzPlaceHolder]="'beekeeping.action.all' | translate"
          [ngModel]="varroa.apiaryId()"
          (ngModelChange)="selectApiary($event ?? null)"
        >
          @for (option of bee.apiaryOptions(); track option.value) {
            <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="bee-vr-year">
        <span>{{ 'beekeeping.field.year' | translate }}</span>
        <nz-select
          nzId="bee-vr-year"
          [ngModel]="varroa.year()"
          (ngModelChange)="varroa.setFilters({ year: $event })"
        >
          @for (year of years; track year) {
            <nz-option [nzValue]="year" [nzLabel]="'' + year"></nz-option>
          }
        </nz-select>
      </label>
      <button nz-button type="button" [nzLoading]="varroa.saving()" (click)="downloadRegister()">
        {{ 'beekeeping.varroa.registerPdf' | translate }}
      </button>
    </div>

    @if (varroa.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    @if (varroa.locks().length > 0) {
      <nz-alert
        class="feedback"
        nzType="warning"
        nzShowIcon
        [nzMessage]="'beekeeping.varroa.locksTitle' | translate"
        [nzDescription]="locksDescription"
      ></nz-alert>
      <ng-template #locksDescription>
        <div>
          @for (lock of varroa.locks(); track lock.hive_id) {
            <nz-tag nzColor="red"
              >🔒 {{ lock.hive_code }} ·
              {{ 'beekeeping.badge.lockedUntil' | translate: { until: lock.until } }} ({{
                'beekeeping.varroa.daysLeft' | translate: { count: lock.days_left }
              }})</nz-tag
            >
          }
        </div>
      </ng-template>
    }

    @if (canWrite) {
      <nz-card nzSize="small" [nzTitle]="'beekeeping.varroa.newTitle' | translate" class="section">
        @if (error(); as failure) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="failure.errorKey ?? '' | translate: failure.context"
            [nzDescription]="failure.detail ?? ''"
          ></nz-alert>
        }
        <div class="grid">
          <label class="field" for="bee-vr-form-apiary">
            <span>{{ 'beekeeping.field.apiary' | translate }}</span>
            <nz-select
              nzId="bee-vr-form-apiary"
              [ngModel]="form().apiary_id"
              (ngModelChange)="pickFormApiary($event)"
            >
              @for (option of bee.apiaryOptions(); track option.value) {
                <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bee-vr-date">
            <span>{{ 'beekeeping.field.treatmentDate' | translate }}</span>
            <input
              nz-input
              id="bee-vr-date"
              type="date"
              [ngModel]="form().treatment_date"
              (ngModelChange)="patch({ treatment_date: $event })"
            />
          </label>
          <label class="field" for="bee-vr-product">
            <span>{{ 'beekeeping.field.product' | translate }}</span>
            <nz-select
              nzId="bee-vr-product"
              [ngModel]="form().product"
              (ngModelChange)="pickProduct($event)"
            >
              @for (product of products; track product) {
                <nz-option
                  [nzValue]="product"
                  [nzLabel]="'beekeeping.treatmentProduct.' + product | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bee-vr-name">
            <span>{{ 'beekeeping.field.commercialName' | translate }}</span>
            <input
              nz-input
              id="bee-vr-name"
              [ngModel]="form().commercial_name"
              (ngModelChange)="patch({ commercial_name: $event })"
            />
          </label>
          <label class="field" for="bee-vr-batch">
            <span>{{ 'beekeeping.field.drugBatch' | translate }}</span>
            <input
              nz-input
              id="bee-vr-batch"
              [ngModel]="form().drug_batch"
              (ngModelChange)="patch({ drug_batch: $event })"
            />
          </label>
          <label class="field" for="bee-vr-rx">
            <span>{{ 'beekeeping.field.prescription' | translate }}</span>
            <input
              nz-input
              id="bee-vr-rx"
              [ngModel]="form().prescription_ref"
              (ngModelChange)="patch({ prescription_ref: $event })"
            />
          </label>
          <label class="field" for="bee-vr-vet">
            <span>{{ 'beekeeping.field.veterinarian' | translate }}</span>
            <input
              nz-input
              id="bee-vr-vet"
              [ngModel]="form().veterinarian"
              (ngModelChange)="patch({ veterinarian: $event })"
            />
          </label>
          <label class="field" for="bee-vr-dosage">
            <span>{{ 'beekeeping.field.dosage' | translate }}</span>
            <input
              nz-input
              id="bee-vr-dosage"
              [ngModel]="form().dosage"
              (ngModelChange)="patch({ dosage: $event })"
            />
          </label>
          <label class="field" for="bee-vr-method">
            <span>{{ 'beekeeping.field.applicationMethod' | translate }}</span>
            <input
              nz-input
              id="bee-vr-method"
              [ngModel]="form().application_method"
              (ngModelChange)="patch({ application_method: $event })"
            />
          </label>
          <label class="field" for="bee-vr-days">
            <span>{{ 'beekeeping.field.withdrawalDays' | translate }}</span>
            <nz-input-number
              id="bee-vr-days"
              [nzMin]="0"
              [nzMax]="365"
              [ngModel]="form().withdrawal_days"
              (ngModelChange)="patch({ withdrawal_days: $event })"
            />
          </label>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label
            nz-checkbox
            [ngModel]="form().whole_apiary"
            (ngModelChange)="patch({ whole_apiary: $event })"
            >{{ 'beekeeping.field.wholeApiary' | translate }}</label
          >
          @if (!form().whole_apiary) {
            <label class="field wide" for="bee-vr-hives">
              <span>{{ 'beekeeping.field.hives' | translate }}</span>
              <nz-select
                nzId="bee-vr-hives"
                nzMode="multiple"
                [ngModel]="form().hive_ids"
                (ngModelChange)="patch({ hive_ids: $event })"
              >
                @for (hive of bee.hives(); track hive.id) {
                  <nz-option [nzValue]="hive.id" [nzLabel]="hive.code"></nz-option>
                }
              </nz-select>
            </label>
          }
        </div>
        @if (endPreview(); as end) {
          <p class="section">
            <nz-tag nzColor="gold">{{
              'beekeeping.varroa.endPreview' | translate: { date: end }
            }}</nz-tag>
          </p>
        }
        <div class="actions">
          <button
            nz-button
            nzType="primary"
            type="button"
            [disabled]="!valid() || varroa.saving()"
            [nzLoading]="varroa.saving()"
            (click)="register()"
          >
            {{ 'beekeeping.varroa.register' | translate }}
          </button>
        </div>
      </nz-card>
    }

    <nz-spin [nzSpinning]="varroa.loading()">
      <nz-table #table nzSize="small" [nzData]="varroa.treatments()" [nzPageSize]="20">
        <thead>
          <tr>
            <th scope="col">{{ 'beekeeping.field.treatmentDate' | translate }}</th>
            <th scope="col">{{ 'beekeeping.field.apiary' | translate }}</th>
            <th scope="col">{{ 'beekeeping.field.product' | translate }}</th>
            <th scope="col">{{ 'beekeeping.field.drugBatch' | translate }}</th>
            <th scope="col">{{ 'beekeeping.field.veterinarian' | translate }}</th>
            <th scope="col">{{ 'beekeeping.field.withdrawalDays' | translate }}</th>
            <th scope="col">{{ 'beekeeping.column.withdrawalEnd' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr>
              <th scope="row">{{ row.treatment_date }}</th>
              <td>
                {{ row.apiary?.code }}
                @if (!row.whole_apiary) {
                  <nz-tag>{{ 'beekeeping.varroa.someHives' | translate }}</nz-tag>
                }
              </td>
              <td>{{ 'beekeeping.treatmentProduct.' + row.product | translate }}</td>
              <td>{{ row.drug_batch }}</td>
              <td>{{ row.veterinarian }}</td>
              <td>{{ row.withdrawal_days }}</td>
              <td>
                {{ row.withdrawal_end_date }}
                @if (row.withdrawal_active) {
                  <nz-tag nzColor="red"
                    >🔒 {{ 'beekeeping.badge.withdrawalActive' | translate }}</nz-tag
                  >
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!varroa.loading() && varroa.treatments().length === 0) {
        <nz-empty [nzNotFoundContent]="'beekeeping.varroa.empty' | translate"></nz-empty>
      }
    </nz-spin>

    <nz-card nzSize="small" [nzTitle]="'beekeeping.varroa.countsTitle' | translate" class="section">
      <div class="toolbar">
        <label class="field" for="bee-vc-hive">
          <span>{{ 'beekeeping.field.hive' | translate }}</span>
          <nz-select
            nzId="bee-vc-hive"
            [ngModel]="countHive()"
            (ngModelChange)="pickCountHive($event)"
          >
            @for (hive of bee.hives(); track hive.id) {
              <nz-option [nzValue]="hive.id" [nzLabel]="hive.code"></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="bee-vc-type">
          <span>{{ 'beekeeping.field.countType' | translate }}</span>
          <nz-select
            nzId="bee-vc-type"
            [ngModel]="countType()"
            (ngModelChange)="countType.set($event)"
          >
            <nz-option
              nzValue="natural"
              [nzLabel]="'beekeeping.countType.natural' | translate"
            ></nz-option>
            <nz-option
              nzValue="post_treatment"
              [nzLabel]="'beekeeping.countType.post_treatment' | translate"
            ></nz-option>
          </nz-select>
        </label>
        <label class="field" for="bee-vc-mites">
          <span>{{ 'beekeeping.field.mitesPerDay' | translate }}</span>
          <nz-input-number
            id="bee-vc-mites"
            [nzMin]="0"
            [nzStep]="0.5"
            [ngModel]="mites()"
            (ngModelChange)="mites.set($event)"
          />
        </label>
        @if (canWrite) {
          <button
            nz-button
            nzType="primary"
            type="button"
            [disabled]="countHive() === null || mites() === null"
            (click)="addCount()"
          >
            {{ 'beekeeping.varroa.addCount' | translate }}
          </button>
        }
      </div>
      <nz-table
        nzSize="small"
        [nzData]="varroa.counts()"
        [nzPageSize]="10"
        [nzShowPagination]="varroa.counts().length > 10"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'beekeeping.field.countedOn' | translate }}</th>
            <th scope="col">{{ 'beekeeping.field.countType' | translate }}</th>
            <th scope="col">{{ 'beekeeping.field.mitesPerDay' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (count of varroa.counts(); track count.id) {
            <tr>
              <td>{{ count.counted_on }}</td>
              <td>{{ 'beekeeping.countType.' + count.count_type | translate }}</td>
              <td>{{ count.mites_per_day }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>
  `,
})
export class VarroaComponent implements OnInit {
  readonly bee = inject(BeekeepingStore);
  readonly varroa = inject(VarroaStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  readonly canWrite = inject(PermissionsService).canWrite(BEEKEEPING_MODULE);

  readonly years = selectableYears();
  readonly products = BE_TREATMENT_PRODUCTS;
  readonly form = signal<TreatmentFormValue>(emptyTreatmentForm());
  readonly error = signal<BeOutcome | null>(null);
  readonly valid = computed(() => isTreatmentFormValid(this.form()));
  readonly countHive = signal<string | null>(null);
  readonly countType = signal<'natural' | 'post_treatment'>('natural');
  readonly mites = signal<number | null>(null);

  /** The end of the withdrawal the entry would get: treatment date plus the days of the form or of the product. */
  readonly endPreview = computed(() => {
    const form = this.form();
    const days = form.withdrawal_days ?? this.defaultDays(form.product);
    return form.treatment_date === '' ? null : withdrawalEnd(form.treatment_date, days);
  });

  ngOnInit(): void {
    void this.bee.loadLookups();
    void this.bee.loadApiaries();
    void this.varroa.load();
  }

  patch(change: Partial<TreatmentFormValue>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  selectApiary(apiaryId: string | null): void {
    void this.varroa.setFilters({ apiaryId });
    void this.bee.loadHives(apiaryId);
  }

  pickFormApiary(apiaryId: string | null): void {
    this.patch({ apiary_id: apiaryId, hive_ids: [] });
    void this.bee.loadHives(apiaryId);
  }

  pickProduct(product: BeTreatmentProduct): void {
    this.patch({ product, withdrawal_days: null });
  }

  pickCountHive(hiveId: string | null): void {
    this.countHive.set(hiveId);
    void this.varroa.loadCounts(hiveId);
  }

  private defaultDays(product: BeTreatmentProduct): number {
    return (
      this.bee.lookups()?.treatment_products.find((entry) => entry.value === product)
        ?.withdrawal_days ?? 0
    );
  }

  async register(): Promise<void> {
    if (!this.valid()) {
      return;
    }
    const result = await this.varroa.register(treatmentPayloadOf(this.form()));
    if (result.ok) {
      this.error.set(null);
      this.message.success(this.i18n.instant('beekeeping.message.treatmentRegistered'));
      this.form.set({ ...emptyTreatmentForm(), apiary_id: this.form().apiary_id });
    } else {
      this.error.set(result);
    }
  }

  async addCount(): Promise<void> {
    const hiveId = this.countHive();
    const mites = this.mites();
    if (hiveId === null || mites === null) {
      return;
    }
    const result = await this.varroa.addCount({
      hive_id: hiveId,
      treatment_id: null,
      counted_on: todayParam(),
      count_type: this.countType(),
      mites_per_day: mites,
    });
    if (result.ok) {
      this.mites.set(null);
      this.message.success(this.i18n.instant('beekeeping.message.saved'));
    } else {
      this.message.error(this.i18n.instant(result.errorKey ?? 'beekeeping.error.generic'));
    }
  }

  async downloadRegister(): Promise<void> {
    const result = await this.varroa.downloadRegister(this.i18n.currentLanguage());
    if (result.ok && result.value) {
      saveFile(result.value, `varroa-register-${this.varroa.year()}.pdf`);
    } else {
      this.message.error(this.i18n.instant(result.errorKey ?? 'beekeeping.error.generic'));
    }
  }
}
