import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import {
  MSP_PENALTY_TYPES,
  MSP_PRIORITIES,
  MspPriority,
  MspSlaMatrix,
  MspSlaMatrixPayload,
  MspSlaTier,
} from '@core';
import { TranslatePipe } from '@shared';
import { blankToNull, MspFeedback, toNumber } from './msp.util';

/** Ticket statuses that pause the SLA clock (the ticket waits for somebody else). */
export const PAUSE_STATUS_OPTIONS = ['pending_customer', 'waiting_third_party', 'on_hold'] as const;

/** What the matrix form holds. */
export interface MspMatrixDraft {
  code: string;
  name: string;
  description: string;
  uses_business_hours: boolean;
  warning_percent: number | null;
  pause_statuses: string[];
  penalty_cap_percent: number | null;
  is_default: boolean;
  is_active: boolean;
  tiers: MspSlaTier[];
}

export function blankTier(priority: MspPriority): MspSlaTier {
  const targets: Record<MspPriority, [number, number]> = {
    P1: [15, 240],
    P2: [60, 480],
    P3: [240, 1440],
    P4: [480, 4320],
  };
  return {
    priority,
    frt_minutes: targets[priority][0],
    resolution_minutes: targets[priority][1],
    penalty_type: 'none',
    penalty_value: 0,
  };
}

export function blankMatrix(): MspMatrixDraft {
  return {
    code: '',
    name: '',
    description: '',
    uses_business_hours: true,
    warning_percent: 80,
    pause_statuses: ['pending_customer'],
    penalty_cap_percent: null,
    is_default: false,
    is_active: true,
    tiers: MSP_PRIORITIES.map(blankTier),
  };
}

export function draftOfMatrix(matrix: MspSlaMatrix | null): MspMatrixDraft {
  if (matrix === null) {
    return blankMatrix();
  }
  return {
    code: matrix.code,
    name: matrix.name,
    description: matrix.description ?? '',
    uses_business_hours: matrix.uses_business_hours,
    warning_percent: matrix.warning_percent,
    pause_statuses: [...matrix.pause_statuses],
    penalty_cap_percent: matrix.penalty_cap_percent,
    is_default: matrix.is_default,
    is_active: matrix.is_active,
    // The API always stores the four tiers: a missing one starts from the defaults.
    tiers: MSP_PRIORITIES.map(
      (priority) => matrix.tiers.find((tier) => tier.priority === priority) ?? blankTier(priority),
    ),
  };
}

/** Translation keys of the fields the draft still lacks. */
export function matrixErrors(draft: MspMatrixDraft): string[] {
  const missing: string[] = [];
  if (draft.code.trim() === '') {
    missing.push('MSP.UI.sla.code');
  }
  if (draft.name.trim() === '') {
    missing.push('MSP.UI.sla.name');
  }
  if (draft.tiers.some((tier) => tier.frt_minutes <= 0 || tier.resolution_minutes <= 0)) {
    missing.push('MSP.UI.sla.targets');
  }
  return missing;
}

export function matrixPayloadOf(draft: MspMatrixDraft): MspSlaMatrixPayload {
  return {
    code: draft.code.trim(),
    name: draft.name.trim(),
    description: blankToNull(draft.description),
    uses_business_hours: draft.uses_business_hours,
    warning_percent: toNumber(draft.warning_percent),
    pause_statuses: [...draft.pause_statuses],
    penalty_cap_percent: draft.penalty_cap_percent,
    is_default: draft.is_default,
    is_active: draft.is_active,
    tiers: draft.tiers.map((tier) => ({
      ...tier,
      penalty_value: tier.penalty_type === 'none' ? 0 : tier.penalty_value,
    })),
  };
}

/** Create and edit drawer of an SLA matrix: first response and resolution targets with the penalty of each priority. */
@Component({
  selector: 'app-msp-sla-matrix-drawer',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    TranslatePipe,
  ],
  styleUrl: './msp.scss',
  template: `
    <nz-drawer
      nzPlacement="right"
      [nzWidth]="640"
      [nzVisible]="open()"
      [nzTitle]="(matrix() === null ? 'MSP.UI.sla.newMatrix' : 'MSP.UI.sla.editMatrix') | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (feedback(); as f) {
          <nz-alert
            class="feedback"
            data-test="matrix-error"
            [nzType]="f.type"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate: f.params)"
          ></nz-alert>
        }
        @if (showErrors() && errors().length > 0) {
          <nz-alert
            class="feedback"
            data-test="matrix-required"
            nzType="error"
            nzShowIcon
            [nzMessage]="'MSP.UI.contract.requiredFields' | translate"
          ></nz-alert>
          <ul class="error">
            @for (key of errors(); track key) {
              <li>{{ key | translate }}</li>
            }
          </ul>
        }

        <div class="form-grid">
          <label class="field" for="msp-matrix-code">
            <span>{{ 'MSP.UI.sla.code' | translate }} *</span>
            <input
              nz-input
              id="msp-matrix-code"
              data-test="matrix-code"
              maxlength="40"
              [ngModel]="draft().code"
              (ngModelChange)="patch({ code: $event })"
            />
          </label>
          <label class="field" for="msp-matrix-name">
            <span>{{ 'MSP.UI.sla.name' | translate }} *</span>
            <input
              nz-input
              id="msp-matrix-name"
              data-test="matrix-name"
              maxlength="120"
              [ngModel]="draft().name"
              (ngModelChange)="patch({ name: $event })"
            />
          </label>
          <label class="field wide" for="msp-matrix-description">
            <span>{{ 'MSP.UI.field.description' | translate }}</span>
            <textarea
              nz-input
              id="msp-matrix-description"
              rows="2"
              [ngModel]="draft().description"
              (ngModelChange)="patch({ description: $event })"
            ></textarea>
          </label>
          <label class="field" for="msp-matrix-business">
            <span>{{ 'MSP.UI.sla.businessHours' | translate }}</span>
            <nz-switch
              nzId="msp-matrix-business"
              [ngModel]="draft().uses_business_hours"
              (ngModelChange)="patch({ uses_business_hours: $event })"
            ></nz-switch>
          </label>
          <label class="field" for="msp-matrix-warning">
            <span>{{ 'MSP.UI.sla.warningPercent' | translate }}</span>
            <nz-input-number
              nzId="msp-matrix-warning"
              [nzMin]="1"
              [nzMax]="100"
              [ngModel]="draft().warning_percent"
              (ngModelChange)="patch({ warning_percent: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="msp-matrix-cap">
            <span>{{ 'MSP.UI.sla.penaltyCap' | translate }}</span>
            <nz-input-number
              nzId="msp-matrix-cap"
              [nzMin]="0"
              [nzMax]="100"
              [ngModel]="draft().penalty_cap_percent"
              (ngModelChange)="patch({ penalty_cap_percent: $event })"
            ></nz-input-number>
          </label>
          <label class="field wide" for="msp-matrix-pause">
            <span>{{ 'MSP.UI.sla.pauseStatuses' | translate }}</span>
            <nz-select
              nzMode="tags"
              nzId="msp-matrix-pause"
              data-test="matrix-pause"
              [ngModel]="draft().pause_statuses"
              (ngModelChange)="patch({ pause_statuses: $event })"
            >
              @for (status of pauseOptions; track status) {
                <nz-option
                  [nzValue]="status"
                  [nzLabel]="'MSP.UI.sla.pause.' + status | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="msp-matrix-default">
            <span>{{ 'MSP.UI.sla.isDefault' | translate }}</span>
            <nz-switch
              nzId="msp-matrix-default"
              [ngModel]="draft().is_default"
              (ngModelChange)="patch({ is_default: $event })"
            ></nz-switch>
          </label>
          <label class="field" for="msp-matrix-active">
            <span>{{ 'MSP.UI.sla.isActive' | translate }}</span>
            <nz-switch
              nzId="msp-matrix-active"
              [ngModel]="draft().is_active"
              (ngModelChange)="patch({ is_active: $event })"
            ></nz-switch>
          </label>
        </div>

        <h4 class="section-title">{{ 'MSP.UI.sla.tiers' | translate }}</h4>
        @for (tier of draft().tiers; track tier.priority; let index = $index) {
          <div class="tier-card" data-test="tier-card">
            <strong>{{ 'MSP.V.priority.' + tier.priority | translate }}</strong>
            <div class="form-grid">
              <label class="field" [for]="'msp-tier-frt-' + tier.priority">
                <span>{{ 'MSP.UI.sla.frtMinutes' | translate }}</span>
                <nz-input-number
                  [nzId]="'msp-tier-frt-' + tier.priority"
                  [nzMin]="1"
                  [nzStep]="5"
                  [ngModel]="tier.frt_minutes"
                  (ngModelChange)="patchTier(index, { frt_minutes: $event ?? 0 })"
                ></nz-input-number>
              </label>
              <label class="field" [for]="'msp-tier-res-' + tier.priority">
                <span>{{ 'MSP.UI.sla.resolutionMinutes' | translate }}</span>
                <nz-input-number
                  [nzId]="'msp-tier-res-' + tier.priority"
                  [nzMin]="1"
                  [nzStep]="30"
                  [ngModel]="tier.resolution_minutes"
                  (ngModelChange)="patchTier(index, { resolution_minutes: $event ?? 0 })"
                ></nz-input-number>
              </label>
              <label class="field" [for]="'msp-tier-penalty-' + tier.priority">
                <span>{{ 'MSP.UI.sla.penaltyType' | translate }}</span>
                <nz-select
                  [nzId]="'msp-tier-penalty-' + tier.priority"
                  [ngModel]="tier.penalty_type"
                  (ngModelChange)="patchTier(index, { penalty_type: $event })"
                >
                  @for (type of penaltyTypes; track type) {
                    <nz-option
                      [nzValue]="type"
                      [nzLabel]="'MSP.V.penalty_type.' + type | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              @if (tier.penalty_type !== 'none') {
                <label class="field" [for]="'msp-tier-value-' + tier.priority">
                  <span>{{ 'MSP.UI.sla.penaltyValue' | translate }}</span>
                  <nz-input-number
                    [nzId]="'msp-tier-value-' + tier.priority"
                    [nzMin]="0"
                    [nzPrecision]="2"
                    [ngModel]="tier.penalty_value"
                    (ngModelChange)="patchTier(index, { penalty_value: $event ?? 0 })"
                  ></nz-input-number>
                </label>
              }
            </div>
          </div>
        }

        <div class="toolbar section-title">
          <button
            nz-button
            nzType="primary"
            data-test="matrix-save"
            [nzLoading]="saving()"
            (click)="submit()"
          >
            {{ 'MSP.UI.action.save' | translate }}
          </button>
          <button nz-button (click)="closed.emit()">
            {{ 'MSP.UI.action.cancel' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
})
export class MspSlaMatrixDrawerComponent {
  readonly open = input(false);
  readonly matrix = input<MspSlaMatrix | null>(null);
  readonly saving = input(false);
  readonly feedback = input<MspFeedback | null>(null);
  readonly save = output<MspSlaMatrixPayload>();
  readonly closed = output<void>();

  protected readonly penaltyTypes = MSP_PENALTY_TYPES;
  protected readonly pauseOptions = PAUSE_STATUS_OPTIONS;
  protected readonly draft = signal<MspMatrixDraft>(blankMatrix());
  protected readonly showErrors = signal(false);
  protected readonly errors = computed(() => matrixErrors(this.draft()));

  constructor() {
    effect(() => {
      const matrix = this.matrix();
      if (this.open()) {
        untracked(() => {
          this.draft.set(draftOfMatrix(matrix));
          this.showErrors.set(false);
        });
      }
    });
  }

  protected patch(change: Partial<MspMatrixDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  protected patchTier(index: number, change: Partial<MspSlaTier>): void {
    this.draft.update((draft) => ({
      ...draft,
      tiers: draft.tiers.map((tier, position) =>
        position === index ? { ...tier, ...change } : tier,
      ),
    }));
  }

  protected submit(): void {
    if (this.errors().length > 0) {
      this.showErrors.set(true);
      return;
    }
    this.save.emit(matrixPayloadOf(this.draft()));
  }
}
