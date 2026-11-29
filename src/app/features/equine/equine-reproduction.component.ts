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
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  EQ_AI_TYPES,
  EQ_CONTRACT_TYPES,
  EQ_CRYO_ACTIONS,
  EQ_SHIPMENT_STATUSES,
  EqAiType,
  EqContractType,
  EqCryoAction,
  EqCycle,
  EqCyclePayload,
  EqExamPayload,
  EqShipmentStatus,
  EqStraw,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EquineLookupStore, EquineReproductionStore } from './equine.stores';
import {
  blankToNull,
  EqFeedback,
  feedbackOf,
  follicleBars,
  gobletColor,
  hasTwinAlert,
  hoursUntil,
  localToIso,
  strawLocations,
  strawsFree,
  todayIso,
  totalStraws,
} from './equine.util';

/** Editable copy of a new reproduction cycle. */
export interface CycleDraft {
  mare_dossier_id: string | null;
  stallion_dossier_id: string | null;
  stallion_name: string;
  stallion_ueln: string;
  contract_type: EqContractType;
  season_year: number;
  contract_fee_net: number | null;
  vat_rate: number | null;
}

export function blankCycle(now: Date = new Date()): CycleDraft {
  return {
    mare_dossier_id: null,
    stallion_dossier_id: null,
    stallion_name: '',
    stallion_ueln: '',
    contract_type: 'PER_DOSE',
    season_year: now.getFullYear(),
    contract_fee_net: null,
    vat_rate: null,
  };
}

export function cyclePayload(draft: CycleDraft): EqCyclePayload | null {
  if (draft.mare_dossier_id === null || draft.season_year <= 0) {
    return null;
  }
  return {
    mare_dossier_id: draft.mare_dossier_id,
    stallion_dossier_id: draft.stallion_dossier_id,
    stallion_name: blankToNull(draft.stallion_name),
    stallion_ueln: blankToNull(draft.stallion_ueln),
    contract_type: draft.contract_type,
    season_year: draft.season_year,
    contract_fee_net: draft.contract_fee_net,
    vat_rate: draft.vat_rate,
  };
}

/** Editable copy of a follicular examination. */
export interface ExamDraft {
  examined_on: string;
  left_ovary_follicle_mm: number | null;
  right_ovary_follicle_mm: number | null;
  uterine_edema_grade: number | null;
  ovulation_induction_drug: string;
  ovulation_induction_at: string;
  inseminated: boolean;
  ai_type: EqAiType | null;
  straw_id: string | null;
  insemination_at: string;
  check_day: number | null;
  check_positive: boolean;
  check_twins: boolean;
  check_twin_reduction: boolean;
  notes: string;
}

export function blankExam(): ExamDraft {
  return {
    examined_on: todayIso(),
    left_ovary_follicle_mm: null,
    right_ovary_follicle_mm: null,
    uterine_edema_grade: null,
    ovulation_induction_drug: '',
    ovulation_induction_at: '',
    inseminated: false,
    ai_type: null,
    straw_id: null,
    insemination_at: '',
    check_day: null,
    check_positive: false,
    check_twins: false,
    check_twin_reduction: false,
    notes: '',
  };
}

export function examPayload(draft: ExamDraft): EqExamPayload | null {
  if (draft.examined_on === '' || (draft.inseminated && draft.ai_type === null)) {
    return null;
  }
  return {
    examined_on: draft.examined_on,
    left_ovary_follicle_mm: draft.left_ovary_follicle_mm,
    right_ovary_follicle_mm: draft.right_ovary_follicle_mm,
    uterine_edema_grade: draft.uterine_edema_grade,
    ovulation_induction_drug: blankToNull(draft.ovulation_induction_drug),
    ovulation_induction_at: localToIso(draft.ovulation_induction_at),
    inseminated: draft.inseminated,
    ai_type: draft.inseminated ? draft.ai_type : null,
    straw_id: draft.inseminated ? draft.straw_id : null,
    insemination_at: draft.inseminated ? localToIso(draft.insemination_at) : null,
    pregnancy_check:
      draft.check_day === null
        ? null
        : {
            day: draft.check_day,
            positive: draft.check_positive,
            twins: draft.check_twins,
            twin_reduction: draft.check_twins && draft.check_twin_reduction,
          },
    notes: blankToNull(draft.notes),
  };
}

/** Editable copy of a cooled or frozen semen shipment. */
export interface ShipmentDraft {
  straw_id: string | null;
  quantity: number | null;
  recipient_name: string;
  carrier: string;
  tracking_code: string;
  dispatched_at: string;
  cooled: boolean;
}

export function blankShipment(): ShipmentDraft {
  return {
    straw_id: null,
    quantity: 1,
    recipient_name: '',
    carrier: '',
    tracking_code: '',
    dispatched_at: '',
    cooled: true,
  };
}

/** Editable copy of a straw movement (adjust, reserve, release, consume or add to the bank). */
export interface StrawDraft {
  action: EqCryoAction;
  straw_id: string | null;
  tank_code: string;
  canister_number: string;
  goblet_color_code: string;
  stallion_name: string;
  stallion_ueln: string;
  batch_code: string;
  quantity: number | null;
}

export function blankStraw(
  action: EqCryoAction = 'ADJUST',
  straw: EqStraw | null = null,
): StrawDraft {
  return {
    action,
    straw_id: straw?.id ?? null,
    tank_code: '',
    canister_number: '',
    goblet_color_code: '',
    stallion_name: '',
    stallion_ueln: '',
    batch_code: '',
    quantity: 1,
  };
}

/**
 * Reproduction and the cryo bank: the mare cycles with the follicular exams (follicle sizes, uterine oedema, ovulation induction,
 * insemination, pregnancy checks at the catalog days, twin alert), the live foal guarantee 48 h tracker, the straw bank browsed by
 * tank, canister and goblet colour, and the cooled semen shipment dispatcher.
 */
@Component({
  selector: 'app-equine-reproduction',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [EquineReproductionStore],
  styleUrl: './equine.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EQUINE_REPRODUCTION' | translate"
      [subtitle]="'EQUINE.UI.reproduction.subtitle' | translate"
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

    <nz-tabs>
      <nz-tab [nzTitle]="'EQUINE.UI.tab.cycles' | translate">
        <div class="toolbar">
          <label class="field" for="eq-cycle-mare-filter">
            <span>{{ 'EQUINE.UI.field.mare' | translate }}</span>
            <nz-select
              nzShowSearch
              nzAllowClear
              nzId="eq-cycle-mare-filter"
              [nzPlaceHolder]="'EQUINE.UI.filter.all' | translate"
              [ngModel]="mareFilter()"
              (ngModelChange)="setMareFilter($event ?? null)"
            >
              @for (dossier of mareOptions(); track dossier.id) {
                <nz-option [nzValue]="dossier.id" [nzLabel]="dossier.name"></nz-option>
              }
            </nz-select>
          </label>
          <span class="spacer"></span>
          <button nz-button nzType="primary" data-test="new-cycle" (click)="openCycleForm()">
            {{ 'EQUINE.UI.reproduction.newCycle' | translate }}
          </button>
        </div>
        <nz-spin [nzSpinning]="store.loading()">
          <nz-table
            nzSize="small"
            [nzData]="store.cycles()"
            [nzShowPagination]="false"
            [nzNoResult]="'EQUINE.UI.empty.cycles' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'EQUINE.UI.field.mare' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.stallion' | translate }}</th>
                <th>{{ 'EQUINE.UI.column.season' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.contractType' | translate }}</th>
                <th>{{ 'EQUINE.UI.column.lfgStatus' | translate }}</th>
                <th>{{ 'EQUINE.UI.reproduction.pregnancy' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (cycle of store.cycles(); track cycle.id) {
                <tr data-test="cycle-row">
                  <td>{{ cycle.mare_name }}</td>
                  <td>{{ cycle.stallion_name ?? '—' }}</td>
                  <td>{{ cycle.season_year }}</td>
                  <td>{{ 'EQUINE.V.' + cycle.contract_type | translate }}</td>
                  <td>
                    <nz-tag [nzColor]="lfgColor(cycle)">{{
                      'EQUINE.V.' + cycle.lfg_status | translate
                    }}</nz-tag>
                    @if (lfgHours(cycle); as hours) {
                      <span data-test="lfg-hours">{{
                        'EQUINE.UI.reproduction.lfgHoursLeft' | translate: { hours }
                      }}</span>
                    }
                  </td>
                  <td>
                    @if (twinAlert(cycle)) {
                      <nz-tag nzColor="red" data-test="twin-alert">{{
                        'EQUINE.UI.reproduction.twinAlert' | translate
                      }}</nz-tag>
                    }
                  </td>
                  <td>
                    <button
                      nz-button
                      nzSize="small"
                      data-test="open-cycle"
                      (click)="openCycle(cycle.id)"
                    >
                      {{ 'EQUINE.UI.action.open' | translate }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'EQUINE.UI.tab.cryo' | translate">
        <div class="toolbar">
          <nz-tag data-test="cryo-total">{{
            'EQUINE.UI.reproduction.strawsTotal' | translate: { count: straws() }
          }}</nz-tag>
          <span class="spacer"></span>
          <button nz-button data-test="add-straws" (click)="openStraw('ADD', null)">
            {{ 'EQUINE.UI.reproduction.addStraws' | translate }}
          </button>
          <button nz-button nzType="primary" data-test="new-shipment" (click)="openShipment()">
            {{ 'EQUINE.UI.reproduction.newShipment' | translate }}
          </button>
        </div>

        @for (tank of store.cryoMap()?.tanks ?? []; track tank.tank_code) {
          <nz-card class="cryo-tank" data-test="cryo-tank" [nzTitle]="tank.tank_code">
            @for (canister of tank.canisters; track canister.canister_number) {
              <div class="cryo-canister" data-test="cryo-canister">
                <h4>
                  {{ 'EQUINE.UI.reproduction.canister' | translate }} {{ canister.canister_number }}
                </h4>
                @for (goblet of canister.goblets; track goblet.goblet_color_code) {
                  <div class="cryo-goblet">
                    <nz-tag [nzColor]="gobletTag(goblet.goblet_color_code)">{{
                      goblet.goblet_color_code
                    }}</nz-tag>
                    <div class="straw-cards">
                      @for (straw of goblet.straws; track straw.id) {
                        <div class="straw-card" data-test="straw-card">
                          <strong>{{ straw.stallion_name }}</strong>
                          <small
                            >{{ straw.stallion_ueln ?? '' }} {{ straw.batch_code ?? '' }}</small
                          >
                          <span>
                            {{
                              'EQUINE.UI.reproduction.strawsFree'
                                | translate: { free: free(straw), reserved: straw.straws_reserved }
                            }}
                          </span>
                          <button
                            nz-button
                            nzSize="small"
                            data-test="adjust-straw"
                            (click)="openStraw('ADJUST', straw)"
                          >
                            {{ 'EQUINE.UI.reproduction.adjust' | translate }}
                          </button>
                        </div>
                      }
                    </div>
                  </div>
                }
              </div>
            }
          </nz-card>
        } @empty {
          <p class="hint">{{ 'EQUINE.UI.empty.cryo' | translate }}</p>
        }

        <h3 class="section-title">{{ 'EQUINE.UI.reproduction.shipments' | translate }}</h3>
        <nz-table
          nzSize="small"
          [nzData]="store.shipments()"
          [nzShowPagination]="false"
          [nzNoResult]="'EQUINE.UI.empty.shipments' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'EQUINE.UI.field.recipient' | translate }}</th>
              <th>{{ 'EQUINE.UI.field.quantity' | translate }}</th>
              <th>{{ 'EQUINE.UI.field.carrier' | translate }}</th>
              <th>{{ 'EQUINE.UI.field.trackingCode' | translate }}</th>
              <th>{{ 'EQUINE.UI.column.status' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (shipment of store.shipments(); track shipment.id) {
              <tr data-test="shipment-row">
                <td>{{ shipment.recipient_name }}</td>
                <td>{{ shipment.quantity }}</td>
                <td>{{ shipment.carrier ?? '—' }}</td>
                <td>{{ shipment.tracking_code ?? '—' }}</td>
                <td>
                  <nz-select
                    nzSize="small"
                    [ngModel]="shipment.status"
                    (ngModelChange)="setShipmentStatus(shipment.id, $event)"
                  >
                    @for (status of shipmentStatuses; track status) {
                      <nz-option
                        [nzValue]="status"
                        [nzLabel]="'EQUINE.V.' + status | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>

    <nz-drawer
      nzPlacement="right"
      nzWidth="min(900px, 95vw)"
      [nzVisible]="store.selected() !== null"
      [nzTitle]="'EQUINE.UI.reproduction.cycleDetail' | translate"
      (nzOnClose)="store.closeCycle()"
    >
      <ng-container *nzDrawerContent>
        @if (store.selected(); as cycle) {
          <p>
            <strong>{{ cycle.mare_name }}</strong> × {{ cycle.stallion_name ?? '—' }} ·
            {{ cycle.season_year }}
            <nz-tag [nzColor]="lfgColor(cycle)">{{
              'EQUINE.V.' + cycle.lfg_status | translate
            }}</nz-tag>
          </p>
          @if (twinAlert(cycle)) {
            <nz-alert
              class="feedback"
              data-test="cycle-twin-alert"
              nzType="error"
              nzShowIcon
              [nzMessage]="'EQUINE.UI.reproduction.twinAlertText' | translate"
            ></nz-alert>
          }
          @if (lfgHours(cycle) !== null && cycle.lfg_status === 'PENDING') {
            <nz-alert
              class="feedback"
              data-test="lfg-tracker"
              nzType="warning"
              nzShowIcon
              [nzMessage]="
                'EQUINE.UI.reproduction.lfgTracker'
                  | translate
                    : {
                        hours: lfgHours(cycle) ?? 0,
                        deadline: (cycle.lfg_deadline_at | date: 'short') ?? '',
                      }
              "
            ></nz-alert>
          }

          <div class="toolbar">
            <button nz-button nzType="primary" data-test="new-exam" (click)="openExam()">
              {{ 'EQUINE.UI.reproduction.newExam' | translate }}
            </button>
            <button nz-button data-test="record-foaling" (click)="openFoaling()">
              {{ 'EQUINE.UI.reproduction.recordFoaling' | translate }}
            </button>
          </div>

          <h4 class="section-title">{{ 'EQUINE.UI.reproduction.exams' | translate }}</h4>
          <div data-test="follicle-chart">
            @for (bar of bars(); track bar.exam.id) {
              <div class="follicle-row" data-test="follicle-row">
                <span class="follicle-date">{{ bar.exam.examined_on }}</span>
                <div class="follicle-bars">
                  <div class="follicle-bar left" [style.width.%]="bar.leftPercent">
                    L {{ bar.exam.left_ovary_follicle_mm ?? '—' }} mm
                  </div>
                  <div class="follicle-bar right" [style.width.%]="bar.rightPercent">
                    R {{ bar.exam.right_ovary_follicle_mm ?? '—' }} mm
                  </div>
                </div>
              </div>
            }
          </div>
          <nz-table
            nzSize="small"
            [nzData]="cycle.exams"
            [nzShowPagination]="false"
            [nzNoResult]="'EQUINE.UI.empty.exams' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'EQUINE.UI.column.date' | translate }}</th>
                <th>{{ 'EQUINE.UI.reproduction.leftFollicle' | translate }}</th>
                <th>{{ 'EQUINE.UI.reproduction.rightFollicle' | translate }}</th>
                <th>{{ 'EQUINE.UI.reproduction.edema' | translate }}</th>
                <th>{{ 'EQUINE.UI.reproduction.induction' | translate }}</th>
                <th>{{ 'EQUINE.UI.reproduction.insemination' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (exam of cycle.exams; track exam.id) {
                <tr data-test="exam-row">
                  <td>{{ exam.examined_on }}</td>
                  <td>{{ exam.left_ovary_follicle_mm ?? '—' }}</td>
                  <td>{{ exam.right_ovary_follicle_mm ?? '—' }}</td>
                  <td>{{ exam.uterine_edema_grade ?? '—' }}</td>
                  <td>{{ exam.ovulation_induction_drug ?? '—' }}</td>
                  <td>
                    @if (exam.inseminated && exam.ai_type) {
                      {{ 'EQUINE.V.' + exam.ai_type | translate }}
                    } @else {
                      —
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>

          <h4 class="section-title">{{ 'EQUINE.UI.reproduction.pregnancyChecks' | translate }}</h4>
          <nz-table
            nzSize="small"
            [nzData]="cycle.pregnancy_checks"
            [nzShowPagination]="false"
            [nzNoResult]="'EQUINE.UI.empty.pregnancyChecks' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'EQUINE.UI.reproduction.day' | translate }}</th>
                <th>{{ 'EQUINE.UI.column.dueDate' | translate }}</th>
                <th>{{ 'EQUINE.UI.reproduction.performedOn' | translate }}</th>
                <th>{{ 'EQUINE.UI.reproduction.result' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (check of cycle.pregnancy_checks; track check.day) {
                <tr data-test="check-row">
                  <td>{{ check.day }}</td>
                  <td>{{ check.due_on }}</td>
                  <td>{{ check.performed_on ?? '—' }}</td>
                  <td>
                    @if (check.positive === null) {
                      —
                    } @else {
                      <nz-tag [nzColor]="check.positive ? 'green' : 'default'">{{
                        check.positive
                          ? ('EQUINE.UI.reproduction.positive' | translate)
                          : ('EQUINE.UI.reproduction.negative' | translate)
                      }}</nz-tag>
                    }
                    @if (check.twins) {
                      <nz-tag nzColor="red">{{
                        'EQUINE.UI.reproduction.twins' | translate
                      }}</nz-tag>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="cycleFormOpen()"
      [nzTitle]="'EQUINE.UI.reproduction.newCycle' | translate"
      [nzOkText]="'EQUINE.UI.action.save' | translate"
      [nzCancelText]="'EQUINE.UI.action.cancel' | translate"
      [nzOkDisabled]="cyclePayloadOf() === null || saving()"
      [nzOkLoading]="saving()"
      nzWidth="680px"
      (nzOnOk)="saveCycle()"
      (nzOnCancel)="cycleFormOpen.set(false)"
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
          <label class="field" for="eq-cycle-mare">
            <span>{{ 'EQUINE.UI.field.mare' | translate }} *</span>
            <nz-select
              nzShowSearch
              nzId="eq-cycle-mare"
              [ngModel]="cycle().mare_dossier_id"
              (ngModelChange)="patchCycle({ mare_dossier_id: $event ?? null })"
            >
              @for (dossier of mareOptions(); track dossier.id) {
                <nz-option [nzValue]="dossier.id" [nzLabel]="dossier.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-cycle-stallion">
            <span>{{ 'EQUINE.UI.field.stallion' | translate }}</span>
            <nz-select
              nzShowSearch
              nzAllowClear
              nzId="eq-cycle-stallion"
              [ngModel]="cycle().stallion_dossier_id"
              (ngModelChange)="patchCycle({ stallion_dossier_id: $event ?? null })"
            >
              @for (dossier of lookup.stallions(); track dossier.id) {
                <nz-option [nzValue]="dossier.id" [nzLabel]="dossier.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-cycle-stallion-name">
            <span>{{ 'EQUINE.UI.field.stallionName' | translate }}</span>
            <input
              nz-input
              id="eq-cycle-stallion-name"
              [ngModel]="cycle().stallion_name"
              (ngModelChange)="patchCycle({ stallion_name: $event })"
            />
          </label>
          <label class="field" for="eq-cycle-stallion-ueln">
            <span>{{ 'EQUINE.UI.field.stallionUeln' | translate }}</span>
            <input
              nz-input
              id="eq-cycle-stallion-ueln"
              maxlength="15"
              [ngModel]="cycle().stallion_ueln"
              (ngModelChange)="patchCycle({ stallion_ueln: ($event ?? '').toUpperCase() })"
            />
          </label>
          <label class="field" for="eq-cycle-contract">
            <span>{{ 'EQUINE.UI.field.contractType' | translate }} *</span>
            <nz-select
              nzId="eq-cycle-contract"
              [ngModel]="cycle().contract_type"
              (ngModelChange)="patchCycle({ contract_type: $event })"
            >
              @for (type of contractTypes; track type) {
                <nz-option [nzValue]="type" [nzLabel]="'EQUINE.V.' + type | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-cycle-season">
            <span>{{ 'EQUINE.UI.column.season' | translate }} *</span>
            <nz-input-number
              nzId="eq-cycle-season"
              [nzMin]="2000"
              [nzMax]="2100"
              [ngModel]="cycle().season_year"
              (ngModelChange)="patchCycle({ season_year: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="eq-cycle-fee">
            <span>{{ 'EQUINE.UI.field.contractFeeNet' | translate }}</span>
            <nz-input-number
              nzId="eq-cycle-fee"
              [nzMin]="0"
              [nzStep]="10"
              [ngModel]="cycle().contract_fee_net"
              (ngModelChange)="patchCycle({ contract_fee_net: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="eq-cycle-vat">
            <span>{{ 'EQUINE.UI.field.vatRate' | translate }}</span>
            <nz-input-number
              nzId="eq-cycle-vat"
              [nzMin]="0"
              [nzMax]="100"
              [nzStep]="0.1"
              [ngModel]="cycle().vat_rate"
              (ngModelChange)="patchCycle({ vat_rate: $event })"
            ></nz-input-number>
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="examOpen()"
      [nzTitle]="'EQUINE.UI.reproduction.newExam' | translate"
      [nzOkText]="'EQUINE.UI.action.save' | translate"
      [nzCancelText]="'EQUINE.UI.action.cancel' | translate"
      [nzOkDisabled]="examPayloadOf() === null || saving()"
      [nzOkLoading]="saving()"
      nzWidth="760px"
      (nzOnOk)="saveExam()"
      (nzOnCancel)="examOpen.set(false)"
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
          <label class="field" for="eq-exam-date">
            <span>{{ 'EQUINE.UI.column.date' | translate }} *</span>
            <input
              nz-input
              id="eq-exam-date"
              type="date"
              [ngModel]="exam().examined_on"
              (ngModelChange)="patchExam({ examined_on: $event })"
            />
          </label>
          <label class="field" for="eq-exam-left">
            <span>{{ 'EQUINE.UI.reproduction.leftFollicle' | translate }}</span>
            <nz-input-number
              nzId="eq-exam-left"
              [nzMin]="0"
              [nzMax]="80"
              [ngModel]="exam().left_ovary_follicle_mm"
              (ngModelChange)="patchExam({ left_ovary_follicle_mm: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="eq-exam-right">
            <span>{{ 'EQUINE.UI.reproduction.rightFollicle' | translate }}</span>
            <nz-input-number
              nzId="eq-exam-right"
              [nzMin]="0"
              [nzMax]="80"
              [ngModel]="exam().right_ovary_follicle_mm"
              (ngModelChange)="patchExam({ right_ovary_follicle_mm: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="eq-exam-edema">
            <span>{{ 'EQUINE.UI.reproduction.edema' | translate }}</span>
            <nz-select
              nzAllowClear
              nzId="eq-exam-edema"
              [ngModel]="exam().uterine_edema_grade"
              (ngModelChange)="patchExam({ uterine_edema_grade: $event ?? null })"
            >
              @for (grade of edemaGrades(); track grade) {
                <nz-option [nzValue]="grade" [nzLabel]="'' + grade"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-exam-drug">
            <span>{{ 'EQUINE.UI.reproduction.inductionDrug' | translate }}</span>
            <input
              nz-input
              id="eq-exam-drug"
              [ngModel]="exam().ovulation_induction_drug"
              (ngModelChange)="patchExam({ ovulation_induction_drug: $event })"
            />
          </label>
          <label class="field" for="eq-exam-induction-at">
            <span>{{ 'EQUINE.UI.reproduction.inductionAt' | translate }}</span>
            <input
              nz-input
              id="eq-exam-induction-at"
              type="datetime-local"
              [ngModel]="exam().ovulation_induction_at"
              (ngModelChange)="patchExam({ ovulation_induction_at: $event })"
            />
          </label>
          <label class="field" for="eq-exam-inseminated">
            <span>{{ 'EQUINE.UI.reproduction.inseminated' | translate }}</span>
            <nz-switch
              nzId="eq-exam-inseminated"
              data-test="inseminated"
              [ngModel]="exam().inseminated"
              (ngModelChange)="patchExam({ inseminated: $event })"
            ></nz-switch>
          </label>
          @if (exam().inseminated) {
            <label class="field" for="eq-exam-ai">
              <span>{{ 'EQUINE.UI.reproduction.aiType' | translate }} *</span>
              <nz-select
                nzId="eq-exam-ai"
                [ngModel]="exam().ai_type"
                (ngModelChange)="patchExam({ ai_type: $event ?? null })"
              >
                @for (type of aiTypes; track type) {
                  <nz-option
                    [nzValue]="type"
                    [nzLabel]="'EQUINE.V.' + type | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="eq-exam-straw">
              <span>{{ 'EQUINE.UI.reproduction.straw' | translate }}</span>
              <nz-select
                nzAllowClear
                nzId="eq-exam-straw"
                [ngModel]="exam().straw_id"
                (ngModelChange)="patchExam({ straw_id: $event ?? null })"
              >
                @for (row of strawRows(); track row.straw.id) {
                  <nz-option
                    [nzValue]="row.straw.id"
                    [nzLabel]="
                      row.straw.stallion_name +
                      ' · ' +
                      row.tank_code +
                      '/' +
                      row.canister_number +
                      '/' +
                      row.goblet_color_code
                    "
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="eq-exam-insemination-at">
              <span>{{ 'EQUINE.UI.reproduction.inseminationAt' | translate }}</span>
              <input
                nz-input
                id="eq-exam-insemination-at"
                type="datetime-local"
                [ngModel]="exam().insemination_at"
                (ngModelChange)="patchExam({ insemination_at: $event })"
              />
            </label>
          }
        </div>

        <h4 class="section-title">{{ 'EQUINE.UI.reproduction.pregnancyChecks' | translate }}</h4>
        <div class="form-grid">
          <label class="field" for="eq-exam-check-day">
            <span>{{ 'EQUINE.UI.reproduction.day' | translate }}</span>
            <nz-select
              nzAllowClear
              nzId="eq-exam-check-day"
              data-test="check-day"
              [ngModel]="exam().check_day"
              (ngModelChange)="patchExam({ check_day: $event ?? null })"
            >
              @for (day of lookup.pregnancyCheckDays(); track day) {
                <nz-option
                  [nzValue]="day"
                  [nzLabel]="'EQUINE.UI.reproduction.dayOption' | translate: { day }"
                ></nz-option>
              }
            </nz-select>
          </label>
          @if (exam().check_day !== null) {
            <label class="field" for="eq-exam-check-positive">
              <span>{{ 'EQUINE.UI.reproduction.positive' | translate }}</span>
              <nz-switch
                nzId="eq-exam-check-positive"
                [ngModel]="exam().check_positive"
                (ngModelChange)="patchExam({ check_positive: $event })"
              ></nz-switch>
            </label>
            <label class="field" for="eq-exam-check-twins">
              <span>{{ 'EQUINE.UI.reproduction.twins' | translate }}</span>
              <nz-switch
                nzId="eq-exam-check-twins"
                data-test="check-twins"
                [ngModel]="exam().check_twins"
                (ngModelChange)="patchExam({ check_twins: $event })"
              ></nz-switch>
            </label>
            @if (exam().check_twins) {
              <label class="field" for="eq-exam-check-reduction">
                <span>{{ 'EQUINE.UI.reproduction.twinReduction' | translate }}</span>
                <nz-switch
                  nzId="eq-exam-check-reduction"
                  [ngModel]="exam().check_twin_reduction"
                  (ngModelChange)="patchExam({ check_twin_reduction: $event })"
                ></nz-switch>
              </label>
            }
          }
        </div>
        @if (exam().check_twins && !exam().check_twin_reduction) {
          <nz-alert
            class="feedback"
            data-test="exam-twin-warning"
            nzType="warning"
            nzShowIcon
            [nzMessage]="'EQUINE.UI.reproduction.twinAlertText' | translate"
          ></nz-alert>
        }
        <label class="field" for="eq-exam-notes">
          <span>{{ 'EQUINE.UI.field.notes' | translate }}</span>
          <textarea
            nz-input
            id="eq-exam-notes"
            rows="3"
            [ngModel]="exam().notes"
            (ngModelChange)="patchExam({ notes: $event })"
          ></textarea>
        </label>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="foalingOpen()"
      [nzTitle]="'EQUINE.UI.reproduction.recordFoaling' | translate"
      [nzOkText]="'EQUINE.UI.action.save' | translate"
      [nzCancelText]="'EQUINE.UI.action.cancel' | translate"
      [nzOkDisabled]="foaledAt() === '' || saving()"
      [nzOkLoading]="saving()"
      (nzOnOk)="saveFoaling()"
      (nzOnCancel)="foalingOpen.set(false)"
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
        <div class="form-grid single">
          <label class="field" for="eq-foaled-at">
            <span>{{ 'EQUINE.UI.reproduction.foaledAt' | translate }} *</span>
            <input
              nz-input
              id="eq-foaled-at"
              type="date"
              [ngModel]="foaledAt()"
              (ngModelChange)="foaledAt.set($event)"
            />
          </label>
          <label class="field" for="eq-live-foal">
            <span>{{ 'EQUINE.UI.reproduction.liveFoal' | translate }}</span>
            <nz-switch
              nzId="eq-live-foal"
              [ngModel]="liveFoal()"
              (ngModelChange)="liveFoal.set($event)"
            ></nz-switch>
          </label>
          @if (liveFoal()) {
            <label class="field" for="eq-alive-48">
              <span>{{ 'EQUINE.UI.reproduction.aliveAt48h' | translate }}</span>
              <nz-select
                nzAllowClear
                nzId="eq-alive-48"
                data-test="alive-48"
                [ngModel]="aliveAt48h()"
                (ngModelChange)="aliveAt48h.set($event ?? null)"
              >
                <nz-option [nzValue]="true" [nzLabel]="'EQUINE.UI.yes' | translate"></nz-option>
                <nz-option [nzValue]="false" [nzLabel]="'EQUINE.UI.no' | translate"></nz-option>
              </nz-select>
            </label>
          }
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="strawOpen()"
      [nzTitle]="
        (straw().action === 'ADD'
          ? 'EQUINE.UI.reproduction.addStraws'
          : 'EQUINE.UI.reproduction.adjust'
        ) | translate
      "
      [nzOkText]="'EQUINE.UI.action.save' | translate"
      [nzCancelText]="'EQUINE.UI.action.cancel' | translate"
      [nzOkDisabled]="!canSaveStraw() || saving()"
      [nzOkLoading]="saving()"
      (nzOnOk)="saveStraw()"
      (nzOnCancel)="strawOpen.set(false)"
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
          @if (straw().action !== 'ADD') {
            <label class="field" for="eq-straw-action">
              <span>{{ 'EQUINE.UI.reproduction.action' | translate }}</span>
              <nz-select
                nzId="eq-straw-action"
                [ngModel]="straw().action"
                (ngModelChange)="patchStraw({ action: $event })"
              >
                @for (action of strawActions; track action) {
                  <nz-option
                    [nzValue]="action"
                    [nzLabel]="'EQUINE.V.' + action | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
          } @else {
            <label class="field" for="eq-straw-tank">
              <span>{{ 'EQUINE.UI.reproduction.tank' | translate }} *</span>
              <input
                nz-input
                id="eq-straw-tank"
                [ngModel]="straw().tank_code"
                (ngModelChange)="patchStraw({ tank_code: $event })"
              />
            </label>
            <label class="field" for="eq-straw-canister">
              <span>{{ 'EQUINE.UI.reproduction.canister' | translate }} *</span>
              <input
                nz-input
                id="eq-straw-canister"
                [ngModel]="straw().canister_number"
                (ngModelChange)="patchStraw({ canister_number: $event })"
              />
            </label>
            <label class="field" for="eq-straw-goblet">
              <span>{{ 'EQUINE.UI.reproduction.gobletColor' | translate }} *</span>
              <input
                nz-input
                id="eq-straw-goblet"
                [ngModel]="straw().goblet_color_code"
                (ngModelChange)="patchStraw({ goblet_color_code: $event })"
              />
            </label>
            <label class="field" for="eq-straw-stallion">
              <span>{{ 'EQUINE.UI.field.stallionName' | translate }} *</span>
              <input
                nz-input
                id="eq-straw-stallion"
                [ngModel]="straw().stallion_name"
                (ngModelChange)="patchStraw({ stallion_name: $event })"
              />
            </label>
            <label class="field" for="eq-straw-ueln">
              <span>{{ 'EQUINE.UI.field.stallionUeln' | translate }}</span>
              <input
                nz-input
                id="eq-straw-ueln"
                maxlength="15"
                [ngModel]="straw().stallion_ueln"
                (ngModelChange)="patchStraw({ stallion_ueln: ($event ?? '').toUpperCase() })"
              />
            </label>
            <label class="field" for="eq-straw-batch">
              <span>{{ 'EQUINE.UI.reproduction.batch' | translate }}</span>
              <input
                nz-input
                id="eq-straw-batch"
                [ngModel]="straw().batch_code"
                (ngModelChange)="patchStraw({ batch_code: $event })"
              />
            </label>
          }
          <label class="field" for="eq-straw-quantity">
            <span>{{ 'EQUINE.UI.field.quantity' | translate }} *</span>
            <nz-input-number
              nzId="eq-straw-quantity"
              [nzMin]="0"
              [nzStep]="1"
              [ngModel]="straw().quantity"
              (ngModelChange)="patchStraw({ quantity: $event })"
            ></nz-input-number>
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="shipmentOpen()"
      [nzTitle]="'EQUINE.UI.reproduction.newShipment' | translate"
      [nzOkText]="'EQUINE.UI.reproduction.dispatch' | translate"
      [nzCancelText]="'EQUINE.UI.action.cancel' | translate"
      [nzOkDisabled]="!canSaveShipment() || saving()"
      [nzOkLoading]="saving()"
      nzWidth="680px"
      (nzOnOk)="saveShipment()"
      (nzOnCancel)="shipmentOpen.set(false)"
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
          <label class="field" for="eq-ship-straw">
            <span>{{ 'EQUINE.UI.reproduction.straw' | translate }} *</span>
            <nz-select
              nzShowSearch
              nzId="eq-ship-straw"
              data-test="shipment-straw"
              [ngModel]="shipment().straw_id"
              (ngModelChange)="patchShipment({ straw_id: $event ?? null })"
            >
              @for (row of strawRows(); track row.straw.id) {
                <nz-option
                  [nzValue]="row.straw.id"
                  [nzLabel]="
                    row.straw.stallion_name +
                    ' · ' +
                    row.tank_code +
                    '/' +
                    row.canister_number +
                    '/' +
                    row.goblet_color_code
                  "
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-ship-quantity">
            <span>{{ 'EQUINE.UI.field.quantity' | translate }} *</span>
            <nz-input-number
              nzId="eq-ship-quantity"
              [nzMin]="1"
              [nzStep]="1"
              [ngModel]="shipment().quantity"
              (ngModelChange)="patchShipment({ quantity: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="eq-ship-recipient">
            <span>{{ 'EQUINE.UI.field.recipient' | translate }} *</span>
            <input
              nz-input
              id="eq-ship-recipient"
              [ngModel]="shipment().recipient_name"
              (ngModelChange)="patchShipment({ recipient_name: $event })"
            />
          </label>
          <label class="field" for="eq-ship-carrier">
            <span>{{ 'EQUINE.UI.field.carrier' | translate }}</span>
            <input
              nz-input
              id="eq-ship-carrier"
              [ngModel]="shipment().carrier"
              (ngModelChange)="patchShipment({ carrier: $event })"
            />
          </label>
          <label class="field" for="eq-ship-tracking">
            <span>{{ 'EQUINE.UI.field.trackingCode' | translate }}</span>
            <input
              nz-input
              id="eq-ship-tracking"
              [ngModel]="shipment().tracking_code"
              (ngModelChange)="patchShipment({ tracking_code: $event })"
            />
          </label>
          <label class="field" for="eq-ship-at">
            <span>{{ 'EQUINE.UI.field.dispatchedAt' | translate }}</span>
            <input
              nz-input
              id="eq-ship-at"
              type="datetime-local"
              [ngModel]="shipment().dispatched_at"
              (ngModelChange)="patchShipment({ dispatched_at: $event })"
            />
          </label>
          <label class="field" for="eq-ship-cooled">
            <span>{{ 'EQUINE.UI.reproduction.cooled' | translate }}</span>
            <nz-switch
              nzId="eq-ship-cooled"
              [ngModel]="shipment().cooled"
              (ngModelChange)="patchShipment({ cooled: $event })"
            ></nz-switch>
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class EquineReproductionComponent implements OnInit {
  protected readonly store = inject(EquineReproductionStore);
  protected readonly lookup = inject(EquineLookupStore);

  protected readonly contractTypes = EQ_CONTRACT_TYPES;
  protected readonly aiTypes = EQ_AI_TYPES;
  protected readonly strawActions = EQ_CRYO_ACTIONS.filter((action) => action !== 'ADD');
  protected readonly shipmentStatuses = EQ_SHIPMENT_STATUSES;

  protected readonly mareFilter = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly feedback = signal<EqFeedback | null>(null);
  protected readonly dialogError = signal<EqFeedback | null>(null);

  protected readonly cycleFormOpen = signal(false);
  protected readonly cycle = signal<CycleDraft>(blankCycle());
  protected readonly examOpen = signal(false);
  protected readonly exam = signal<ExamDraft>(blankExam());
  protected readonly foalingOpen = signal(false);
  protected readonly foaledAt = signal('');
  protected readonly liveFoal = signal(true);
  protected readonly aliveAt48h = signal<boolean | null>(null);
  protected readonly strawOpen = signal(false);
  protected readonly straw = signal<StrawDraft>(blankStraw());
  protected readonly shipmentOpen = signal(false);
  protected readonly shipment = signal<ShipmentDraft>(blankShipment());

  /** Mares first; a stable that has not set the sex of its horses can still pick any dossier. */
  protected readonly mareOptions = computed(() =>
    this.lookup.mares().length > 0 ? this.lookup.mares() : this.lookup.dossiers(),
  );
  protected readonly edemaGrades = computed(
    () => this.lookup.catalogs()?.uterine_edema_grades ?? [0, 1, 2, 3, 4, 5],
  );
  protected readonly bars = computed(() => follicleBars(this.store.selected()?.exams ?? []));
  protected readonly strawRows = computed(() => strawLocations(this.store.cryoMap()));
  protected readonly straws = computed(() => totalStraws(this.store.cryoMap()));

  protected readonly cyclePayloadOf = computed(() => cyclePayload(this.cycle()));
  protected readonly examPayloadOf = computed(() => examPayload(this.exam()));
  protected readonly canSaveStraw = computed(() => {
    const draft = this.straw();
    if (draft.quantity === null) {
      return false;
    }
    return draft.action === 'ADD'
      ? draft.tank_code.trim() !== '' &&
          draft.canister_number.trim() !== '' &&
          draft.goblet_color_code.trim() !== '' &&
          draft.stallion_name.trim() !== ''
      : draft.straw_id !== null;
  });
  protected readonly canSaveShipment = computed(() => {
    const draft = this.shipment();
    return (
      draft.straw_id !== null &&
      draft.quantity !== null &&
      draft.quantity > 0 &&
      draft.recipient_name.trim() !== ''
    );
  });

  async ngOnInit(): Promise<void> {
    await this.lookup.load();
    await Promise.all([this.store.loadCycles(), this.store.loadCryo()]);
  }

  protected setMareFilter(id: string | null): Promise<void> {
    this.mareFilter.set(id);
    return this.store.loadCycles(id ?? undefined);
  }

  protected twinAlert(cycle: EqCycle): boolean {
    return hasTwinAlert(cycle);
  }

  protected lfgHours(cycle: EqCycle): number | null {
    return cycle.lfg_status === 'PENDING' ? hoursUntil(cycle.lfg_deadline_at) : null;
  }

  protected lfgColor(cycle: EqCycle): string {
    switch (cycle.lfg_status) {
      case 'LIVE_FOAL_48H':
        return 'green';
      case 'FAILED':
        return 'red';
      case 'PENDING':
        return 'orange';
      default:
        return 'default';
    }
  }

  protected gobletTag(code: string): string {
    return gobletColor(code);
  }

  protected free(straw: EqStraw): number {
    return strawsFree(straw);
  }

  protected openCycle(id: string): Promise<void> {
    return this.store.openCycle(id);
  }

  private async finish(
    work: Promise<{ ok: boolean; code: string | null; message: string | null }>,
    close: () => void,
    successKey: string,
  ): Promise<void> {
    this.saving.set(true);
    this.dialogError.set(null);
    const outcome = await work;
    this.saving.set(false);
    if (outcome.ok) {
      close();
      this.feedback.set(feedbackOf(outcome, successKey));
      return;
    }
    this.dialogError.set(feedbackOf(outcome, successKey));
  }

  // --- Cycles ---

  protected openCycleForm(): void {
    this.cycle.set(blankCycle());
    this.dialogError.set(null);
    this.cycleFormOpen.set(true);
  }

  protected patchCycle(change: Partial<CycleDraft>): void {
    this.cycle.update((draft) => ({ ...draft, ...change }));
  }

  protected async saveCycle(): Promise<void> {
    const payload = this.cyclePayloadOf();
    if (payload === null) {
      return;
    }
    await this.finish(
      this.store.saveCycle(payload),
      () => this.cycleFormOpen.set(false),
      'EQUINE.UI.msg.cycleSaved',
    );
  }

  // --- Exams and foaling ---

  protected openExam(): void {
    this.exam.set(blankExam());
    this.dialogError.set(null);
    this.examOpen.set(true);
  }

  protected patchExam(change: Partial<ExamDraft>): void {
    this.exam.update((draft) => ({ ...draft, ...change }));
  }

  protected async saveExam(): Promise<void> {
    const cycleId = this.store.selected()?.id;
    const payload = this.examPayloadOf();
    if (!cycleId || payload === null) {
      return;
    }
    await this.finish(
      this.store.addExam(cycleId, payload),
      () => this.examOpen.set(false),
      'EQUINE.UI.msg.examSaved',
    );
  }

  protected openFoaling(): void {
    this.foaledAt.set(todayIso());
    this.liveFoal.set(true);
    this.aliveAt48h.set(null);
    this.dialogError.set(null);
    this.foalingOpen.set(true);
  }

  protected async saveFoaling(): Promise<void> {
    const cycleId = this.store.selected()?.id;
    if (!cycleId || this.foaledAt() === '') {
      return;
    }
    await this.finish(
      this.store.recordFoaling(cycleId, {
        foaled_at: this.foaledAt(),
        live_foal: this.liveFoal(),
        alive_at_48h: this.liveFoal() ? this.aliveAt48h() : null,
      }),
      () => this.foalingOpen.set(false),
      'EQUINE.UI.msg.foalingSaved',
    );
  }

  // --- Cryo bank ---

  protected openStraw(action: EqCryoAction, straw: EqStraw | null): void {
    this.straw.set(blankStraw(action, straw));
    this.dialogError.set(null);
    this.strawOpen.set(true);
  }

  protected patchStraw(change: Partial<StrawDraft>): void {
    this.straw.update((draft) => ({ ...draft, ...change }));
  }

  protected async saveStraw(): Promise<void> {
    const draft = this.straw();
    if (draft.quantity === null || !this.canSaveStraw()) {
      return;
    }
    await this.finish(
      this.store.saveStraw(
        draft.action === 'ADD'
          ? {
              action: 'ADD',
              tank_code: draft.tank_code.trim(),
              canister_number: draft.canister_number.trim(),
              goblet_color_code: draft.goblet_color_code.trim(),
              stallion_name: draft.stallion_name.trim(),
              ...(blankToNull(draft.stallion_ueln) ? { stallion_ueln: draft.stallion_ueln } : {}),
              ...(blankToNull(draft.batch_code) ? { batch_code: draft.batch_code } : {}),
              quantity: draft.quantity,
            }
          : {
              action: draft.action,
              ...(draft.straw_id === null ? {} : { straw_id: draft.straw_id }),
              quantity: draft.quantity,
            },
      ),
      () => this.strawOpen.set(false),
      'EQUINE.UI.msg.strawSaved',
    );
  }

  protected openShipment(): void {
    this.shipment.set(blankShipment());
    this.dialogError.set(null);
    this.shipmentOpen.set(true);
  }

  protected patchShipment(change: Partial<ShipmentDraft>): void {
    this.shipment.update((draft) => ({ ...draft, ...change }));
  }

  protected async saveShipment(): Promise<void> {
    const draft = this.shipment();
    if (draft.straw_id === null || draft.quantity === null || !this.canSaveShipment()) {
      return;
    }
    await this.finish(
      this.store.saveShipment({
        straw_id: draft.straw_id,
        quantity: draft.quantity,
        recipient_name: draft.recipient_name.trim(),
        carrier: blankToNull(draft.carrier),
        tracking_code: blankToNull(draft.tracking_code),
        dispatched_at: localToIso(draft.dispatched_at),
        cooled: draft.cooled,
      }),
      () => this.shipmentOpen.set(false),
      'EQUINE.UI.msg.shipmentSaved',
    );
  }

  protected async setShipmentStatus(id: string, status: EqShipmentStatus): Promise<void> {
    const outcome = await this.store.updateShipment(id, status);
    this.feedback.set(feedbackOf(outcome, 'EQUINE.UI.msg.shipmentUpdated'));
  }
}
