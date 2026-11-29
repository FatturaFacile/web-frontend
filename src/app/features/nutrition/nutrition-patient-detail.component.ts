import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService, NuRecord, NuRecordPayload } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NutritionBillingComponent } from './nutrition-billing.component';
import { NutritionDiaryComponent } from './nutrition-diary.component';
import { NutritionInvoiceBuilderComponent } from './nutrition-invoice-builder.component';
import { NutritionMealPlansComponent } from './nutrition-meal-plans.component';
import { NutritionMeasurementsComponent } from './nutrition-measurements.component';
import { NutritionPackagesComponent } from './nutrition-packages.component';
import { NutritionRecordFormComponent } from './nutrition-record-form.component';
import { NutritionFeedbackComponent } from './nutrition-shared.components';
import {
  NutritionBillingStore,
  NutritionLookupStore,
  NutritionRecordStore,
} from './nutrition.stores';
import {
  bmiColor,
  consentGiven,
  errorText,
  feedbackOf,
  NU_OK,
  NuFeedback,
  packagePercent,
  recordStatusColor,
  sistemaTsOptedOut,
} from './nutrition.util';

/**
 * A patient of the practice: the header with demographics, practitioner category, consent and Sistema TS status, the active care package with its
 * progress and the one-click healthcare invoice (ENPAB 4 % or tariff 590, previewed before it is confirmed), and the five working tabs: anthropometry and
 * BIA lab, meal plans and app publisher, food diary, care packages and billing.
 */
@Component({
  selector: 'app-nutrition-patient-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    NutritionBillingComponent,
    NutritionDiaryComponent,
    NutritionFeedbackComponent,
    NutritionInvoiceBuilderComponent,
    NutritionMealPlansComponent,
    NutritionMeasurementsComponent,
    NutritionPackagesComponent,
    NutritionRecordFormComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzModalModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSpinModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [NutritionRecordStore, NutritionBillingStore],
  styleUrl: './nutrition.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.NUTRITION_PATIENT' | translate"
      [subtitle]="store.record()?.patient_name"
    ></app-page-header>

    <app-nutrition-feedback [feedback]="feedback()"></app-nutrition-feedback>
    @if (loadError(); as message) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="message"
      ></nz-alert>
      <a nz-button routerLink="/nutrition/patients">{{
        'NUTRITION.BTN.backToPatients' | translate
      }}</a>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.record(); as record) {
        <nz-card class="entry-card" data-test="patient-header">
          <div class="patient-header">
            <div class="identity">
              <h2>{{ record.patient_name }}</h2>
              <div class="hint">{{ record.record_code }}</div>
              <div class="tag-row">
                <nz-tag data-test="category-tag">{{
                  'NUTRITION.V.PRACTITIONER_CATEGORY.' + record.practitioner_category | translate
                }}</nz-tag>
                <nz-tag [nzColor]="consent(record) ? 'green' : 'gold'" data-test="consent-tag">{{
                  (consent(record)
                    ? 'NUTRITION.STATE.consentGiven'
                    : 'NUTRITION.STATE.consentMissing'
                  ) | translate
                }}</nz-tag>
                <nz-tag
                  [nzColor]="optedOut(record) ? 'purple' : 'blue'"
                  data-test="sistema-ts-tag"
                  >{{
                    (optedOut(record)
                      ? 'NUTRITION.STATE.sistemaTsOptedOut'
                      : 'NUTRITION.STATE.sistemaTsActive'
                    ) | translate
                  }}</nz-tag
                >
                <nz-tag [nzColor]="statusColor(record)">{{
                  'NUTRITION.V.RECORD_STATUS.' + record.status | translate
                }}</nz-tag>
                @if (record.latest_measurement?.derived?.bmi_class; as bmiClass) {
                  <nz-tag [nzColor]="bmiTone(bmiClass)">{{
                    'NUTRITION.V.BMI_CLASS.' + bmiClass | translate
                  }}</nz-tag>
                }
              </div>
              <dl class="facts">
                <div>
                  <dt>{{ 'NUTRITION.COL.age' | translate }}</dt>
                  <dd>{{ record.age }}</dd>
                </div>
                <div>
                  <dt>{{ 'NUTRITION.FIELD.biologicalSex' | translate }}</dt>
                  <dd>{{ 'NUTRITION.V.BIOLOGICAL_SEX.' + record.biological_sex | translate }}</dd>
                </div>
                <div>
                  <dt>{{ 'NUTRITION.FIELD.height_cm' | translate }}</dt>
                  <dd>{{ record.height_cm === null ? '—' : record.height_cm + ' cm' }}</dd>
                </div>
                <div>
                  <dt>{{ 'NUTRITION.FIELD.physiologicalState' | translate }}</dt>
                  <dd>
                    {{
                      'NUTRITION.V.PHYSIOLOGICAL_STATE.' + record.physiological_state | translate
                    }}
                  </dd>
                </div>
                <div>
                  <dt>{{ 'NUTRITION.METRIC.weight_kg' | translate }}</dt>
                  <dd data-test="latest-weight">
                    {{
                      record.latest_measurement?.weight_kg === undefined ||
                      record.latest_measurement?.weight_kg === null
                        ? '—'
                        : record.latest_measurement?.weight_kg + ' kg'
                    }}
                  </dd>
                </div>
                <div>
                  <dt>{{ 'NUTRITION.FIELD.targetWeight' | translate }}</dt>
                  <dd>
                    {{ record.target_weight_kg === null ? '—' : record.target_weight_kg + ' kg' }}
                  </dd>
                </div>
                <div>
                  <dt>{{ 'NUTRITION.FIELD.targetKcal' | translate }}</dt>
                  <dd>{{ record.target_kcal === null ? '—' : record.target_kcal + ' kcal' }}</dd>
                </div>
              </dl>
              @if (record.allergies_intolerances.length > 0) {
                <div class="tag-row" data-test="allergies">
                  <strong>{{ 'NUTRITION.FIELD.allergies' | translate }}:</strong>
                  @for (item of record.allergies_intolerances; track item) {
                    <nz-tag nzColor="red">{{ item }}</nz-tag>
                  }
                </div>
              }
            </div>

            <div class="package" data-test="active-package">
              <h4>{{ 'NUTRITION.PKG.active' | translate }}</h4>
              @if (record.active_package; as item) {
                <strong>{{ item.name }}</strong>
                <nz-progress
                  [nzPercent]="percent(item)"
                  [nzFormat]="visitsFormat(item)"
                  data-test="package-progress"
                ></nz-progress>
                <p class="hint" data-test="package-usage">
                  {{
                    'NUTRITION.PKG.usage'
                      | translate
                        : {
                            used: item.used_visits_count,
                            total: item.total_visits_count,
                            remaining: item.remaining_visits_count,
                          }
                  }}
                </p>
                @if (item.next_recommended_visit_date) {
                  <p class="hint">
                    {{ 'NUTRITION.COL.nextVisit' | translate }}:
                    {{ item.next_recommended_visit_date | date: 'mediumDate' }}
                  </p>
                }
              } @else {
                <p class="hint" data-test="no-package">
                  {{ 'NUTRITION.EMPTY.activePackage' | translate }}
                </p>
              }
            </div>
          </div>

          <div class="row-actions">
            <button nz-button nzType="primary" data-test="generate-invoice" (click)="openInvoice()">
              {{ 'NUTRITION.BTN.generateInvoice' | translate }}
            </button>
            <button nz-button data-test="edit-patient" (click)="editOpen.set(true)">
              {{ 'NUTRITION.BTN.edit' | translate }}
            </button>
            <button
              nz-button
              nzDanger
              nz-popconfirm
              data-test="archive-patient"
              [disabled]="record.status === 'archived'"
              [nzPopconfirmTitle]="'NUTRITION.PATIENTS.confirmArchive' | translate"
              [nzOkText]="'NUTRITION.PATIENTS.archive' | translate"
              [nzCancelText]="'NUTRITION.BTN.cancel' | translate"
              (nzOnConfirm)="archive()"
            >
              {{ 'NUTRITION.PATIENTS.archive' | translate }}
            </button>
          </div>
        </nz-card>

        <nz-tabs
          [nzSelectedIndex]="tab()"
          (nzSelectedIndexChange)="tab.set($event)"
          data-test="tabs"
        >
          <nz-tab [nzTitle]="'NUTRITION.TAB.bia' | translate">
            <ng-template nz-tab>
              <app-nutrition-measurements
                [record]="record"
                (changed)="refresh()"
              ></app-nutrition-measurements>
            </ng-template>
          </nz-tab>
          <nz-tab [nzTitle]="'NUTRITION.TAB.plans' | translate">
            <ng-template nz-tab>
              <app-nutrition-meal-plans
                [record]="record"
                (changed)="refresh()"
              ></app-nutrition-meal-plans>
            </ng-template>
          </nz-tab>
          <nz-tab [nzTitle]="'NUTRITION.TAB.diary' | translate">
            <ng-template nz-tab>
              <app-nutrition-diary [record]="record"></app-nutrition-diary>
            </ng-template>
          </nz-tab>
          <nz-tab [nzTitle]="'NUTRITION.TAB.packages' | translate">
            <ng-template nz-tab>
              <app-nutrition-packages
                [record]="record"
                (changed)="refresh()"
              ></app-nutrition-packages>
            </ng-template>
          </nz-tab>
          <nz-tab [nzTitle]="'NUTRITION.TAB.billing' | translate">
            <ng-template nz-tab>
              <app-nutrition-billing
                [record]="record"
                (changed)="refresh()"
              ></app-nutrition-billing>
            </ng-template>
          </nz-tab>
        </nz-tabs>

        <nz-drawer
          [nzVisible]="editOpen()"
          nzPlacement="right"
          [nzWidth]="640"
          [nzTitle]="'NUTRITION.PATIENTS.edit' | translate"
          (nzOnClose)="editOpen.set(false)"
        >
          <ng-container *nzDrawerContent>
            @if (editOpen()) {
              <app-nutrition-record-form
                [record]="record"
                [catalogs]="lookup.catalogs()"
                [busy]="store.busy()"
                [error]="editError()"
                (submitted)="save($event)"
                (cancelled)="editOpen.set(false)"
              ></app-nutrition-record-form>
            }
          </ng-container>
        </nz-drawer>

        <nz-modal
          [nzVisible]="invoiceOpen()"
          [nzTitle]="'NUTRITION.BTN.generateInvoice' | translate"
          [nzFooter]="null"
          [nzWidth]="860"
          (nzOnCancel)="invoiceOpen.set(false)"
        >
          <ng-container *nzModalContent>
            @if (invoiceOpen()) {
              <app-nutrition-invoice-builder
                [record]="record"
                [packages]="billing.packages()"
                [packageId]="record.active_package?.id ?? null"
                (created)="onInvoiceCreated()"
              ></app-nutrition-invoice-builder>
            }
          </ng-container>
        </nz-modal>
      }
    </nz-spin>
  `,
})
export class NutritionPatientDetailComponent {
  protected readonly store = inject(NutritionRecordStore);
  protected readonly billing = inject(NutritionBillingStore);
  protected readonly lookup = inject(NutritionLookupStore);
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(I18nService);

  private readonly recordId = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('id'))),
    {
      initialValue: this.route.snapshot.paramMap.get('id'),
    },
  );

  protected readonly tab = signal(0);
  protected readonly feedback = signal<NuFeedback | null>(null);
  protected readonly editOpen = signal(false);
  protected readonly editError = signal<NuFeedback | null>(null);
  protected readonly invoiceOpen = signal(false);

  protected readonly loadError = computed(() => {
    const error = this.store.error();
    return error ? errorText(error, (key, params) => this.i18n.translate(key, params)) : null;
  });

  constructor() {
    void this.lookup.load();

    effect(() => {
      const id = this.recordId();
      if (id) {
        untracked(() => void this.store.load(id));
      }
    });
  }

  protected refresh(): Promise<void> {
    return this.store.refresh();
  }

  protected consent(record: NuRecord): boolean {
    return consentGiven(record);
  }

  protected optedOut(record: NuRecord): boolean {
    return sistemaTsOptedOut(record);
  }

  protected statusColor(record: NuRecord): string {
    return recordStatusColor(record.status);
  }

  protected bmiTone(bmiClass: Parameters<typeof bmiColor>[0]): string {
    return bmiColor(bmiClass);
  }

  protected percent(item: NonNullable<NuRecord['active_package']>): number {
    return packagePercent(item);
  }

  protected visitsFormat(item: NonNullable<NuRecord['active_package']>): () => string {
    return () => `${item.used_visits_count} / ${item.total_visits_count}`;
  }

  protected async save(payload: NuRecordPayload): Promise<void> {
    const outcome = await this.store.save(payload);
    if (!outcome.ok) {
      this.editError.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.recordSaved'));
      return;
    }
    this.editOpen.set(false);
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.recordSaved'));
  }

  protected async archive(): Promise<void> {
    const outcome = await this.store.archive();
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.recordArchived'));
  }

  /** Opens the billing preview: the packages and documents are read first so that the active package is preselected. */
  protected async openInvoice(): Promise<void> {
    const record = this.store.record();
    if (!record) {
      return;
    }
    this.invoiceOpen.set(true);
    await this.billing.loadDocuments(record.id);
  }

  protected async onInvoiceCreated(): Promise<void> {
    this.invoiceOpen.set(false);
    this.feedback.set(feedbackOf(NU_OK, 'NUTRITION.FEEDBACK.invoiceCreated'));
    await this.store.refresh();
  }
}
