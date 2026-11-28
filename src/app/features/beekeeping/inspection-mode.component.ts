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
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { BeHive, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { BEEKEEPING_STYLES } from './beekeeping.styles';
import { BeekeepingStore } from './beekeeping.store';
import {
  alertColor,
  alertKey,
  BeOutcome,
  EMPTY_INSPECTION_FORM,
  inspectionFormFor,
  InspectionFormValue,
  inspectionPayloadOf,
  isInspectionFormValid,
  previewAlerts,
  stepValue,
} from './beekeeping.util';

type StepperField =
  | 'brood_frames'
  | 'store_frames'
  | 'supers_added'
  | 'supers_removed'
  | 'swarm_cells_found'
  | 'swarm_cells_destroyed';

type ToggleField = 'queen_seen' | 'eggs_present' | 'larvae_present' | 'capped_brood_present';

/**
 * Glove-friendly inspection mode (Mod 296): large high-contrast toggles for queen, eggs, larvae and capped brood, big
 * +/- steppers for frames, supers and swarm cells, and the alerts the figures would raise (swarming risk, queenless colony)
 * shown before saving. Records one hive or the same observations on every selected hive of an apiary.
 */
@Component({
  selector: 'app-bee-inspection-mode',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzTagModule,
  ],
  styles: [BEEKEEPING_STYLES],
  template: `
    <nz-modal
      [nzVisible]="visible()"
      [nzTitle]="'beekeeping.inspection.title' | translate"
      nzWidth="min(960px, 96vw)"
      [nzFooter]="footer"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <p>
          @for (hive of hives(); track hive.id) {
            <nz-tag nzColor="gold">{{ hive.code }}</nz-tag>
          }
        </p>
        @if (lockedHives().length > 0) {
          <nz-alert
            class="feedback"
            nzType="warning"
            nzShowIcon
            [nzMessage]="'beekeeping.inspection.lockedNote' | translate: { hives: lockedCodes() }"
          ></nz-alert>
        }
        @if (error(); as failure) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="failure.errorKey ?? '' | translate: failure.context"
            [nzDescription]="failure.detail ?? ''"
          ></nz-alert>
        }

        <div class="big-grid">
          @for (toggle of toggles; track toggle.field) {
            <button
              nz-button
              class="big-toggle"
              type="button"
              [nzType]="form()[toggle.field] ? 'primary' : 'default'"
              [attr.aria-pressed]="form()[toggle.field]"
              (click)="flip(toggle.field)"
            >
              {{ toggle.label | translate }}:
              {{
                (form()[toggle.field] ? 'beekeeping.common.yes' : 'beekeeping.common.no')
                  | translate
              }}
            </button>
          }
        </div>

        <div class="big-grid section">
          @for (stepper of steppers; track stepper.field) {
            <div>
              <span class="stat-label">{{ stepper.label | translate }}</span>
              <div class="big-stepper">
                <button
                  nz-button
                  type="button"
                  [attr.aria-label]="'beekeeping.inspection.decrease' | translate"
                  (click)="step(stepper.field, -1)"
                >
                  −
                </button>
                <strong>{{ form()[stepper.field] }}</strong>
                <button
                  nz-button
                  type="button"
                  [attr.aria-label]="'beekeeping.inspection.increase' | translate"
                  (click)="step(stepper.field, 1)"
                >
                  +
                </button>
              </div>
            </div>
          }
          <div>
            <span class="stat-label">{{ 'beekeeping.field.strength' | translate }}</span>
            <div class="big-stepper">
              <button nz-button type="button" (click)="strength(-1)">−</button>
              <strong>{{ form().strength_score }}</strong>
              <button nz-button type="button" (click)="strength(1)">+</button>
            </div>
          </div>
        </div>

        <div class="grid section">
          <label class="field" for="bee-in-weather">
            <span>{{ 'beekeeping.field.weather' | translate }}</span>
            <input
              nz-input
              id="bee-in-weather"
              [ngModel]="form().weather"
              (ngModelChange)="patch({ weather: $event })"
            />
          </label>
          <label class="field" for="bee-in-temp">
            <span>{{ 'beekeeping.field.temperature' | translate }}</span>
            <nz-input-number
              id="bee-in-temp"
              [nzMin]="-30"
              [nzMax]="50"
              [ngModel]="form().temperature_c"
              (ngModelChange)="patch({ temperature_c: $event })"
            />
          </label>
          <label class="field" for="bee-in-feeding">
            <span>{{ 'beekeeping.field.feedingType' | translate }}</span>
            <nz-select
              nzId="bee-in-feeding"
              nzAllowClear
              [ngModel]="form().feeding_type"
              (ngModelChange)="patch({ feeding_type: $event ?? null })"
            >
              <nz-option
                nzValue="syrup"
                [nzLabel]="'beekeeping.feedingType.syrup' | translate"
              ></nz-option>
              <nz-option
                nzValue="candy"
                [nzLabel]="'beekeeping.feedingType.candy' | translate"
              ></nz-option>
            </nz-select>
          </label>
          @if (form().feeding_type) {
            <label class="field" for="bee-in-feed-kg">
              <span>{{ 'beekeeping.field.feedingKg' | translate }}</span>
              <nz-input-number
                id="bee-in-feed-kg"
                [nzMin]="0"
                [nzMax]="50"
                [nzStep]="0.5"
                [ngModel]="form().feeding_kg"
                (ngModelChange)="patch({ feeding_kg: $event })"
              />
            </label>
          }
          <label class="field wide" for="bee-in-notes">
            <span>{{ 'beekeeping.field.observations' | translate }}</span>
            <textarea
              nz-input
              id="bee-in-notes"
              rows="2"
              [ngModel]="form().observations"
              (ngModelChange)="patch({ observations: $event })"
            ></textarea>
          </label>
        </div>

        @if (preview().length > 0) {
          <div class="section">
            <strong>{{ 'beekeeping.inspection.alertsPreview' | translate }}</strong>
            @for (code of preview(); track code) {
              <nz-tag [nzColor]="alertColor(code)">{{ alertKey(code) | translate }}</nz-tag>
            }
          </div>
        }
      </ng-container>
      <ng-template #footer>
        <button nz-button nzSize="large" type="button" (click)="closed.emit()">
          {{ 'beekeeping.action.cancel' | translate }}
        </button>
        <button
          nz-button
          nzSize="large"
          nzType="primary"
          type="button"
          [disabled]="!valid() || store.saving()"
          [nzLoading]="store.saving()"
          (click)="save()"
        >
          {{ 'beekeeping.inspection.save' | translate }}
        </button>
      </ng-template>
    </nz-modal>
  `,
})
export class InspectionModeComponent {
  readonly visible = input(false);
  readonly hives = input<readonly BeHive[]>([]);
  readonly closed = output<void>();

  readonly store = inject(BeekeepingStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  readonly form = signal<InspectionFormValue>({ ...EMPTY_INSPECTION_FORM });
  readonly error = signal<BeOutcome | null>(null);
  readonly valid = computed(() => this.hives().length > 0 && isInspectionFormValid(this.form()));
  readonly lockedHives = computed(() =>
    this.hives().filter((hive) => hive.withdrawal_lock !== null),
  );
  readonly lockedCodes = computed(() =>
    this.lockedHives()
      .map((hive) => hive.code)
      .join(', '),
  );
  /** Alerts the observations would raise, judged on the hive with the fewest supers. */
  readonly preview = computed(() => {
    const supers = this.hives().map((hive) => hive.supers_count);
    return previewAlerts(this.form(), supers.length > 0 ? Math.min(...supers) : 0);
  });

  readonly alertColor = alertColor;
  readonly alertKey = alertKey;

  readonly toggles: { field: ToggleField; label: string }[] = [
    { field: 'queen_seen', label: 'beekeeping.field.queenSeen' },
    { field: 'eggs_present', label: 'beekeeping.field.eggs' },
    { field: 'larvae_present', label: 'beekeeping.field.larvae' },
    { field: 'capped_brood_present', label: 'beekeeping.field.cappedBrood' },
  ];

  readonly steppers: { field: StepperField; label: string }[] = [
    { field: 'brood_frames', label: 'beekeeping.field.broodFrames' },
    { field: 'store_frames', label: 'beekeeping.field.storeFrames' },
    { field: 'supers_added', label: 'beekeeping.field.supersAdded' },
    { field: 'supers_removed', label: 'beekeeping.field.supersRemoved' },
    { field: 'swarm_cells_found', label: 'beekeeping.field.swarmCellsFound' },
    { field: 'swarm_cells_destroyed', label: 'beekeeping.field.swarmCellsDestroyed' },
  ];

  constructor() {
    effect(() => {
      const visible = this.visible();
      const hives = this.hives();
      untracked(() => {
        if (visible) {
          this.error.set(null);
          this.form.set(
            hives.length === 1 ? inspectionFormFor(hives[0]) : { ...EMPTY_INSPECTION_FORM },
          );
        }
      });
    });
  }

  patch(change: Partial<InspectionFormValue>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  flip(field: ToggleField): void {
    this.form.update((form) => ({ ...form, [field]: !form[field] }));
  }

  step(field: StepperField, delta: number): void {
    const max = field === 'supers_added' || field === 'supers_removed' ? 12 : 40;
    this.form.update((form) => ({ ...form, [field]: stepValue(form[field], delta, 0, max) }));
  }

  strength(delta: number): void {
    this.form.update((form) => ({
      ...form,
      strength_score: stepValue(form.strength_score, delta, 1, 5),
    }));
  }

  async save(): Promise<void> {
    const hives = this.hives();
    if (!this.valid()) {
      return;
    }
    const payload = inspectionPayloadOf(this.form());
    const result =
      hives.length === 1
        ? await this.store.inspect(hives[0].id, payload)
        : await this.store.inspectMany(
            hives[0].apiary_id,
            hives.map((hive) => hive.id),
            payload,
          );

    if (result.ok) {
      this.message.success(this.i18n.instant('beekeeping.message.inspectionSaved'));
      this.closed.emit();
    } else {
      this.error.set(result);
    }
  }
}
