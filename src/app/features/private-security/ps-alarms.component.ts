import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PermissionsService,
  PS_ALARM_OUTCOMES,
  PS_ALARM_TYPES,
  PsAlarm,
  PsAlarmClosePayload,
  PsAlarmOutcome,
  PsAlarmPayload,
  PsAlarmType,
  PsPhotoAttachment,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PsSignaturePadComponent } from './ps-signature-pad.component';
import { PsViolationsComponent } from './ps-violations.component';
import { PsAlarmsStore, PsLookupStore } from './private-security.stores';
import {
  durationLabel,
  feedbackOf,
  fromLocalInput,
  PS_MODULE_DISPATCH,
  PS_MODULE_FIELD,
  PsFeedback,
  PsOutcome,
  slaPreview,
  toLocalInput,
} from './private-security.util';

/** Outcome of a signature that was never drawn: nothing is sent. */
const PS_NOT_SIGNED: PsOutcome = { ok: false, code: null, message: null, violations: [] };

/** Draft of the new alarm form. */
export interface PsAlarmDraft {
  site_id: string;
  alarm_zone: string;
  alarm_type: PsAlarmType;
  alarm_received_at: string;
  assigned_guard_id: string;
  guard_dispatched_at: string;
}

export function blankAlarm(now: Date = new Date()): PsAlarmDraft {
  return {
    site_id: '',
    alarm_zone: '',
    alarm_type: 'intrusion',
    alarm_received_at: toLocalInput(now.toISOString()),
    assigned_guard_id: '',
    guard_dispatched_at: '',
  };
}

export function alarmPayload(draft: PsAlarmDraft, customerId: string | null): PsAlarmPayload {
  return {
    site_id: draft.site_id || null,
    customer_id: customerId,
    alarm_zone: draft.alarm_zone.trim() || null,
    alarm_type: draft.alarm_type,
    alarm_received_at: fromLocalInput(draft.alarm_received_at) ?? undefined,
    assigned_guard_id: draft.assigned_guard_id || null,
    guard_dispatched_at: draft.assigned_guard_id ? fromLocalInput(draft.guard_dispatched_at) : null,
  };
}

/** Draft of the closing of the intervention. */
export interface PsCloseDraft {
  outcome: PsAlarmOutcome | null;
  police_notified: boolean;
  police_case_number: string;
  findings_summary: string;
  photos: PsPhotoAttachment[];
}

export function blankClose(): PsCloseDraft {
  return { outcome: null, police_notified: false, police_case_number: '', findings_summary: '', photos: [] };
}

/** The closing needs an outcome and the findings; a police report number when the police was notified. */
export function isCloseComplete(draft: PsCloseDraft): boolean {
  return (
    draft.outcome !== null &&
    draft.findings_summary.trim() !== '' &&
    (!draft.police_notified || draft.police_case_number.trim() !== '')
  );
}

export function closePayload(draft: PsCloseDraft): PsAlarmClosePayload {
  return {
    outcome: draft.outcome ?? 'other',
    police_notified: draft.police_notified,
    police_case_number: draft.police_notified ? draft.police_case_number.trim() || null : null,
    findings_summary: draft.findings_summary.trim(),
    photo_attachments: draft.photos,
  };
}

/**
 * Alarm interventions and their digital reports: the dispatch table with the SLA badge (met or breached with the exact response minutes), and the report
 * drawer with the four timestamps and the live SLA preview, the outcome, the police reference, the photo evidence, the customer signature pad and the
 * extra callout billing indicator.
 */
@Component({
  selector: 'app-ps-alarms',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    PsSignaturePadComponent,
    PsViolationsComponent,
    TranslatePipe,
  ],
  providers: [PsAlarmsStore],
  styleUrl: './private-security.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.PRIVATE_SECURITY_ALARMS' | translate"
      [subtitle]="'PRIVATE_SECURITY.UI.alarms.subtitle' | translate"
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
      @if (f.violations.length > 0) {
        <app-ps-violations [violations]="f.violations"></app-ps-violations>
      }
    }

    <div class="toolbar">
      <label class="field" for="ps-alarm-status">
        <span>{{ 'PRIVATE_SECURITY.UI.column.status' | translate }}</span>
        <nz-select
          nzId="ps-alarm-status"
          nzAllowClear
          [nzPlaceHolder]="'PRIVATE_SECURITY.UI.filter.all' | translate"
          [ngModel]="statusFilter()"
          (ngModelChange)="onStatus($event ?? null)"
        >
          <nz-option nzValue="open" [nzLabel]="'PRIVATE_SECURITY.UI.alarms.open' | translate"></nz-option>
          <nz-option nzValue="closed" [nzLabel]="'PRIVATE_SECURITY.UI.alarms.closed' | translate"></nz-option>
        </nz-select>
      </label>
      <label class="field" for="ps-alarm-type-filter">
        <span>{{ 'PRIVATE_SECURITY.UI.column.alarmType' | translate }}</span>
        <nz-select
          nzId="ps-alarm-type-filter"
          nzAllowClear
          [nzPlaceHolder]="'PRIVATE_SECURITY.UI.filter.all' | translate"
          [ngModel]="typeFilter()"
          (ngModelChange)="onType($event ?? null)"
        >
          @for (type of alarmTypes; track type) {
            <nz-option
              [nzValue]="type"
              [nzLabel]="'PRIVATE_SECURITY.V.alarm_type.' + type | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      @if (canDispatch()) {
        <button nz-button nzType="primary" data-test="new-alarm" (click)="newAlarm()">
          {{ 'PRIVATE_SECURITY.UI.alarms.newAlarm' | translate }}
        </button>
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        [nzData]="store.alarms()"
        [nzShowPagination]="store.alarms().length > 25"
        [nzPageSize]="25"
        [nzNoResult]="'PRIVATE_SECURITY.UI.empty.alarms' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'PRIVATE_SECURITY.UI.alarms.reportNumber' | translate }}</th>
            <th>{{ 'PRIVATE_SECURITY.UI.alarms.receivedAt' | translate }}</th>
            <th>{{ 'PRIVATE_SECURITY.UI.column.site' | translate }}</th>
            <th>{{ 'PRIVATE_SECURITY.UI.column.alarmType' | translate }}</th>
            <th>{{ 'PRIVATE_SECURITY.UI.column.guard' | translate }}</th>
            <th>SLA</th>
            <th>{{ 'PRIVATE_SECURITY.UI.alarms.outcome' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (alarm of table.data; track alarm.id) {
            <tr data-test="alarm-row">
              <td>{{ alarm.report_number }}</td>
              <td>{{ alarm.alarm_received_at | date: 'short' }}</td>
              <td>{{ alarm.site?.name ?? '—' }}</td>
              <td>{{ 'PRIVATE_SECURITY.V.alarm_type.' + alarm.alarm_type | translate }}</td>
              <td>{{ alarm.guard?.full_name ?? '—' }}</td>
              <td>
                @if (alarm.sla_met === true) {
                  <nz-tag nzColor="green" data-test="sla-met">{{
                    'PRIVATE_SECURITY.UI.alarms.slaMet' | translate: { minutes: alarm.total_response_minutes ?? 0 }
                  }}</nz-tag>
                } @else if (alarm.sla_met === false) {
                  <nz-tag nzColor="red" data-test="sla-breached">{{
                    'PRIVATE_SECURITY.UI.alarms.slaBreached'
                      | translate: { minutes: alarm.total_response_minutes ?? 0 }
                  }}</nz-tag>
                } @else {
                  <span class="hint">—</span>
                }
              </td>
              <td>
                @if (alarm.outcome; as outcome) {
                  {{ 'PRIVATE_SECURITY.V.alarm_outcome.' + outcome | translate }}
                } @else {
                  <span class="hint">{{ 'PRIVATE_SECURITY.UI.alarms.open' | translate }}</span>
                }
                @if (alarm.billable_extra_callout) {
                  <nz-tag nzColor="gold">{{ 'PRIVATE_SECURITY.UI.alarms.extraCallout' | translate }}</nz-tag>
                }
              </td>
              <td>
                <button nz-button nzSize="small" data-test="open-report" (click)="openReport(alarm)">
                  {{ 'PRIVATE_SECURITY.UI.alarms.report' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="newOpen()"
      [nzTitle]="'PRIVATE_SECURITY.UI.alarms.newAlarm' | translate"
      [nzOkText]="'PRIVATE_SECURITY.UI.action.save' | translate"
      [nzCancelText]="'PRIVATE_SECURITY.UI.action.cancel' | translate"
      [nzOkDisabled]="alarm().site_id === '' || alarm().alarm_received_at === '' || saving()"
      [nzOkLoading]="saving()"
      nzWidth="640px"
      (nzOnOk)="createAlarm()"
      (nzOnCancel)="newOpen.set(false)"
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
          <app-ps-violations [violations]="f.violations"></app-ps-violations>
        }
        <div class="form-grid">
          <label class="field" for="ps-alarm-site">
            <span>{{ 'PRIVATE_SECURITY.UI.column.site' | translate }} *</span>
            <nz-select nzId="ps-alarm-site" [ngModel]="alarm().site_id" (ngModelChange)="patchAlarm({ site_id: $event })">
              @for (site of lookups.activeSites(); track site.id) {
                <nz-option [nzValue]="site.id" [nzLabel]="site.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ps-alarm-zone">
            <span>{{ 'PRIVATE_SECURITY.UI.alarms.zone' | translate }}</span>
            <input nz-input id="ps-alarm-zone" [ngModel]="alarm().alarm_zone" (ngModelChange)="patchAlarm({ alarm_zone: $event })" />
          </label>
          <label class="field" for="ps-alarm-type">
            <span>{{ 'PRIVATE_SECURITY.UI.column.alarmType' | translate }} *</span>
            <nz-select nzId="ps-alarm-type" [ngModel]="alarm().alarm_type" (ngModelChange)="patchAlarm({ alarm_type: $event })">
              @for (type of alarmTypes; track type) {
                <nz-option [nzValue]="type" [nzLabel]="'PRIVATE_SECURITY.V.alarm_type.' + type | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ps-alarm-received">
            <span>{{ 'PRIVATE_SECURITY.UI.alarms.receivedAt' | translate }} *</span>
            <input
              nz-input
              id="ps-alarm-received"
              type="datetime-local"
              [ngModel]="alarm().alarm_received_at"
              (ngModelChange)="patchAlarm({ alarm_received_at: $event })"
            />
          </label>
          <label class="field" for="ps-alarm-guard">
            <span>{{ 'PRIVATE_SECURITY.UI.alarms.dispatchGuard' | translate }}</span>
            <nz-select
              nzId="ps-alarm-guard"
              nzAllowClear
              [ngModel]="alarm().assigned_guard_id || null"
              (ngModelChange)="patchAlarm({ assigned_guard_id: $event ?? '' })"
            >
              @for (guard of lookups.activeGuards(); track guard.id) {
                <nz-option [nzValue]="guard.id" [nzLabel]="guard.full_name + ' · ' + guard.badge_number"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ps-alarm-dispatched">
            <span>{{ 'PRIVATE_SECURITY.UI.alarms.dispatchedAt' | translate }}</span>
            <input
              nz-input
              id="ps-alarm-dispatched"
              type="datetime-local"
              [disabled]="alarm().assigned_guard_id === ''"
              [ngModel]="alarm().guard_dispatched_at"
              (ngModelChange)="patchAlarm({ guard_dispatched_at: $event })"
            />
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-drawer
      nzPlacement="right"
      [nzWidth]="760"
      [nzVisible]="store.selected() !== null"
      [nzTitle]="reportTitle()"
      (nzOnClose)="closeReport()"
    >
      <ng-container *nzDrawerContent>
        @if (store.selected(); as report) {
          @if (reportFeedback(); as f) {
            <nz-alert
              class="feedback"
              data-test="report-feedback"
              [nzType]="f.type === 'success' ? 'success' : 'error'"
              nzShowIcon
              [nzMessage]="f.text ?? (f.key | translate)"
            ></nz-alert>
            @if (f.violations.length > 0) {
              <app-ps-violations [violations]="f.violations"></app-ps-violations>
            }
          }

          <p>
            <nz-tag>{{ 'PRIVATE_SECURITY.V.alarm_type.' + report.alarm_type | translate }}</nz-tag>
            {{ report.site?.name }} {{ report.alarm_zone ? '· ' + report.alarm_zone : '' }}
            @if (report.is_signed) {
              <nz-tag nzColor="blue" data-test="sealed">{{ 'PRIVATE_SECURITY.UI.alarms.sealed' | translate }}</nz-tag>
            }
            @if (report.billable_extra_callout) {
              <nz-tag nzColor="gold" data-test="extra-callout">{{
                'PRIVATE_SECURITY.UI.alarms.extraCallout' | translate
              }}</nz-tag>
            }
            @if (report.billed_invoice_id) {
              <nz-tag nzColor="green">{{ 'PRIVATE_SECURITY.UI.alarms.billed' | translate }}</nz-tag>
            }
          </p>

          <div class="form-grid">
            <div class="field">
              <span>{{ 'PRIVATE_SECURITY.UI.alarms.receivedAt' | translate }}</span>
              <strong>{{ report.alarm_received_at | date: 'medium' }}</strong>
            </div>
            <div class="field">
              <span>{{ 'PRIVATE_SECURITY.UI.alarms.dispatchedAt' | translate }}</span>
              <strong>{{ report.guard_dispatched_at ? (report.guard_dispatched_at | date: 'medium') : '—' }}</strong>
            </div>
            <div class="field">
              <span>{{ 'PRIVATE_SECURITY.UI.alarms.arrivedAt' | translate }}</span>
              <strong>{{ report.guard_arrived_at ? (report.guard_arrived_at | date: 'medium') : '—' }}</strong>
            </div>
            <div class="field">
              <span>{{ 'PRIVATE_SECURITY.UI.alarms.closedAt' | translate }}</span>
              <strong>{{ report.intervention_closed_at ? (report.intervention_closed_at | date: 'medium') : '—' }}</strong>
            </div>
          </div>

          <div class="sla-box" data-test="sla-box" [class.met]="sla().slaMet === true" [class.breached]="sla().slaMet === false">
            <div class="field">
              <span>{{ 'PRIVATE_SECURITY.UI.alarms.dispatchReaction' | translate }}</span>
              <strong data-test="sla-reaction">{{ duration(sla().dispatchReactionSeconds) }}</strong>
            </div>
            <div class="field">
              <span>{{ 'PRIVATE_SECURITY.UI.alarms.travel' | translate }}</span>
              <strong data-test="sla-travel">{{ duration(sla().travelSeconds) }}</strong>
            </div>
            <div class="field">
              <span>{{ 'PRIVATE_SECURITY.UI.alarms.totalResponse' | translate }}</span>
              <strong data-test="sla-total">{{ sla().totalResponseMinutes ?? '—' }}</strong>
            </div>
            <div class="field">
              <span>{{ 'PRIVATE_SECURITY.UI.alarms.slaTarget' | translate }}</span>
              <strong>{{ report.sla_target_minutes ?? '—' }}</strong>
            </div>
            <div class="field">
              <span>SLA</span>
              @if (sla().slaMet === true) {
                <nz-tag nzColor="green">{{ 'PRIVATE_SECURITY.UI.alarms.slaMetShort' | translate }}</nz-tag>
              } @else if (sla().slaMet === false) {
                <nz-tag nzColor="red">{{ 'PRIVATE_SECURITY.UI.alarms.slaBreachedShort' | translate }}</nz-tag>
              } @else {
                <span class="hint">—</span>
              }
            </div>
          </div>

          @if (!report.is_signed) {
            @if (report.guard_dispatched_at === null && canDispatch()) {
              <h4 class="section-title">{{ 'PRIVATE_SECURITY.UI.alarms.dispatchStep' | translate }}</h4>
              <div class="form-grid">
                <label class="field" for="ps-report-guard">
                  <span>{{ 'PRIVATE_SECURITY.UI.column.guard' | translate }}</span>
                  <nz-select nzId="ps-report-guard" [ngModel]="dispatchGuard()" (ngModelChange)="dispatchGuard.set($event)">
                    @for (guard of lookups.activeGuards(); track guard.id) {
                      <nz-option [nzValue]="guard.id" [nzLabel]="guard.full_name + ' · ' + guard.badge_number"></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field" for="ps-report-dispatched">
                  <span>{{ 'PRIVATE_SECURITY.UI.alarms.dispatchedAt' | translate }}</span>
                  <input nz-input id="ps-report-dispatched" type="datetime-local" [ngModel]="dispatchAt()" (ngModelChange)="dispatchAt.set($event)" />
                </label>
              </div>
              <button
                nz-button
                nzType="primary"
                data-test="dispatch"
                [disabled]="dispatchGuard() === '' || saving()"
                (click)="dispatch(report)"
              >
                {{ 'PRIVATE_SECURITY.UI.alarms.dispatch' | translate }}
              </button>
            }

            @if (report.guard_dispatched_at !== null && report.guard_arrived_at === null && canField()) {
              <h4 class="section-title">{{ 'PRIVATE_SECURITY.UI.alarms.arrivalStep' | translate }}</h4>
              <label class="field" for="ps-report-arrived">
                <span>{{ 'PRIVATE_SECURITY.UI.alarms.arrivedAt' | translate }}</span>
                <input nz-input id="ps-report-arrived" type="datetime-local" [ngModel]="arriveAt()" (ngModelChange)="arriveAt.set($event)" />
              </label>
              <button nz-button nzType="primary" data-test="arrive" [disabled]="saving()" (click)="arrive(report)">
                {{ 'PRIVATE_SECURITY.UI.alarms.markArrived' | translate }}
              </button>
            }

            @if (report.guard_arrived_at !== null && report.intervention_closed_at === null && canField()) {
              <h4 class="section-title">{{ 'PRIVATE_SECURITY.UI.alarms.closeStep' | translate }}</h4>
              <div class="form-grid single">
                <label class="field" for="ps-report-outcome">
                  <span>{{ 'PRIVATE_SECURITY.UI.alarms.outcome' | translate }} *</span>
                  <nz-select nzId="ps-report-outcome" [ngModel]="close().outcome" (ngModelChange)="patchClose({ outcome: $event })">
                    @for (outcome of outcomes; track outcome) {
                      <nz-option [nzValue]="outcome" [nzLabel]="'PRIVATE_SECURITY.V.alarm_outcome.' + outcome | translate"></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field" for="ps-report-police">
                  <span>{{ 'PRIVATE_SECURITY.UI.alarms.policeNotified' | translate }}</span>
                  <nz-switch nzId="ps-report-police" [ngModel]="close().police_notified" (ngModelChange)="patchClose({ police_notified: $event })"></nz-switch>
                </label>
                @if (close().police_notified) {
                  <label class="field" for="ps-report-case">
                    <span>{{ 'PRIVATE_SECURITY.UI.alarms.policeCase' | translate }} *</span>
                    <input nz-input id="ps-report-case" [ngModel]="close().police_case_number" (ngModelChange)="patchClose({ police_case_number: $event })" />
                  </label>
                }
                <label class="field" for="ps-report-findings">
                  <span>{{ 'PRIVATE_SECURITY.UI.alarms.findings' | translate }} *</span>
                  <textarea nz-input id="ps-report-findings" rows="4" [ngModel]="close().findings_summary" (ngModelChange)="patchClose({ findings_summary: $event })"></textarea>
                </label>
                <div class="field">
                  <span>{{ 'PRIVATE_SECURITY.UI.alarms.photos' | translate }}</span>
                  <ul class="plain-list">
                    @for (photo of close().photos; track $index; let index = $index) {
                      <li data-test="photo-row">
                        {{ photo.path }}
                        <button nz-button nzSize="small" nzDanger type="button" (click)="removePhoto(index)">×</button>
                      </li>
                    }
                  </ul>
                  <div class="toolbar">
                    <input
                      nz-input
                      data-test="photo-path"
                      [attr.aria-label]="'PRIVATE_SECURITY.UI.alarms.photoPath' | translate"
                      [placeholder]="'PRIVATE_SECURITY.UI.alarms.photoPath' | translate"
                      [ngModel]="photoPath()"
                      (ngModelChange)="photoPath.set($event)"
                    />
                    <button nz-button type="button" data-test="add-photo" [disabled]="photoPath().trim() === ''" (click)="addPhoto()">
                      {{ 'PRIVATE_SECURITY.UI.alarms.addPhoto' | translate }}
                    </button>
                  </div>
                </div>
              </div>
              <button
                nz-button
                nzType="primary"
                data-test="close-intervention"
                [disabled]="!closeComplete() || saving()"
                (click)="closeIntervention(report)"
              >
                {{ 'PRIVATE_SECURITY.UI.alarms.closeIntervention' | translate }}
              </button>
            }

            @if (report.intervention_closed_at !== null && canField()) {
              <h4 class="section-title">{{ 'PRIVATE_SECURITY.UI.alarms.signatureStep' | translate }}</h4>
              <label class="field" for="ps-report-signer">
                <span>{{ 'PRIVATE_SECURITY.UI.alarms.signerName' | translate }} *</span>
                <input nz-input id="ps-report-signer" [ngModel]="signerName()" (ngModelChange)="signerName.set($event)" />
              </label>
              <app-ps-signature-pad
                [disabled]="signerName().trim() === '' || saving()"
                (signed)="signature.set($event)"
                (cleared)="signature.set(null)"
              ></app-ps-signature-pad>
              <button
                nz-button
                nzType="primary"
                class="signature-actions"
                data-test="sign-report"
                [disabled]="signature() === null || signerName().trim() === '' || saving()"
                (click)="sign(report)"
              >
                {{ 'PRIVATE_SECURITY.UI.alarms.signReport' | translate }}
              </button>
            }
          } @else {
            <h4 class="section-title">{{ 'PRIVATE_SECURITY.UI.alarms.signatureStep' | translate }}</h4>
            <p>
              {{ report.customer_signer_name }} · {{ report.signed_at | date: 'medium' }}
            </p>
            @if (report.customer_signature_data) {
              <img
                class="signature-image"
                data-test="signature-image"
                [src]="report.customer_signature_data"
                [alt]="'PRIVATE_SECURITY.UI.signature.canvas' | translate"
              />
            }
          }

          @if (report.outcome) {
            <h4 class="section-title">{{ 'PRIVATE_SECURITY.UI.alarms.outcome' | translate }}</h4>
            <p>
              {{ 'PRIVATE_SECURITY.V.alarm_outcome.' + report.outcome | translate }}
              @if (report.police_notified) {
                · {{ 'PRIVATE_SECURITY.UI.alarms.policeCase' | translate }}: {{ report.police_case_number }}
              }
            </p>
            <p>{{ report.findings_summary }}</p>
          }
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class PsAlarmsComponent implements OnInit {
  protected readonly store = inject(PsAlarmsStore);
  protected readonly lookups = inject(PsLookupStore);
  private readonly permissions = inject(PermissionsService);

  protected readonly alarmTypes = PS_ALARM_TYPES;
  protected readonly outcomes = PS_ALARM_OUTCOMES;
  protected readonly statusFilter = signal<'open' | 'closed' | null>(null);
  protected readonly typeFilter = signal<PsAlarmType | null>(null);
  protected readonly feedback = signal<PsFeedback | null>(null);
  protected readonly dialogError = signal<PsFeedback | null>(null);
  protected readonly reportFeedback = signal<PsFeedback | null>(null);
  protected readonly saving = signal(false);
  protected readonly newOpen = signal(false);
  protected readonly alarm = signal<PsAlarmDraft>(blankAlarm());

  protected readonly dispatchGuard = signal('');
  protected readonly dispatchAt = signal('');
  protected readonly arriveAt = signal('');
  protected readonly close = signal<PsCloseDraft>(blankClose());
  protected readonly photoPath = signal('');
  protected readonly signerName = signal('');
  protected readonly signature = signal<string | null>(null);

  protected readonly closeComplete = computed(() => isCloseComplete(this.close()));
  protected readonly reportTitle = computed(() => this.store.selected()?.report_number ?? '');
  /** Live response times: the stamps of the report, overridden by the times typed in the open step. */
  protected readonly sla = computed(() => {
    const report = this.store.selected();
    if (report === null) {
      return slaPreview(null, null, null, null);
    }
    return slaPreview(
      report.alarm_received_at,
      fromLocalInput(this.dispatchAt()) ?? report.guard_dispatched_at,
      fromLocalInput(this.arriveAt()) ?? report.guard_arrived_at,
      report.sla_target_minutes,
    );
  });

  ngOnInit(): Promise<void> {
    void this.lookups.load();
    return this.store.load();
  }

  protected canDispatch(): boolean {
    return this.permissions.canWrite(PS_MODULE_DISPATCH);
  }

  protected canField(): boolean {
    return this.permissions.canWrite(PS_MODULE_FIELD);
  }

  protected duration = durationLabel;

  protected onStatus(status: 'open' | 'closed' | null): Promise<void> {
    this.statusFilter.set(status);
    return this.store.load({ ...this.store.filters(), status: status ?? undefined });
  }

  protected onType(type: PsAlarmType | null): Promise<void> {
    this.typeFilter.set(type);
    return this.store.load({ ...this.store.filters(), alarm_type: type ?? undefined });
  }

  protected newAlarm(): void {
    this.dialogError.set(null);
    this.alarm.set(blankAlarm());
    this.newOpen.set(true);
  }

  protected patchAlarm(patch: Partial<PsAlarmDraft>): void {
    this.alarm.update((current) => ({ ...current, ...patch }));
  }

  protected async createAlarm(): Promise<void> {
    const draft = this.alarm();
    const customerId = this.lookups.sites().find((site) => site.id === draft.site_id)?.customer_id ?? null;
    this.saving.set(true);
    const outcome = await this.store.saveAlarm(alarmPayload(draft, customerId));
    this.saving.set(false);
    if (outcome.ok) {
      this.newOpen.set(false);
      this.resetSteps();
      this.feedback.set(feedbackOf(outcome, 'PRIVATE_SECURITY.UI.alarms.saved'));
    } else {
      // A guard whose credentials lapsed cannot be sent: the refusal lists every document.
      this.dialogError.set(feedbackOf(outcome, ''));
    }
  }

  protected async openReport(alarm: PsAlarm): Promise<void> {
    this.reportFeedback.set(null);
    this.resetSteps();
    await this.store.select(alarm.id);
  }

  protected closeReport(): void {
    void this.store.select(null);
  }

  private resetSteps(): void {
    this.dispatchGuard.set('');
    this.dispatchAt.set('');
    this.arriveAt.set('');
    this.close.set(blankClose());
    this.photoPath.set('');
    this.signerName.set('');
    this.signature.set(null);
  }

  protected patchClose(patch: Partial<PsCloseDraft>): void {
    this.close.update((current) => ({ ...current, ...patch }));
  }

  protected addPhoto(): void {
    const path = this.photoPath().trim();
    if (path === '') {
      return;
    }
    this.patchClose({ photos: [...this.close().photos, { path }] });
    this.photoPath.set('');
  }

  protected removePhoto(index: number): void {
    this.patchClose({ photos: this.close().photos.filter((_, position) => position !== index) });
  }

  private async run(work: () => Promise<PsOutcome>, successKey: string): Promise<void> {
    this.saving.set(true);
    const outcome = await work();
    this.saving.set(false);
    this.reportFeedback.set(feedbackOf(outcome, successKey));
  }

  protected dispatch(report: PsAlarm): Promise<void> {
    return this.run(
      () => this.store.dispatch(report.id, this.dispatchGuard(), fromLocalInput(this.dispatchAt()), report.guard_shift_schedule_id),
      'PRIVATE_SECURITY.UI.alarms.dispatched',
    );
  }

  protected arrive(report: PsAlarm): Promise<void> {
    return this.run(() => this.store.arrive(report.id, fromLocalInput(this.arriveAt())), 'PRIVATE_SECURITY.UI.alarms.arrived');
  }

  protected closeIntervention(report: PsAlarm): Promise<void> {
    return this.run(() => this.store.close(report.id, closePayload(this.close())), 'PRIVATE_SECURITY.UI.alarms.closedMessage');
  }

  protected sign(report: PsAlarm): Promise<void> {
    const signature = this.signature();
    return this.run(
      () => (signature === null ? Promise.resolve(PS_NOT_SIGNED) : this.store.sign(report.id, signature, this.signerName().trim())),
      'PRIVATE_SECURITY.UI.alarms.signedMessage',
    );
  }
}
