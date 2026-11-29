import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import {
  SVY_AUTHORITIES,
  SVY_PERIODICITIES,
  SvyAuthority,
  SvyObligation,
  SvyObligationPayload,
  SvyPeriodicity,
  SvySurveyCode,
} from '@core';
import { TranslatePipe } from '@shared';
import { SvyCatalogStore } from './statistical-surveys.stores';
import { blankToNull, SvyFeedback, surveysOf } from './statistical-surveys.util';

/** The values of the form while the user types: the selects are empty until picked. */
export interface ObligationDraft {
  authority: SvyAuthority | null;
  survey_code: SvySurveyCode | null;
  periodicity: SvyPeriodicity | null;
  reference_year: number | null;
  reference_period: string;
  mandatory_deadline: string;
  is_sanctionable: boolean;
  notes: string;
}

export function draftOfObligation(obligation: SvyObligation | null): ObligationDraft {
  return {
    authority: obligation?.authority ?? null,
    survey_code: obligation?.survey_code ?? null,
    periodicity: obligation?.periodicity ?? null,
    reference_year: obligation?.reference_year ?? new Date().getFullYear(),
    reference_period: obligation?.reference_period ?? '',
    mandatory_deadline: obligation?.mandatory_deadline.slice(0, 10) ?? '',
    is_sanctionable: obligation?.is_sanctionable ?? false,
    notes: obligation?.notes ?? '',
  };
}

export function isObligationDraftValid(draft: ObligationDraft): boolean {
  return (
    draft.authority !== null &&
    draft.survey_code !== null &&
    draft.periodicity !== null &&
    draft.reference_year !== null &&
    Number.isInteger(draft.reference_year) &&
    draft.reference_year >= 2000 &&
    draft.reference_period.trim() !== '' &&
    /^\d{4}-\d{2}-\d{2}$/.test(draft.mandatory_deadline)
  );
}

/** The payload of a valid draft, null while the draft is incomplete. */
export function payloadOfObligationDraft(draft: ObligationDraft): SvyObligationPayload | null {
  if (!isObligationDraftValid(draft)) {
    return null;
  }
  return {
    authority: draft.authority as SvyAuthority,
    survey_code: draft.survey_code as SvySurveyCode,
    periodicity: draft.periodicity as SvyPeriodicity,
    reference_year: draft.reference_year as number,
    reference_period: draft.reference_period.trim(),
    mandatory_deadline: draft.mandatory_deadline,
    is_sanctionable: draft.is_sanctionable,
    notes: blankToNull(draft.notes),
  };
}

/** Create or edit an obligation (modal). The parent saves and shows the refusal of the API through `error`. */
@Component({
  selector: 'app-svy-obligation-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSwitchModule,
    TranslatePipe,
  ],
  styleUrl: './statistical-surveys.scss',
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="
        (obligation()
          ? 'STATSURVEY.UI.obligation.editTitle'
          : 'STATSURVEY.UI.obligation.createTitle'
        ) | translate
      "
      [nzFooter]="footer"
      nzWidth="720px"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        @if (error(); as f) {
          <nz-alert
            class="feedback"
            data-test="form-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate)"
          ></nz-alert>
        }
        <div class="form-grid">
          <label class="field" for="ss-ob-authority">
            <span>{{ 'STATSURVEY.UI.field.authority' | translate }}</span>
            <nz-select
              nzId="ss-ob-authority"
              [ngModel]="draft().authority"
              (ngModelChange)="patch({ authority: $event, survey_code: null })"
            >
              @for (authority of authorities; track authority) {
                <nz-option
                  [nzValue]="authority"
                  [nzLabel]="'STATSURVEY.V.AUTHORITY.' + authority | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ss-ob-survey">
            <span>{{ 'STATSURVEY.UI.field.survey' | translate }}</span>
            <nz-select
              nzId="ss-ob-survey"
              [ngModel]="draft().survey_code"
              (ngModelChange)="onSurvey($event)"
            >
              @for (survey of surveys(); track survey.survey_code) {
                <nz-option
                  [nzValue]="survey.survey_code"
                  [nzLabel]="'STATSURVEY.V.SURVEY.' + survey.survey_code | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ss-ob-periodicity">
            <span>{{ 'STATSURVEY.UI.field.periodicity' | translate }}</span>
            <nz-select
              nzId="ss-ob-periodicity"
              [ngModel]="draft().periodicity"
              (ngModelChange)="patch({ periodicity: $event })"
            >
              @for (periodicity of periodicities; track periodicity) {
                <nz-option
                  [nzValue]="periodicity"
                  [nzLabel]="'STATSURVEY.V.PERIODICITY.' + periodicity | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ss-ob-year">
            <span>{{ 'STATSURVEY.UI.field.referenceYear' | translate }}</span>
            <input
              nz-input
              id="ss-ob-year"
              type="number"
              min="2000"
              max="2100"
              [ngModel]="draft().reference_year"
              (ngModelChange)="patch({ reference_year: $event })"
            />
          </label>
          <label class="field" for="ss-ob-period">
            <span>{{ 'STATSURVEY.UI.field.referencePeriod' | translate }}</span>
            <input
              nz-input
              id="ss-ob-period"
              [placeholder]="'STATSURVEY.UI.field.referencePeriodHint' | translate"
              [ngModel]="draft().reference_period"
              (ngModelChange)="patch({ reference_period: $event })"
            />
          </label>
          <label class="field" for="ss-ob-deadline">
            <span>{{ 'STATSURVEY.UI.field.mandatoryDeadline' | translate }}</span>
            <input
              nz-input
              id="ss-ob-deadline"
              type="date"
              [ngModel]="draft().mandatory_deadline"
              (ngModelChange)="patch({ mandatory_deadline: $event })"
            />
          </label>
          <label class="field" for="ss-ob-sanctionable">
            <span>{{ 'STATSURVEY.UI.field.sanctionable' | translate }}</span>
            <nz-switch
              nzId="ss-ob-sanctionable"
              [ngModel]="draft().is_sanctionable"
              (ngModelChange)="patch({ is_sanctionable: $event })"
            ></nz-switch>
          </label>
          <label class="field wide" for="ss-ob-notes">
            <span>{{ 'STATSURVEY.UI.field.notes' | translate }}</span>
            <textarea
              nz-input
              id="ss-ob-notes"
              rows="3"
              [ngModel]="draft().notes"
              (ngModelChange)="patch({ notes: $event })"
            ></textarea>
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <ng-template #footer>
      <button nz-button data-test="form-cancel" (click)="closed.emit()">
        {{ 'STATSURVEY.UI.action.cancel' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="form-save"
        [disabled]="!valid()"
        [nzLoading]="saving()"
        (click)="submit()"
      >
        {{ 'STATSURVEY.UI.action.save' | translate }}
      </button>
    </ng-template>
  `,
})
export class SvyObligationFormComponent {
  private readonly catalog = inject(SvyCatalogStore);

  readonly open = input.required<boolean>();
  readonly obligation = input<SvyObligation | null>(null);
  readonly saving = input(false);
  readonly error = input<SvyFeedback | null>(null);
  readonly save = output<SvyObligationPayload>();
  readonly closed = output<void>();

  protected readonly authorities = SVY_AUTHORITIES;
  protected readonly periodicities = SVY_PERIODICITIES;

  /** The form starts again from the obligation (or empty) each time the modal opens. */
  protected readonly draft = linkedSignal<
    { open: boolean; obligation: SvyObligation | null },
    ObligationDraft
  >({
    source: () => ({ open: this.open(), obligation: this.obligation() }),
    computation: (source) => draftOfObligation(source.obligation),
  });

  protected readonly surveys = computed(() =>
    surveysOf(this.catalog.catalog(), this.draft().authority),
  );
  protected readonly valid = computed(() => isObligationDraftValid(this.draft()));

  protected patch(change: Partial<ObligationDraft>): void {
    this.draft.update((current) => ({ ...current, ...change }));
  }

  /** The survey sets the periodicity the authority prescribes; the user may still change it. */
  protected onSurvey(code: SvySurveyCode | null): void {
    const survey = this.catalog.surveys().find((candidate) => candidate.survey_code === code);
    this.patch({
      survey_code: code,
      ...(survey && !this.obligation() ? { periodicity: survey.periodicity } : {}),
    });
  }

  protected submit(): void {
    const payload = payloadOfObligationDraft(this.draft());
    if (payload !== null) {
      this.save.emit(payload);
    }
  }
}
