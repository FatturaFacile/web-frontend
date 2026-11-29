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
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  EQ_EXERCISE_MODES,
  EQ_LARYNGEAL_GRADES,
  EQ_LIMBS,
  EQ_PPE_STAGE_KEYS,
  EQ_SUITABILITIES,
  EqLaryngealGrade,
  EqLimb,
  EqPpeExercise,
  EqPpeGait,
  EqPpeMovement,
  EqPpePayload,
  EqPpeRest,
  EqPpeStageKey,
  EqPpeStages,
  EqSuitability,
  EqVisit,
} from '@core';
import { TranslatePipe } from '@shared';
import { EquineContactSelectComponent } from './equine-contact-select.component';
import { EquineClinicalStore, EquineLookupStore } from './equine.stores';
import {
  blankToNull,
  EqFeedback,
  emptyExercise,
  emptyMovement,
  emptyRest,
  feedbackOf,
  firstOpenStage,
  FlexionCell,
  flexionKey,
  FlexionMatrix,
  flexionToTests,
  flexionWorsened,
  mergeStage,
  RadiographyDraft,
  radiographyDone,
  radiographyDraft,
  radiographyProjections,
  savedStageKeys,
  testsToFlexion,
} from './equine.util';

type GaitKey = keyof EqPpeGait;
type GroundKey = 'hard_ground' | 'soft_ground';

/**
 * Five-stage pre-purchase examination (PPE): rest examination, movement in hand, the flexion matrix (limbs by flexion test, baseline
 * against post-flexion AAEP grade), exercise (respiratory noise and recovery heart rate) and the radiographic checklist with the
 * endoscopy laryngeal grade. Every stage can be saved on its own; the last step records the buyer, insurance notes and the
 * suitability, signs the exam and shows the report.
 */
@Component({
  selector: 'app-equine-ppe-wizard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    EquineContactSelectComponent,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDescriptionsModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzStepsModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './equine.scss',
  template: `
    @if (visit(); as current) {
      <nz-steps
        nzSize="small"
        data-test="ppe-steps"
        [nzCurrent]="step()"
        (nzIndexChange)="goTo($event)"
      >
        @for (stage of stageNumbers; track stage) {
          <nz-step [nzTitle]="'EQUINE.PPE.STAGE_' + stage | translate"></nz-step>
        }
        <nz-step [nzTitle]="'EQUINE.UI.ppe.conclusion' | translate"></nz-step>
      </nz-steps>

      @if (feedback(); as f) {
        <nz-alert
          class="feedback"
          data-test="ppe-feedback"
          [nzType]="f.type"
          nzShowIcon
          [nzMessage]="f.text ?? (f.key | translate)"
        ></nz-alert>
      }

      @switch (step()) {
        @case (0) {
          <section data-test="stage-1">
            <p class="hint">{{ 'EQUINE.PPE.STAGE_1_DESC' | translate }}</p>
            <div class="form-grid">
              @for (field of restFields; track field.key) {
                <label class="field" [attr.for]="'eq-rest-' + field.key">
                  <span>{{ field.label | translate }}</span>
                  <input
                    nz-input
                    [id]="'eq-rest-' + field.key"
                    [ngModel]="rest()[field.key]"
                    [disabled]="locked()"
                    (ngModelChange)="setRest(field.key, $event)"
                  />
                </label>
              }
            </div>
            <label class="field" for="eq-rest-notes">
              <span>{{ 'EQUINE.UI.field.notes' | translate }}</span>
              <textarea
                nz-input
                id="eq-rest-notes"
                rows="3"
                [disabled]="locked()"
                [ngModel]="rest().notes"
                (ngModelChange)="patchRest({ notes: $event })"
              ></textarea>
            </label>
          </section>
        }
        @case (1) {
          <section data-test="stage-2">
            <p class="hint">{{ 'EQUINE.PPE.STAGE_2_DESC' | translate }}</p>
            @for (ground of grounds; track ground) {
              <h4 class="section-title">{{ 'EQUINE.UI.ppe.' + ground | translate }}</h4>
              <div class="form-grid">
                @for (gait of gaits; track gait) {
                  <label class="field" [attr.for]="'eq-' + ground + '-' + gait">
                    <span>{{ 'EQUINE.UI.ppe.gait.' + gait | translate }}</span>
                    <input
                      nz-input
                      [id]="'eq-' + ground + '-' + gait"
                      [disabled]="locked()"
                      [ngModel]="movement()[ground][gait]"
                      (ngModelChange)="patchGait(ground, gait, $event)"
                    />
                  </label>
                }
              </div>
            }
            <label class="field" for="eq-movement-notes">
              <span>{{ 'EQUINE.UI.field.notes' | translate }}</span>
              <textarea
                nz-input
                id="eq-movement-notes"
                rows="3"
                [disabled]="locked()"
                [ngModel]="movement().notes"
                (ngModelChange)="patchMovement({ notes: $event })"
              ></textarea>
            </label>
          </section>
        }
        @case (2) {
          <section data-test="stage-3">
            <p class="hint">{{ 'EQUINE.PPE.STAGE_3_DESC' | translate }}</p>
            <nz-table
              nzSize="small"
              data-test="flexion-matrix"
              [nzData]="lookup.flexionTests()"
              [nzShowPagination]="false"
              [nzNoResult]="'EQUINE.UI.empty.flexionTests' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'EQUINE.UI.ppe.flexionTest' | translate }}</th>
                  @for (limb of limbs; track limb) {
                    <th>{{ 'EQUINE.V.' + limb | translate }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (test of lookup.flexionTests(); track test.code) {
                  <tr data-test="flexion-row">
                    <td>{{ 'EQUINE.PPE.FLEXION.' + test.code | translate }}</td>
                    @for (limb of limbs; track limb) {
                      <td [class.worsened]="worsened(test.code, limb)">
                        <div class="flexion-cell">
                          <nz-input-number
                            nzSize="small"
                            [nzMin]="0"
                            [nzMax]="5"
                            [nzDisabled]="locked()"
                            [nzPlaceHolder]="'EQUINE.UI.ppe.baseline' | translate"
                            [ngModel]="cell(test.code, limb).baseline"
                            (ngModelChange)="patchCell(test.code, limb, { baseline: $event })"
                          ></nz-input-number>
                          <nz-input-number
                            nzSize="small"
                            [nzMin]="0"
                            [nzMax]="5"
                            [nzDisabled]="locked()"
                            [nzPlaceHolder]="'EQUINE.UI.ppe.postFlexion' | translate"
                            [ngModel]="cell(test.code, limb).post"
                            (ngModelChange)="patchCell(test.code, limb, { post: $event })"
                          ></nz-input-number>
                        </div>
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </nz-table>
          </section>
        }
        @case (3) {
          <section data-test="stage-4">
            <p class="hint">{{ 'EQUINE.PPE.STAGE_4_DESC' | translate }}</p>
            <div class="form-grid">
              <label class="field" for="eq-exercise-mode">
                <span>{{ 'EQUINE.UI.ppe.exerciseMode' | translate }}</span>
                <nz-select
                  nzId="eq-exercise-mode"
                  nzAllowClear
                  [nzDisabled]="locked()"
                  [ngModel]="exercise().mode"
                  (ngModelChange)="patchExercise({ mode: $event ?? null })"
                >
                  @for (mode of modes; track mode) {
                    <nz-option
                      [nzValue]="mode"
                      [nzLabel]="'EQUINE.V.' + mode | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="eq-exercise-noise">
                <span>{{ 'EQUINE.UI.ppe.respiratoryNoise' | translate }}</span>
                <nz-switch
                  nzId="eq-exercise-noise"
                  [nzDisabled]="locked()"
                  [ngModel]="exercise().respiratory_noise"
                  (ngModelChange)="patchExercise({ respiratory_noise: $event })"
                ></nz-switch>
              </label>
              <label class="field" for="eq-exercise-hr">
                <span>{{ 'EQUINE.UI.ppe.recoveryHeartRate' | translate }}</span>
                <nz-input-number
                  nzId="eq-exercise-hr"
                  [nzMin]="0"
                  [nzMax]="300"
                  [nzDisabled]="locked()"
                  [ngModel]="exercise().recovery_heart_rate_bpm"
                  (ngModelChange)="patchExercise({ recovery_heart_rate_bpm: $event })"
                ></nz-input-number>
              </label>
            </div>
            <label class="field" for="eq-exercise-notes">
              <span>{{ 'EQUINE.UI.field.notes' | translate }}</span>
              <textarea
                nz-input
                id="eq-exercise-notes"
                rows="3"
                [disabled]="locked()"
                [ngModel]="exercise().notes"
                (ngModelChange)="patchExercise({ notes: $event })"
              ></textarea>
            </label>
          </section>
        }
        @case (4) {
          <section data-test="stage-5">
            <p class="hint">{{ 'EQUINE.PPE.STAGE_5_DESC' | translate }}</p>
            <p data-test="radiography-progress">
              {{
                'EQUINE.UI.ppe.radiographyProgress'
                  | translate: { done: radiographyCount(), total: projectionCodes().length }
              }}
            </p>
            <nz-table
              nzSize="small"
              data-test="projection-table"
              [nzData]="lookup.projections()"
              [nzShowPagination]="false"
              [nzNoResult]="'EQUINE.UI.empty.projections' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'EQUINE.UI.ppe.projection' | translate }}</th>
                  <th>{{ 'EQUINE.UI.ppe.projectionDone' | translate }}</th>
                  <th>{{ 'EQUINE.UI.ppe.finding' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (projection of lookup.projections(); track projection.code) {
                  <tr data-test="projection-row">
                    <td>{{ 'EQUINE.PPE.PROJECTION.' + projection.code | translate }}</td>
                    <td>
                      <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                      <label
                        nz-checkbox
                        [nzDisabled]="locked()"
                        [ngModel]="radiography()[projection.code]?.done ?? false"
                        (ngModelChange)="patchProjection(projection.code, { done: $event })"
                      ></label>
                    </td>
                    <td>
                      <input
                        nz-input
                        nzSize="small"
                        [disabled]="locked()"
                        [ngModel]="radiography()[projection.code]?.finding ?? ''"
                        (ngModelChange)="patchProjection(projection.code, { finding: $event })"
                      />
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <h4 class="section-title">{{ 'EQUINE.UI.ppe.endoscopy' | translate }}</h4>
            <div class="form-grid">
              <label class="field" for="eq-laryngeal">
                <span>{{ 'EQUINE.UI.ppe.laryngealGrade' | translate }}</span>
                <nz-select
                  nzId="eq-laryngeal"
                  nzAllowClear
                  [nzDisabled]="locked()"
                  [ngModel]="laryngealGrade()"
                  (ngModelChange)="laryngealGrade.set($event ?? null)"
                >
                  @for (grade of grades; track grade) {
                    <nz-option [nzValue]="grade" [nzLabel]="grade"></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="eq-endoscopy-notes">
                <span>{{ 'EQUINE.UI.field.notes' | translate }}</span>
                <input
                  nz-input
                  id="eq-endoscopy-notes"
                  [disabled]="locked()"
                  [ngModel]="endoscopyNotes()"
                  (ngModelChange)="endoscopyNotes.set($event)"
                />
              </label>
            </div>
          </section>
        }
        @default {
          <section data-test="stage-conclusion">
            <div class="form-grid">
              <label class="field" for="eq-buyer-name">
                <span>{{ 'EQUINE.UI.ppe.buyerName' | translate }}</span>
                <input
                  nz-input
                  id="eq-buyer-name"
                  [disabled]="locked()"
                  [ngModel]="buyerName()"
                  (ngModelChange)="buyerName.set($event)"
                />
              </label>
              <label class="field" for="eq-buyer-contact">
                <span>{{ 'EQUINE.UI.ppe.buyerContact' | translate }}</span>
                <app-equine-contact-select
                  inputId="eq-buyer-contact"
                  [value]="buyerContactId()"
                  (valueChange)="buyerContactId.set($event)"
                ></app-equine-contact-select>
              </label>
              <label class="field" for="eq-insurance">
                <span>{{ 'EQUINE.UI.ppe.insuranceNotes' | translate }}</span>
                <input
                  nz-input
                  id="eq-insurance"
                  [disabled]="locked()"
                  [ngModel]="insuranceNotes()"
                  (ngModelChange)="insuranceNotes.set($event)"
                />
              </label>
              <label class="field" for="eq-suitability">
                <span>{{ 'EQUINE.UI.ppe.suitability' | translate }} *</span>
                <nz-select
                  nzId="eq-suitability"
                  data-test="suitability"
                  [nzDisabled]="locked()"
                  [ngModel]="suitability()"
                  (ngModelChange)="suitability.set($event ?? null)"
                >
                  @for (option of suitabilities; track option) {
                    <nz-option
                      [nzValue]="option"
                      [nzLabel]="'EQUINE.V.' + option | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="eq-signed-by">
                <span>{{ 'EQUINE.UI.ppe.signedBy' | translate }} *</span>
                <input
                  nz-input
                  id="eq-signed-by"
                  data-test="signed-by"
                  [disabled]="locked()"
                  [ngModel]="signedBy()"
                  (ngModelChange)="signedBy.set($event)"
                />
              </label>
            </div>
            <label class="field" for="eq-assessment">
              <span>{{ 'EQUINE.UI.ppe.finalAssessment' | translate }} *</span>
              <textarea
                nz-input
                id="eq-assessment"
                rows="4"
                [disabled]="locked()"
                [ngModel]="finalAssessment()"
                (ngModelChange)="finalAssessment.set($event)"
              ></textarea>
            </label>

            @if (clinical.report(); as report) {
              <h4 class="section-title">{{ 'EQUINE.UI.ppe.report' | translate }}</h4>
              <nz-descriptions nzBordered nzSize="small" [nzColumn]="2" data-test="ppe-report">
                <nz-descriptions-item [nzTitle]="'EQUINE.UI.ppe.reference' | translate">
                  {{ report.reference }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'EQUINE.UI.ppe.generatedAt' | translate">
                  {{ report.generated_at | date: 'medium' }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'EQUINE.UI.field.horse' | translate">
                  {{ report.horse.name }}
                </nz-descriptions-item>
                <nz-descriptions-item nzTitle="UELN">
                  {{ report.horse.ueln_code ?? '—' }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'EQUINE.UI.field.microchip' | translate">
                  {{ report.horse.microchip_code ?? '—' }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'EQUINE.UI.field.passportNumber' | translate">
                  {{ report.horse.passport_number ?? '—' }}
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'EQUINE.UI.ppe.suitability' | translate">
                  @if (report.suitability; as result) {
                    <nz-tag
                      [nzColor]="
                        result === 'SUITABLE'
                          ? 'green'
                          : result === 'NOT_SUITABLE'
                            ? 'red'
                            : 'orange'
                      "
                      >{{ 'EQUINE.V.' + result | translate }}</nz-tag
                    >
                  } @else {
                    —
                  }
                </nz-descriptions-item>
                <nz-descriptions-item [nzTitle]="'EQUINE.UI.ppe.signedBy' | translate">
                  {{ report.signed_by ?? '—' }} · {{ report.signed_at | date: 'medium' }}
                </nz-descriptions-item>
                <nz-descriptions-item
                  [nzTitle]="'EQUINE.UI.ppe.finalAssessment' | translate"
                  [nzSpan]="2"
                >
                  {{ report.final_assessment ?? '—' }}
                </nz-descriptions-item>
                <nz-descriptions-item
                  [nzTitle]="'EQUINE.UI.ppe.stagesSaved' | translate"
                  [nzSpan]="2"
                >
                  @for (key of savedKeys(); track key) {
                    <nz-tag nzColor="green">{{
                      'EQUINE.PPE.STAGE_' + stageNumber(key) | translate
                    }}</nz-tag>
                  }
                </nz-descriptions-item>
                <nz-descriptions-item nzTitle="SHA-256" [nzSpan]="2">
                  <code>{{ report.sha256 }}</code>
                </nz-descriptions-item>
              </nz-descriptions>
            }
          </section>
        }
      }

      <div class="toolbar section-title">
        <button
          nz-button
          type="button"
          data-test="ppe-back"
          [disabled]="step() === 0"
          (click)="goTo(step() - 1)"
        >
          {{ 'EQUINE.UI.action.back' | translate }}
        </button>
        <span class="spacer"></span>
        @if (step() < lastStep) {
          <button
            nz-button
            type="button"
            data-test="ppe-save-stage"
            [disabled]="locked() || saving()"
            [nzLoading]="saving()"
            (click)="saveStage(current.id)"
          >
            {{ 'EQUINE.UI.ppe.saveProgress' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="ppe-next"
            (click)="goTo(step() + 1)"
          >
            {{ 'EQUINE.UI.action.next' | translate }}
          </button>
        } @else {
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="ppe-complete"
            [disabled]="!canComplete()"
            [nzLoading]="saving()"
            (click)="complete(current.id)"
          >
            {{ 'EQUINE.UI.ppe.completeAndSign' | translate }}
          </button>
        }
      </div>
    }
  `,
})
export class EquinePpeWizardComponent {
  protected readonly clinical = inject(EquineClinicalStore);
  protected readonly lookup = inject(EquineLookupStore);

  /** The pre-purchase visit being examined. */
  readonly visit = input<EqVisit | null>(null);
  readonly completed = output<void>();

  protected readonly stageNumbers = [1, 2, 3, 4, 5];
  protected readonly lastStep = 5;
  protected readonly limbs = EQ_LIMBS;
  protected readonly modes = EQ_EXERCISE_MODES;
  protected readonly grades = EQ_LARYNGEAL_GRADES;
  protected readonly suitabilities = EQ_SUITABILITIES;
  protected readonly grounds: readonly GroundKey[] = ['hard_ground', 'soft_ground'];
  protected readonly gaits: readonly GaitKey[] = ['walk', 'trot', 'straight_line', 'circles'];
  protected readonly restFields: readonly { key: keyof Omit<EqPpeRest, 'notes'>; label: string }[] =
    [
      { key: 'cardiovascular', label: 'EQUINE.UI.ppe.cardiovascular' },
      { key: 'respiratory', label: 'EQUINE.UI.ppe.respiratory' },
      { key: 'ophthalmic', label: 'EQUINE.UI.ppe.ophthalmic' },
      { key: 'musculoskeletal', label: 'EQUINE.UI.ppe.musculoskeletal' },
    ];

  protected readonly step = signal(0);
  protected readonly saving = signal(false);
  protected readonly feedback = signal<EqFeedback | null>(null);

  protected readonly rest = signal<EqPpeRest>(emptyRest());
  protected readonly movement = signal<EqPpeMovement>(emptyMovement());
  protected readonly flexion = signal<FlexionMatrix>({});
  protected readonly exercise = signal<EqPpeExercise>(emptyExercise());
  protected readonly radiography = signal<RadiographyDraft>({});
  protected readonly laryngealGrade = signal<EqLaryngealGrade | null>(null);
  protected readonly endoscopyNotes = signal('');

  protected readonly buyerName = signal('');
  protected readonly buyerContactId = signal<string | null>(null);
  protected readonly insuranceNotes = signal('');
  protected readonly suitability = signal<EqSuitability | null>(null);
  protected readonly finalAssessment = signal('');
  protected readonly signedBy = signal('');

  protected readonly projectionCodes = computed(() =>
    this.lookup.projections().map((projection) => projection.code),
  );
  protected readonly radiographyCount = computed(() =>
    radiographyDone(this.radiography(), this.projectionCodes()),
  );
  protected readonly savedKeys = computed(() => savedStageKeys(this.clinical.report()?.stages));

  /** A signed exam is read-only. */
  protected readonly locked = computed(
    () =>
      this.clinical.ppe()?.status === 'COMPLETED' ||
      (this.clinical.report()?.signed_at ?? null) !== null,
  );

  protected readonly canComplete = computed(
    () =>
      !this.locked() &&
      !this.saving() &&
      this.suitability() !== null &&
      this.finalAssessment().trim() !== '' &&
      this.signedBy().trim() !== '',
  );

  constructor() {
    effect(() => {
      const visit = this.visit();
      untracked(() => void this.init(visit));
    });
  }

  protected goTo(step: number): void {
    this.step.set(Math.min(Math.max(step, 0), this.lastStep));
  }

  protected worsened(test: string, limb: EqLimb): boolean {
    return flexionWorsened(this.flexion()[flexionKey(test, limb)]);
  }

  protected cell(test: string, limb: EqLimb): FlexionCell {
    return this.flexion()[flexionKey(test, limb)] ?? { baseline: null, post: null };
  }

  protected patchCell(test: string, limb: EqLimb, change: Partial<FlexionCell>): void {
    const key = flexionKey(test, limb);
    this.flexion.update((matrix) => ({
      ...matrix,
      [key]: { ...this.cell(test, limb), ...change },
    }));
  }

  protected setRest(key: keyof EqPpeRest, value: string): void {
    this.rest.update((rest) => ({ ...rest, [key]: value }));
  }

  protected stageNumber(key: EqPpeStageKey): number {
    return EQ_PPE_STAGE_KEYS.indexOf(key) + 1;
  }

  protected patchRest(change: Partial<EqPpeRest>): void {
    this.rest.update((rest) => ({ ...rest, ...change }));
  }

  protected patchMovement(change: Partial<EqPpeMovement>): void {
    this.movement.update((movement) => ({ ...movement, ...change }));
  }

  protected patchGait(ground: GroundKey, gait: GaitKey, value: string): void {
    this.movement.update((movement) => ({
      ...movement,
      [ground]: { ...movement[ground], [gait]: value },
    }));
  }

  protected patchExercise(change: Partial<EqPpeExercise>): void {
    this.exercise.update((exercise) => ({ ...exercise, ...change }));
  }

  protected patchProjection(code: string, change: { done?: boolean; finding?: string }): void {
    this.radiography.update((draft) => ({
      ...draft,
      [code]: {
        done: change.done ?? draft[code]?.done ?? false,
        finding: change.finding ?? draft[code]?.finding ?? '',
      },
    }));
  }

  /** Payload that saves the stage of the current step (the conclusion saves the buyer fields). */
  protected payloadOfStep(step: number): EqPpePayload {
    switch (step) {
      case 0:
        return { stage_1_rest: this.rest() };
      case 1:
        return { stage_2_movement: this.movement() };
      case 2:
        return { stage_3_flexion: { tests: flexionToTests(this.flexion()) } };
      case 3:
        return { stage_4_exercise: this.exercise() };
      case 4:
        return {
          stage_5_radiography: {
            projections: radiographyProjections(this.projectionCodes(), this.radiography()),
            endoscopy: { laryngeal_grade: this.laryngealGrade(), notes: this.endoscopyNotes() },
          },
        };
      default:
        return {
          buyer_name: blankToNull(this.buyerName()),
          buyer_contact_id: this.buyerContactId(),
          insurance_notes: blankToNull(this.insuranceNotes()),
        };
    }
  }

  protected async saveStage(visitId: string): Promise<void> {
    this.saving.set(true);
    const outcome = await this.clinical.savePpe(visitId, this.payloadOfStep(this.step()));
    this.saving.set(false);
    this.feedback.set(feedbackOf(outcome, 'EQUINE.UI.msg.ppeStageSaved'));
  }

  /** Saves the buyer details, then signs the exam: the API refuses with `ppe_stages_incomplete` while a stage is missing. */
  protected async complete(visitId: string): Promise<void> {
    const suitability = this.suitability();
    if (suitability === null) {
      return;
    }
    this.saving.set(true);
    const saved = await this.clinical.savePpe(visitId, this.payloadOfStep(this.lastStep));
    const ppeId = this.clinical.ppe()?.id ?? this.visit()?.ppe_exam_id ?? null;
    if (!saved.ok || ppeId === null) {
      this.saving.set(false);
      this.feedback.set(feedbackOf(saved, 'EQUINE.UI.msg.ppeCompleted'));
      return;
    }
    const outcome = await this.clinical.completePpe(ppeId, {
      suitability,
      final_assessment: this.finalAssessment().trim(),
      signed_by: this.signedBy().trim(),
    });
    this.saving.set(false);
    this.feedback.set(feedbackOf(outcome, 'EQUINE.UI.msg.ppeCompleted'));
    if (outcome.ok) {
      this.completed.emit();
    }
  }

  private resetDrafts(): void {
    this.step.set(0);
    this.feedback.set(null);
    this.rest.set(emptyRest());
    this.movement.set(emptyMovement());
    this.flexion.set({});
    this.exercise.set(emptyExercise());
    this.radiography.set({});
    this.laryngealGrade.set(null);
    this.endoscopyNotes.set('');
    this.buyerName.set('');
    this.buyerContactId.set(null);
    this.insuranceNotes.set('');
    this.suitability.set(null);
    this.finalAssessment.set('');
    this.signedBy.set('');
  }

  /** Starts on a blank exam, or resumes the saved one from its report at the first stage that was not saved. */
  private async init(visit: EqVisit | null): Promise<void> {
    this.clinical.closePpe();
    this.resetDrafts();
    if (visit === null || visit.ppe_exam_id === null) {
      return;
    }
    await this.clinical.loadReport(visit.ppe_exam_id);
    const report = this.clinical.report();
    if (report === null) {
      return;
    }
    const stages = report.stages as Partial<Record<keyof EqPpeStages, unknown>>;
    this.rest.set(mergeStage(emptyRest(), stages.stage_1_rest));
    this.movement.set(mergeStage(emptyMovement(), stages.stage_2_movement));
    this.exercise.set(mergeStage(emptyExercise(), stages.stage_4_exercise));
    const flexion = mergeStage<{ tests: EqPpeStages['stage_3_flexion']['tests'] }>(
      { tests: [] },
      stages.stage_3_flexion,
    );
    this.flexion.set(testsToFlexion(flexion.tests));
    const radiography = mergeStage<EqPpeStages['stage_5_radiography']>(
      { projections: [], endoscopy: { laryngeal_grade: null, notes: '' } },
      stages.stage_5_radiography,
    );
    this.radiography.set(radiographyDraft(radiography.projections));
    this.laryngealGrade.set(radiography.endoscopy.laryngeal_grade);
    this.endoscopyNotes.set(radiography.endoscopy.notes);
    this.suitability.set(report.suitability);
    this.finalAssessment.set(report.final_assessment ?? '');
    this.signedBy.set(report.signed_by ?? '');
    this.buyerName.set(typeof report.buyer === 'string' ? report.buyer : '');
    this.step.set(
      report.signed_at !== null
        ? this.lastStep
        : firstOpenStage(savedStageKeys(report.stages), EQ_PPE_STAGE_KEYS),
    );
  }
}
