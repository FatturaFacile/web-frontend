import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PermissionsService,
  PS_PATROL_RECURRENCES,
  PS_SCAN_STATUSES,
  PsCheckpoint,
  PsCheckpointPayload,
  PsPatrolRecurrence,
  PsScan,
  PsScanStatus,
  PsTour,
  PsTourPayload,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PsLookupStore, PsPatrolsStore, PsShiftsStore } from './private-security.stores';
import {
  feedbackOf,
  PS_MODULE_DISPATCH,
  PS_MODULE_SHIFTS,
  PsFeedback,
  scanColor,
} from './private-security.util';

/** Draft of a checkpoint row; `id` is null for a new checkpoint. */
export interface PsCheckpointDraft {
  id: string | null;
  sequence_order: number;
  checkpoint_name: string;
  nfc_tag_uid: string;
  qr_fallback_code: string;
  latitude: number | null;
  longitude: number | null;
  geofence_radius_meters: number;
  expected_offset_minutes: number;
  mandatory_photo: boolean;
  instructions: string;
}

/** Draft of the tour form; `id` is null for a new tour. */
export interface PsTourDraft {
  id: string | null;
  site_id: string;
  tour_code: string;
  name: string;
  route_description: string;
  scheduled_start_time: string;
  expected_duration_minutes: number;
  recurrence: PsPatrolRecurrence;
  tolerance_minutes: number;
  is_active: boolean;
  checkpoints: PsCheckpointDraft[];
}

export function blankCheckpoint(sequence: number): PsCheckpointDraft {
  return {
    id: null,
    sequence_order: sequence,
    checkpoint_name: '',
    nfc_tag_uid: '',
    qr_fallback_code: '',
    latitude: null,
    longitude: null,
    geofence_radius_meters: 30,
    expected_offset_minutes: (sequence - 1) * 10,
    mandatory_photo: false,
    instructions: '',
  };
}

export function blankTour(): PsTourDraft {
  return {
    id: null,
    site_id: '',
    tour_code: '',
    name: '',
    route_description: '',
    scheduled_start_time: '22:00',
    expected_duration_minutes: 60,
    recurrence: 'daily',
    tolerance_minutes: 10,
    is_active: true,
    checkpoints: [blankCheckpoint(1)],
  };
}

export function tourDraftOf(tour: PsTour): PsTourDraft {
  return {
    id: tour.id,
    site_id: tour.site_id ?? '',
    tour_code: tour.tour_code,
    name: tour.name,
    route_description: tour.route_description ?? '',
    scheduled_start_time: tour.scheduled_start_time,
    expected_duration_minutes: tour.expected_duration_minutes,
    recurrence: tour.recurrence,
    tolerance_minutes: tour.tolerance_minutes,
    is_active: tour.is_active,
    checkpoints: (tour.checkpoints ?? []).map((checkpoint: PsCheckpoint) => ({
      id: checkpoint.id,
      sequence_order: checkpoint.sequence_order,
      checkpoint_name: checkpoint.checkpoint_name,
      nfc_tag_uid: checkpoint.nfc_tag_uid,
      qr_fallback_code: checkpoint.qr_fallback_code ?? '',
      latitude: checkpoint.latitude,
      longitude: checkpoint.longitude,
      geofence_radius_meters: checkpoint.geofence_radius_meters,
      expected_offset_minutes: checkpoint.expected_offset_minutes,
      mandatory_photo: checkpoint.mandatory_photo,
      instructions: checkpoint.instructions ?? '',
    })),
  };
}

/** Payload of a tour draft: the checkpoints leave ordered by their sequence. */
export function tourPayload(draft: PsTourDraft): PsTourPayload {
  const checkpoints: PsCheckpointPayload[] = [...draft.checkpoints]
    .sort((a, b) => a.sequence_order - b.sequence_order)
    .map((row) => ({
      id: row.id,
      sequence_order: row.sequence_order,
      checkpoint_name: row.checkpoint_name.trim(),
      nfc_tag_uid: row.nfc_tag_uid.trim(),
      qr_fallback_code: row.qr_fallback_code.trim() || null,
      latitude: row.latitude,
      longitude: row.longitude,
      geofence_radius_meters: row.geofence_radius_meters,
      expected_offset_minutes: row.expected_offset_minutes,
      mandatory_photo: row.mandatory_photo,
      instructions: row.instructions.trim() || null,
    }));

  return {
    site_id: draft.site_id || null,
    tour_code: draft.tour_code.trim(),
    name: draft.name.trim(),
    route_description: draft.route_description.trim() || null,
    scheduled_start_time: draft.scheduled_start_time,
    expected_duration_minutes: draft.expected_duration_minutes,
    recurrence: draft.recurrence,
    tolerance_minutes: draft.tolerance_minutes,
    is_active: draft.is_active,
    checkpoints,
  };
}

/** A tour can be saved with a code, a name and complete checkpoints with distinct sequence numbers and NFC tags. */
export function isTourComplete(draft: PsTourDraft): boolean {
  const sequences = new Set(draft.checkpoints.map((row) => row.sequence_order));
  const tags = new Set(draft.checkpoints.map((row) => row.nfc_tag_uid.trim().toLowerCase()));
  return (
    draft.tour_code.trim() !== '' &&
    draft.name.trim() !== '' &&
    /^\d{2}:\d{2}$/.test(draft.scheduled_start_time) &&
    draft.checkpoints.length > 0 &&
    draft.checkpoints.every((row) => row.checkpoint_name.trim() !== '' && row.nfc_tag_uid.trim() !== '') &&
    sequences.size === draft.checkpoints.length &&
    tags.size === draft.checkpoints.length
  );
}

/**
 * NFC / GPS patrol tours: the tour builder with its ordered checkpoints (NFC UID, GPS position, geofence radius, expected offset and tolerance window),
 * the scan log with the sequence, time and geofence verdict of every scan, the live progress of a shift and the manual missed checkpoint check.
 */
@Component({
  selector: 'app-ps-patrols',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [PsPatrolsStore, PsShiftsStore],
  styleUrl: './private-security.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.PRIVATE_SECURITY_PATROLS' | translate"
      [subtitle]="'PRIVATE_SECURITY.UI.patrols.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('PRIVATE_SECURITY.UI.error.unknown' | translate)"
      ></nz-alert>
    }

    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        [nzType]="f.type === 'success' ? 'success' : 'error'"
        nzShowIcon
        nzCloseable
        [nzMessage]="f.text ?? (f.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }

    <nz-tabs>
      <nz-tab [nzTitle]="'PRIVATE_SECURITY.UI.patrols.tours' | translate">
        <div class="toolbar">
          <span class="spacer"></span>
          @if (canSchedule()) {
            <button nz-button nzType="primary" data-test="new-tour" (click)="newTour()">
              {{ 'PRIVATE_SECURITY.UI.patrols.newTour' | translate }}
            </button>
          }
        </div>
        <nz-table
          #tours
          nzSize="small"
          [nzData]="store.tours()"
          [nzShowPagination]="false"
          [nzNoResult]="'PRIVATE_SECURITY.UI.empty.tours' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'PRIVATE_SECURITY.UI.field.tourCode' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.field.name' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.column.site' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.patrols.startTime' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.patrols.recurrence' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.patrols.checkpoints' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (tour of tours.data; track tour.id) {
              <tr data-test="tour-row">
                <td>{{ tour.tour_code }}</td>
                <td>{{ tour.name }}</td>
                <td>{{ tour.site?.name ?? '—' }}</td>
                <td>{{ tour.scheduled_start_time }} (±{{ tour.tolerance_minutes }} min)</td>
                <td>{{ 'PRIVATE_SECURITY.V.patrol_recurrence.' + tour.recurrence | translate }}</td>
                <td>{{ tour.checkpoints?.length ?? 0 }}</td>
                <td>
                  @if (canSchedule()) {
                    <button nz-button nzSize="small" data-test="edit-tour" (click)="editTour(tour)">
                      {{ 'PRIVATE_SECURITY.UI.action.edit' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      nz-popconfirm
                      [nzPopconfirmTitle]="'PRIVATE_SECURITY.UI.confirm.delete' | translate"
                      (nzOnConfirm)="removeTour(tour)"
                    >
                      {{ 'PRIVATE_SECURITY.UI.action.delete' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'PRIVATE_SECURITY.UI.patrols.scanLog' | translate" (nzClick)="loadLog()">
        <div class="toolbar">
          <label class="field" for="ps-scan-status">
            <span>{{ 'PRIVATE_SECURITY.UI.column.status' | translate }}</span>
            <nz-select
              nzId="ps-scan-status"
              nzAllowClear
              [nzPlaceHolder]="'PRIVATE_SECURITY.UI.filter.all' | translate"
              [ngModel]="statusFilter()"
              (ngModelChange)="onStatusFilter($event ?? null)"
            >
              @for (status of scanStatuses; track status) {
                <nz-option
                  [nzValue]="status"
                  [nzLabel]="'PRIVATE_SECURITY.V.scan_status.' + status | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ps-progress-shift">
            <span>{{ 'PRIVATE_SECURITY.UI.patrols.liveProgress' | translate }}</span>
            <nz-select
              nzId="ps-progress-shift"
              nzAllowClear
              [nzPlaceHolder]="'PRIVATE_SECURITY.UI.patrols.chooseShift' | translate"
              [ngModel]="progressShift()"
              (ngModelChange)="onProgressShift($event ?? null)"
            >
              @for (shift of patrolShifts(); track shift.id) {
                <nz-option
                  [nzValue]="shift.id"
                  [nzLabel]="(shift.guard?.full_name ?? '') + ' · ' + (shift.tour?.tour_code ?? '')"
                ></nz-option>
              }
            </nz-select>
          </label>
          <span class="spacer"></span>
          @if (canDispatch()) {
            <button
              nz-button
              nzType="primary"
              data-test="evaluate-missed"
              [nzLoading]="evaluating()"
              (click)="evaluateMissed()"
            >
              {{ 'PRIVATE_SECURITY.UI.patrols.runMissedCheck' | translate }}
            </button>
          }
        </div>

        @if (store.progress().length > 0) {
          <nz-table
            #progress
            nzSize="small"
            [nzData]="store.progress()"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th>#</th>
                <th>{{ 'PRIVATE_SECURITY.UI.patrols.checkpoint' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.patrols.expectedAt' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.column.status' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of progress.data; track row.checkpoint_id) {
                <tr data-test="progress-row">
                  <td>{{ row.sequence_order }}</td>
                  <td>{{ row.checkpoint_name }}</td>
                  <td>{{ row.expected_at | date: 'short' }}</td>
                  <td>
                    @if (row.scan_status; as status) {
                      <nz-tag [nzColor]="statusColor(status)">{{
                        'PRIVATE_SECURITY.V.scan_status.' + status | translate
                      }}</nz-tag>
                    } @else {
                      <span class="hint">{{ 'PRIVATE_SECURITY.UI.patrols.pending' | translate }}</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        }

        <nz-spin [nzSpinning]="store.loading()">
          <nz-table
            #scans
            nzSize="small"
            [nzData]="store.scans()"
            [nzShowPagination]="store.scans().length > 25"
            [nzPageSize]="25"
            [nzNoResult]="'PRIVATE_SECURITY.UI.empty.scans' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'PRIVATE_SECURITY.UI.patrols.scannedAt' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.column.guard' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.patrols.checkpoint' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.column.status' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.patrols.sequence' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.patrols.timeWindow' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.patrols.gpsDistance' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (scan of scans.data; track scan.id) {
                <tr data-test="scan-row">
                  <td>{{ scan.scanned_at ? (scan.scanned_at | date: 'short') : '—' }}</td>
                  <td>{{ scan.guard?.full_name ?? '—' }}</td>
                  <td>
                    {{ scan.checkpoint?.sequence_order }}. {{ scan.checkpoint?.checkpoint_name }}
                  </td>
                  <td>
                    <nz-tag [nzColor]="statusColor(scan.scan_status)">{{
                      'PRIVATE_SECURITY.V.scan_status.' + scan.scan_status | translate
                    }}</nz-tag>
                  </td>
                  <td>{{ scan.sequence_valid ? '✓' : '✗' }}</td>
                  <td>{{ scan.within_time_window ? '✓' : '✗' }}</td>
                  <td>{{ distanceOf(scan) }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>
    </nz-tabs>

    <nz-drawer
      nzPlacement="right"
      [nzWidth]="1040"
      [nzVisible]="open()"
      [nzTitle]="'PRIVATE_SECURITY.UI.patrols.tourForm' | translate"
      (nzOnClose)="open.set(false)"
    >
      <ng-container *nzDrawerContent>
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
          <label class="field" for="ps-tour-code">
            <span>{{ 'PRIVATE_SECURITY.UI.field.tourCode' | translate }} *</span>
            <input
              nz-input
              id="ps-tour-code"
              [ngModel]="tour().tour_code"
              (ngModelChange)="patchTour({ tour_code: $event })"
            />
          </label>
          <label class="field" for="ps-tour-name">
            <span>{{ 'PRIVATE_SECURITY.UI.field.name' | translate }} *</span>
            <input
              nz-input
              id="ps-tour-name"
              [ngModel]="tour().name"
              (ngModelChange)="patchTour({ name: $event })"
            />
          </label>
          <label class="field" for="ps-tour-site">
            <span>{{ 'PRIVATE_SECURITY.UI.column.site' | translate }}</span>
            <nz-select
              nzId="ps-tour-site"
              nzAllowClear
              [ngModel]="tour().site_id || null"
              (ngModelChange)="patchTour({ site_id: $event ?? '' })"
            >
              @for (site of lookups.activeSites(); track site.id) {
                <nz-option [nzValue]="site.id" [nzLabel]="site.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ps-tour-start">
            <span>{{ 'PRIVATE_SECURITY.UI.patrols.startTime' | translate }} *</span>
            <input
              nz-input
              id="ps-tour-start"
              type="time"
              [ngModel]="tour().scheduled_start_time"
              (ngModelChange)="patchTour({ scheduled_start_time: $event })"
            />
          </label>
          <label class="field" for="ps-tour-duration">
            <span>{{ 'PRIVATE_SECURITY.UI.patrols.duration' | translate }}</span>
            <nz-input-number
              nzId="ps-tour-duration"
              [nzMin]="1"
              [nzMax]="1440"
              [ngModel]="tour().expected_duration_minutes"
              (ngModelChange)="patchTour({ expected_duration_minutes: $event ?? 60 })"
            ></nz-input-number>
          </label>
          <label class="field" for="ps-tour-recurrence">
            <span>{{ 'PRIVATE_SECURITY.UI.patrols.recurrence' | translate }}</span>
            <nz-select
              nzId="ps-tour-recurrence"
              [ngModel]="tour().recurrence"
              (ngModelChange)="patchTour({ recurrence: $event })"
            >
              @for (item of recurrences; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'PRIVATE_SECURITY.V.patrol_recurrence.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ps-tour-tolerance">
            <span>{{ 'PRIVATE_SECURITY.UI.patrols.tolerance' | translate }}</span>
            <nz-input-number
              nzId="ps-tour-tolerance"
              [nzMin]="0"
              [nzMax]="240"
              [ngModel]="tour().tolerance_minutes"
              (ngModelChange)="patchTour({ tolerance_minutes: $event ?? 0 })"
            ></nz-input-number>
          </label>
          <label class="field" for="ps-tour-active">
            <span>{{ 'PRIVATE_SECURITY.UI.field.active' | translate }}</span>
            <nz-switch
              nzId="ps-tour-active"
              [ngModel]="tour().is_active"
              (ngModelChange)="patchTour({ is_active: $event })"
            ></nz-switch>
          </label>
        </div>

        <label class="field" for="ps-tour-route">
          <span>{{ 'PRIVATE_SECURITY.UI.patrols.routeDescription' | translate }}</span>
          <textarea
            nz-input
            id="ps-tour-route"
            rows="2"
            [ngModel]="tour().route_description"
            (ngModelChange)="patchTour({ route_description: $event })"
          ></textarea>
        </label>

        <h4 class="section-title">{{ 'PRIVATE_SECURITY.UI.patrols.checkpoints' | translate }}</h4>
        <div class="checkpoint-grid checkpoint-head">
          <span>#</span>
          <span>{{ 'PRIVATE_SECURITY.UI.patrols.checkpointName' | translate }}</span>
          <span>{{ 'PRIVATE_SECURITY.UI.patrols.nfcUid' | translate }}</span>
          <span>{{ 'PRIVATE_SECURITY.UI.patrols.latitude' | translate }}</span>
          <span>{{ 'PRIVATE_SECURITY.UI.patrols.longitude' | translate }}</span>
          <span>{{ 'PRIVATE_SECURITY.UI.patrols.radius' | translate }}</span>
          <span>{{ 'PRIVATE_SECURITY.UI.patrols.offset' | translate }}</span>
          <span>{{ 'PRIVATE_SECURITY.UI.patrols.photo' | translate }}</span>
          <span></span>
        </div>
        @for (row of tour().checkpoints; track $index; let index = $index) {
          <div class="checkpoint-grid" data-test="checkpoint-row">
            <nz-input-number
              [nzMin]="1"
              [ngModel]="row.sequence_order"
              (ngModelChange)="patchCheckpoint(index, { sequence_order: $event ?? 1 })"
            ></nz-input-number>
            <input
              nz-input
              [attr.aria-label]="'PRIVATE_SECURITY.UI.patrols.checkpointName' | translate"
              [ngModel]="row.checkpoint_name"
              (ngModelChange)="patchCheckpoint(index, { checkpoint_name: $event })"
            />
            <input
              nz-input
              data-test="checkpoint-nfc"
              [attr.aria-label]="'PRIVATE_SECURITY.UI.patrols.nfcUid' | translate"
              [ngModel]="row.nfc_tag_uid"
              (ngModelChange)="patchCheckpoint(index, { nfc_tag_uid: $event })"
            />
            <nz-input-number
              [nzStep]="0.0001"
              [ngModel]="row.latitude"
              (ngModelChange)="patchCheckpoint(index, { latitude: $event })"
            ></nz-input-number>
            <nz-input-number
              [nzStep]="0.0001"
              [ngModel]="row.longitude"
              (ngModelChange)="patchCheckpoint(index, { longitude: $event })"
            ></nz-input-number>
            <nz-input-number
              [nzMin]="1"
              [ngModel]="row.geofence_radius_meters"
              (ngModelChange)="patchCheckpoint(index, { geofence_radius_meters: $event ?? 30 })"
            ></nz-input-number>
            <nz-input-number
              [nzMin]="0"
              [ngModel]="row.expected_offset_minutes"
              (ngModelChange)="patchCheckpoint(index, { expected_offset_minutes: $event ?? 0 })"
            ></nz-input-number>
            <label
              nz-checkbox
              [for]="'ps-checkpoint-photo-' + index"
              [nzId]="'ps-checkpoint-photo-' + index"
              [ngModel]="row.mandatory_photo"
              (ngModelChange)="patchCheckpoint(index, { mandatory_photo: $event })"
            ></label>
            <button
              nz-button
              nzSize="small"
              nzDanger
              type="button"
              data-test="remove-checkpoint"
              [attr.aria-label]="'PRIVATE_SECURITY.UI.action.delete' | translate"
              (click)="removeCheckpoint(index)"
            >
              ×
            </button>
          </div>
        }
        <div class="toolbar">
          <button nz-button type="button" data-test="add-checkpoint" (click)="addCheckpoint()">
            {{ 'PRIVATE_SECURITY.UI.patrols.addCheckpoint' | translate }}
          </button>
          <span class="spacer"></span>
          <button nz-button (click)="open.set(false)">
            {{ 'PRIVATE_SECURITY.UI.action.cancel' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            data-test="save-tour"
            [disabled]="!complete() || saving()"
            [nzLoading]="saving()"
            (click)="saveTour()"
          >
            {{ 'PRIVATE_SECURITY.UI.action.save' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
})
export class PsPatrolsComponent implements OnInit {
  protected readonly store = inject(PsPatrolsStore);
  protected readonly lookups = inject(PsLookupStore);
  private readonly shifts = inject(PsShiftsStore);
  private readonly permissions = inject(PermissionsService);

  protected readonly recurrences = PS_PATROL_RECURRENCES;
  protected readonly scanStatuses = PS_SCAN_STATUSES;
  protected readonly feedback = signal<PsFeedback | null>(null);
  protected readonly dialogError = signal<PsFeedback | null>(null);
  protected readonly saving = signal(false);
  protected readonly evaluating = signal(false);
  protected readonly open = signal(false);
  protected readonly tour = signal<PsTourDraft>(blankTour());
  protected readonly statusFilter = signal<PsScanStatus | null>(null);
  protected readonly progressShift = signal<string | null>(null);

  protected readonly complete = computed(() => isTourComplete(this.tour()));
  /** The shifts of the week that follow a patrol tour (the live progress is read from one of them). */
  protected readonly patrolShifts = computed(() =>
    this.shifts.shifts().filter((shift) => shift.patrol_tour_id !== null),
  );

  async ngOnInit(): Promise<void> {
    void this.lookups.load();
    void this.shifts.load();
    await this.store.loadTours();
  }

  protected canSchedule(): boolean {
    return this.permissions.canWrite(PS_MODULE_SHIFTS);
  }

  protected canDispatch(): boolean {
    return this.permissions.canWrite(PS_MODULE_DISPATCH);
  }

  protected statusColor(status: PsScanStatus): string {
    return scanColor(status);
  }

  protected distanceOf(scan: PsScan): string {
    return scan.gps_distance_meters === null ? '—' : `${scan.gps_distance_meters.toFixed(0)} m`;
  }

  protected loadLog(): Promise<void> {
    return this.store.loadScans();
  }

  protected onStatusFilter(status: PsScanStatus | null): Promise<void> {
    this.statusFilter.set(status);
    return this.store.loadScans({
      ...this.store.scanFilters(),
      scan_status: status ?? undefined,
    });
  }

  protected onProgressShift(shiftId: string | null): Promise<void> {
    this.progressShift.set(shiftId);
    return this.store.loadProgress(shiftId);
  }

  protected newTour(): void {
    this.dialogError.set(null);
    this.tour.set(blankTour());
    this.open.set(true);
  }

  protected editTour(tour: PsTour): void {
    this.dialogError.set(null);
    this.tour.set(tourDraftOf(tour));
    this.open.set(true);
  }

  protected patchTour(patch: Partial<PsTourDraft>): void {
    this.tour.update((current) => ({ ...current, ...patch }));
  }

  protected patchCheckpoint(index: number, patch: Partial<PsCheckpointDraft>): void {
    this.tour.update((current) => ({
      ...current,
      checkpoints: current.checkpoints.map((row, position) =>
        position === index ? { ...row, ...patch } : row,
      ),
    }));
  }

  protected addCheckpoint(): void {
    this.tour.update((current) => ({
      ...current,
      checkpoints: [
        ...current.checkpoints,
        blankCheckpoint(Math.max(0, ...current.checkpoints.map((row) => row.sequence_order)) + 1),
      ],
    }));
  }

  protected removeCheckpoint(index: number): void {
    this.tour.update((current) => ({
      ...current,
      checkpoints: current.checkpoints.filter((_, position) => position !== index),
    }));
  }

  protected async saveTour(): Promise<void> {
    const draft = this.tour();
    this.saving.set(true);
    const outcome = await this.store.saveTour(tourPayload(draft), draft.id);
    this.saving.set(false);
    if (outcome.ok) {
      this.open.set(false);
      this.feedback.set(feedbackOf(outcome, 'PRIVATE_SECURITY.UI.patrols.saved'));
    } else {
      this.dialogError.set(feedbackOf(outcome, ''));
    }
  }

  protected async removeTour(tour: PsTour): Promise<void> {
    const outcome = await this.store.deleteTour(tour.id);
    this.feedback.set(feedbackOf(outcome, 'PRIVATE_SECURITY.UI.patrols.removed'));
  }

  protected async evaluateMissed(): Promise<void> {
    this.evaluating.set(true);
    const { outcome, missed } = await this.store.evaluateMissed();
    this.evaluating.set(false);
    this.feedback.set(
      outcome.ok
        ? {
            type: 'success',
            key:
              missed === 0
                ? 'PRIVATE_SECURITY.UI.patrols.noMissed'
                : 'PRIVATE_SECURITY.UI.patrols.missedFound',
            text: null,
            violations: [],
          }
        : feedbackOf(outcome, ''),
    );
  }
}
