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
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  EQ_BOX_STATUSES,
  EQ_BOX_ZONES,
  EQ_FARRIER_SERVICE_TYPES,
  EqBox,
  EqBoxStatus,
  EqBoxZone,
  EqFarrierScheduleRow,
  EqFarrierServiceType,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EquineLookupStore, EquineStableStore } from './equine.stores';
import {
  blankToNull,
  boxesOfZone,
  boxStatusColor,
  boxStatusCounts,
  complianceColor,
  daysUntil,
  EqFeedback,
  farrierCycle,
  feedbackOf,
  foodChainColor,
  mealText,
  todayIso,
  zoneColor,
} from './equine.util';

/** Editable copy of a box. */
export interface BoxDraft {
  id: string | null;
  box_code: string;
  zone: EqBoxZone;
  status: EqBoxStatus;
  capacity_note: string;
}

export function draftOfBox(box: EqBox | null): BoxDraft {
  return {
    id: box?.id ?? null,
    box_code: box?.box_code ?? '',
    zone: box?.zone ?? 'MAIN_BARN',
    status: box?.status ?? 'AVAILABLE',
    capacity_note: box?.capacity_note ?? '',
  };
}

/** Editable copy of a farrier service. */
export interface FarrierDraft {
  dossier_id: string | null;
  performed_on: string;
  service_type: EqFarrierServiceType;
  interval_weeks: number | null;
  farrier_name: string;
  notes: string;
  fee_net: number | null;
  vat_rate: number | null;
}

export function blankFarrier(dossierId: string | null = null): FarrierDraft {
  return {
    dossier_id: dossierId,
    performed_on: todayIso(),
    service_type: 'TRIMMING',
    interval_weeks: 5,
    farrier_name: '',
    notes: '',
    fee_net: null,
    vat_rate: null,
  };
}

/** A horse of the farrier calendar with the next dates of its shoeing cycle. */
export interface CalendarRow {
  row: EqFarrierScheduleRow;
  dates: { date: string; overdue: boolean }[];
}

/**
 * Stable management and the farrier scheduler: the box and paddock grid coloured by status and zone, the feeding sheet of the day,
 * the stable diary, and the farrier work (horses with their next shoeing date, the 5 or 6 week cycle calendar and a quick log).
 */
@Component({
  selector: 'app-equine-stable',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzRadioModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [EquineStableStore],
  styleUrl: './equine.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EQUINE_STABLE' | translate"
      [subtitle]="'EQUINE.UI.stable.subtitle' | translate"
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

    <nz-spin [nzSpinning]="store.loading()">
      <nz-tabs>
        <nz-tab [nzTitle]="'EQUINE.UI.tab.boxes' | translate">
          <div class="toolbar">
            <label class="field" for="eq-zone-filter">
              <span>{{ 'EQUINE.UI.field.zone' | translate }}</span>
              <nz-select
                nzAllowClear
                nzId="eq-zone-filter"
                [nzPlaceHolder]="'EQUINE.UI.filter.all' | translate"
                [ngModel]="zoneFilter()"
                (ngModelChange)="zoneFilter.set($event ?? null)"
              >
                @for (zone of zones; track zone) {
                  <nz-option
                    [nzValue]="zone"
                    [nzLabel]="'EQUINE.V.' + zone | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <div class="legend" data-test="legend">
              @for (status of boxStatuses; track status) {
                <nz-tag [nzColor]="statusColor(status)"
                  >{{ 'EQUINE.V.' + status | translate }}: {{ counts()[status] }}</nz-tag
                >
              }
            </div>
            <span class="spacer"></span>
            <button nz-button nzType="primary" data-test="new-box" (click)="openBox(null)">
              {{ 'EQUINE.UI.stable.newBox' | translate }}
            </button>
          </div>

          <div class="box-grid" data-test="box-grid">
            @for (box of visibleBoxes(); track box.id) {
              <div class="box-card" data-test="box-card" [class]="'box-card status-' + box.status">
                <div class="box-head">
                  <strong>{{ box.box_code }}</strong>
                  <nz-tag [nzColor]="zoneTag(box.zone)">{{
                    'EQUINE.V.' + box.zone | translate
                  }}</nz-tag>
                </div>
                <nz-tag [nzColor]="statusColor(box.status)">{{
                  'EQUINE.V.' + box.status | translate
                }}</nz-tag>
                <div class="box-horse">{{ box.dossier_name ?? '—' }}</div>
                @if (box.capacity_note) {
                  <small>{{ box.capacity_note }}</small>
                }
                <div class="box-actions">
                  <button nz-button nzSize="small" data-test="assign-box" (click)="openAssign(box)">
                    {{
                      (box.dossier_id ? 'EQUINE.UI.stable.reassign' : 'EQUINE.UI.stable.assign')
                        | translate
                    }}
                  </button>
                  <button nz-button nzSize="small" (click)="openBox(box)">
                    {{ 'EQUINE.UI.action.edit' | translate }}
                  </button>
                  <button nz-button nzSize="small" nzType="link" (click)="openDiary(box.id)">
                    {{ 'EQUINE.UI.tab.diary' | translate }}
                  </button>
                </div>
              </div>
            } @empty {
              <p class="hint">{{ 'EQUINE.UI.empty.boxes' | translate }}</p>
            }
          </div>
        </nz-tab>

        <nz-tab [nzTitle]="'EQUINE.UI.tab.feeding' | translate">
          <nz-table
            nzSize="small"
            data-test="feeding-sheet"
            [nzData]="store.feedingSheet()"
            [nzShowPagination]="false"
            [nzNoResult]="'EQUINE.UI.empty.feeding' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'EQUINE.UI.stable.box' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.horse' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.hayKg' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.oatsKg' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.supplement' | translate }}</th>
                <th>{{ 'EQUINE.UI.stable.morning' | translate }}</th>
                <th>{{ 'EQUINE.UI.stable.noon' | translate }}</th>
                <th>{{ 'EQUINE.UI.stable.evening' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of store.feedingSheet(); track row.box_code) {
                <tr data-test="feeding-row">
                  <td>
                    {{ row.box_code }}
                    <nz-tag [nzColor]="zoneTag(row.zone)">{{
                      'EQUINE.V.' + row.zone | translate
                    }}</nz-tag>
                  </td>
                  <td>
                    {{ row.dossier_name ?? '—' }}
                    @if (row.food_chain_status; as status) {
                      <nz-tag [nzColor]="foodColor(status)">{{
                        'EQUINE.V.' + status | translate
                      }}</nz-tag>
                    }
                  </td>
                  <td>{{ row.feeding_plan?.hay_kg ?? '—' }}</td>
                  <td>{{ row.feeding_plan?.oats_kg ?? '—' }}</td>
                  <td>
                    @for (supplement of row.feeding_plan?.supplements ?? []; track $index) {
                      <div>
                        {{ supplement.name }} {{ supplement.quantity ?? '' }} {{ supplement.unit }}
                      </div>
                    }
                  </td>
                  <td>{{ meal(row.feeding_plan?.schedule.morning) }}</td>
                  <td>{{ meal(row.feeding_plan?.schedule.noon) }}</td>
                  <td>{{ meal(row.feeding_plan?.schedule.evening) }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'EQUINE.UI.tab.diary' | translate">
          <div class="toolbar">
            <label class="field" for="eq-diary-box">
              <span>{{ 'EQUINE.UI.stable.box' | translate }}</span>
              <nz-select
                nzAllowClear
                nzId="eq-diary-box"
                [nzPlaceHolder]="'EQUINE.UI.filter.all' | translate"
                [ngModel]="diaryBox()"
                (ngModelChange)="setDiaryBox($event ?? null)"
              >
                @for (box of store.boxes(); track box.id) {
                  <nz-option [nzValue]="box.id" [nzLabel]="box.box_code"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="eq-diary-date">
              <span>{{ 'EQUINE.UI.column.date' | translate }}</span>
              <input
                nz-input
                id="eq-diary-date"
                type="date"
                [ngModel]="diaryDate()"
                (ngModelChange)="setDiaryDate($event)"
              />
            </label>
            <span class="spacer"></span>
            <button nz-button nzType="primary" data-test="new-diary" (click)="openDiaryForm()">
              {{ 'EQUINE.UI.stable.newEntry' | translate }}
            </button>
          </div>
          <nz-table
            nzSize="small"
            [nzData]="store.diary()"
            [nzShowPagination]="false"
            [nzNoResult]="'EQUINE.UI.empty.diary' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'EQUINE.UI.column.date' | translate }}</th>
                <th>{{ 'EQUINE.UI.stable.box' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.horse' | translate }}</th>
                <th>{{ 'EQUINE.UI.stable.entry' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (entry of store.diary(); track entry.id) {
                <tr data-test="diary-row">
                  <td>{{ entry.entry_date }}</td>
                  <td>{{ boxCode(entry.box_id) }}</td>
                  <td>{{ horseName(entry.dossier_id) }}</td>
                  <td>{{ entry.entry }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'EQUINE.UI.tab.farrier' | translate">
          <div class="toolbar">
            <nz-radio-group
              data-test="cycle-weeks"
              nzButtonStyle="solid"
              [ngModel]="cycleWeeks()"
              (ngModelChange)="cycleWeeks.set($event)"
            >
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label nz-radio-button [nzValue]="5">{{
                'EQUINE.UI.stable.cycle5' | translate
              }}</label>
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label nz-radio-button [nzValue]="6">{{
                'EQUINE.UI.stable.cycle6' | translate
              }}</label>
            </nz-radio-group>
            <span class="spacer"></span>
            <button nz-button nzType="primary" data-test="log-farrier" (click)="openFarrier(null)">
              {{ 'EQUINE.UI.stable.logFarrier' | translate }}
            </button>
          </div>

          <nz-table
            nzSize="small"
            data-test="farrier-schedule"
            [nzData]="store.schedule()"
            [nzShowPagination]="false"
            [nzNoResult]="'EQUINE.UI.empty.farrier' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'EQUINE.UI.field.horse' | translate }}</th>
                <th>{{ 'EQUINE.UI.stable.lastService' | translate }}</th>
                <th>{{ 'EQUINE.UI.field.intervalWeeks' | translate }}</th>
                <th>{{ 'EQUINE.UI.column.nextDue' | translate }}</th>
                <th>{{ 'EQUINE.UI.column.daysLeft' | translate }}</th>
                <th>{{ 'EQUINE.UI.column.status' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (row of store.schedule(); track row.dossier_id) {
                <tr data-test="farrier-schedule-row">
                  <td>{{ row.dossier_name }}</td>
                  <td>
                    {{ row.last_service_date ?? '—' }}
                    @if (row.last_service_type; as type) {
                      <nz-tag>{{ 'EQUINE.V.' + type | translate }}</nz-tag>
                    }
                  </td>
                  <td>{{ row.interval_weeks ?? '—' }}</td>
                  <td>{{ row.next_farrier_due_date ?? '—' }}</td>
                  <td>{{ left(row) ?? '—' }}</td>
                  <td>
                    <nz-tag [nzColor]="complianceTag(row)">{{
                      'EQUINE.V.' + row.status | translate
                    }}</nz-tag>
                  </td>
                  <td>
                    <button
                      nz-button
                      nzSize="small"
                      data-test="quick-log"
                      (click)="openFarrier(row)"
                    >
                      {{ 'EQUINE.UI.stable.quickLog' | translate }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>

          <h4 class="section-title">
            {{ 'EQUINE.UI.stable.calendar' | translate: { weeks: cycleWeeks() } }}
          </h4>
          <div class="farrier-calendar" data-test="farrier-calendar">
            @for (item of calendar(); track item.row.dossier_id) {
              <div class="calendar-row" data-test="calendar-row">
                <strong>{{ item.row.dossier_name }}</strong>
                @for (due of item.dates; track due.date) {
                  <nz-tag [nzColor]="due.overdue ? 'red' : 'blue'">{{ due.date }}</nz-tag>
                }
              </div>
            }
          </div>
        </nz-tab>
      </nz-tabs>
    </nz-spin>

    <nz-modal
      [nzVisible]="boxOpen()"
      [nzTitle]="'EQUINE.UI.stable.boxForm' | translate"
      [nzOkText]="'EQUINE.UI.action.save' | translate"
      [nzCancelText]="'EQUINE.UI.action.cancel' | translate"
      [nzOkDisabled]="box().box_code.trim() === '' || saving()"
      [nzOkLoading]="saving()"
      (nzOnOk)="saveBox()"
      (nzOnCancel)="boxOpen.set(false)"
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
          <label class="field" for="eq-box-code">
            <span>{{ 'EQUINE.UI.stable.boxCode' | translate }} *</span>
            <input
              nz-input
              id="eq-box-code"
              [disabled]="box().id !== null"
              [ngModel]="box().box_code"
              (ngModelChange)="patchBox({ box_code: $event })"
            />
          </label>
          <label class="field" for="eq-box-zone">
            <span>{{ 'EQUINE.UI.field.zone' | translate }}</span>
            <nz-select
              nzId="eq-box-zone"
              [ngModel]="box().zone"
              (ngModelChange)="patchBox({ zone: $event })"
            >
              @for (zone of zones; track zone) {
                <nz-option [nzValue]="zone" [nzLabel]="'EQUINE.V.' + zone | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-box-status">
            <span>{{ 'EQUINE.UI.column.status' | translate }}</span>
            <nz-select
              nzId="eq-box-status"
              [ngModel]="box().status"
              (ngModelChange)="patchBox({ status: $event })"
            >
              @for (status of boxStatuses; track status) {
                <nz-option
                  [nzValue]="status"
                  [nzLabel]="'EQUINE.V.' + status | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-box-note">
            <span>{{ 'EQUINE.UI.stable.capacityNote' | translate }}</span>
            <input
              nz-input
              id="eq-box-note"
              [ngModel]="box().capacity_note"
              (ngModelChange)="patchBox({ capacity_note: $event })"
            />
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="assignTarget() !== null"
      [nzTitle]="
        'EQUINE.UI.stable.assignTitle' | translate: { box: assignTarget()?.box_code ?? '' }
      "
      [nzOkText]="'EQUINE.UI.action.save' | translate"
      [nzCancelText]="'EQUINE.UI.action.cancel' | translate"
      [nzOkLoading]="saving()"
      (nzOnOk)="saveAssign()"
      (nzOnCancel)="assignTarget.set(null)"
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
        <label class="field" for="eq-assign-horse">
          <span>{{ 'EQUINE.UI.field.horse' | translate }}</span>
          <nz-select
            nzShowSearch
            nzAllowClear
            nzId="eq-assign-horse"
            data-test="assign-horse"
            [nzPlaceHolder]="'EQUINE.UI.stable.vacate' | translate"
            [ngModel]="assignHorse()"
            (ngModelChange)="assignHorse.set($event ?? null)"
          >
            @for (dossier of lookup.dossiers(); track dossier.id) {
              <nz-option [nzValue]="dossier.id" [nzLabel]="dossier.name"></nz-option>
            }
          </nz-select>
        </label>
        <p class="hint">{{ 'EQUINE.UI.stable.vacateHint' | translate }}</p>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="diaryOpen()"
      [nzTitle]="'EQUINE.UI.stable.newEntry' | translate"
      [nzOkText]="'EQUINE.UI.action.save' | translate"
      [nzCancelText]="'EQUINE.UI.action.cancel' | translate"
      [nzOkDisabled]="diaryBoxId() === null || diaryText().trim() === '' || saving()"
      [nzOkLoading]="saving()"
      (nzOnOk)="saveDiary()"
      (nzOnCancel)="diaryOpen.set(false)"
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
          <label class="field" for="eq-entry-box">
            <span>{{ 'EQUINE.UI.stable.box' | translate }} *</span>
            <nz-select
              nzId="eq-entry-box"
              [ngModel]="diaryBoxId()"
              (ngModelChange)="diaryBoxId.set($event ?? null)"
            >
              @for (box of store.boxes(); track box.id) {
                <nz-option [nzValue]="box.id" [nzLabel]="box.box_code"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-entry-horse">
            <span>{{ 'EQUINE.UI.field.horse' | translate }}</span>
            <nz-select
              nzShowSearch
              nzAllowClear
              nzId="eq-entry-horse"
              [ngModel]="diaryHorse()"
              (ngModelChange)="diaryHorse.set($event ?? null)"
            >
              @for (dossier of lookup.dossiers(); track dossier.id) {
                <nz-option [nzValue]="dossier.id" [nzLabel]="dossier.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-entry-date">
            <span>{{ 'EQUINE.UI.column.date' | translate }} *</span>
            <input
              nz-input
              id="eq-entry-date"
              type="date"
              [ngModel]="diaryEntryDate()"
              (ngModelChange)="diaryEntryDate.set($event)"
            />
          </label>
          <label class="field" for="eq-entry-text">
            <span>{{ 'EQUINE.UI.stable.entry' | translate }} *</span>
            <textarea
              nz-input
              id="eq-entry-text"
              rows="4"
              [ngModel]="diaryText()"
              (ngModelChange)="diaryText.set($event)"
            ></textarea>
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="farrierOpen()"
      [nzTitle]="'EQUINE.UI.stable.logFarrier' | translate"
      [nzOkText]="'EQUINE.UI.action.save' | translate"
      [nzCancelText]="'EQUINE.UI.action.cancel' | translate"
      [nzOkDisabled]="!canSaveFarrier() || saving()"
      [nzOkLoading]="saving()"
      nzWidth="680px"
      (nzOnOk)="saveFarrier()"
      (nzOnCancel)="farrierOpen.set(false)"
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
          <label class="field" for="eq-farrier-horse">
            <span>{{ 'EQUINE.UI.field.horse' | translate }} *</span>
            <nz-select
              nzShowSearch
              nzId="eq-farrier-horse"
              [ngModel]="farrier().dossier_id"
              (ngModelChange)="patchFarrier({ dossier_id: $event ?? null })"
            >
              @for (dossier of lookup.dossiers(); track dossier.id) {
                <nz-option [nzValue]="dossier.id" [nzLabel]="dossier.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-farrier-date">
            <span>{{ 'EQUINE.UI.column.date' | translate }} *</span>
            <input
              nz-input
              id="eq-farrier-date"
              type="date"
              [ngModel]="farrier().performed_on"
              (ngModelChange)="patchFarrier({ performed_on: $event })"
            />
          </label>
          <label class="field" for="eq-farrier-type">
            <span>{{ 'EQUINE.UI.field.serviceType' | translate }} *</span>
            <nz-select
              nzId="eq-farrier-type"
              data-test="farrier-type"
              [ngModel]="farrier().service_type"
              (ngModelChange)="setServiceType($event)"
            >
              @for (type of serviceTypes; track type) {
                <nz-option [nzValue]="type" [nzLabel]="'EQUINE.V.' + type | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-farrier-interval">
            <span>{{ 'EQUINE.UI.field.intervalWeeks' | translate }} *</span>
            <nz-input-number
              nzId="eq-farrier-interval"
              [nzMin]="1"
              [nzMax]="26"
              [nzStep]="1"
              [ngModel]="farrier().interval_weeks"
              (ngModelChange)="patchFarrier({ interval_weeks: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="eq-farrier-name">
            <span>{{ 'EQUINE.UI.field.farrierName' | translate }}</span>
            <input
              nz-input
              id="eq-farrier-name"
              [ngModel]="farrier().farrier_name"
              (ngModelChange)="patchFarrier({ farrier_name: $event })"
            />
          </label>
          <label class="field" for="eq-farrier-fee">
            <span>{{ 'EQUINE.UI.field.feeNet' | translate }}</span>
            <nz-input-number
              nzId="eq-farrier-fee"
              [nzMin]="0"
              [nzStep]="5"
              [ngModel]="farrier().fee_net"
              (ngModelChange)="patchFarrier({ fee_net: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="eq-farrier-vat">
            <span>{{ 'EQUINE.UI.field.vatRate' | translate }}</span>
            <nz-input-number
              nzId="eq-farrier-vat"
              [nzMin]="0"
              [nzMax]="100"
              [nzStep]="0.1"
              [ngModel]="farrier().vat_rate"
              (ngModelChange)="patchFarrier({ vat_rate: $event })"
            ></nz-input-number>
          </label>
        </div>
        <label class="field" for="eq-farrier-notes">
          <span>{{ 'EQUINE.UI.field.notes' | translate }}</span>
          <textarea
            nz-input
            id="eq-farrier-notes"
            rows="2"
            [ngModel]="farrier().notes"
            (ngModelChange)="patchFarrier({ notes: $event })"
          ></textarea>
        </label>
      </ng-container>
    </nz-modal>
  `,
})
export class EquineStableComponent implements OnInit {
  protected readonly store = inject(EquineStableStore);
  protected readonly lookup = inject(EquineLookupStore);

  protected readonly zones = EQ_BOX_ZONES;
  protected readonly boxStatuses = EQ_BOX_STATUSES;
  protected readonly serviceTypes = EQ_FARRIER_SERVICE_TYPES;

  protected readonly zoneFilter = signal<EqBoxZone | null>(null);
  protected readonly saving = signal(false);
  protected readonly feedback = signal<EqFeedback | null>(null);
  protected readonly dialogError = signal<EqFeedback | null>(null);

  protected readonly boxOpen = signal(false);
  protected readonly box = signal<BoxDraft>(draftOfBox(null));
  protected readonly assignTarget = signal<EqBox | null>(null);
  protected readonly assignHorse = signal<string | null>(null);

  protected readonly diaryBox = signal<string | null>(null);
  protected readonly diaryDate = signal('');
  protected readonly diaryOpen = signal(false);
  protected readonly diaryBoxId = signal<string | null>(null);
  protected readonly diaryHorse = signal<string | null>(null);
  protected readonly diaryEntryDate = signal(todayIso());
  protected readonly diaryText = signal('');

  protected readonly cycleWeeks = signal(5);
  protected readonly farrierOpen = signal(false);
  protected readonly farrier = signal<FarrierDraft>(blankFarrier());

  protected readonly visibleBoxes = computed(() =>
    boxesOfZone(this.store.boxes(), this.zoneFilter()),
  );
  protected readonly counts = computed(() => boxStatusCounts(this.store.boxes()));
  protected readonly canSaveFarrier = computed(() => {
    const draft = this.farrier();
    return (
      draft.dossier_id !== null &&
      draft.performed_on !== '' &&
      draft.interval_weeks !== null &&
      draft.interval_weeks > 0
    );
  });

  /** The next four dates of the 5 or 6 week cycle of every horse that has a last service. */
  protected readonly calendar = computed<CalendarRow[]>(() => {
    const today = todayIso();
    return this.store
      .schedule()
      .filter((row) => row.last_service_date !== null)
      .map((row) => ({
        row,
        dates: farrierCycle(row.last_service_date ?? today, this.cycleWeeks(), 4).map((date) => ({
          date,
          overdue: date < today,
        })),
      }));
  });

  async ngOnInit(): Promise<void> {
    await this.lookup.load();
    await Promise.all([this.store.load(), this.store.loadDiary()]);
  }

  protected zoneTag(zone: EqBoxZone): string {
    return zoneColor(zone);
  }

  protected statusColor(status: EqBoxStatus): string {
    return boxStatusColor(status);
  }

  protected foodColor(status: string): string {
    return foodChainColor(status);
  }

  protected complianceTag(row: EqFarrierScheduleRow): string {
    return complianceColor(row.status);
  }

  protected left(row: EqFarrierScheduleRow): number | null {
    return daysUntil(row.next_farrier_due_date);
  }

  protected meal(items: Parameters<typeof mealText>[0]): string {
    return mealText(items);
  }

  protected boxCode(id: string): string {
    return this.store.boxes().find((box) => box.id === id)?.box_code ?? '—';
  }

  protected horseName(id: string | null): string {
    return id === null
      ? '—'
      : (this.lookup.dossiers().find((dossier) => dossier.id === id)?.name ?? '—');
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

  // --- Boxes ---

  protected openBox(box: EqBox | null): void {
    this.box.set(draftOfBox(box));
    this.dialogError.set(null);
    this.boxOpen.set(true);
  }

  protected patchBox(change: Partial<BoxDraft>): void {
    this.box.update((draft) => ({ ...draft, ...change }));
  }

  protected async saveBox(): Promise<void> {
    const draft = this.box();
    await this.finish(
      this.store.saveBox(
        {
          ...(draft.id === null ? { box_code: draft.box_code.trim() } : {}),
          zone: draft.zone,
          status: draft.status,
          capacity_note: blankToNull(draft.capacity_note),
        },
        draft.id,
      ),
      () => this.boxOpen.set(false),
      'EQUINE.UI.msg.boxSaved',
    );
  }

  protected openAssign(box: EqBox): void {
    this.assignTarget.set(box);
    this.assignHorse.set(box.dossier_id);
    this.dialogError.set(null);
  }

  /** Puts the chosen horse in the box, or vacates it when no horse is chosen. */
  protected async saveAssign(): Promise<void> {
    const target = this.assignTarget();
    if (target === null) {
      return;
    }
    await this.finish(
      this.store.assign(target.id, this.assignHorse()),
      () => this.assignTarget.set(null),
      'EQUINE.UI.msg.boxAssigned',
    );
  }

  // --- Diary ---

  protected setDiaryBox(id: string | null): Promise<void> {
    this.diaryBox.set(id);
    return this.reloadDiary();
  }

  protected setDiaryDate(date: string): Promise<void> {
    this.diaryDate.set(date);
    return this.reloadDiary();
  }

  protected openDiary(boxId: string): Promise<void> {
    return this.setDiaryBox(boxId);
  }

  private reloadDiary(): Promise<void> {
    return this.store.loadDiary({
      box_id: this.diaryBox() ?? undefined,
      date: this.diaryDate() === '' ? undefined : this.diaryDate(),
    });
  }

  protected openDiaryForm(): void {
    this.diaryBoxId.set(this.diaryBox());
    this.diaryHorse.set(null);
    this.diaryEntryDate.set(todayIso());
    this.diaryText.set('');
    this.dialogError.set(null);
    this.diaryOpen.set(true);
  }

  protected async saveDiary(): Promise<void> {
    const boxId = this.diaryBoxId();
    if (boxId === null || this.diaryText().trim() === '') {
      return;
    }
    await this.finish(
      this.store.saveDiaryEntry({
        box_id: boxId,
        dossier_id: this.diaryHorse(),
        entry_date: this.diaryEntryDate(),
        entry: this.diaryText().trim(),
      }),
      () => this.diaryOpen.set(false),
      'EQUINE.UI.msg.diarySaved',
    );
  }

  // --- Farrier ---

  protected openFarrier(row: EqFarrierScheduleRow | null): void {
    this.farrier.set({
      ...blankFarrier(row?.dossier_id ?? null),
      interval_weeks: row?.interval_weeks ?? 5,
      service_type: row?.last_service_type ?? 'TRIMMING',
    });
    this.dialogError.set(null);
    this.farrierOpen.set(true);
  }

  protected patchFarrier(change: Partial<FarrierDraft>): void {
    this.farrier.update((draft) => ({ ...draft, ...change }));
  }

  /** Picking a service proposes the default interval of the catalog (the farrier can still change it). */
  protected setServiceType(type: EqFarrierServiceType): void {
    const preset = this.lookup.shoeingTypes().find((shoeing) => shoeing.code === type);
    this.patchFarrier({
      service_type: type,
      ...(preset ? { interval_weeks: preset.default_interval_weeks } : {}),
    });
  }

  protected async saveFarrier(): Promise<void> {
    const draft = this.farrier();
    if (draft.dossier_id === null || draft.interval_weeks === null) {
      return;
    }
    await this.finish(
      this.store.saveFarrierLog({
        dossier_id: draft.dossier_id,
        performed_on: draft.performed_on,
        service_type: draft.service_type,
        interval_weeks: draft.interval_weeks,
        farrier_name: blankToNull(draft.farrier_name),
        notes: blankToNull(draft.notes),
        fee_net: draft.fee_net,
        vat_rate: draft.vat_rate,
      }),
      () => this.farrierOpen.set(false),
      'EQUINE.UI.msg.farrierSaved',
    );
  }
}
