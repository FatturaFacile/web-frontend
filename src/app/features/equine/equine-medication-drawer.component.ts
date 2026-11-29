import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { EQ_ROUTES, EqLot, EqMedicationPreviewPayload, EqRoute } from '@core';
import { TranslatePipe } from '@shared';
import { EquineClinicalStore, EquineLookupStore } from './equine.stores';
import {
  blankToNull,
  EqFeedback,
  feedbackOf,
  localToIso,
  toLocalDateTime,
  todayIso,
} from './equine.util';

/** Milliseconds the form waits after the last change before it asks the API for the live preview. */
export const PREVIEW_DEBOUNCE_MS = 300;

/** Lots that can serve a substance: the same substance, not expired and with volume left. */
export function usableLots(
  lots: readonly EqLot[],
  substanceCode: string | null,
  today: string,
): EqLot[] {
  return lots.filter(
    (lot) =>
      lot.substance_code === substanceCode &&
      lot.expires_on >= today &&
      Number.parseFloat(lot.ml_remaining) > 0,
  );
}

/**
 * Medication administration: pick the horse, the substance of the catalog, the route, the dose and a clinic or van lot. While the
 * form changes it asks the API (debounced) what the administration would do: the DPA block for horses that may enter the food chain,
 * the withdrawal and the FEI competition clearance date, the passport annotation, and the REV (IT) or OMedV (CH) channel.
 */
@Component({
  selector: 'app-equine-medication-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './equine.scss',
  template: `
    <nz-drawer
      nzPlacement="right"
      [nzWidth]="560"
      [nzVisible]="open()"
      [nzTitle]="'EQUINE.UI.medication.title' | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (feedback(); as f) {
          <nz-alert
            class="feedback"
            data-test="medication-feedback"
            [nzType]="f.type"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate)"
          ></nz-alert>
        }

        <div class="form-grid single">
          <label class="field" for="eq-med-dossier">
            <span>{{ 'EQUINE.UI.field.horse' | translate }} *</span>
            <nz-select
              nzShowSearch
              nzId="eq-med-dossier"
              data-test="med-dossier"
              [ngModel]="dossierId()"
              (ngModelChange)="dossierId.set($event ?? null)"
            >
              @for (dossier of lookup.dossiers(); track dossier.id) {
                <nz-option [nzValue]="dossier.id" [nzLabel]="dossier.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-med-substance">
            <span>{{ 'EQUINE.UI.field.substance' | translate }} *</span>
            <nz-select
              nzShowSearch
              nzId="eq-med-substance"
              data-test="med-substance"
              [ngModel]="substanceCode()"
              (ngModelChange)="setSubstance($event ?? null)"
            >
              @for (substance of lookup.substances(); track substance.code) {
                <nz-option
                  [nzValue]="substance.code"
                  [nzLabel]="'EQUINE.SUBSTANCE.' + substance.code | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-med-route">
            <span>{{ 'EQUINE.UI.field.route' | translate }} *</span>
            <nz-select
              nzId="eq-med-route"
              [ngModel]="route()"
              (ngModelChange)="route.set($event ?? null)"
            >
              @for (option of routes; track option) {
                <nz-option
                  [nzValue]="option"
                  [nzLabel]="'EQUINE.V.' + option | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-med-dose">
            <span>{{ 'EQUINE.UI.field.doseMl' | translate }} *</span>
            <nz-input-number
              nzId="eq-med-dose"
              data-test="med-dose"
              [nzMin]="0"
              [nzStep]="0.5"
              [ngModel]="doseMl()"
              (ngModelChange)="doseMl.set($event)"
            ></nz-input-number>
          </label>
          <label class="field" for="eq-med-at">
            <span>{{ 'EQUINE.UI.field.administeredAt' | translate }} *</span>
            <input
              nz-input
              id="eq-med-at"
              type="datetime-local"
              [ngModel]="administeredAt()"
              (ngModelChange)="administeredAt.set($event)"
            />
          </label>
          <label class="field" for="eq-med-lot">
            <span>{{ 'EQUINE.UI.field.lot' | translate }} *</span>
            <nz-select
              nzId="eq-med-lot"
              data-test="med-lot"
              [ngModel]="lotId()"
              (ngModelChange)="lotId.set($event ?? null)"
            >
              @for (lot of lots(); track lot.id) {
                <nz-option
                  [nzValue]="lot.id"
                  [nzLabel]="
                    lot.lot_code + ' · ' + lot.location_label + ' · ' + lot.ml_remaining + ' ml'
                  "
                ></nz-option>
              }
            </nz-select>
            @if (substanceCode() !== null && lots().length === 0) {
              <small class="error" data-test="no-lot">{{
                'EQUINE.UI.medication.noLot' | translate
              }}</small>
            }
          </label>
          <label class="field" for="eq-med-note">
            <span>{{ 'EQUINE.UI.field.prescriptionNote' | translate }}</span>
            <input
              nz-input
              id="eq-med-note"
              [ngModel]="note()"
              (ngModelChange)="note.set($event)"
            />
          </label>
        </div>

        <h4 class="section-title">{{ 'EQUINE.UI.medication.previewTitle' | translate }}</h4>
        <nz-spin [nzSpinning]="clinical.previewing()">
          @if (clinical.previewError(); as problem) {
            <nz-alert
              class="feedback"
              data-test="preview-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="problem.message ?? ('EQUINE.UI.error.unknown' | translate)"
            ></nz-alert>
          }
          @if (clinical.preview(); as preview) {
            @if (!preview.allowed) {
              <nz-alert
                class="feedback"
                data-test="dpa-block"
                nzType="error"
                nzShowIcon
                [nzMessage]="'EQUINE.UI.medication.dpaBlock' | translate"
                [nzDescription]="
                  preview.blocked_reason_code
                    ? ('EQUINE.ERR.' + preview.blocked_reason_code | translate)
                    : ''
                "
              ></nz-alert>
            }
            @if (preview.requires_passport_endorsement) {
              <nz-alert
                class="feedback"
                data-test="passport-warning"
                nzType="warning"
                nzShowIcon
                [nzMessage]="'EQUINE.UI.medication.passportWarning' | translate"
              ></nz-alert>
            }
            @if (preview.essential_withdrawal_days !== null) {
              <nz-alert
                class="feedback"
                data-test="essential-warning"
                nzType="warning"
                nzShowIcon
                [nzMessage]="
                  'EQUINE.UI.medication.essentialWarning'
                    | translate: { days: preview.essential_withdrawal_days }
                "
              ></nz-alert>
            }
            @for (warning of preview.warnings; track warning) {
              <nz-alert
                class="feedback"
                data-test="preview-warning"
                nzType="warning"
                nzShowIcon
                [nzMessage]="'EQUINE.MSG.' + warning | translate"
              ></nz-alert>
            }
            <nz-descriptions nzBordered nzSize="small" [nzColumn]="1" data-test="preview">
              <nz-descriptions-item [nzTitle]="'EQUINE.UI.medication.withdrawalHours' | translate">
                {{ preview.withdrawal_hours }}
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'EQUINE.UI.medication.detectionHours' | translate">
                {{ preview.detection_hours }}
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'EQUINE.UI.medication.feiClearance' | translate">
                {{ preview.fei_antidoping_clearance_at | date: 'medium' }}
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'EQUINE.UI.medication.revChannel' | translate">
                @if (preview.rev_channel; as channel) {
                  <nz-tag data-test="rev-channel" nzColor="blue">{{
                    'EQUINE.V.' + channel | translate
                  }}</nz-tag>
                } @else {
                  —
                }
              </nz-descriptions-item>
            </nz-descriptions>
          } @else if (!clinical.previewError()) {
            <p class="hint">{{ 'EQUINE.UI.medication.previewHint' | translate }}</p>
          }
        </nz-spin>

        <div class="toolbar section-title">
          <span class="spacer"></span>
          <button nz-button type="button" (click)="closed.emit()">
            {{ 'EQUINE.UI.action.cancel' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="administer"
            [disabled]="!canSubmit()"
            [nzLoading]="saving()"
            (click)="submit()"
          >
            {{ 'EQUINE.UI.medication.administer' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
})
export class EquineMedicationDrawerComponent {
  protected readonly clinical = inject(EquineClinicalStore);
  protected readonly lookup = inject(EquineLookupStore);

  readonly open = input(false);
  /** Horse preselected when the drawer opens. */
  readonly presetDossierId = input<string | null>(null);
  /** Visit the administration belongs to, when started from a visit. */
  readonly visitId = input<string | null>(null);
  readonly closed = output<void>();
  readonly saved = output<void>();

  protected readonly routes = EQ_ROUTES;
  protected readonly dossierId = signal<string | null>(null);
  protected readonly substanceCode = signal<string | null>(null);
  protected readonly route = signal<EqRoute | null>(null);
  protected readonly doseMl = signal<number | null>(null);
  protected readonly administeredAt = signal(toLocalDateTime());
  protected readonly lotId = signal<string | null>(null);
  protected readonly note = signal('');
  protected readonly saving = signal(false);
  protected readonly feedback = signal<EqFeedback | null>(null);

  protected readonly lots = computed(() =>
    usableLots(this.clinical.lots(), this.substanceCode(), todayIso()),
  );

  /** The question for the live preview, null while the form is incomplete. */
  protected readonly request = computed<EqMedicationPreviewPayload | null>(() => {
    const dossierId = this.dossierId();
    const substance = this.substanceCode();
    const route = this.route();
    const dose = this.doseMl();
    const administeredAt = localToIso(this.administeredAt());
    if (
      !dossierId ||
      !substance ||
      !route ||
      dose === null ||
      dose <= 0 ||
      administeredAt === null
    ) {
      return null;
    }
    return {
      dossier_id: dossierId,
      substance_code: substance,
      route,
      dose_ml: dose,
      administered_at: administeredAt,
    };
  });

  protected readonly canSubmit = computed(
    () =>
      this.request() !== null &&
      this.lotId() !== null &&
      this.clinical.preview()?.allowed === true &&
      !this.clinical.previewing() &&
      !this.saving(),
  );

  constructor() {
    // Opening the drawer starts a fresh form on the preset horse.
    effect(() => {
      if (this.open()) {
        const preset = this.presetDossierId();
        untracked(() => this.reset(preset));
      }
    });

    // Debounced call of the preview: a change within the delay cancels the pending call.
    effect((onCleanup) => {
      const request = this.request();
      if (!this.open() || request === null) {
        untracked(() => this.clinical.clearPreview());
        return;
      }
      const timer = setTimeout(
        () => void this.clinical.previewMedication(request),
        PREVIEW_DEBOUNCE_MS,
      );
      onCleanup(() => clearTimeout(timer));
    });
  }

  protected setSubstance(code: string | null): void {
    this.substanceCode.set(code);
    this.lotId.set(null);
  }

  protected async submit(): Promise<void> {
    const request = this.request();
    const lotId = this.lotId();
    if (request === null || lotId === null) {
      return;
    }
    this.saving.set(true);
    const outcome = await this.clinical.administer({
      dossier_id: request.dossier_id,
      visit_id: this.visitId(),
      substance_code: request.substance_code,
      route: request.route,
      dose_ml: request.dose_ml,
      lot_id: lotId,
      administered_at: request.administered_at,
      prescription_note: blankToNull(this.note()),
    });
    this.saving.set(false);
    this.feedback.set(feedbackOf(outcome, 'EQUINE.UI.msg.medicationSaved'));
    if (outcome.ok) {
      this.saved.emit();
      this.closed.emit();
    }
  }

  private reset(dossierId: string | null): void {
    this.dossierId.set(dossierId);
    this.substanceCode.set(null);
    this.route.set(null);
    this.doseMl.set(null);
    this.administeredAt.set(toLocalDateTime());
    this.lotId.set(null);
    this.note.set('');
    this.feedback.set(null);
    this.clinical.clearPreview();
  }
}
