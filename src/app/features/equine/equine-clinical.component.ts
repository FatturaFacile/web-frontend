import { DatePipe } from '@angular/common';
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
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  EQ_HOSPITALIZATION_STATUSES,
  EQ_LIMBS,
  EQ_LOT_LOCATION_TYPES,
  EQ_VISIT_TYPES,
  EqHospitalizationStatus,
  EqLameness,
  EqLimb,
  EqLotLocationType,
  EqLotPayload,
  EqRevStatus,
  EqVisit,
  EqVisitPayload,
  EqVisitType,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EquineMedicationDrawerComponent } from './equine-medication-drawer.component';
import { EquinePpeWizardComponent } from './equine-ppe-wizard.component';
import { EquineClinicalStore, EquineLookupStore } from './equine.stores';
import {
  blankToNull,
  emptyLameness,
  EqFeedback,
  feedbackOf,
  localToIso,
  revStatusColor,
  toLocalDateTime,
} from './equine.util';

/** Editable copy of a visit. */
export interface VisitDraft {
  dossier_id: string | null;
  visit_type: EqVisitType;
  visited_at: string;
  veterinarian_name: string;
  clinical_notes: string;
  lameness: EqLameness;
  hospitalization_status: EqHospitalizationStatus;
  admitted_at: string;
  discharged_at: string;
  discharge_summary: string;
  fee_net: number | null;
  vat_rate: number | null;
}

export function blankVisit(dossierId: string | null = null): VisitDraft {
  return {
    dossier_id: dossierId,
    visit_type: 'AMBULATORY_VISIT',
    visited_at: toLocalDateTime(),
    veterinarian_name: '',
    clinical_notes: '',
    lameness: emptyLameness(),
    hospitalization_status: 'NONE',
    admitted_at: '',
    discharged_at: '',
    discharge_summary: '',
    fee_net: null,
    vat_rate: null,
  };
}

/** The payload of a visit: lameness and hospitalization dates are sent only when they were filled in. */
export function visitPayload(draft: VisitDraft): EqVisitPayload | null {
  const visitedAt = localToIso(draft.visited_at);
  if (draft.dossier_id === null || visitedAt === null) {
    return null;
  }
  const graded = Object.values(draft.lameness).some((grade) => grade !== null);
  const hospitalized = draft.hospitalization_status !== 'NONE';
  return {
    dossier_id: draft.dossier_id,
    visit_type: draft.visit_type,
    visited_at: visitedAt,
    veterinarian_name: blankToNull(draft.veterinarian_name),
    clinical_notes: blankToNull(draft.clinical_notes),
    lameness: graded ? draft.lameness : null,
    hospitalization_status: draft.hospitalization_status,
    admitted_at: hospitalized ? localToIso(draft.admitted_at) : null,
    discharged_at:
      draft.hospitalization_status === 'DISCHARGED' ? localToIso(draft.discharged_at) : null,
    discharge_summary:
      draft.hospitalization_status === 'DISCHARGED' ? blankToNull(draft.discharge_summary) : null,
    fee_net: draft.fee_net,
    vat_rate: draft.vat_rate,
  };
}

/** Editable copy of a medication lot. */
export interface LotDraft {
  location_type: EqLotLocationType;
  location_label: string;
  product_name: string;
  substance_code: string | null;
  lot_code: string;
  expires_on: string;
  ml_total: number | null;
  unit_cost_per_ml: number | null;
}

export function blankLot(): LotDraft {
  return {
    location_type: 'CLINIC',
    location_label: '',
    product_name: '',
    substance_code: null,
    lot_code: '',
    expires_on: '',
    ml_total: null,
    unit_cost_per_ml: null,
  };
}

export function lotPayload(draft: LotDraft): EqLotPayload | null {
  if (
    draft.substance_code === null ||
    draft.ml_total === null ||
    draft.ml_total <= 0 ||
    draft.unit_cost_per_ml === null ||
    draft.location_label.trim() === '' ||
    draft.product_name.trim() === '' ||
    draft.lot_code.trim() === '' ||
    draft.expires_on === ''
  ) {
    return null;
  }
  return {
    location_type: draft.location_type,
    location_label: draft.location_label.trim(),
    product_name: draft.product_name.trim(),
    substance_code: draft.substance_code,
    lot_code: draft.lot_code.trim(),
    expires_on: draft.expires_on,
    ml_total: draft.ml_total,
    unit_cost_per_ml: draft.unit_cost_per_ml,
  };
}

/**
 * Clinical work of the practice: the visits (ambulatory, hospitalization, lameness exam, dentistry, pre-purchase exam), the medication
 * register with the live anti-doping preview of the administration drawer, the clinic and van lots, and the five-stage pre-purchase
 * exam wizard.
 */
@Component({
  selector: 'app-equine-clinical',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    EquineMedicationDrawerComponent,
    EquinePpeWizardComponent,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [EquineClinicalStore],
  styleUrl: './equine.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EQUINE_CLINICAL' | translate"
      [subtitle]="'EQUINE.UI.clinical.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('EQUINE.UI.error.unknown' | translate)"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.text ?? (f.key | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="eq-clinical-dossier">
        <span>{{ 'EQUINE.UI.field.horse' | translate }}</span>
        <nz-select
          nzShowSearch
          nzAllowClear
          nzId="eq-clinical-dossier"
          [nzPlaceHolder]="'EQUINE.UI.filter.all' | translate"
          [ngModel]="dossierFilter()"
          (ngModelChange)="setDossierFilter($event ?? null)"
        >
          @for (dossier of lookup.dossiers(); track dossier.id) {
            <nz-option [nzValue]="dossier.id" [nzLabel]="dossier.name"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="eq-clinical-type">
        <span>{{ 'EQUINE.UI.column.visitType' | translate }}</span>
        <nz-select
          nzAllowClear
          nzId="eq-clinical-type"
          [nzPlaceHolder]="'EQUINE.UI.filter.all' | translate"
          [ngModel]="typeFilter()"
          (ngModelChange)="setTypeFilter($event ?? null)"
        >
          @for (type of visitTypes; track type) {
            <nz-option [nzValue]="type" [nzLabel]="'EQUINE.V.' + type | translate"></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      <button nz-button data-test="new-lot" (click)="openLot()">
        {{ 'EQUINE.UI.clinical.newLot' | translate }}
      </button>
      <button nz-button data-test="new-visit" (click)="openVisit()">
        {{ 'EQUINE.UI.clinical.newVisit' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="new-medication"
        (click)="medicationOpen.set(true)"
      >
        {{ 'EQUINE.UI.clinical.administer' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-tabs>
        <nz-tab [nzTitle]="'EQUINE.UI.tab.visits' | translate">
          <nz-table
            nzSize="small"
            [nzData]="store.visits()"
            [nzShowPagination]="false"
            [nzNoResult]="'EQUINE.UI.empty.visits' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'EQUINE.UI.column.date' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.horse' | translate }}</th>
                <th>{{ 'EQUINE.UI.column.visitType' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.veterinarian' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.hospitalization' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (visit of store.visits(); track visit.id) {
                <tr data-test="visit-row">
                  <td>{{ visit.visited_at | date: 'short' }}</td>
                  <td>{{ dossierName(visit.dossier_id) }}</td>
                  <td>{{ 'EQUINE.V.' + visit.visit_type | translate }}</td>
                  <td>{{ visit.veterinarian_name ?? '—' }}</td>
                  <td>
                    @if (visit.hospitalization_status !== 'NONE') {
                      <nz-tag
                        [nzColor]="visit.hospitalization_status === 'ADMITTED' ? 'orange' : 'green'"
                        >{{ 'EQUINE.V.' + visit.hospitalization_status | translate }}</nz-tag
                      >
                    } @else {
                      —
                    }
                  </td>
                  <td>
                    @if (visit.visit_type === 'PRE_PURCHASE_EXAM_PPE') {
                      <button
                        nz-button
                        nzSize="small"
                        data-test="open-ppe"
                        (click)="ppeVisit.set(visit)"
                      >
                        {{ 'EQUINE.UI.clinical.openPpe' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'EQUINE.UI.tab.medications' | translate">
          <nz-table
            nzSize="small"
            [nzData]="store.medications()"
            [nzShowPagination]="false"
            [nzNoResult]="'EQUINE.UI.empty.medications' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'EQUINE.UI.column.date' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.horse' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.substance' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.route' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.doseMl' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.lot' | translate }}</th>
                <th>{{ 'EQUINE.UI.column.clearance' | translate }}</th>
                <th>{{ 'EQUINE.UI.column.revStatus' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (medication of store.medications(); track medication.id) {
                <tr data-test="medication-row">
                  <td>{{ medication.administered_at | date: 'short' }}</td>
                  <td>{{ dossierName(medication.dossier_id) }}</td>
                  <td>
                    {{ 'EQUINE.SUBSTANCE.' + medication.substance_code | translate }}
                    @if (medication.passport_endorsed) {
                      <nz-tag nzColor="gold">{{
                        'EQUINE.UI.clinical.endorsed' | translate
                      }}</nz-tag>
                    }
                  </td>
                  <td>{{ 'EQUINE.V.' + medication.route | translate }}</td>
                  <td>{{ medication.dose_ml }}</td>
                  <td>{{ medication.lot_code ?? '—' }}</td>
                  <td>{{ medication.fei_antidoping_clearance_at | date: 'short' }}</td>
                  <td>
                    @if (medication.rev_channel; as channel) {
                      {{ 'EQUINE.V.' + channel | translate }}
                    }
                    <nz-tag [nzColor]="revColor(medication.rev_status)">{{
                      'EQUINE.V.' + medication.rev_status | translate
                    }}</nz-tag>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'EQUINE.UI.tab.lots' | translate">
          <nz-table
            nzSize="small"
            [nzData]="store.lots()"
            [nzShowPagination]="false"
            [nzNoResult]="'EQUINE.UI.empty.lots' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'EQUINE.UI.field.lot' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.productName' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.substance' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.location' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.expiresOn' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.mlRemaining' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (lot of store.lots(); track lot.id) {
                <tr data-test="lot-row">
                  <td>{{ lot.lot_code }}</td>
                  <td>{{ lot.product_name }}</td>
                  <td>{{ 'EQUINE.SUBSTANCE.' + lot.substance_code | translate }}</td>
                  <td>
                    <nz-tag>{{ 'EQUINE.V.' + lot.location_type | translate }}</nz-tag>
                    {{ lot.location_label }}
                  </td>
                  <td>{{ lot.expires_on }}</td>
                  <td>{{ lot.ml_remaining }} / {{ lot.ml_total }} ml</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>
      </nz-tabs>
    </nz-spin>

    <nz-modal
      [nzVisible]="visitOpen()"
      [nzTitle]="'EQUINE.UI.clinical.newVisit' | translate"
      [nzOkText]="'EQUINE.UI.action.save' | translate"
      [nzCancelText]="'EQUINE.UI.action.cancel' | translate"
      [nzOkDisabled]="!canSaveVisit()"
      [nzOkLoading]="saving()"
      nzWidth="760px"
      (nzOnOk)="saveVisit()"
      (nzOnCancel)="visitOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as f) {
          <nz-alert
            class="feedback"
            data-test="dialog-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate)"
          ></nz-alert>
        }
        <div class="form-grid">
          <label class="field" for="eq-visit-dossier">
            <span>{{ 'EQUINE.UI.field.horse' | translate }} *</span>
            <nz-select
              nzShowSearch
              nzId="eq-visit-dossier"
              [ngModel]="visit().dossier_id"
              (ngModelChange)="patchVisit({ dossier_id: $event ?? null })"
            >
              @for (dossier of lookup.dossiers(); track dossier.id) {
                <nz-option [nzValue]="dossier.id" [nzLabel]="dossier.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-visit-type">
            <span>{{ 'EQUINE.UI.column.visitType' | translate }} *</span>
            <nz-select
              nzId="eq-visit-type"
              [ngModel]="visit().visit_type"
              (ngModelChange)="patchVisit({ visit_type: $event })"
            >
              @for (type of visitTypes; track type) {
                <nz-option [nzValue]="type" [nzLabel]="'EQUINE.V.' + type | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-visit-at">
            <span>{{ 'EQUINE.UI.column.date' | translate }} *</span>
            <input
              nz-input
              id="eq-visit-at"
              type="datetime-local"
              [ngModel]="visit().visited_at"
              (ngModelChange)="patchVisit({ visited_at: $event })"
            />
          </label>
          <label class="field" for="eq-visit-vet">
            <span>{{ 'EQUINE.UI.field.veterinarian' | translate }}</span>
            <input
              nz-input
              id="eq-visit-vet"
              [ngModel]="visit().veterinarian_name"
              (ngModelChange)="patchVisit({ veterinarian_name: $event })"
            />
          </label>
          <label class="field" for="eq-visit-fee">
            <span>{{ 'EQUINE.UI.field.feeNet' | translate }}</span>
            <nz-input-number
              nzId="eq-visit-fee"
              [nzMin]="0"
              [nzStep]="10"
              [ngModel]="visit().fee_net"
              (ngModelChange)="patchVisit({ fee_net: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="eq-visit-vat">
            <span>{{ 'EQUINE.UI.field.vatRate' | translate }}</span>
            <nz-input-number
              nzId="eq-visit-vat"
              [nzMin]="0"
              [nzMax]="100"
              [nzStep]="0.1"
              [ngModel]="visit().vat_rate"
              (ngModelChange)="patchVisit({ vat_rate: $event })"
            ></nz-input-number>
          </label>
        </div>

        <h4 class="section-title">{{ 'EQUINE.UI.silhouette.lameness' | translate }}</h4>
        <div class="form-grid">
          @for (limb of limbs; track limb) {
            <label class="field" [attr.for]="'eq-visit-lameness-' + limb">
              <span>{{ 'EQUINE.V.' + limb | translate }} · AAEP</span>
              <nz-input-number
                [nzId]="'eq-visit-lameness-' + limb"
                [nzMin]="0"
                [nzMax]="5"
                [nzStep]="1"
                [ngModel]="visit().lameness[limb]"
                (ngModelChange)="setLameness(limb, $event)"
              ></nz-input-number>
            </label>
          }
        </div>

        <h4 class="section-title">{{ 'EQUINE.UI.field.hospitalization' | translate }}</h4>
        <div class="form-grid">
          <label class="field" for="eq-visit-hosp">
            <span>{{ 'EQUINE.UI.field.hospitalization' | translate }}</span>
            <nz-select
              nzId="eq-visit-hosp"
              data-test="hospitalization"
              [ngModel]="visit().hospitalization_status"
              (ngModelChange)="patchVisit({ hospitalization_status: $event })"
            >
              @for (status of hospitalizationStatuses; track status) {
                <nz-option
                  [nzValue]="status"
                  [nzLabel]="'EQUINE.V.' + status | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          @if (visit().hospitalization_status !== 'NONE') {
            <label class="field" for="eq-visit-admitted">
              <span>{{ 'EQUINE.UI.field.admittedAt' | translate }}</span>
              <input
                nz-input
                id="eq-visit-admitted"
                type="datetime-local"
                [ngModel]="visit().admitted_at"
                (ngModelChange)="patchVisit({ admitted_at: $event })"
              />
            </label>
          }
          @if (visit().hospitalization_status === 'DISCHARGED') {
            <label class="field" for="eq-visit-discharged">
              <span>{{ 'EQUINE.UI.field.dischargedAt' | translate }}</span>
              <input
                nz-input
                id="eq-visit-discharged"
                type="datetime-local"
                [ngModel]="visit().discharged_at"
                (ngModelChange)="patchVisit({ discharged_at: $event })"
              />
            </label>
          }
        </div>
        @if (visit().hospitalization_status === 'DISCHARGED') {
          <label class="field" for="eq-visit-summary">
            <span>{{ 'EQUINE.UI.field.dischargeSummary' | translate }}</span>
            <textarea
              nz-input
              id="eq-visit-summary"
              rows="3"
              [ngModel]="visit().discharge_summary"
              (ngModelChange)="patchVisit({ discharge_summary: $event })"
            ></textarea>
          </label>
        }
        <label class="field" for="eq-visit-notes">
          <span>{{ 'EQUINE.UI.field.clinicalNotes' | translate }}</span>
          <textarea
            nz-input
            id="eq-visit-notes"
            rows="3"
            [ngModel]="visit().clinical_notes"
            (ngModelChange)="patchVisit({ clinical_notes: $event })"
          ></textarea>
        </label>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="lotOpen()"
      [nzTitle]="'EQUINE.UI.clinical.newLot' | translate"
      [nzOkText]="'EQUINE.UI.action.save' | translate"
      [nzCancelText]="'EQUINE.UI.action.cancel' | translate"
      [nzOkDisabled]="!canSaveLot()"
      [nzOkLoading]="saving()"
      nzWidth="680px"
      (nzOnOk)="saveLot()"
      (nzOnCancel)="lotOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as f) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate)"
          ></nz-alert>
        }
        <div class="form-grid">
          <label class="field" for="eq-lot-type">
            <span>{{ 'EQUINE.UI.field.location' | translate }} *</span>
            <nz-select
              nzId="eq-lot-type"
              [ngModel]="lot().location_type"
              (ngModelChange)="patchLot({ location_type: $event })"
            >
              @for (type of locationTypes; track type) {
                <nz-option [nzValue]="type" [nzLabel]="'EQUINE.V.' + type | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-lot-label">
            <span>{{ 'EQUINE.UI.field.locationLabel' | translate }} *</span>
            <input
              nz-input
              id="eq-lot-label"
              [ngModel]="lot().location_label"
              (ngModelChange)="patchLot({ location_label: $event })"
            />
          </label>
          <label class="field" for="eq-lot-product">
            <span>{{ 'EQUINE.UI.field.productName' | translate }} *</span>
            <input
              nz-input
              id="eq-lot-product"
              [ngModel]="lot().product_name"
              (ngModelChange)="patchLot({ product_name: $event })"
            />
          </label>
          <label class="field" for="eq-lot-substance">
            <span>{{ 'EQUINE.UI.field.substance' | translate }} *</span>
            <nz-select
              nzShowSearch
              nzId="eq-lot-substance"
              [ngModel]="lot().substance_code"
              (ngModelChange)="patchLot({ substance_code: $event ?? null })"
            >
              @for (substance of lookup.substances(); track substance.code) {
                <nz-option
                  [nzValue]="substance.code"
                  [nzLabel]="'EQUINE.SUBSTANCE.' + substance.code | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-lot-code">
            <span>{{ 'EQUINE.UI.field.lot' | translate }} *</span>
            <input
              nz-input
              id="eq-lot-code"
              [ngModel]="lot().lot_code"
              (ngModelChange)="patchLot({ lot_code: $event })"
            />
          </label>
          <label class="field" for="eq-lot-expiry">
            <span>{{ 'EQUINE.UI.field.expiresOn' | translate }} *</span>
            <input
              nz-input
              id="eq-lot-expiry"
              type="date"
              [ngModel]="lot().expires_on"
              (ngModelChange)="patchLot({ expires_on: $event })"
            />
          </label>
          <label class="field" for="eq-lot-total">
            <span>{{ 'EQUINE.UI.field.mlTotal' | translate }} *</span>
            <nz-input-number
              nzId="eq-lot-total"
              [nzMin]="0"
              [ngModel]="lot().ml_total"
              (ngModelChange)="patchLot({ ml_total: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="eq-lot-cost">
            <span>{{ 'EQUINE.UI.field.unitCostPerMl' | translate }} *</span>
            <nz-input-number
              nzId="eq-lot-cost"
              [nzMin]="0"
              [nzStep]="0.01"
              [ngModel]="lot().unit_cost_per_ml"
              (ngModelChange)="patchLot({ unit_cost_per_ml: $event })"
            ></nz-input-number>
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <app-equine-medication-drawer
      [open]="medicationOpen()"
      [presetDossierId]="dossierFilter()"
      (closed)="medicationOpen.set(false)"
      (saved)="reloadMedications()"
    ></app-equine-medication-drawer>

    <nz-drawer
      nzPlacement="right"
      nzWidth="min(1100px, 95vw)"
      [nzVisible]="ppeVisit() !== null"
      [nzTitle]="'EQUINE.UI.ppe.title' | translate"
      (nzOnClose)="closePpe()"
    >
      <ng-container *nzDrawerContent>
        <app-equine-ppe-wizard [visit]="ppeVisit()"></app-equine-ppe-wizard>
      </ng-container>
    </nz-drawer>
  `,
})
export class EquineClinicalComponent implements OnInit {
  protected readonly store = inject(EquineClinicalStore);
  protected readonly lookup = inject(EquineLookupStore);
  private readonly route = inject(ActivatedRoute);

  protected readonly visitTypes = EQ_VISIT_TYPES;
  protected readonly hospitalizationStatuses = EQ_HOSPITALIZATION_STATUSES;
  protected readonly locationTypes = EQ_LOT_LOCATION_TYPES;
  protected readonly limbs = EQ_LIMBS;

  protected readonly dossierFilter = signal<string | null>(null);
  protected readonly typeFilter = signal<EqVisitType | null>(null);
  protected readonly visitOpen = signal(false);
  protected readonly lotOpen = signal(false);
  protected readonly medicationOpen = signal(false);
  protected readonly ppeVisit = signal<EqVisit | null>(null);
  protected readonly visit = signal<VisitDraft>(blankVisit());
  protected readonly lot = signal<LotDraft>(blankLot());
  protected readonly saving = signal(false);
  protected readonly dialogError = signal<EqFeedback | null>(null);
  protected readonly feedback = signal<EqFeedback | null>(null);

  protected readonly canSaveVisit = computed(
    () => visitPayload(this.visit()) !== null && !this.saving(),
  );
  protected readonly canSaveLot = computed(() => lotPayload(this.lot()) !== null && !this.saving());

  async ngOnInit(): Promise<void> {
    const preset = this.route.snapshot.queryParamMap.get('dossier');
    if (preset) {
      this.dossierFilter.set(preset);
    }
    await this.lookup.load();
    await Promise.all([this.reloadVisits(), this.reloadMedications(), this.store.loadLots()]);
  }

  protected dossierName(id: string): string {
    return this.lookup.dossiers().find((dossier) => dossier.id === id)?.name ?? '—';
  }

  protected revColor(status: EqRevStatus): string {
    return revStatusColor(status);
  }

  protected setDossierFilter(id: string | null): Promise<unknown> {
    this.dossierFilter.set(id);
    return Promise.all([this.reloadVisits(), this.reloadMedications()]);
  }

  protected setTypeFilter(type: EqVisitType | null): Promise<void> {
    this.typeFilter.set(type);
    return this.reloadVisits();
  }

  protected reloadVisits(): Promise<void> {
    return this.store.loadVisits({
      dossier_id: this.dossierFilter() ?? undefined,
      visit_type: this.typeFilter() ?? '',
    });
  }

  protected reloadMedications(): Promise<void> {
    return this.store.loadMedications(this.dossierFilter() ?? undefined);
  }

  // --- Visit form ---

  protected openVisit(): void {
    this.visit.set(blankVisit(this.dossierFilter()));
    this.dialogError.set(null);
    this.visitOpen.set(true);
  }

  protected patchVisit(change: Partial<VisitDraft>): void {
    this.visit.update((draft) => ({ ...draft, ...change }));
  }

  protected setLameness(limb: EqLimb, grade: number | null): void {
    this.visit.update((draft) => ({ ...draft, lameness: { ...draft.lameness, [limb]: grade } }));
  }

  protected async saveVisit(): Promise<void> {
    const payload = visitPayload(this.visit());
    if (payload === null) {
      return;
    }
    this.saving.set(true);
    this.dialogError.set(null);
    const outcome = await this.store.saveVisit(payload);
    this.saving.set(false);
    if (outcome.ok) {
      this.visitOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'EQUINE.UI.msg.visitSaved'));
      return;
    }
    this.dialogError.set(feedbackOf(outcome, 'EQUINE.UI.msg.visitSaved'));
  }

  // --- Lot form ---

  protected openLot(): void {
    this.lot.set(blankLot());
    this.dialogError.set(null);
    this.lotOpen.set(true);
  }

  protected patchLot(change: Partial<LotDraft>): void {
    this.lot.update((draft) => ({ ...draft, ...change }));
  }

  protected async saveLot(): Promise<void> {
    const payload = lotPayload(this.lot());
    if (payload === null) {
      return;
    }
    this.saving.set(true);
    this.dialogError.set(null);
    const outcome = await this.store.saveLot(payload);
    this.saving.set(false);
    if (outcome.ok) {
      this.lotOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'EQUINE.UI.msg.lotSaved'));
      return;
    }
    this.dialogError.set(feedbackOf(outcome, 'EQUINE.UI.msg.lotSaved'));
  }

  // --- Pre-purchase exam ---

  protected closePpe(): void {
    this.ppeVisit.set(null);
    this.store.closePpe();
    void this.reloadVisits();
  }
}
