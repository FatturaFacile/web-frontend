import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ActiveBranchStore,
  ART36_REGIME_TYPES,
  Art36RegimeType,
  AuthStore,
  InternalTransfer,
  VatActivity,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { Art36Store } from './multi-branch.stores';
import { isoDate, round2 } from './multi-branch.util';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
}

/** Separate VAT activities of Art. 36 DPR 633/72 (Italian companies): activities with ATECO and pro-rata, and the wizard of the internal transfer invoices (co. 5). */
@Component({
  selector: 'app-multi-branch-art36',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzStepsModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  providers: [Art36Store],
  styleUrl: './multi-branch.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.MULTI_BRANCH_ART36' | translate"
      [subtitle]="'BRANCH.UI.art36_hint' | translate"
    >
      @if (isIt()) {
        <ng-container ngProjectAs="[header-actions]">
          <a
            nz-button
            type="button"
            header-actions
            routerLink="../art36-settlement"
            data-test="go-settlement"
            >{{ 'BRANCH.UI.go_settlement' | translate }}</a
          >
          <button
            nz-button
            nzType="primary"
            type="button"
            header-actions
            data-test="new-activity"
            (click)="openActivity(null)"
          >
            {{ 'BRANCH.UI.new_activity' | translate }}
          </button>
        </ng-container>
      }
    </app-page-header>

    @if (!isIt()) {
      <nz-alert
        data-test="not-applicable"
        nzType="info"
        nzShowIcon
        [nzMessage]="'BRANCH.UI.art36_not_applicable' | translate"
      ></nz-alert>
    } @else {
      @if (feedback(); as notice) {
        <nz-alert
          class="feedback"
          data-test="feedback"
          nzShowIcon
          nzCloseable
          [nzType]="notice.type"
          [nzMessage]="notice.text ?? (notice.key | translate)"
          (nzOnClose)="feedback.set(null)"
        ></nz-alert>
      }
      @if (store.error(); as error) {
        <nz-alert
          class="feedback"
          data-test="load-error"
          nzType="error"
          nzShowIcon
          [nzMessage]="error.detail ?? ('BRANCH.UI.load_error' | translate)"
        ></nz-alert>
      }

      <nz-spin [nzSpinning]="store.loading()">
        <h3>{{ 'BRANCH.UI.activities' | translate }}</h3>
        <nz-table
          #activities
          [nzData]="store.activities()"
          [nzShowPagination]="false"
          nzSize="small"
          data-test="activities-table"
        >
          <thead>
            <tr>
              <th>{{ 'BRANCH.UI.c_code' | translate }}</th>
              <th>{{ 'BRANCH.UI.c_ateco' | translate }}</th>
              <th>{{ 'BRANCH.UI.c_description' | translate }}</th>
              <th>{{ 'BRANCH.UI.c_regime' | translate }}</th>
              <th>{{ 'BRANCH.UI.c_pro_rata' | translate }}</th>
              <th>{{ 'BRANCH.UI.c_status' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (activity of activities.data; track activity.id) {
              <tr [attr.data-test]="'activity-row-' + activity.activity_code">
                <td>
                  <strong>{{ activity.activity_code }}</strong>
                  @if (activity.is_main_activity) {
                    <nz-tag nzColor="blue">{{ 'BRANCH.UI.main_activity' | translate }}</nz-tag>
                  }
                </td>
                <td>{{ activity.ateco_code }}</td>
                <td>{{ activity.description }}</td>
                <td>{{ 'BRANCH.V.REGIME.' + activity.regime_type | translate }}</td>
                <td>{{ activity.pro_rata_deduction_pct | number: '1.2-2' }} %</td>
                <td>
                  <nz-tag [nzColor]="activity.is_active ? 'green' : 'default'">{{
                    (activity.is_active ? 'BRANCH.UI.active' : 'BRANCH.UI.inactive') | translate
                  }}</nz-tag>
                </td>
                <td class="row-actions">
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [attr.data-test]="'edit-' + activity.activity_code"
                    (click)="openActivity(activity)"
                  >
                    {{ 'BRANCH.UI.edit' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'BRANCH.UI.confirm_delete_activity' | translate"
                    (nzOnConfirm)="removeActivity(activity)"
                    [attr.data-test]="'delete-' + activity.activity_code"
                  >
                    {{ 'BRANCH.UI.delete' | translate }}
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7" data-test="empty">{{ 'BRANCH.UI.no_activities' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>

        <div class="section-head">
          <h3>{{ 'BRANCH.UI.transfers' | translate }}</h3>
          <button
            nz-button
            type="button"
            data-test="new-transfer"
            [disabled]="store.activeActivities().length < 2"
            (click)="openTransfer()"
          >
            {{ 'BRANCH.UI.new_transfer' | translate }}
          </button>
        </div>
        <nz-table
          #transfers
          [nzData]="store.transfers()"
          [nzShowPagination]="false"
          nzSize="small"
          data-test="transfers-table"
        >
          <thead>
            <tr>
              <th>{{ 'BRANCH.UI.c_number' | translate }}</th>
              <th>{{ 'BRANCH.UI.c_date' | translate }}</th>
              <th>{{ 'BRANCH.UI.c_from' | translate }}</th>
              <th>{{ 'BRANCH.UI.c_to' | translate }}</th>
              <th>{{ 'BRANCH.UI.c_taxable' | translate }}</th>
              <th>{{ 'BRANCH.UI.c_vat' | translate }}</th>
              <th>{{ 'BRANCH.UI.c_deductible_vat' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (transfer of transfers.data; track transfer.id) {
              <tr>
                <td>
                  {{ transfer.document_number }} <nz-tag>{{ transfer.document_type_code }}</nz-tag>
                </td>
                <td>{{ transfer.transfer_date }}</td>
                <td>{{ transfer.from_activity_code }}</td>
                <td>{{ transfer.to_activity_code }}</td>
                <td>{{ transfer.taxable_amount | number: '1.2-2' }}</td>
                <td>{{ transfer.vat_amount | number: '1.2-2' }}</td>
                <td>
                  {{ transfer.deductible_vat | number: '1.2-2' }} ({{
                    transfer.deduction_percentage | number: '1.0-2'
                  }}
                  %)
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7">{{ 'BRANCH.UI.no_transfers' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-spin>
    }

    <nz-modal
      [nzVisible]="activityOpen()"
      [nzTitle]="
        (editingActivity() ? 'BRANCH.UI.edit_activity' : 'BRANCH.UI.new_activity') | translate
      "
      [nzOkText]="'BRANCH.UI.save' | translate"
      [nzCancelText]="'BRANCH.UI.cancel' | translate"
      [nzOkDisabled]="activityForm.invalid || saving()"
      (nzOnOk)="saveActivity()"
      (nzOnCancel)="activityOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <form [formGroup]="activityForm" class="mb-form" data-test="activity-form">
          <label class="field">
            <span>{{ 'BRANCH.UI.f_activity_code' | translate }}</span>
            <input nz-input formControlName="activity_code" data-test="f-activity-code" />
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_ateco' | translate }}</span>
            <input
              nz-input
              formControlName="ateco_code"
              placeholder="47.11.10"
              data-test="f-ateco"
            />
            @if (activityForm.controls.ateco_code.errors) {
              <small class="error" data-test="e-ateco">{{
                'BRANCH.UI.err_ateco_invalid' | translate
              }}</small>
            }
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_description' | translate }}</span>
            <input nz-input formControlName="description" data-test="f-description" />
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_regime' | translate }}</span>
            <nz-select formControlName="regime_type" data-test="f-regime">
              @for (regime of regimes; track regime) {
                <nz-option
                  [nzValue]="regime"
                  [nzLabel]="'BRANCH.V.REGIME.' + regime | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_pro_rata' | translate }}</span>
            <nz-input-number
              formControlName="pro_rata_deduction_pct"
              [nzMin]="0"
              [nzMax]="100"
              [nzStep]="0.5"
              data-test="f-pro-rata"
            ></nz-input-number>
            <small class="hint">{{ 'BRANCH.UI.hint_pro_rata' | translate }}</small>
          </label>
          <label nz-checkbox for="mb-art36-main-activity" nzId="mb-art36-main-activity" formControlName="is_main_activity">{{
            'BRANCH.UI.f_main_activity' | translate
          }}</label>
          <label nz-checkbox for="mb-art36-active" nzId="mb-art36-active" formControlName="is_active">{{
            'BRANCH.UI.f_is_active' | translate
          }}</label>
          @if (serverError(); as detail) {
            <p class="error" data-test="server-error">{{ detail }}</p>
          }
        </form>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="transferOpen()"
      [nzTitle]="'BRANCH.UI.new_transfer' | translate"
      [nzWidth]="640"
      [nzFooter]="transferFooter"
      (nzOnCancel)="transferOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <nz-steps [nzCurrent]="step()" nzSize="small">
          <nz-step [nzTitle]="'BRANCH.UI.step_activities' | translate"></nz-step>
          <nz-step [nzTitle]="'BRANCH.UI.step_amounts' | translate"></nz-step>
          <nz-step [nzTitle]="'BRANCH.UI.step_result' | translate"></nz-step>
        </nz-steps>
        <form [formGroup]="transferForm" class="mb-form" data-test="transfer-form">
          @if (step() === 0) {
            <label class="field">
              <span>{{ 'BRANCH.UI.f_from_activity' | translate }}</span>
              <nz-select formControlName="from_activity_id" data-test="f-from">
                @for (activity of store.activeActivities(); track activity.id) {
                  <nz-option
                    [nzValue]="activity.id"
                    [nzLabel]="activity.activity_code + ' — ' + activity.description"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'BRANCH.UI.f_to_activity' | translate }}</span>
              <nz-select formControlName="to_activity_id" data-test="f-to">
                @for (activity of store.activeActivities(); track activity.id) {
                  <nz-option
                    [nzValue]="activity.id"
                    [nzLabel]="activity.activity_code + ' — ' + activity.description"
                    [nzDisabled]="activity.id === transferForm.controls.from_activity_id.value"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <p class="hint">{{ 'BRANCH.UI.hint_transfer' | translate }}</p>
          } @else if (step() === 1) {
            <label class="field">
              <span>{{ 'BRANCH.UI.f_transfer_date' | translate }}</span>
              <input
                nz-input
                type="date"
                formControlName="transfer_date"
                data-test="f-transfer-date"
              />
            </label>
            <label class="field">
              <span>{{ 'BRANCH.UI.f_taxable_amount' | translate }}</span>
              <nz-input-number
                formControlName="taxable_amount"
                [nzMin]="0.01"
                [nzStep]="10"
                data-test="f-taxable"
              ></nz-input-number>
            </label>
            <label class="field">
              <span>{{ 'BRANCH.UI.f_vat_rate' | translate }}</span>
              <nz-input-number
                formControlName="vat_rate"
                [nzMin]="0.01"
                [nzMax]="100"
                data-test="f-vat-rate"
              ></nz-input-number>
            </label>
            <label class="field">
              <span>{{ 'BRANCH.UI.f_description' | translate }}</span>
              <input nz-input formControlName="description" data-test="f-transfer-description" />
            </label>
            <dl class="result" data-test="transfer-preview">
              <dt>{{ 'BRANCH.UI.c_vat' | translate }}</dt>
              <dd>{{ preview().vat | number: '1.2-2' }}</dd>
              <dt>
                {{ 'BRANCH.UI.c_deductible_vat' | translate }} ({{
                  preview().percentage | number: '1.0-2'
                }}
                %)
              </dt>
              <dd>{{ preview().deductible | number: '1.2-2' }}</dd>
            </dl>
          } @else if (issued(); as transfer) {
            <nz-alert
              data-test="transfer-issued"
              nzType="success"
              nzShowIcon
              [nzMessage]="
                ('BRANCH.UI.transfer_issued' | translate) + ': ' + transfer.document_number
              "
            ></nz-alert>
          }
          @if (serverError(); as detail) {
            <p class="error" data-test="server-error">{{ detail }}</p>
          }
        </form>
      </ng-container>
    </nz-modal>
    <ng-template #transferFooter>
      @if (step() > 0 && step() < 2) {
        <button nz-button type="button" data-test="step-back" (click)="step.set(step() - 1)">
          {{ 'BRANCH.UI.back' | translate }}
        </button>
      }
      @if (step() === 0) {
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="step-next"
          [disabled]="!stepOneValid()"
          (click)="step.set(1)"
        >
          {{ 'BRANCH.UI.next' | translate }}
        </button>
      } @else if (step() === 1) {
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="issue-transfer"
          [disabled]="transferForm.invalid || saving()"
          (click)="issueTransfer()"
        >
          {{ 'BRANCH.UI.issue' | translate }}
        </button>
      } @else {
        <button
          nz-button
          type="button"
          data-test="close-transfer"
          (click)="transferOpen.set(false)"
        >
          {{ 'BRANCH.UI.close' | translate }}
        </button>
      }
    </ng-template>
  `,
})
export class MultiBranchArt36Component {
  protected readonly store = inject(Art36Store);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthStore);
  private readonly active = inject(ActiveBranchStore);

  protected readonly regimes = ART36_REGIME_TYPES;
  protected readonly isIt = computed(() => this.auth.activeJurisdiction() !== 'CH');
  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly activityOpen = signal(false);
  protected readonly editingActivity = signal<VatActivity | null>(null);
  protected readonly transferOpen = signal(false);
  protected readonly step = signal(0);
  protected readonly saving = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly issued = signal<InternalTransfer | null>(null);

  readonly activityForm = this.fb.group({
    activity_code: [
      '',
      [Validators.required, Validators.maxLength(30), Validators.pattern(/^[A-Za-z0-9._-]+$/)],
    ],
    ateco_code: ['', Validators.pattern(/^(\d{2}(\.\d{1,2}(\.\d{1,2})?)?)?$/)],
    description: ['', [Validators.required, Validators.maxLength(255)]],
    regime_type: ['Mandatory_Art36_Co2_4' as Art36RegimeType, Validators.required],
    pro_rata_deduction_pct: [100, [Validators.required, Validators.min(0), Validators.max(100)]],
    is_main_activity: [false],
    is_active: [true],
  });

  readonly transferForm = this.fb.group({
    from_activity_id: ['', Validators.required],
    to_activity_id: ['', Validators.required],
    transfer_date: [isoDate(new Date()), Validators.required],
    taxable_amount: [0, [Validators.required, Validators.min(0.01)]],
    vat_rate: [22, [Validators.required, Validators.min(0.01), Validators.max(100)]],
    description: ['', [Validators.required, Validators.maxLength(255)]],
  });

  private readonly transferValue = signal(this.transferForm.getRawValue());
  /** VAT of the transfer and the part deductible at the pro-rata of the receiving activity (as the API computes them). */
  protected readonly preview = computed(() => {
    const value = this.transferValue();
    const vat = round2((value.taxable_amount * value.vat_rate) / 100);
    const percentage =
      this.store.activities().find((activity) => activity.id === value.to_activity_id)
        ?.pro_rata_deduction_pct ?? 100;
    return { vat, percentage, deductible: round2((vat * percentage) / 100) };
  });

  constructor() {
    this.transferForm.valueChanges.subscribe(() =>
      this.transferValue.set(this.transferForm.getRawValue()),
    );

    effect(() => {
      this.active.revision();
      if (this.isIt()) {
        untracked(() => void this.store.load());
      }
    });
  }

  protected stepOneValid(): boolean {
    const { from_activity_id, to_activity_id } = this.transferForm.getRawValue();
    return from_activity_id !== '' && to_activity_id !== '' && from_activity_id !== to_activity_id;
  }

  protected openActivity(activity: VatActivity | null): void {
    this.editingActivity.set(activity);
    this.serverError.set(null);
    this.activityForm.reset(
      activity
        ? {
            activity_code: activity.activity_code,
            ateco_code: activity.ateco_code ?? '',
            description: activity.description,
            regime_type: activity.regime_type,
            pro_rata_deduction_pct: activity.pro_rata_deduction_pct,
            is_main_activity: activity.is_main_activity,
            is_active: activity.is_active,
          }
        : {},
    );
    this.activityOpen.set(true);
  }

  protected async saveActivity(): Promise<void> {
    if (this.activityForm.invalid) {
      return;
    }
    const value = this.activityForm.getRawValue();
    this.saving.set(true);
    this.serverError.set(null);
    const outcome = await this.store.saveActivity(
      { ...value, ateco_code: value.ateco_code || null },
      this.editingActivity()?.id,
    );
    this.saving.set(false);

    if (outcome.ok) {
      this.activityOpen.set(false);
      this.feedback.set({ type: 'success', key: 'BRANCH.UI.saved', text: null });
    } else {
      this.serverError.set(outcome.problem?.detail ?? null);
    }
  }

  protected async removeActivity(activity: VatActivity): Promise<void> {
    const outcome = await this.store.removeActivity(activity.id);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'BRANCH.UI.deleted', text: null }
        : { type: 'error', key: 'BRANCH.UI.delete_failed', text: outcome.problem?.detail ?? null },
    );
  }

  protected openTransfer(): void {
    this.step.set(0);
    this.issued.set(null);
    this.serverError.set(null);
    this.transferForm.reset({
      transfer_date: isoDate(new Date()),
      vat_rate: 22,
      taxable_amount: 0,
    });
    this.transferValue.set(this.transferForm.getRawValue());
    this.transferOpen.set(true);
  }

  protected async issueTransfer(): Promise<void> {
    if (this.transferForm.invalid) {
      return;
    }
    this.saving.set(true);
    this.serverError.set(null);
    const outcome = await this.store.issueTransfer(this.transferForm.getRawValue());
    this.saving.set(false);

    if (outcome.ok) {
      this.issued.set(outcome.value);
      this.step.set(2);
    } else {
      this.serverError.set(outcome.problem?.detail ?? null);
    }
  }
}
