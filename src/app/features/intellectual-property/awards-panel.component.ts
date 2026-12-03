import { Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { catchError, debounceTime, firstValueFrom, of, switchMap } from 'rxjs';
import {
  IntellectualPropertyApiService,
  IP_AWARD_REGIMES,
  IP_CURRENCIES,
  IP_INVENTION_CATEGORIES,
  IpAward,
  IpAwardPayload,
  IpAwardPreview,
  IpCurrency,
  PermissionsService,
  TranslateService,
} from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';
import { EntityPickerComponent } from './entity-picker.component';
import { IpFeedbackService } from './ip-feedback.service';
import { IpLookupsService } from './ip-lookups.service';
import {
  blankToNull,
  INTELLECTUAL_PROPERTY_MODULE,
  numberOrNull,
  todayParam,
} from './intellectual-property.util';

/** Pause after the last keystroke before the live preview of the award runs. */
export const AWARD_PREVIEW_DEBOUNCE_MS = 350;

/**
 * Employee inventors of a family: the fair award calculator (live preview with its calculation basis), the register of the awards
 * and their approval and payment. Regimes: Italian Art. 64 CPI, Swiss Art. 332 CO and contractual.
 */
@Component({
  selector: 'app-ip-awards-panel',
  imports: [
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    EntityPickerComponent,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
  ],
  styleUrl: './ip-forms.scss',
  template: `
    <nz-table #table nzSize="small" [nzData]="awards()" [nzShowPagination]="false">
      <thead>
        <tr>
          <th scope="col">{{ 'intellectualProperty.column.inventor' | translate }}</th>
          <th scope="col">{{ 'intellectualProperty.field.awardRegime' | translate }}</th>
          <th scope="col">{{ 'intellectualProperty.field.inventionCategory' | translate }}</th>
          <th scope="col" class="num">
            {{ 'intellectualProperty.field.contributionPercentage' | translate }}
          </th>
          <th scope="col" class="num">{{ 'intellectualProperty.column.award' | translate }}</th>
          <th scope="col">{{ 'intellectualProperty.column.status' | translate }}</th>
          <th scope="col"></th>
        </tr>
      </thead>
      <tbody>
        @for (row of table.data; track row.id) {
          <tr>
            <th scope="row">{{ inventorName(row) }}</th>
            <td>{{ 'intellectualProperty.awardRegime.' + row.legal_regime | translate }}</td>
            <td>{{ 'intellectualProperty.category.' + row.invention_category | translate }}</td>
            <td class="num">{{ row.contribution_percentage }}%</td>
            <td class="num">{{ row.award_amount | money: row.currency }}</td>
            <td>
              <nz-tag
                [nzColor]="
                  row.payment_status === 'PAID'
                    ? 'green'
                    : row.payment_status === 'APPROVED'
                      ? 'blue'
                      : 'default'
                "
                >{{ 'intellectualProperty.awardStatus.' + row.payment_status | translate }}</nz-tag
              >
              @if (row.paid_date) {
                <small class="muted">{{ row.paid_date }}</small>
              }
            </td>
            <td class="actions">
              <button nz-button nzSize="small" type="button" (click)="basisOf.set(row)">
                {{ 'intellectualProperty.action.showBasis' | translate }}
              </button>
              @if (canWrite) {
                @if (row.payment_status === 'CALCULATED') {
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    type="button"
                    (click)="approve(row)"
                  >
                    {{ 'intellectualProperty.action.approve' | translate }}
                  </button>
                }
                @if (row.payment_status === 'APPROVED') {
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    type="button"
                    (click)="openPay(row)"
                  >
                    {{ 'intellectualProperty.action.markPaid' | translate }}
                  </button>
                }
                @if (row.payment_status !== 'PAID') {
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    (click)="confirmDelete(row)"
                  >
                    {{ 'intellectualProperty.action.delete' | translate }}
                  </button>
                }
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
    @if (awards().length === 0) {
      <nz-empty [nzNotFoundContent]="'intellectualProperty.award.empty' | translate"></nz-empty>
    }

    @if (basisOf(); as award) {
      @if (award.award_calculation_basis; as basis) {
        <div class="section-title">{{ 'intellectualProperty.award.basis' | translate }}</div>
        <ul class="basis">
          <li>
            {{ 'intellectualProperty.award.patentValue' | translate }}: {{ basis.patent_value }}
          </li>
          <li>
            {{ 'intellectualProperty.award.companyShare' | translate }}:
            {{ basis.company_contribution_pct }}%
          </li>
          <li>
            {{ 'intellectualProperty.award.inventorShare' | translate }}:
            {{ basis.inventor_contribution_pct }}%
          </li>
          <li>{{ 'intellectualProperty.award.fairValue' | translate }}: {{ basis.fair_value }}</li>
          <li>
            {{ 'intellectualProperty.award.categoryFactor' | translate }}:
            {{ basis.category_factor }}
          </li>
          <li>
            {{ 'intellectualProperty.award.salaryOffset' | translate }}:
            {{ basis.salary_offset }} ({{ basis.salary_inclusion_pct }}%)
          </li>
        </ul>
      }
    }

    @if (canWrite) {
      <div class="section-title">{{ 'intellectualProperty.award.calculator' | translate }}</div>
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="grid">
          <label class="field" for="ipw-regime">
            <span>{{ 'intellectualProperty.field.awardRegime' | translate }}</span>
            <nz-select nzId="ipw-regime" formControlName="legal_regime">
              @for (item of regimes; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'intellectualProperty.awardRegime.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ipw-category">
            <span>{{ 'intellectualProperty.field.inventionCategory' | translate }}</span>
            <nz-select nzId="ipw-category" formControlName="invention_category">
              @for (item of categories; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'intellectualProperty.category.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ipw-currency">
            <span>{{ 'intellectualProperty.field.currency' | translate }}</span>
            <nz-select nzId="ipw-currency" formControlName="currency">
              @for (item of currencies; track item) {
                <nz-option [nzValue]="item" [nzLabel]="item"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ipw-value">
            <span>{{ 'intellectualProperty.field.patentValue' | translate }}</span>
            <nz-input-number
              nzId="ipw-value"
              formControlName="patent_value"
              [nzMin]="0"
              [nzStep]="1000"
            ></nz-input-number>
          </label>
          <label class="field" for="ipw-salary">
            <span>{{ 'intellectualProperty.field.annualSalary' | translate }}</span>
            <nz-input-number
              nzId="ipw-salary"
              formControlName="annual_salary"
              [nzMin]="0"
              [nzStep]="1000"
            ></nz-input-number>
          </label>
          <label class="field" for="ipw-company">
            <span>{{ 'intellectualProperty.field.companyContribution' | translate }}</span>
            <nz-input-number
              nzId="ipw-company"
              formControlName="company_contribution_pct"
              [nzMin]="0"
              [nzMax]="100"
            ></nz-input-number>
          </label>
          <label class="field" for="ipw-contribution">
            <span>{{ 'intellectualProperty.field.contributionPercentage' | translate }}</span>
            <nz-input-number
              nzId="ipw-contribution"
              formControlName="contribution_percentage"
              [nzMin]="0.01"
              [nzMax]="100"
            ></nz-input-number>
          </label>
          <label class="field" for="ipw-inclusion">
            <span>{{ 'intellectualProperty.field.salaryInclusion' | translate }}</span>
            <nz-input-number
              nzId="ipw-inclusion"
              formControlName="salary_inclusion_pct"
              [nzMin]="0"
              [nzMax]="100"
            ></nz-input-number>
          </label>
          <label class="field" for="ipw-employee">
            <span>{{ 'intellectualProperty.field.employee' | translate }}</span>
            <app-ip-entity-picker
              inputId="ipw-employee"
              [lookup]="lookups.employees"
              [value]="form.controls.employee_id.value"
              (valueChange)="form.controls.employee_id.setValue($event)"
            ></app-ip-entity-picker>
          </label>
          <label class="field" for="ipw-external">
            <span>{{ 'intellectualProperty.field.externalInventor' | translate }}</span>
            <input
              nz-input
              id="ipw-external"
              formControlName="external_inventor_name"
              maxlength="160"
            />
          </label>
        </div>

        @if (previewError(); as key) {
          <nz-alert
            class="feedback"
            nzType="warning"
            nzShowIcon
            [nzMessage]="key | translate"
          ></nz-alert>
        }
        @if (preview(); as result) {
          <div class="summary">
            <div class="cell strong">
              <span>{{ 'intellectualProperty.award.awardAmount' | translate }}</span>
              <strong>{{ result.award_amount | money: form.controls.currency.value }}</strong>
            </div>
            <div class="cell">
              <span>{{ 'intellectualProperty.award.fairValue' | translate }}</span>
              <strong>{{ result.basis.fair_value | money: form.controls.currency.value }}</strong>
            </div>
            <div class="cell">
              <span>{{ 'intellectualProperty.award.categoryFactor' | translate }}</span>
              <strong>{{ result.basis.category_factor }}</strong>
            </div>
            <div class="cell">
              <span>{{ 'intellectualProperty.award.salaryOffset' | translate }}</span>
              <strong>{{
                result.basis.salary_offset | money: form.controls.currency.value
              }}</strong>
            </div>
            @if (result.basis.capped) {
              <div class="cell">
                <span>{{ 'intellectualProperty.award.salaryCap' | translate }}</span>
                <strong>{{ result.basis.salary_cap | money: form.controls.currency.value }}</strong>
              </div>
            }
          </div>
        }
        <div class="footer">
          <button nz-button nzType="primary" type="submit" [disabled]="!canSave() || saving()">
            {{ 'intellectualProperty.action.saveAward' | translate }}
          </button>
        </div>
      </form>
    }

    <nz-modal
      [nzVisible]="paying() !== null"
      [nzFooter]="null"
      [nzTitle]="'intellectualProperty.award.payTitle' | translate"
      (nzOnCancel)="paying.set(null)"
    >
      <ng-container *nzModalContent>
        <label class="field" for="ipw-paid-date">
          <span>{{ 'intellectualProperty.field.paidDate' | translate }}</span>
          <input nz-input id="ipw-paid-date" type="date" [max]="today" #paidInput [value]="today" />
        </label>
        <div class="footer">
          <button nz-button type="button" (click)="paying.set(null)">
            {{ 'intellectualProperty.action.cancel' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            type="button"
            [disabled]="saving()"
            (click)="pay(paidInput.value)"
          >
            {{ 'intellectualProperty.action.markPaid' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class AwardsPanelComponent {
  private readonly api = inject(IntellectualPropertyApiService);
  private readonly feedback = inject(IpFeedbackService);
  private readonly modal = inject(NzModalService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly destroyRef = inject(DestroyRef);
  readonly lookups = inject(IpLookupsService);

  readonly familyId = input.required<string>();

  readonly canWrite = inject(PermissionsService).canWrite(INTELLECTUAL_PROPERTY_MODULE);
  readonly regimes = IP_AWARD_REGIMES;
  readonly categories = IP_INVENTION_CATEGORIES;
  readonly currencies = IP_CURRENCIES;
  readonly today = todayParam();

  readonly awards = signal<IpAward[]>([]);
  readonly preview = signal<IpAwardPreview | null>(null);
  readonly previewError = signal<string | null>(null);
  readonly basisOf = signal<IpAward | null>(null);
  readonly paying = signal<IpAward | null>(null);
  readonly saving = signal(false);
  private readonly employeeNames = signal<Record<string, string>>({});

  readonly form = this.fb.group({
    legal_regime: ['IT_ART_64_CPI' as IpAward['legal_regime'], Validators.required],
    invention_category: ['SERVICE_INVENTION' as IpAward['invention_category'], Validators.required],
    currency: ['EUR' as IpCurrency],
    patent_value: [null as number | null, [Validators.required, Validators.min(0)]],
    annual_salary: [null as number | null],
    company_contribution_pct: [null as number | null],
    contribution_percentage: [null as number | null, [Validators.required, Validators.min(0.01)]],
    salary_inclusion_pct: [null as number | null],
    employee_id: [null as string | null],
    external_inventor_name: [''],
  });

  constructor() {
    effect(() => {
      const id = this.familyId();
      untracked(() => void this.load(id));
    });

    this.form.valueChanges
      .pipe(
        debounceTime(AWARD_PREVIEW_DEBOUNCE_MS),
        switchMap(() => {
          const payload = this.payload();
          if (payload === null) {
            return of({ preview: null, errorKey: null as string | null });
          }
          return this.api.previewAward(payload).pipe(
            switchMap((response) =>
              of({ preview: response.data, errorKey: null as string | null }),
            ),
            catchError(() =>
              of({
                preview: null,
                errorKey: 'intellectualProperty.error.generic' as string | null,
              }),
            ),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((outcome) => {
        this.preview.set(outcome.preview);
        this.previewError.set(outcome.errorKey);
      });
  }

  /** The preview needs the value of the patent and the share of the inventor; the save needs an inventor too. */
  payload(): IpAwardPayload | null {
    const value = this.form.getRawValue();
    const patentValue = numberOrNull(value.patent_value);
    const contribution = numberOrNull(value.contribution_percentage);
    if (patentValue === null || contribution === null || contribution <= 0) {
      return null;
    }
    return {
      legal_regime: value.legal_regime,
      invention_category: value.invention_category,
      patent_value: patentValue,
      annual_salary: numberOrNull(value.annual_salary),
      company_contribution_pct: numberOrNull(value.company_contribution_pct),
      contribution_percentage: contribution,
      salary_inclusion_pct: numberOrNull(value.salary_inclusion_pct),
      employee_id: value.employee_id,
      external_inventor_name: blankToNull(value.external_inventor_name),
      currency: value.currency,
    };
  }

  canSave(): boolean {
    const value = this.form.getRawValue();
    return (
      this.payload() !== null &&
      (value.employee_id !== null || blankToNull(value.external_inventor_name) !== null)
    );
  }

  inventorName(row: IpAward): string {
    if (row.employee_id !== null) {
      return this.employeeNames()[row.employee_id] ?? row.external_inventor_name ?? row.employee_id;
    }
    return row.external_inventor_name ?? '';
  }

  async load(id: string = this.familyId()): Promise<void> {
    try {
      const response = await firstValueFrom(this.api.listAwards(id));
      this.awards.set(response.data);
      await this.resolveEmployees(response.data);
    } catch {
      this.feedback.fail({
        ok: false,
        errorKey: 'intellectualProperty.error.generic',
        detail: null,
        errors: {},
      });
    }
  }

  private async resolveEmployees(awards: IpAward[]): Promise<void> {
    const known = this.employeeNames();
    const ids = [
      ...new Set(awards.map((a) => a.employee_id).filter((v): v is string => v !== null)),
    ].filter((id) => known[id] === undefined);
    const resolved = await Promise.allSettled(
      ids.map((id) => firstValueFrom(this.lookups.employees.resolve(id))),
    );
    const names = { ...known };
    resolved.forEach((entry) => {
      if (entry.status === 'fulfilled') {
        names[entry.value.id] = entry.value.label;
      }
    });
    this.employeeNames.set(names);
  }

  async save(): Promise<void> {
    const payload = this.payload();
    if (payload === null || !this.canSave()) {
      return;
    }
    this.saving.set(true);
    const result = await this.feedback.attempt(
      this.api.createAward(this.familyId(), payload),
      'intellectualProperty.message.awardSaved',
    );
    this.saving.set(false);
    if (result.data) {
      await this.load();
    }
  }

  async approve(row: IpAward): Promise<void> {
    const result = await this.feedback.attempt(
      this.api.approveAward(row.id),
      'intellectualProperty.message.awardApproved',
    );
    if (result.data) {
      await this.load();
    }
  }

  openPay(row: IpAward): void {
    this.paying.set(row);
  }

  async pay(paidDate: string): Promise<void> {
    const row = this.paying();
    if (row === null || paidDate === '') {
      return;
    }
    this.saving.set(true);
    const result = await this.feedback.attempt(
      this.api.payAward(row.id, paidDate),
      'intellectualProperty.message.awardPaid',
    );
    this.saving.set(false);
    if (result.data) {
      this.paying.set(null);
      await this.load();
    }
  }

  confirmDelete(row: IpAward): void {
    this.modal.confirm({
      nzTitle: this.translate.instant('intellectualProperty.award.deleteTitle'),
      nzContent: this.translate.instant('intellectualProperty.award.deleteHint'),
      nzOkDanger: true,
      nzOkText: this.translate.instant('intellectualProperty.action.delete'),
      nzCancelText: this.translate.instant('intellectualProperty.action.cancel'),
      nzOnOk: async () => {
        const result = await this.feedback.attempt(
          this.api.deleteAward(row.id),
          'intellectualProperty.message.awardDeleted',
        );
        if (result.outcome.ok) {
          await this.load();
        }
      },
    });
  }
}
