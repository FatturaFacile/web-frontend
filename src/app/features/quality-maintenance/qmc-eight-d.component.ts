import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import {
  FormControl,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  QMC_EIGHT_D_KINDS,
  QMC_EIGHT_D_ORIGINS,
  QMC_EIGHT_D_STATUSES,
  QMC_ISHIKAWA_CATEGORIES,
  QMC_PREVENTION_TYPES,
  QmcCloseEightDPayload,
  QmcDisciplinePayload,
  QmcEightD,
  QmcEightDKind,
  QmcEightDOrigin,
  QmcEightDPayload,
  QmcEightDPreventionItem,
  QmcIshikawaCategory,
  QmcPreventionType,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { QmcEightDActionsComponent } from './qmc-eight-d-actions.component';
import { QmcNotifier } from './qmc-notifier';
import { QmcEightDStore } from './qmc.stores';
import {
  colorOf,
  disciplineStepIndex,
  EIGHT_D_DISCIPLINES,
  EIGHT_D_STATUS_COLORS,
  isEightDActive,
  isUuid,
  qmcLabel,
  splitList,
  textOrNull,
  uuidOrNull,
} from './qmc.util';

const UUID_PATTERN = /^$|^[0-9a-fA-F-]{36}$/;
const WHY_LEVELS = 5;
const PROBLEM_FIELDS = ['who', 'what', 'where', 'when', 'why', 'how', 'how_many'] as const;

/** 8D and CAPA: the list of the reports and the workspace with the eight disciplines, the corrective action tracker, the effectiveness check and the closure. */
@Component({
  selector: 'app-qmc-eight-d',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzStepsModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    QmcEightDActionsComponent,
    TranslatePipe,
  ],
  providers: [QmcEightDStore],
  styleUrl: './qmc.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.QMC_EIGHT_D' | translate"
      [subtitle]="'QMC.UI.eightD.subtitle' | translate"
    >
      @if (store.report() === null) {
        <button
          nz-button
          nzType="primary"
          data-test="new-8d"
          (click)="showCreate.set(!showCreate())"
        >
          {{ 'QMC.UI.eightD.new' | translate }}
        </button>
      } @else {
        <button nz-button data-test="back" (click)="back()">
          {{ 'QMC.UI.eightD.backToList' | translate }}
        </button>
      }
    </app-page-header>

    @if (store.report(); as report) {
      <!-- Workspace -->
      <nz-card [nzLoading]="store.reportLoading()" data-test="workspace">
        <div class="inline-row drawer-section">
          <strong>{{ report.number }}</strong>
          <span>{{ report.title }}</span>
          <nz-tag [nzColor]="statusColor(report.status)">{{
            label('EIGHTD_STATUS', report.status) | translate
          }}</nz-tag>
          <nz-tag>{{ label('EIGHTD_KIND', report.kind) | translate }}</nz-tag>
          @if (report.is_overdue) {
            <nz-tag nzColor="red">{{ 'QMC.UI.common.overdue' | translate }}</nz-tag>
          }
          <span class="hint"
            >{{ 'QMC.UI.common.targetDate' | translate }}: {{ report.target_date ?? '-' }}</span
          >
          <span class="spacer"></span>
          @if (active()) {
            <button
              nz-button
              nzType="primary"
              data-test="advance"
              [nzLoading]="store.saving()"
              [disabled]="store.saving() || report.current_discipline >= 8"
              (click)="advance()"
            >
              {{ 'QMC.UI.eightD.advance' | translate }}
            </button>
            <button
              nz-button
              nzDanger
              nz-popconfirm
              [nzPopconfirmTitle]="'QMC.UI.eightD.cancelConfirm' | translate"
              (nzOnConfirm)="cancelReport()"
            >
              {{ 'QMC.UI.eightD.cancel' | translate }}
            </button>
          }
        </div>

        @if (workspaceError() !== null) {
          <nz-alert
            class="feedback"
            data-test="workspace-error"
            nzType="error"
            nzShowIcon
            nzCloseable
            [nzMessage]="workspaceError() || ('QMC.UI.common.error' | translate)"
            (nzOnClose)="workspaceError.set(null)"
          ></nz-alert>
        }

        <div class="workflow" data-test="steps">
          <nz-steps [nzCurrent]="viewing() - 1" nzSize="small" (nzIndexChange)="view($event + 1)">
            @for (n of disciplines; track n) {
              <nz-step
                [nzTitle]="'D' + n"
                [nzDescription]="'QMC.UI.eightD.d' + n + '.name' | translate"
                [nzStatus]="stepStatus(n, report)"
              ></nz-step>
            }
          </nz-steps>
        </div>

        @switch (viewing()) {
          @case (1) {
            <form
              class="stack"
              [formGroup]="teamForm"
              (ngSubmit)="saveDiscipline(1)"
              data-test="d1-form"
            >
              <label class="field">
                <span>{{ 'QMC.UI.eightD.leaderId' | translate }} *</span>
                <input nz-input formControlName="leader_id" maxlength="36" data-test="leader-id" />
                @if (teamForm.controls.leader_id.touched && teamForm.controls.leader_id.invalid) {
                  <span class="error-text">{{ 'QMC.UI.common.invalidId' | translate }}</span>
                }
              </label>
              <h4>{{ 'QMC.UI.eightD.d1.members' | translate }}</h4>
              <div formArrayName="members">
                @for (member of teamForm.controls.members.controls; track member; let i = $index) {
                  <div class="inline-row" [formGroupName]="i">
                    <label class="field">
                      <span>{{ 'QMC.UI.eightD.d1.userId' | translate }}</span>
                      <input nz-input formControlName="user_id" maxlength="36" />
                    </label>
                    <label class="field">
                      <span>{{ 'QMC.UI.eightD.d1.role' | translate }}</span>
                      <input nz-input formControlName="role" maxlength="80" />
                    </label>
                    <button
                      nz-button
                      nzType="link"
                      nzDanger
                      type="button"
                      (click)="teamForm.controls.members.removeAt(i)"
                    >
                      {{ 'QMC.UI.common.remove' | translate }}
                    </button>
                  </div>
                }
              </div>
              <div class="inline-row">
                <button nz-button type="button" (click)="addMember()">
                  {{ 'QMC.UI.eightD.d1.addMember' | translate }}
                </button>
                <button
                  nz-button
                  nzType="primary"
                  type="submit"
                  data-test="save-d1"
                  [disabled]="teamForm.invalid || store.saving() || !active()"
                >
                  {{ 'QMC.UI.common.save' | translate }}
                </button>
              </div>
            </form>
          }
          @case (2) {
            <form
              class="stack"
              [formGroup]="problemForm"
              (ngSubmit)="saveDiscipline(2)"
              data-test="d2-form"
            >
              <p class="hint">{{ 'QMC.UI.eightD.d2.hint' | translate }}</p>
              <div class="form-grid">
                @for (field of problemFields; track field) {
                  <label class="field">
                    <span
                      >{{ 'QMC.UI.eightD.d2.' + field | translate }}
                      @if (field === 'what' || field === 'how_many') {
                        *
                      }
                    </span>
                    <textarea
                      nz-input
                      rows="2"
                      [formControlName]="field"
                      maxlength="2000"
                    ></textarea>
                  </label>
                }
              </div>
              <div class="inline-row">
                <button
                  nz-button
                  nzType="primary"
                  type="submit"
                  data-test="save-d2"
                  [disabled]="store.saving() || !active()"
                >
                  {{ 'QMC.UI.common.save' | translate }}
                </button>
              </div>
            </form>
          }
          @case (3) {
            <form
              class="stack"
              [formGroup]="containmentForm"
              (ngSubmit)="saveDiscipline(3)"
              data-test="d3-form"
            >
              <div formArrayName="actions">
                @for (
                  action of containmentForm.controls.actions.controls;
                  track action;
                  let i = $index
                ) {
                  <div class="characteristic" [formGroupName]="i">
                    <div class="form-grid">
                      <label class="field wide">
                        <span>{{ 'QMC.UI.eightD.d3.action' | translate }} *</span>
                        <input nz-input formControlName="description" maxlength="2000" />
                      </label>
                      <label class="field">
                        <span>{{ 'QMC.UI.eightD.d3.responsible' | translate }}</span>
                        <input nz-input formControlName="responsible_id" maxlength="36" />
                      </label>
                      <label class="field">
                        <span>{{ 'QMC.UI.common.dueDate' | translate }}</span>
                        <input nz-input type="date" formControlName="due_date" />
                      </label>
                      <label class="field">
                        <span>{{ 'QMC.UI.eightD.d3.done' | translate }}</span>
                        <nz-switch formControlName="done"></nz-switch>
                      </label>
                    </div>
                    <button
                      nz-button
                      nzType="link"
                      nzDanger
                      type="button"
                      (click)="containmentForm.controls.actions.removeAt(i)"
                    >
                      {{ 'QMC.UI.common.remove' | translate }}
                    </button>
                  </div>
                }
              </div>
              <div class="inline-row">
                <button nz-button type="button" (click)="addContainmentAction()">
                  {{ 'QMC.UI.eightD.d3.addAction' | translate }}
                </button>
                <label class="inline-row">
                  <nz-switch formControlName="effectiveness_verified"></nz-switch>
                  <span>{{ 'QMC.UI.eightD.d3.effectivenessVerified' | translate }}</span>
                </label>
                <label class="field">
                  <span>{{ 'QMC.UI.eightD.d3.verifiedAt' | translate }}</span>
                  <input nz-input type="date" formControlName="verified_at" />
                </label>
                <button
                  nz-button
                  nzType="primary"
                  type="submit"
                  data-test="save-d3"
                  [disabled]="containmentForm.invalid || store.saving() || !active()"
                >
                  {{ 'QMC.UI.common.save' | translate }}
                </button>
              </div>
            </form>
            <app-qmc-eight-d-actions
              [report]="report"
              [discipline]="3"
              defaultType="containment"
            ></app-qmc-eight-d-actions>
          }
          @case (4) {
            <form
              class="stack"
              [formGroup]="rootCauseForm"
              (ngSubmit)="saveDiscipline(4)"
              data-test="d4-form"
            >
              <h4>{{ 'QMC.UI.eightD.d4.whys' | translate }}</h4>
              <div formArrayName="why_chain">
                @for (why of rootCauseForm.controls.why_chain.controls; track why; let i = $index) {
                  <label class="field">
                    <span>{{ 'QMC.UI.eightD.d4.why' | translate }} {{ i + 1 }}</span>
                    <input nz-input [formControlName]="i" maxlength="1000" data-test="why" />
                  </label>
                }
              </div>
              <h4>{{ 'QMC.UI.eightD.d4.ishikawa' | translate }}</h4>
              <div class="form-grid" data-test="ishikawa">
                @for (category of ishikawaCategories; track category) {
                  <div class="panel">
                    <strong>{{ 'QMC.UI.ishikawa.' + category | translate }}</strong>
                    <div class="chip-list">
                      @for (cause of ishikawa()[category]; track $index) {
                        <nz-tag nzMode="closeable" (nzOnClose)="removeCause(category, $index)">{{
                          cause
                        }}</nz-tag>
                      }
                    </div>
                    <div class="inline-row">
                      <input
                        nz-input
                        [attr.aria-label]="'QMC.UI.ishikawa.' + category | translate"
                        [ngModel]="causeDraft()[category]"
                        [ngModelOptions]="{ standalone: true }"
                        (ngModelChange)="setCauseDraft(category, $event)"
                        (keydown.enter)="addCause(category); $event.preventDefault()"
                        maxlength="500"
                      />
                      <button nz-button type="button" (click)="addCause(category)">
                        {{ 'QMC.UI.common.add' | translate }}
                      </button>
                    </div>
                  </div>
                }
              </div>
              <label class="field">
                <span>{{ 'QMC.UI.eightD.d4.escapePoint' | translate }} *</span>
                <textarea
                  nz-input
                  rows="2"
                  formControlName="escape_point"
                  maxlength="2000"
                  data-test="escape-point"
                ></textarea>
              </label>
              <div class="inline-row">
                <button
                  nz-button
                  nzType="primary"
                  type="submit"
                  data-test="save-d4"
                  [disabled]="store.saving() || !active()"
                >
                  {{ 'QMC.UI.common.save' | translate }}
                </button>
              </div>
            </form>
          }
          @case (5) {
            <form
              class="stack"
              [formGroup]="notes5Form"
              (ngSubmit)="saveDiscipline(5)"
              data-test="d5-form"
            >
              <label class="field">
                <span>{{ 'QMC.UI.eightD.d5.notes' | translate }}</span>
                <textarea nz-input rows="3" formControlName="notes" maxlength="10000"></textarea>
              </label>
              <div class="inline-row">
                <button
                  nz-button
                  nzType="primary"
                  type="submit"
                  data-test="save-d5"
                  [disabled]="store.saving() || !active()"
                >
                  {{ 'QMC.UI.common.save' | translate }}
                </button>
              </div>
            </form>
            <app-qmc-eight-d-actions
              [report]="report"
              [discipline]="5"
              defaultType="corrective"
            ></app-qmc-eight-d-actions>
          }
          @case (6) {
            <form
              class="stack"
              [formGroup]="notes6Form"
              (ngSubmit)="saveDiscipline(6)"
              data-test="d6-form"
            >
              <label class="field">
                <span>{{ 'QMC.UI.eightD.d6.notes' | translate }}</span>
                <textarea nz-input rows="3" formControlName="notes" maxlength="10000"></textarea>
              </label>
              <div class="inline-row">
                <button
                  nz-button
                  nzType="primary"
                  type="submit"
                  data-test="save-d6"
                  [disabled]="store.saving() || !active()"
                >
                  {{ 'QMC.UI.common.save' | translate }}
                </button>
              </div>
            </form>
            <app-qmc-eight-d-actions
              [report]="report"
              [discipline]="6"
              defaultType="corrective"
            ></app-qmc-eight-d-actions>
          }
          @case (7) {
            <form
              class="stack"
              [formGroup]="preventionForm"
              (ngSubmit)="saveDiscipline(7)"
              data-test="d7-form"
            >
              <div formArrayName="items">
                @for (item of preventionForm.controls.items.controls; track item; let i = $index) {
                  <div class="characteristic" [formGroupName]="i">
                    <div class="form-grid">
                      <label class="field">
                        <span>{{ 'QMC.UI.eightD.d7.type' | translate }}</span>
                        <nz-select formControlName="type">
                          @for (type of preventionTypes; track type) {
                            <nz-option
                              [nzValue]="type"
                              [nzLabel]="'QMC.UI.prevention.' + type | translate"
                            ></nz-option>
                          }
                        </nz-select>
                      </label>
                      <label class="field wide">
                        <span>{{ 'QMC.UI.common.description' | translate }} *</span>
                        <input nz-input formControlName="description" maxlength="2000" />
                      </label>
                      <label class="field">
                        <span>{{ 'QMC.UI.eightD.d7.done' | translate }}</span>
                        <nz-switch formControlName="done"></nz-switch>
                      </label>
                    </div>
                    <button
                      nz-button
                      nzType="link"
                      nzDanger
                      type="button"
                      (click)="preventionForm.controls.items.removeAt(i)"
                    >
                      {{ 'QMC.UI.common.remove' | translate }}
                    </button>
                  </div>
                }
              </div>
              <div class="inline-row">
                <button
                  nz-button
                  type="button"
                  data-test="add-prevention"
                  (click)="addPreventionItem()"
                >
                  {{ 'QMC.UI.eightD.d7.addItem' | translate }}
                </button>
                <button
                  nz-button
                  nzType="primary"
                  type="submit"
                  data-test="save-d7"
                  [disabled]="preventionForm.invalid || store.saving() || !active()"
                >
                  {{ 'QMC.UI.common.save' | translate }}
                </button>
              </div>
            </form>
            <app-qmc-eight-d-actions
              [report]="report"
              [discipline]="7"
              defaultType="preventive"
            ></app-qmc-eight-d-actions>
          }
          @case (8) {
            <form
              class="stack"
              [formGroup]="recognitionForm"
              (ngSubmit)="saveDiscipline(8)"
              data-test="d8-form"
            >
              <label class="field">
                <span>{{ 'QMC.UI.eightD.d8.recognition' | translate }}</span>
                <textarea
                  nz-input
                  rows="3"
                  formControlName="recognition_notes"
                  maxlength="10000"
                ></textarea>
              </label>
              <div class="inline-row">
                <button
                  nz-button
                  type="submit"
                  data-test="save-d8"
                  [disabled]="store.saving() || !active()"
                >
                  {{ 'QMC.UI.common.save' | translate }}
                </button>
              </div>
            </form>

            <form
              class="panel stack section-title"
              [formGroup]="verifyForm"
              (ngSubmit)="verify()"
              data-test="verify-form"
            >
              <h4>{{ 'QMC.UI.eightD.d8.verifyTitle' | translate }}</h4>
              @if (report.effectiveness_result) {
                <p data-test="effectiveness-result">
                  {{ 'QMC.UI.effectiveness.' + report.effectiveness_result | translate }} -
                  {{ report.effectiveness_verified_at ?? '' }}
                </p>
              }
              <div class="form-grid">
                <label class="field">
                  <span>{{ 'QMC.UI.eightD.d8.result' | translate }} *</span>
                  <nz-select formControlName="result">
                    <nz-option
                      nzValue="effective"
                      [nzLabel]="'QMC.UI.effectiveness.effective' | translate"
                    ></nz-option>
                    <nz-option
                      nzValue="not_effective"
                      [nzLabel]="'QMC.UI.effectiveness.not_effective' | translate"
                    ></nz-option>
                  </nz-select>
                </label>
                <label class="field wide">
                  <span>{{ 'QMC.UI.eightD.d8.verifyNotes' | translate }}</span>
                  <textarea nz-input rows="2" formControlName="notes" maxlength="5000"></textarea>
                </label>
              </div>
              <div class="inline-row">
                <button
                  nz-button
                  type="submit"
                  data-test="verify"
                  [disabled]="verifyForm.invalid || store.saving() || !active()"
                >
                  {{ 'QMC.UI.eightD.d8.verify' | translate }}
                </button>
              </div>
            </form>

            <form
              class="panel stack section-title"
              [formGroup]="closeForm"
              (ngSubmit)="closeReport()"
              data-test="close-form"
            >
              <h4>{{ 'QMC.UI.eightD.d8.closeTitle' | translate }}</h4>
              @if (report.d8_closure?.signed_off_at) {
                <p>
                  {{ 'QMC.UI.eightD.d8.signedOff' | translate }}:
                  {{ report.d8_closure?.signed_off_at }}
                </p>
              }
              <div class="form-grid">
                <label class="field wide">
                  <span>{{ 'QMC.UI.eightD.d8.recognition' | translate }}</span>
                  <textarea
                    nz-input
                    rows="2"
                    formControlName="recognition_notes"
                    maxlength="10000"
                  ></textarea>
                </label>
                <label class="field wide">
                  <span>{{ 'QMC.UI.eightD.d8.closureNotes' | translate }}</span>
                  <textarea
                    nz-input
                    rows="2"
                    formControlName="closure_notes"
                    maxlength="5000"
                  ></textarea>
                </label>
              </div>
              <div class="inline-row">
                <button
                  nz-button
                  nzType="primary"
                  type="submit"
                  data-test="close"
                  [disabled]="store.saving() || !active()"
                >
                  {{ 'QMC.UI.eightD.d8.close' | translate }}
                </button>
              </div>
            </form>
          }
        }
      </nz-card>
    } @else {
      <!-- List -->
      @if (showCreate()) {
        <nz-card class="drawer-section" data-test="create-card">
          <form class="stack" [formGroup]="createForm" (ngSubmit)="create()">
            <div class="form-grid">
              <label class="field wide">
                <span>{{ 'QMC.UI.eightD.titleField' | translate }} *</span>
                <input nz-input formControlName="title" maxlength="250" data-test="create-title" />
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.eightD.origin' | translate }}</span>
                <nz-select formControlName="origin">
                  @for (origin of origins; track origin) {
                    <nz-option
                      [nzValue]="origin"
                      [nzLabel]="label('EIGHTD_ORIGIN', origin) | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.eightD.kind' | translate }}</span>
                <nz-select formControlName="kind">
                  @for (kind of kinds; track kind) {
                    <nz-option
                      [nzValue]="kind"
                      [nzLabel]="label('EIGHTD_KIND', kind) | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.eightD.leaderId' | translate }}</span>
                <input nz-input formControlName="leader_id" maxlength="36" />
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.common.targetDate' | translate }}</span>
                <input nz-input type="date" formControlName="target_date" />
              </label>
              <label class="field wide">
                <span>{{ 'QMC.UI.eightD.ncrIds' | translate }}</span>
                <input nz-input formControlName="ncr_ids" data-test="create-ncrs" />
                <span class="hint">{{ 'QMC.UI.eightD.ncrIdsHint' | translate }}</span>
              </label>
            </div>
            @if (createError() !== null) {
              <nz-alert
                data-test="create-error"
                nzType="error"
                nzShowIcon
                [nzMessage]="createError() || ('QMC.UI.common.error' | translate)"
              ></nz-alert>
            }
            <div class="inline-row">
              <button nz-button type="button" (click)="showCreate.set(false)">
                {{ 'QMC.UI.common.cancel' | translate }}
              </button>
              <button
                nz-button
                nzType="primary"
                type="submit"
                data-test="create"
                [disabled]="createForm.invalid || store.saving()"
              >
                {{ 'QMC.UI.eightD.create' | translate }}
              </button>
            </div>
          </form>
        </nz-card>
      }

      <div class="toolbar">
        <label class="field">
          <span>{{ 'QMC.UI.common.status' | translate }}</span>
          <nz-select
            nzAllowClear
            [ngModel]="store.filters().status ?? null"
            (ngModelChange)="store.applyFilters({ status: $event })"
            [nzPlaceHolder]="'QMC.UI.common.all' | translate"
          >
            @for (status of statuses; track status) {
              <nz-option
                [nzValue]="status"
                [nzLabel]="label('EIGHTD_STATUS', status) | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field">
          <span>{{ 'QMC.UI.eightD.kind' | translate }}</span>
          <nz-select
            nzAllowClear
            [ngModel]="store.filters().kind ?? null"
            (ngModelChange)="store.applyFilters({ kind: $event })"
            [nzPlaceHolder]="'QMC.UI.common.all' | translate"
          >
            @for (kind of kinds; track kind) {
              <nz-option
                [nzValue]="kind"
                [nzLabel]="label('EIGHTD_KIND', kind) | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field">
          <span>{{ 'QMC.UI.common.overdue' | translate }}</span>
          <nz-select
            nzAllowClear
            [ngModel]="store.filters().overdue ?? null"
            (ngModelChange)="store.applyFilters({ overdue: $event })"
            [nzPlaceHolder]="'QMC.UI.common.all' | translate"
          >
            <nz-option [nzValue]="true" [nzLabel]="'QMC.UI.common.yes' | translate"></nz-option>
          </nz-select>
        </label>
      </div>

      @if (store.error() !== null) {
        <nz-alert
          class="feedback"
          data-test="load-error"
          nzType="error"
          nzShowIcon
          [nzMessage]="store.error() || ('QMC.UI.common.error' | translate)"
        ></nz-alert>
      }

      <nz-card>
        <nz-table
          #table
          [nzData]="store.items()"
          [nzLoading]="store.loading()"
          nzSize="small"
          [nzFrontPagination]="false"
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          [nzPageSize]="25"
          (nzPageIndexChange)="onPageChange($event)"
        >
          <thead>
            <tr>
              <th>{{ 'QMC.UI.common.number' | translate }}</th>
              <th>{{ 'QMC.UI.eightD.titleField' | translate }}</th>
              <th>{{ 'QMC.UI.eightD.origin' | translate }}</th>
              <th>{{ 'QMC.UI.eightD.discipline' | translate }}</th>
              <th>{{ 'QMC.UI.common.status' | translate }}</th>
              <th>{{ 'QMC.UI.common.targetDate' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.id) {
              <tr>
                <td>{{ row.number }}</td>
                <td>{{ row.title }}</td>
                <td>{{ label('EIGHTD_ORIGIN', row.origin) | translate }}</td>
                <td>D{{ row.current_discipline }}</td>
                <td>
                  <nz-tag [nzColor]="statusColor(row.status)">{{
                    label('EIGHTD_STATUS', row.status) | translate
                  }}</nz-tag>
                </td>
                <td>
                  {{ row.target_date ?? '-' }}
                  @if (row.is_overdue) {
                    <nz-tag nzColor="red">{{ 'QMC.UI.common.overdue' | translate }}</nz-tag>
                  }
                </td>
                <td>
                  <button nz-button nzType="link" data-test="open-8d" (click)="openReport(row.id)">
                    {{ 'QMC.UI.common.open' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        @if (!store.loading() && store.items().length === 0 && store.error() === null) {
          <nz-empty
            data-test="empty"
            [nzNotFoundContent]="'QMC.UI.eightD.empty' | translate"
          ></nz-empty>
        }
      </nz-card>
    }
  `,
})
export class QmcEightDComponent implements OnInit {
  readonly store = inject(QmcEightDStore);
  private readonly notifier = inject(QmcNotifier);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly route = inject(ActivatedRoute);

  readonly disciplines = EIGHT_D_DISCIPLINES;
  readonly origins = QMC_EIGHT_D_ORIGINS;
  readonly kinds = QMC_EIGHT_D_KINDS;
  readonly statuses = QMC_EIGHT_D_STATUSES;
  readonly preventionTypes = QMC_PREVENTION_TYPES;
  readonly ishikawaCategories = QMC_ISHIKAWA_CATEGORIES;
  readonly problemFields = PROBLEM_FIELDS;
  readonly label = qmcLabel;

  readonly showCreate = signal(false);
  readonly createError = signal<string | null>(null);
  readonly workspaceError = signal<string | null>(null);
  /** Discipline shown in the workspace (the report may be further on). */
  readonly viewing = signal(1);
  readonly active = computed(() => isEightDActive(this.store.report()?.status));

  /** Ishikawa 6M: the causes of each category and the text being typed. */
  readonly ishikawa = signal<Record<QmcIshikawaCategory, string[]>>(emptyIshikawa());
  readonly causeDraft = signal<Record<QmcIshikawaCategory, string>>(emptyDrafts());

  readonly createForm = this.fb.group({
    title: ['', [Validators.maxLength(250)]],
    origin: ['ncr' as QmcEightDOrigin],
    kind: ['corrective' as QmcEightDKind],
    leader_id: ['', [Validators.pattern(UUID_PATTERN)]],
    target_date: [''],
    ncr_ids: [''],
  });

  readonly teamForm = this.fb.group({
    leader_id: ['', [Validators.required, Validators.pattern(/^[0-9a-fA-F-]{36}$/)]],
    members: this.fb.array<ReturnType<typeof memberGroup>>([]),
  });

  readonly problemForm = this.fb.group({
    who: [''],
    what: [''],
    where: [''],
    when: [''],
    why: [''],
    how: [''],
    how_many: [''],
  });

  readonly containmentForm = this.fb.group({
    actions: this.fb.array<ReturnType<typeof containmentGroup>>([]),
    effectiveness_verified: [false],
    verified_at: [''],
  });

  readonly rootCauseForm = this.fb.group({
    why_chain: this.fb.array<FormControl<string>>(
      Array.from({ length: WHY_LEVELS }, () => this.fb.control('')),
    ),
    escape_point: [''],
  });

  readonly notes5Form = this.fb.group({ notes: [''] });
  readonly notes6Form = this.fb.group({ notes: [''] });

  readonly preventionForm = this.fb.group({
    items: this.fb.array<ReturnType<typeof preventionGroup>>([]),
  });

  readonly recognitionForm = this.fb.group({ recognition_notes: [''] });
  readonly verifyForm = this.fb.group({
    result: ['effective' as 'effective' | 'not_effective', [Validators.required]],
    notes: [''],
  });
  readonly closeForm = this.fb.group({ recognition_notes: [''], closure_notes: [''] });

  constructor() {
    // The forms follow the report: every answer of the API (and the open of another report) refills them.
    effect(() => {
      const report = this.store.report();
      if (report) {
        this.fill(report);
      }
    });
  }

  ngOnInit(): void {
    void this.store.loadList();
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      void this.openReport(id);
    }
  }

  onPageChange(page: number): void {
    if (page === (this.store.meta()?.current_page ?? this.store.filters().page ?? 1)) {
      return;
    }
    void this.store.applyFilters({ page });
  }

  statusColor(status: string): string {
    return colorOf(EIGHT_D_STATUS_COLORS, status);
  }

  /** Status of a step: finished before the current discipline, in process on it. */
  stepStatus(n: number, report: QmcEightD): 'finish' | 'process' | 'wait' {
    const current = disciplineStepIndex(report.current_discipline) + 1;
    if (report.status === 'completed' || report.status === 'verified') {
      return 'finish';
    }
    return n < current ? 'finish' : n === current ? 'process' : 'wait';
  }

  view(discipline: number): void {
    this.viewing.set(discipline);
  }

  async openReport(id: string): Promise<void> {
    const outcome = await this.store.open(id);
    if (outcome.ok && outcome.data) {
      this.workspaceError.set(null);
      this.viewing.set(disciplineStepIndex(outcome.data.current_discipline) + 1);
    } else {
      this.notifier.outcome(outcome);
    }
  }

  back(): void {
    this.store.close();
    void this.store.loadList();
  }

  // --- Form groups ---

  addMember(): void {
    this.teamForm.controls.members.push(memberGroup(this.fb));
  }

  addContainmentAction(): void {
    this.containmentForm.controls.actions.push(containmentGroup(this.fb));
  }

  addPreventionItem(): void {
    this.preventionForm.controls.items.push(preventionGroup(this.fb));
  }

  // --- Ishikawa chips ---

  setCauseDraft(category: QmcIshikawaCategory, value: string): void {
    this.causeDraft.update((drafts) => ({ ...drafts, [category]: value }));
  }

  addCause(category: QmcIshikawaCategory): void {
    const text = (this.causeDraft()[category] ?? '').trim();
    if (text === '') {
      return;
    }
    this.ishikawa.update((current) => ({ ...current, [category]: [...current[category], text] }));
    this.setCauseDraft(category, '');
  }

  removeCause(category: QmcIshikawaCategory, index: number): void {
    this.ishikawa.update((current) => ({
      ...current,
      [category]: current[category].filter((_, position) => position !== index),
    }));
  }

  // --- Fill and save ---

  private fill(report: QmcEightD): void {
    this.teamForm.controls.leader_id.setValue(report.d1_team?.leader_id ?? report.leader_id ?? '');
    this.teamForm.controls.members.clear();
    for (const member of report.d1_team?.members ?? []) {
      this.teamForm.controls.members.push(memberGroup(this.fb, member.user_id, member.role ?? ''));
    }

    const problem = report.d2_problem ?? {};
    this.problemForm.reset({
      who: problem.who ?? '',
      what: problem.what ?? '',
      where: problem.where ?? '',
      when: problem.when ?? '',
      why: problem.why ?? '',
      how: problem.how ?? '',
      how_many: problem.how_many ?? '',
    });

    this.containmentForm.controls.actions.clear();
    for (const action of report.d3_containment?.actions ?? []) {
      this.containmentForm.controls.actions.push(
        containmentGroup(
          this.fb,
          action.description,
          action.responsible_id ?? '',
          action.due_date ?? '',
          action.done ?? false,
        ),
      );
    }
    this.containmentForm.patchValue({
      effectiveness_verified: report.d3_containment?.effectiveness_verified ?? false,
      verified_at: report.d3_containment?.verified_at ?? '',
    });

    const whys = report.d4_root_cause?.why_chain ?? [];
    this.rootCauseForm.controls.why_chain.controls.forEach((control, index) =>
      control.setValue(whys[index] ?? ''),
    );
    this.rootCauseForm.controls.escape_point.setValue(report.d4_root_cause?.escape_point ?? '');
    const ishikawa = emptyIshikawa();
    for (const category of QMC_ISHIKAWA_CATEGORIES) {
      ishikawa[category] = [...(report.d4_root_cause?.ishikawa?.[category] ?? [])];
    }
    this.ishikawa.set(ishikawa);

    this.notes5Form.setValue({ notes: report.d5_notes ?? '' });
    this.notes6Form.setValue({ notes: report.d6_notes ?? '' });

    this.preventionForm.controls.items.clear();
    for (const item of report.d7_prevention?.items ?? []) {
      this.preventionForm.controls.items.push(
        preventionGroup(this.fb, item.type, item.description, item.done ?? false),
      );
    }

    this.recognitionForm.setValue({
      recognition_notes: report.d8_closure?.recognition_notes ?? '',
    });
    this.closeForm.setValue({
      recognition_notes: report.d8_closure?.recognition_notes ?? '',
      closure_notes: report.d8_closure?.closure_notes ?? '',
    });
  }

  /** The body of the save of a discipline, as the API validates it for that discipline. */
  disciplinePayload(discipline: number): QmcDisciplinePayload {
    switch (discipline) {
      case 1: {
        const value = this.teamForm.getRawValue();
        return {
          leader_id: value.leader_id.trim(),
          members: value.members.map((member) => ({
            user_id: member.user_id.trim(),
            role: textOrNull(member.role),
          })),
        };
      }
      case 2: {
        const value = this.problemForm.getRawValue();
        return {
          who: textOrNull(value.who),
          what: textOrNull(value.what),
          where: textOrNull(value.where),
          when: textOrNull(value.when),
          why: textOrNull(value.why),
          how: textOrNull(value.how),
          how_many: textOrNull(value.how_many),
        };
      }
      case 3: {
        const value = this.containmentForm.getRawValue();
        return {
          actions: value.actions.map((action) => ({
            description: action.description.trim(),
            responsible_id: uuidOrNull(action.responsible_id),
            due_date: textOrNull(action.due_date),
            done: action.done,
          })),
          effectiveness_verified: value.effectiveness_verified,
          verified_at: textOrNull(value.verified_at),
        };
      }
      case 4: {
        const value = this.rootCauseForm.getRawValue();
        return {
          why_chain: value.why_chain.map((why) => why.trim()).filter((why) => why !== ''),
          ishikawa: { ...this.ishikawa() },
          escape_point: textOrNull(value.escape_point),
        };
      }
      case 5:
        return { notes: textOrNull(this.notes5Form.getRawValue().notes) };
      case 6:
        return { notes: textOrNull(this.notes6Form.getRawValue().notes) };
      case 7:
        return {
          items: this.preventionForm.getRawValue().items.map((item): QmcEightDPreventionItem => ({
            type: item.type,
            description: item.description.trim(),
            done: item.done,
          })),
        };
      default:
        return {
          recognition_notes: textOrNull(this.recognitionForm.getRawValue().recognition_notes),
        };
    }
  }

  async saveDiscipline(discipline: number): Promise<void> {
    const report = this.store.report();
    if (report === null) {
      return;
    }
    const outcome = await this.store.saveDiscipline(
      report.id,
      discipline,
      this.disciplinePayload(discipline),
    );
    this.workspaceError.set(outcome.ok ? null : outcome.error);
    this.notifier.outcome(outcome);
  }

  /** Moves the report to the next discipline; the API refuses while the current one is incomplete and says why. */
  async advance(): Promise<void> {
    const report = this.store.report();
    if (report === null) {
      return;
    }
    const outcome = await this.store.advance(report.id);
    this.workspaceError.set(outcome.ok ? null : outcome.error);
    if (this.notifier.outcome(outcome) && outcome.data) {
      this.viewing.set(disciplineStepIndex(outcome.data.current_discipline) + 1);
    }
  }

  async verify(): Promise<void> {
    const report = this.store.report();
    if (report === null || this.verifyForm.invalid) {
      return;
    }
    const value = this.verifyForm.getRawValue();
    const outcome = await this.store.verifyEffectiveness(report.id, {
      result: value.result,
      notes: textOrNull(value.notes),
    });
    this.workspaceError.set(outcome.ok ? null : outcome.error);
    this.notifier.outcome(outcome);
  }

  async closeReport(): Promise<void> {
    const report = this.store.report();
    if (report === null) {
      return;
    }
    const value = this.closeForm.getRawValue();
    const payload: QmcCloseEightDPayload = {
      recognition_notes: textOrNull(value.recognition_notes),
      closure_notes: textOrNull(value.closure_notes),
    };
    const outcome = await this.store.closeReport(report.id, payload);
    this.workspaceError.set(outcome.ok ? null : outcome.error);
    this.notifier.outcome(outcome);
  }

  async cancelReport(): Promise<void> {
    const report = this.store.report();
    if (report === null) {
      return;
    }
    const outcome = await this.store.cancel(report.id);
    this.workspaceError.set(outcome.ok ? null : outcome.error);
    this.notifier.outcome(outcome);
  }

  /** The body of the creation: the ids of the NCRs are typed separated by commas. */
  createPayload(): QmcEightDPayload {
    const value = this.createForm.getRawValue();
    const payload: QmcEightDPayload = {
      origin: value.origin,
      kind: value.kind,
      leader_id: uuidOrNull(value.leader_id),
      target_date: textOrNull(value.target_date),
    };
    const title = textOrNull(value.title);
    if (title !== null) {
      payload.title = title;
    }
    const ncrIds = splitList(value.ncr_ids).filter((id) => isUuid(id));
    if (ncrIds.length > 0) {
      payload.ncr_ids = ncrIds;
    }
    return payload;
  }

  async create(): Promise<void> {
    if (this.createForm.invalid) {
      return;
    }
    this.createError.set(null);
    const outcome = await this.store.create(this.createPayload());
    if (this.notifier.outcome(outcome) && outcome.data) {
      this.showCreate.set(false);
      this.viewing.set(1);
    } else {
      this.createError.set(outcome.error);
    }
  }
}

/** A member of the D1 team. */
function memberGroup(fb: NonNullableFormBuilder, userId = '', role = '') {
  return fb.group({
    user_id: [userId, [Validators.required, Validators.pattern(/^[0-9a-fA-F-]{36}$/)]],
    role: [role],
  });
}

/** A containment action of D3. */
function containmentGroup(
  fb: NonNullableFormBuilder,
  description = '',
  responsibleId = '',
  dueDate = '',
  done = false,
) {
  return fb.group({
    description: [description, [Validators.required, Validators.maxLength(2000)]],
    responsible_id: [responsibleId, [Validators.pattern(UUID_PATTERN)]],
    due_date: [dueDate],
    done: [done],
  });
}

/** A prevention item of D7. */
function preventionGroup(
  fb: NonNullableFormBuilder,
  type: QmcPreventionType = 'fmea',
  description = '',
  done = false,
) {
  return fb.group({
    type: [type as QmcPreventionType],
    description: [description, [Validators.required, Validators.maxLength(2000)]],
    done: [done],
  });
}

function emptyIshikawa(): Record<QmcIshikawaCategory, string[]> {
  return { man: [], machine: [], material: [], method: [], measurement: [], environment: [] };
}

function emptyDrafts(): Record<QmcIshikawaCategory, string> {
  return { man: '', machine: '', material: '', method: '', measurement: '', environment: '' };
}
