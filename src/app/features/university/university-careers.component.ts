import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { UNI_ENROLLMENT_STATUSES, UniCareer, UniCareerPayload, UniProgram } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { UniFeedbackComponent } from './university-feedback.component';
import { UniCareersStore } from './university.stores';
import { blankToNull, feedbackOf, UniFeedback } from './university.util';

export interface PreEnrollDraft {
  first_name: string;
  last_name: string;
  birth_date: string;
  fiscal_code: string;
  email: string;
  degree_program_id: string | null;
  cohort_year: number | null;
  admission_score: number | null;
  tax_domicile_country: string;
  swiss_canton_of_origin: string;
  isee_u_value: number | null;
  isee_u_protocol_inps: string;
}

export function newPreEnrollDraft(now: Date = new Date()): PreEnrollDraft {
  return {
    first_name: '',
    last_name: '',
    birth_date: '',
    fiscal_code: '',
    email: '',
    degree_program_id: null,
    cohort_year: now.getFullYear(),
    admission_score: null,
    tax_domicile_country: 'IT',
    swiss_canton_of_origin: '',
    isee_u_value: null,
    isee_u_protocol_inps: '',
  };
}

export function isPreEnrollValid(draft: PreEnrollDraft): boolean {
  return (
    draft.first_name.trim() !== '' &&
    draft.last_name.trim() !== '' &&
    draft.degree_program_id !== null &&
    draft.cohort_year !== null &&
    draft.cohort_year >= 1990 &&
    draft.cohort_year <= 2100 &&
    draft.tax_domicile_country.trim().length === 2 &&
    (draft.swiss_canton_of_origin.trim() === '' ||
      draft.swiss_canton_of_origin.trim().length === 2) &&
    (draft.email.trim() === '' || draft.email.includes('@'))
  );
}

export function payloadOfPreEnroll(draft: PreEnrollDraft): UniCareerPayload | null {
  if (!isPreEnrollValid(draft)) {
    return null;
  }
  return {
    first_name: draft.first_name.trim(),
    last_name: draft.last_name.trim(),
    birth_date: blankToNull(draft.birth_date),
    fiscal_code: blankToNull(draft.fiscal_code),
    email: blankToNull(draft.email),
    degree_program_id: draft.degree_program_id as string,
    cohort_year: draft.cohort_year as number,
    admission_score: draft.admission_score,
    tax_domicile_country: draft.tax_domicile_country.trim().toUpperCase(),
    swiss_canton_of_origin: blankToNull(draft.swiss_canton_of_origin)?.toUpperCase() ?? null,
    isee_u_value: draft.isee_u_value,
    isee_u_protocol_inps: blankToNull(draft.isee_u_protocol_inps),
  };
}

export interface RankDraft {
  degree_program_id: string | null;
  cohort_year: number | null;
  seats: number | null;
}

export function isRankValid(draft: RankDraft): boolean {
  return (
    draft.degree_program_id !== null &&
    draft.cohort_year !== null &&
    draft.seats !== null &&
    draft.seats >= 0 &&
    Number.isInteger(draft.seats)
  );
}

/** Careers of the registrar office: filters, pre-enrollment, the admission ranking and matriculation wizard. */
@Component({
  selector: 'app-uni-careers',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzStepsModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
    UniFeedbackComponent,
  ],
  providers: [UniCareersStore],
  styleUrl: './university.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.UNIVERSITY_CAREERS' | translate"
      [subtitle]="'UNI.UI.careers.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('UNI.UI.error.unknown' | translate)"
      ></nz-alert>
    }
    <app-uni-feedback [feedback]="feedback()" (dismissed)="feedback.set(null)"></app-uni-feedback>

    <div class="toolbar">
      <label class="field" for="uni-f-program">
        <span>{{ 'UNI.UI.field.program' | translate }}</span>
        <nz-select
          nzId="uni-f-program"
          nzAllowClear
          [nzPlaceHolder]="'UNI.UI.filter.all' | translate"
          [ngModel]="programFilter()"
          (ngModelChange)="onFilter('degree_program_id', $event)"
        >
          @for (program of store.programs(); track program.id) {
            <nz-option [nzValue]="program.id" [nzLabel]="programLabel(program)"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="uni-f-status">
        <span>{{ 'UNI.UI.field.status' | translate }}</span>
        <nz-select
          nzId="uni-f-status"
          nzAllowClear
          [nzPlaceHolder]="'UNI.UI.filter.all' | translate"
          [ngModel]="statusFilter()"
          (ngModelChange)="onFilter('enrollment_status', $event)"
        >
          @for (item of statuses; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'UNI.V.ENROLLMENT.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="uni-f-q">
        <span>{{ 'UNI.UI.common.search' | translate }}</span>
        <input
          nz-input
          id="uni-f-q"
          data-test="search"
          [ngModel]="query()"
          (ngModelChange)="query.set($event)"
          (keydown.enter)="onFilter('q', query())"
        />
      </label>
      <span class="spacer"></span>
      <button nz-button data-test="open-wizard" (click)="openWizard()">
        {{ 'UNI.UI.careers.admissionWizard' | translate }}
      </button>
      <button nz-button nzType="primary" data-test="new-career" (click)="openEnroll()">
        {{ 'UNI.UI.careers.preEnroll' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        data-test="careers"
        [nzFrontPagination]="false"
        [nzData]="store.items()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzShowPagination]="(store.meta()?.last_page ?? 1) > 1"
        (nzPageIndexChange)="store.load({ page: $event })"
      >
        <thead>
          <tr>
            <th>{{ 'UNI.UI.field.matricola' | translate }}</th>
            <th>{{ 'UNI.UI.field.student' | translate }}</th>
            <th>{{ 'UNI.UI.field.cohort' | translate }}</th>
            <th>{{ 'UNI.UI.field.status' | translate }}</th>
            <th class="num">{{ 'UNI.UI.career.credits' | translate }}</th>
            <th class="num">{{ 'UNI.UI.career.weightedGpa' | translate }}</th>
            <th class="num">{{ 'UNI.UI.field.admissionRank' | translate }}</th>
            <th>{{ 'UNI.UI.field.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (career of table.data; track career.id) {
            <tr [attr.data-test]="'career-' + career.id">
              <td>{{ career.matricola_number ?? '—' }}</td>
              <td>{{ career.last_name }} {{ career.first_name }}</td>
              <td>{{ career.cohort_year }}</td>
              <td>
                <nz-tag>{{ 'UNI.V.ENROLLMENT.' + career.enrollment_status | translate }}</nz-tag>
              </td>
              <td class="num">{{ career.earned_credits_cfu_ects }}</td>
              <td class="num">{{ career.weighted_gpa ?? '—' }}</td>
              <td class="num">{{ career.admission_rank ?? '—' }}</td>
              <td>
                <div class="row-actions">
                  <a nz-button nzSize="small" [routerLink]="['/university/careers', career.id]">{{
                    'UNI.UI.action.open' | translate
                  }}</a>
                  @if (career.enrollment_status === 'admission_ranked') {
                    <button
                      nz-button
                      nzSize="small"
                      nzType="primary"
                      [attr.data-test]="'matriculate-' + career.id"
                      (click)="matriculate(career)"
                    >
                      {{ 'UNI.UI.careers.matriculate' | translate }}
                    </button>
                  }
                </div>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="enrollOpen()"
      [nzTitle]="'UNI.UI.careers.preEnroll' | translate"
      [nzFooter]="enrollFooter"
      nzWidth="760px"
      (nzOnCancel)="enrollOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <app-uni-feedback [feedback]="formFeedback()"></app-uni-feedback>
        <div class="form-grid">
          <label class="field" for="uni-e-first"
            ><span>{{ 'UNI.UI.field.firstName' | translate }}</span
            ><input
              nz-input
              id="uni-e-first"
              data-test="e-first"
              [ngModel]="draft().first_name"
              (ngModelChange)="patch({ first_name: $event })"
          /></label>
          <label class="field" for="uni-e-last"
            ><span>{{ 'UNI.UI.field.lastName' | translate }}</span
            ><input
              nz-input
              id="uni-e-last"
              data-test="e-last"
              [ngModel]="draft().last_name"
              (ngModelChange)="patch({ last_name: $event })"
          /></label>
          <label class="field" for="uni-e-birth"
            ><span>{{ 'UNI.UI.field.birthDate' | translate }}</span
            ><input
              nz-input
              id="uni-e-birth"
              type="date"
              [ngModel]="draft().birth_date"
              (ngModelChange)="patch({ birth_date: $event })"
          /></label>
          <label class="field" for="uni-e-cf"
            ><span>{{ 'UNI.UI.field.fiscalCode' | translate }}</span
            ><input
              nz-input
              id="uni-e-cf"
              [ngModel]="draft().fiscal_code"
              (ngModelChange)="patch({ fiscal_code: $event })"
          /></label>
          <label class="field" for="uni-e-email"
            ><span>{{ 'UNI.UI.field.email' | translate }}</span
            ><input
              nz-input
              id="uni-e-email"
              type="email"
              [ngModel]="draft().email"
              (ngModelChange)="patch({ email: $event })"
          /></label>
          <label class="field" for="uni-e-program">
            <span>{{ 'UNI.UI.field.program' | translate }}</span>
            <nz-select
              nzId="uni-e-program"
              data-test="e-program"
              [ngModel]="draft().degree_program_id"
              (ngModelChange)="patch({ degree_program_id: $event })"
            >
              @for (program of store.programs(); track program.id) {
                <nz-option [nzValue]="program.id" [nzLabel]="programLabel(program)"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="uni-e-cohort"
            ><span>{{ 'UNI.UI.field.cohortYear' | translate }}</span
            ><input
              nz-input
              id="uni-e-cohort"
              type="number"
              [ngModel]="draft().cohort_year"
              (ngModelChange)="patch({ cohort_year: $event })"
          /></label>
          <label class="field" for="uni-e-score"
            ><span>{{ 'UNI.UI.field.admissionScore' | translate }}</span
            ><input
              nz-input
              id="uni-e-score"
              type="number"
              step="any"
              [ngModel]="draft().admission_score"
              (ngModelChange)="patch({ admission_score: $event })"
          /></label>
          <label class="field" for="uni-e-country"
            ><span>{{ 'UNI.UI.field.taxCountry' | translate }}</span
            ><input
              nz-input
              id="uni-e-country"
              maxlength="2"
              [ngModel]="draft().tax_domicile_country"
              (ngModelChange)="patch({ tax_domicile_country: $event })"
          /></label>
          <label class="field" for="uni-e-canton"
            ><span>{{ 'UNI.UI.field.cantonOfOrigin' | translate }}</span
            ><input
              nz-input
              id="uni-e-canton"
              maxlength="2"
              [ngModel]="draft().swiss_canton_of_origin"
              (ngModelChange)="patch({ swiss_canton_of_origin: $event })"
          /></label>
          <label class="field" for="uni-e-isee"
            ><span>{{ 'UNI.UI.field.iseeU' | translate }}</span
            ><input
              nz-input
              id="uni-e-isee"
              type="number"
              step="any"
              [ngModel]="draft().isee_u_value"
              (ngModelChange)="patch({ isee_u_value: $event })"
          /></label>
          <label class="field" for="uni-e-protocol"
            ><span>{{ 'UNI.UI.field.iseeProtocol' | translate }}</span
            ><input
              nz-input
              id="uni-e-protocol"
              [ngModel]="draft().isee_u_protocol_inps"
              (ngModelChange)="patch({ isee_u_protocol_inps: $event })"
          /></label>
        </div>
      </ng-container>
    </nz-modal>
    <ng-template #enrollFooter>
      <button nz-button (click)="enrollOpen.set(false)">
        {{ 'UNI.UI.action.cancel' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="e-save"
        [disabled]="!enrollValid()"
        [nzLoading]="saving()"
        (click)="enroll()"
      >
        {{ 'UNI.UI.action.save' | translate }}
      </button>
    </ng-template>

    <nz-modal
      [nzVisible]="wizardOpen()"
      [nzTitle]="'UNI.UI.careers.admissionWizard' | translate"
      [nzFooter]="wizardFooter"
      nzWidth="860px"
      (nzOnCancel)="wizardOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <nz-steps [nzCurrent]="step()" nzSize="small" class="feedback">
          <nz-step [nzTitle]="'UNI.UI.wizard.step1' | translate"></nz-step>
          <nz-step [nzTitle]="'UNI.UI.wizard.step2' | translate"></nz-step>
        </nz-steps>
        <app-uni-feedback [feedback]="formFeedback()"></app-uni-feedback>
        @if (step() === 0) {
          <p class="hint">{{ 'UNI.UI.wizard.intro' | translate }}</p>
          <div class="form-grid">
            <label class="field" for="uni-w-program">
              <span>{{ 'UNI.UI.field.program' | translate }}</span>
              <nz-select
                nzId="uni-w-program"
                data-test="w-program"
                [ngModel]="rank().degree_program_id"
                (ngModelChange)="patchRank({ degree_program_id: $event })"
              >
                @for (program of store.programs(); track program.id) {
                  <nz-option [nzValue]="program.id" [nzLabel]="programLabel(program)"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="uni-w-cohort"
              ><span>{{ 'UNI.UI.field.cohortYear' | translate }}</span
              ><input
                nz-input
                id="uni-w-cohort"
                type="number"
                [ngModel]="rank().cohort_year"
                (ngModelChange)="patchRank({ cohort_year: $event })"
            /></label>
            <label class="field" for="uni-w-seats"
              ><span>{{ 'UNI.UI.wizard.seats' | translate }}</span
              ><input
                nz-input
                id="uni-w-seats"
                data-test="w-seats"
                type="number"
                min="0"
                [ngModel]="rank().seats"
                (ngModelChange)="patchRank({ seats: $event })"
            /></label>
          </div>
        } @else {
          <p class="hint">{{ 'UNI.UI.wizard.resultHint' | translate }}</p>
          <nz-table
            nzSize="small"
            data-test="ranking"
            [nzFrontPagination]="false"
            [nzData]="store.items()"
          >
            <thead>
              <tr>
                <th class="num">{{ 'UNI.UI.field.admissionRank' | translate }}</th>
                <th>{{ 'UNI.UI.field.student' | translate }}</th>
                <th class="num">{{ 'UNI.UI.field.admissionScore' | translate }}</th>
                <th>{{ 'UNI.UI.field.status' | translate }}</th>
                <th>{{ 'UNI.UI.field.actions' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (career of store.items(); track career.id) {
                <tr>
                  <td class="num">{{ career.admission_rank ?? '—' }}</td>
                  <td>{{ career.last_name }} {{ career.first_name }}</td>
                  <td class="num">{{ career.admission_score ?? '—' }}</td>
                  <td>
                    <nz-tag
                      [nzColor]="
                        career.enrollment_status === 'admission_ranked' ? 'green' : 'default'
                      "
                      >{{ 'UNI.V.ENROLLMENT.' + career.enrollment_status | translate }}</nz-tag
                    >
                  </td>
                  <td>
                    @if (career.enrollment_status === 'admission_ranked') {
                      <button
                        nz-button
                        nzSize="small"
                        nzType="primary"
                        [attr.data-test]="'w-matriculate-' + career.id"
                        (click)="matriculate(career)"
                      >
                        {{ 'UNI.UI.careers.matriculate' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </ng-container>
    </nz-modal>
    <ng-template #wizardFooter>
      <button nz-button (click)="wizardOpen.set(false)">
        {{ 'UNI.UI.action.close' | translate }}
      </button>
      @if (step() === 0) {
        <button
          nz-button
          nzType="primary"
          data-test="w-rank"
          [disabled]="!rankValid()"
          [nzLoading]="saving()"
          (click)="runRank()"
        >
          {{ 'UNI.UI.wizard.rank' | translate }}
        </button>
      } @else {
        <button nz-button data-test="w-back" (click)="step.set(0)">
          {{ 'UNI.UI.action.back' | translate }}
        </button>
      }
    </ng-template>
  `,
})
export class UniCareersComponent implements OnInit {
  protected readonly store = inject(UniCareersStore);
  protected readonly statuses = UNI_ENROLLMENT_STATUSES;
  protected readonly feedback = signal<UniFeedback | null>(null);
  protected readonly formFeedback = signal<UniFeedback | null>(null);
  protected readonly saving = signal(false);
  protected readonly programFilter = signal<string | null>(null);
  protected readonly statusFilter = signal<string | null>(null);
  protected readonly query = signal('');
  protected readonly enrollOpen = signal(false);
  protected readonly wizardOpen = signal(false);
  protected readonly step = signal(0);
  protected readonly draft = signal<PreEnrollDraft>(newPreEnrollDraft());
  protected readonly rank = signal<RankDraft>({
    degree_program_id: null,
    cohort_year: new Date().getFullYear(),
    seats: null,
  });
  protected readonly enrollValid = computed(() => isPreEnrollValid(this.draft()));
  protected readonly rankValid = computed(() => isRankValid(this.rank()));

  ngOnInit(): void {
    void this.store.loadPrograms();
    void this.store.load();
  }

  protected programLabel(program: UniProgram): string {
    return `${program.code} · ${program.name} (${program.academic_year_cohort})`;
  }

  protected onFilter(
    key: 'degree_program_id' | 'enrollment_status' | 'q',
    value: string | null,
  ): void {
    if (key === 'degree_program_id') {
      this.programFilter.set(value);
    } else if (key === 'enrollment_status') {
      this.statusFilter.set(value);
    }
    void this.store.load({ [key]: value, page: 1 });
  }

  protected patch(partial: Partial<PreEnrollDraft>): void {
    this.draft.set({ ...this.draft(), ...partial });
  }

  protected patchRank(partial: Partial<RankDraft>): void {
    this.rank.set({ ...this.rank(), ...partial });
  }

  protected openEnroll(): void {
    this.draft.set(newPreEnrollDraft());
    this.formFeedback.set(null);
    this.enrollOpen.set(true);
  }

  protected openWizard(): void {
    this.step.set(0);
    this.formFeedback.set(null);
    this.wizardOpen.set(true);
  }

  protected async enroll(): Promise<void> {
    const payload = payloadOfPreEnroll(this.draft());
    if (payload === null) {
      return;
    }
    this.saving.set(true);
    const outcome = await this.store.preEnroll(payload);
    this.saving.set(false);
    this.formFeedback.set(outcome.ok ? null : feedbackOf(outcome, ''));
    if (outcome.ok) {
      this.enrollOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'UNI.MSG.career_saved'));
    }
  }

  protected async runRank(): Promise<void> {
    const draft = this.rank();
    if (!isRankValid(draft)) {
      return;
    }
    this.saving.set(true);
    const outcome = await this.store.rank({
      degree_program_id: draft.degree_program_id as string,
      cohort_year: draft.cohort_year as number,
      seats: draft.seats as number,
    });
    this.saving.set(false);
    this.formFeedback.set(outcome.ok ? null : feedbackOf(outcome, ''));
    if (outcome.ok) {
      this.step.set(1);
    }
  }

  protected async matriculate(career: UniCareer): Promise<void> {
    const outcome = await this.store.matriculate(career.id);
    const feedback = feedbackOf(outcome, 'UNI.MSG.matriculated');
    (this.wizardOpen() ? this.formFeedback : this.feedback).set(feedback);
  }
}
