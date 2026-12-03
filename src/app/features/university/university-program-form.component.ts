import { Component, computed, input, linkedSignal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import {
  UNI_DEGREE_LEVELS,
  UNI_FIELD_GROUPS,
  UNI_JURISDICTIONS,
  UniCategory,
  UniFieldGroup,
  UniDegreeLevel,
  UniGraduationFormula,
  UniJurisdiction,
  UniProgram,
  UniProgramPayload,
} from '@core';
import { TranslatePipe } from '@shared';
import { UniFeedbackComponent } from './university-feedback.component';
import {
  academicYearOf,
  blankToNull,
  categoriesOf,
  isAcademicYear,
  scaleOfJurisdiction,
  UniFeedback,
} from './university.util';

export interface ProgramRuleDraft {
  category: UniCategory;
  min: number | null;
  max: number | null;
}

export interface ProgramDraft {
  code: string;
  name: string;
  level: UniDegreeLevel;
  jurisdiction: UniJurisdiction;
  ministerial_class: string;
  sius_federal_code: string;
  academic_year_cohort: string;
  required_credits: number | null;
  duration: number | null;
  field_group: UniFieldGroup | null;
  host_canton: string;
  creditor_fiscal_code: string;
  creditor_iban: string;
  is_active: boolean;
  rules: ProgramRuleDraft[];
  formula: UniGraduationFormula;
}

export function draftOfProgram(program: UniProgram | null, now: Date = new Date()): ProgramDraft {
  if (program === null) {
    return {
      code: '',
      name: '',
      level: 'bachelor',
      jurisdiction: 'IT',
      ministerial_class: '',
      sius_federal_code: '',
      academic_year_cohort: academicYearOf(now),
      required_credits: 180,
      duration: 3,
      field_group: null,
      host_canton: '',
      creditor_fiscal_code: '',
      creditor_iban: '',
      is_active: true,
      rules: [],
      formula: {},
    };
  }
  return {
    code: program.code,
    name: program.name,
    level: program.level,
    jurisdiction: program.jurisdiction,
    ministerial_class: program.ministerial_class ?? '',
    sius_federal_code: program.sius_federal_code ?? '',
    academic_year_cohort: program.academic_year_cohort,
    required_credits: program.required_credits_cfu_ects,
    duration: program.standard_duration_years,
    field_group: program.field_group,
    host_canton: program.host_canton ?? '',
    creditor_fiscal_code: program.creditor_fiscal_code ?? '',
    creditor_iban: program.creditor_iban ?? '',
    is_active: program.is_active,
    rules: (program.credit_rules ?? []).map((rule) => ({
      category: rule.category,
      min: rule.min,
      max: rule.max,
    })),
    formula: { ...(program.graduation_formula ?? {}) },
  };
}

/** Whether the credit rule groups fit the country and their minimums fit the required credits. */
export function rulesValid(draft: ProgramDraft): boolean {
  const allowed: readonly string[] = categoriesOf(draft.jurisdiction);
  const seen = new Set<string>();
  let minimum = 0;
  for (const rule of draft.rules) {
    if (
      !allowed.includes(rule.category) ||
      seen.has(rule.category) ||
      rule.min === null ||
      rule.min < 0
    ) {
      return false;
    }
    if (rule.max !== null && rule.max < rule.min) {
      return false;
    }
    seen.add(rule.category);
    minimum += rule.min;
  }
  return minimum <= (draft.required_credits ?? 0);
}

export function isProgramDraftValid(draft: ProgramDraft): boolean {
  return (
    draft.code.trim() !== '' &&
    draft.name.trim() !== '' &&
    isAcademicYear(draft.academic_year_cohort) &&
    draft.required_credits !== null &&
    draft.required_credits >= 1 &&
    draft.required_credits <= 600 &&
    (draft.duration === null || (draft.duration >= 1 && draft.duration <= 8)) &&
    (draft.creditor_fiscal_code.trim() === '' ||
      /^\d{11}$/.test(draft.creditor_fiscal_code.trim())) &&
    (draft.host_canton.trim() === '' || draft.host_canton.trim().length === 2) &&
    rulesValid(draft)
  );
}

/** The payload of a valid draft, null otherwise: the scale follows the country of the program. */
export function payloadOfProgram(draft: ProgramDraft): UniProgramPayload | null {
  if (!isProgramDraftValid(draft)) {
    return null;
  }
  const formula: UniGraduationFormula = {};
  for (const [key, value] of Object.entries(draft.formula)) {
    if (typeof value === 'number' && !Number.isNaN(value)) {
      (formula as Record<string, number>)[key] = value;
    }
  }
  return {
    code: draft.code.trim(),
    name: draft.name.trim(),
    level: draft.level,
    jurisdiction: draft.jurisdiction,
    ministerial_class: blankToNull(draft.ministerial_class),
    sius_federal_code: blankToNull(draft.sius_federal_code),
    academic_year_cohort: draft.academic_year_cohort,
    required_credits_cfu_ects: draft.required_credits as number,
    standard_duration_years: draft.duration ?? 3,
    degree_scale: scaleOfJurisdiction(draft.jurisdiction),
    graduation_formula: Object.keys(formula).length === 0 ? null : formula,
    credit_rules: draft.rules.map((rule) => ({
      category: rule.category,
      min: rule.min ?? 0,
      max: rule.max,
    })),
    field_group: draft.field_group,
    host_canton: blankToNull(draft.host_canton)?.toUpperCase() ?? null,
    creditor_fiscal_code: blankToNull(draft.creditor_fiscal_code),
    creditor_iban: blankToNull(draft.creditor_iban),
    is_active: draft.is_active,
  };
}

/** Modal form of a degree program: regime (IT or CH), credit rule groups and the graduation formula. */
@Component({
  selector: 'app-uni-program-form',
  imports: [
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSwitchModule,
    TranslatePipe,
    UniFeedbackComponent,
  ],
  styleUrl: './university.scss',
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="
        (program() === null ? 'UNI.UI.programs.create' : 'UNI.UI.programs.edit') | translate
      "
      [nzFooter]="footer"
      nzWidth="860px"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <app-uni-feedback [feedback]="feedback()"></app-uni-feedback>
        <div class="form-grid">
          <label class="field" for="uni-p-code">
            <span>{{ 'UNI.UI.field.code' | translate }}</span>
            <input
              nz-input
              id="uni-p-code"
              data-test="p-code"
              [ngModel]="draft().code"
              (ngModelChange)="patch({ code: $event })"
            />
          </label>
          <label class="field wide" for="uni-p-name">
            <span>{{ 'UNI.UI.field.name' | translate }}</span>
            <input
              nz-input
              id="uni-p-name"
              data-test="p-name"
              [ngModel]="draft().name"
              (ngModelChange)="patch({ name: $event })"
            />
          </label>
          <label class="field" for="uni-p-jurisdiction">
            <span>{{ 'UNI.UI.field.jurisdiction' | translate }}</span>
            <nz-select
              nzId="uni-p-jurisdiction"
              data-test="p-jurisdiction"
              [ngModel]="draft().jurisdiction"
              (ngModelChange)="setJurisdiction($event)"
            >
              @for (item of jurisdictions; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'UNI.V.JURISDICTION.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="uni-p-level">
            <span>{{ 'UNI.UI.field.level' | translate }}</span>
            <nz-select
              nzId="uni-p-level"
              [ngModel]="draft().level"
              (ngModelChange)="patch({ level: $event })"
            >
              @for (item of levels; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'UNI.V.DEGREE_LEVEL.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="uni-p-cohort">
            <span>{{ 'UNI.UI.field.cohort' | translate }}</span>
            <input
              nz-input
              id="uni-p-cohort"
              placeholder="2026/2027"
              [ngModel]="draft().academic_year_cohort"
              (ngModelChange)="patch({ academic_year_cohort: $event })"
            />
          </label>
          <label class="field" for="uni-p-credits">
            <span>{{ 'UNI.UI.field.requiredCredits' | translate }}</span>
            <input
              nz-input
              id="uni-p-credits"
              type="number"
              min="1"
              [ngModel]="draft().required_credits"
              (ngModelChange)="patch({ required_credits: $event })"
            />
          </label>
          <label class="field" for="uni-p-duration">
            <span>{{ 'UNI.UI.field.durationYears' | translate }}</span>
            <input
              nz-input
              id="uni-p-duration"
              type="number"
              min="1"
              max="8"
              [ngModel]="draft().duration"
              (ngModelChange)="patch({ duration: $event })"
            />
          </label>
          @if (draft().jurisdiction === 'IT') {
            <label class="field" for="uni-p-class">
              <span>{{ 'UNI.UI.field.ministerialClass' | translate }}</span>
              <input
                nz-input
                id="uni-p-class"
                placeholder="L-8"
                [ngModel]="draft().ministerial_class"
                (ngModelChange)="patch({ ministerial_class: $event })"
              />
            </label>
            <label class="field" for="uni-p-cf">
              <span>{{ 'UNI.UI.field.creditorFiscalCode' | translate }}</span>
              <input
                nz-input
                id="uni-p-cf"
                maxlength="11"
                [ngModel]="draft().creditor_fiscal_code"
                (ngModelChange)="patch({ creditor_fiscal_code: $event })"
              />
            </label>
          } @else {
            <label class="field" for="uni-p-sius">
              <span>{{ 'UNI.UI.field.siusCode' | translate }}</span>
              <input
                nz-input
                id="uni-p-sius"
                [ngModel]="draft().sius_federal_code"
                (ngModelChange)="patch({ sius_federal_code: $event })"
              />
            </label>
            <label class="field" for="uni-p-canton">
              <span>{{ 'UNI.UI.field.hostCanton' | translate }}</span>
              <input
                nz-input
                id="uni-p-canton"
                maxlength="2"
                [ngModel]="draft().host_canton"
                (ngModelChange)="patch({ host_canton: $event })"
              />
            </label>
            <label class="field" for="uni-p-group">
              <span>{{ 'UNI.UI.field.fieldGroup' | translate }}</span>
              <nz-select
                nzId="uni-p-group"
                nzAllowClear
                [ngModel]="draft().field_group"
                (ngModelChange)="patch({ field_group: $event ?? null })"
              >
                @for (item of groups; track item) {
                  <nz-option
                    [nzValue]="item"
                    [nzLabel]="'UNI.UI.fieldGroup.' + item | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="uni-p-iban">
              <span>{{ 'UNI.UI.field.creditorIban' | translate }}</span>
              <input
                nz-input
                id="uni-p-iban"
                maxlength="34"
                [ngModel]="draft().creditor_iban"
                (ngModelChange)="patch({ creditor_iban: $event })"
              />
            </label>
          }
          <label class="field" for="uni-p-active">
            <span>{{ 'UNI.UI.field.active' | translate }}</span>
            <nz-switch
              nzId="uni-p-active"
              [ngModel]="draft().is_active"
              (ngModelChange)="patch({ is_active: $event })"
            ></nz-switch>
          </label>
        </div>

        <h4 class="section-title">{{ 'UNI.UI.programs.creditRules' | translate }}</h4>
        <p class="hint">{{ 'UNI.UI.programs.creditRulesHint' | translate }}</p>
        @for (rule of draft().rules; track $index) {
          <div class="toolbar" [attr.data-test]="'rule-' + $index">
            <label class="field" [for]="'uni-r-cat-' + $index">
              <span>{{ 'UNI.UI.field.category' | translate }}</span>
              <nz-select
                [nzId]="'uni-r-cat-' + $index"
                [ngModel]="rule.category"
                (ngModelChange)="patchRule($index, { category: $event })"
              >
                @for (category of categories(); track category) {
                  <nz-option
                    [nzValue]="category"
                    [nzLabel]="'UNI.V.CATEGORY.' + category | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" [for]="'uni-r-min-' + $index">
              <span>{{ 'UNI.UI.field.minCredits' | translate }}</span>
              <input
                nz-input
                [id]="'uni-r-min-' + $index"
                type="number"
                min="0"
                [ngModel]="rule.min"
                (ngModelChange)="patchRule($index, { min: $event })"
              />
            </label>
            <label class="field" [for]="'uni-r-max-' + $index">
              <span>{{ 'UNI.UI.field.maxCredits' | translate }}</span>
              <input
                nz-input
                [id]="'uni-r-max-' + $index"
                type="number"
                min="0"
                [ngModel]="rule.max"
                (ngModelChange)="patchRule($index, { max: $event === '' ? null : $event })"
              />
            </label>
            <button nz-button nzDanger type="button" (click)="removeRule($index)">
              {{ 'UNI.UI.action.remove' | translate }}
            </button>
          </div>
        }
        <button nz-button type="button" data-test="add-rule" (click)="addRule()">
          {{ 'UNI.UI.programs.addRule' | translate }}
        </button>

        <h4 class="section-title">{{ 'UNI.UI.programs.formula' | translate }}</h4>
        <p class="hint">{{ 'UNI.UI.programs.formulaHint' | translate }}</p>
        <div class="form-grid">
          @for (item of formulaFields(); track item.key) {
            <label class="field" [for]="'uni-f-' + item.key">
              <span>{{ 'UNI.UI.formula.' + item.key | translate }}</span>
              <input
                nz-input
                [id]="'uni-f-' + item.key"
                type="number"
                step="any"
                [ngModel]="draft().formula[item.key] ?? null"
                (ngModelChange)="patchFormula(item.key, $event)"
              />
            </label>
          }
        </div>
      </ng-container>
    </nz-modal>

    <ng-template #footer>
      <button nz-button data-test="p-cancel" (click)="closed.emit()">
        {{ 'UNI.UI.action.cancel' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="p-save"
        [disabled]="!valid()"
        [nzLoading]="saving()"
        (click)="submit()"
      >
        {{ 'UNI.UI.action.save' | translate }}
      </button>
    </ng-template>
  `,
})
export class UniProgramFormComponent {
  readonly open = input.required<boolean>();
  readonly program = input<UniProgram | null>(null);
  readonly saving = input(false);
  readonly feedback = input<UniFeedback | null>(null);
  readonly save = output<UniProgramPayload>();
  readonly closed = output<void>();

  protected readonly jurisdictions = UNI_JURISDICTIONS;
  protected readonly levels = UNI_DEGREE_LEVELS;
  protected readonly groups = UNI_FIELD_GROUPS;
  protected readonly draft = linkedSignal<
    { open: boolean; program: UniProgram | null },
    ProgramDraft
  >({
    source: () => ({ open: this.open(), program: this.program() }),
    computation: (source) => draftOfProgram(source.program),
  });
  protected readonly valid = computed(() => isProgramDraftValid(this.draft()));
  protected readonly categories = computed(() => categoriesOf(this.draft().jurisdiction));
  protected readonly formulaFields = computed<{ key: keyof UniGraduationFormula }[]>(() => {
    const common: (keyof UniGraduationFormula)[] = ['final_exam_credits', 'max_commission_bonus'];
    const specific: (keyof UniGraduationFormula)[] =
      this.draft().jurisdiction === 'IT'
        ? ['worst_cfu_drop', 'in_course_bonus', 'honors_bonus_per_laude', 'honors_bonus_cap']
        : ['thesis_weight_ch', 'ch_rounding_step'];
    return [...specific, ...common].map((key) => ({ key }));
  });

  protected patch(partial: Partial<ProgramDraft>): void {
    this.draft.set({ ...this.draft(), ...partial });
  }

  protected setJurisdiction(jurisdiction: UniJurisdiction): void {
    this.patch({ jurisdiction, rules: [], formula: {}, level: this.draft().level });
  }

  protected addRule(): void {
    const used = new Set(this.draft().rules.map((rule) => rule.category));
    const next = this.categories().find((category) => !used.has(category)) ?? this.categories()[0];
    this.patch({ rules: [...this.draft().rules, { category: next, min: 0, max: null }] });
  }

  protected removeRule(index: number): void {
    this.patch({ rules: this.draft().rules.filter((_, position) => position !== index) });
  }

  protected patchRule(index: number, partial: Partial<ProgramRuleDraft>): void {
    this.patch({
      rules: this.draft().rules.map((rule, position) =>
        position === index ? { ...rule, ...partial } : rule,
      ),
    });
  }

  protected patchFormula(key: keyof UniGraduationFormula, value: number | null): void {
    this.patch({ formula: { ...this.draft().formula, [key]: value } });
  }

  protected submit(): void {
    const payload = payloadOfProgram(this.draft());
    if (payload !== null) {
      this.save.emit(payload);
    }
  }
}
