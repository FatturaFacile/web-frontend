import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CI_COVERED_ASSET_TYPES, CiCoveredAssetType } from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { CiFeedback } from './ci-feedback';
import {
  alertColor,
  claimStatusColor,
  deferralStatusColor,
  enumKey,
  isUuid,
  policyStatusColor,
  todayParam,
} from './corporate-insurance.util';
import { PolicyDetailStore } from './policy-detail.store';
import { PolicyFormComponent } from './policy-form.component';
import { UncoveredAssetsDrawerComponent } from './uncovered-assets-drawer.component';

/**
 * Policy detail (Mod 225): general and fiscal terms, the covered assets and fleet matrix with the detect-and-assign drawer, the competence deferrals
 * and accruals with the posting to the ledger, and the claims of the policy.
 */
@Component({
  selector: 'app-ci-policy-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MoneyPipe,
    PageHeaderComponent,
    PolicyFormComponent,
    RouterLink,
    TranslatePipe,
    UncoveredAssetsDrawerComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzDescriptionsModule,
    NzEmptyModule,
    NzGridModule,
    NzInputModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  providers: [PolicyDetailStore],
  template: `
    <app-page-header
      [title]="
        store.policy()?.policy_number ??
        ('PAGE_TITLE.CORPORATE_INSURANCE_POLICY_DETAIL' | translate)
      "
      [subtitle]="'PAGE_TITLE.CORPORATE_INSURANCE_POLICY_DETAIL' | translate"
    ></app-page-header>

    <div class="toolbar">
      <a nz-button routerLink="/corporate-insurance/policies">{{
        'corporate_insurance.action.back' | translate
      }}</a>
      @if (store.policy()) {
        <button nz-button (click)="formOpen.set(true)">
          {{ 'corporate_insurance.action.edit' | translate }}
        </button>
      }
    </div>

    @if (store.error(); as key) {
      <nz-alert
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="key | translate"
        (nzOnClose)="store.clearError()"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading() || store.busy()">
      @if (store.policy(); as policy) {
        <nz-tabs [nzSelectedIndex]="tab()" (nzSelectedIndexChange)="tab.set($event)">
          <!-- General and fiscal -->
          <nz-tab [nzTitle]="'corporate_insurance.tab.general_fiscal' | translate">
            <nz-descriptions
              nzBordered
              nzSize="small"
              [nzColumn]="{ xxl: 3, xl: 3, lg: 2, md: 2, sm: 1, xs: 1 }"
            >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.policy_number' | translate"
                >{{ policy.policy_number }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.internal_protocol' | translate"
                >{{ policy.internal_protocol }}</nz-descriptions-item
              >
              <nz-descriptions-item [nzTitle]="'corporate_insurance.label.status' | translate">
                <nz-tag [nzColor]="statusColor(policy.status)">{{
                  enumKey('policy_status', policy.status) | translate
                }}</nz-tag>
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'corporate_insurance.label.category' | translate">{{
                enumKey('policy_category', policy.category) | translate
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'corporate_insurance.label.insurer' | translate">{{
                policy.insurer_name
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'corporate_insurance.label.broker' | translate">
                {{ policy.broker_name }}
                @if (policy.broker_email) {
                  <br /><a [href]="'mailto:' + policy.broker_email">{{ policy.broker_email }}</a>
                }
                @if (policy.broker_phone) {
                  <br />{{ policy.broker_phone }}
                }
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'corporate_insurance.label.period' | translate"
                >{{ policy.effective_date }} → {{ policy.expiration_date }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.payment_frequency' | translate"
                >{{
                  enumKey('payment_frequency', policy.payment_frequency) | translate
                }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.fiscal_jurisdiction' | translate"
                >{{
                  enumKey('jurisdiction', policy.fiscal_jurisdiction) | translate
                }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.net_premium' | translate"
                >{{ policy.provisional_premium | money: policy.currency }}</nz-descriptions-item
              >
              <nz-descriptions-item [nzTitle]="enumKey('tax_kind', policy.tax_kind) | translate">
                {{ policy.tax_amount | money: policy.currency }} ({{ policy.tax_rate }}%)
              </nz-descriptions-item>
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.gross_premium' | translate"
                >{{ policy.gross_premium | money: policy.currency }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.vat_exemption' | translate"
                >{{
                  enumKey('vat_exemption', policy.vat_exemption_code) | translate
                }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.ceiling_amount' | translate"
                >{{ policy.ceiling_amount | money: policy.currency }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.deductible_fixed' | translate"
                >{{ policy.deductible_fixed | money: policy.currency }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.uncovered_percentage' | translate"
              >
                {{ policy.uncovered_percentage }}% ·
                {{ 'corporate_insurance.label.uncovered_min' | translate }}
                {{ policy.uncovered_min | money: policy.currency }}
                @if (policy.uncovered_max !== null) {
                  · {{ 'corporate_insurance.label.uncovered_max' | translate }}
                  {{ policy.uncovered_max | money: policy.currency }}
                }
              </nz-descriptions-item>
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.tacit_renewal' | translate"
              >
                @if (policy.tacit_renewal) {
                  <nz-tag nzColor="volcano">{{
                    'corporate_insurance.label.yes' | translate
                  }}</nz-tag>
                } @else {
                  {{ 'corporate_insurance.label.no' | translate }}
                }
              </nz-descriptions-item>
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.renewal_countdown' | translate"
              >
                {{ 'corporate_insurance.label.notice_deadline' | translate }}:
                {{ policy.renewal.notice_deadline }}
                <nz-tag [nzColor]="alertColor(policy.renewal.alert_level, policy.renewal.lapsed)">
                  @if (policy.renewal.lapsed) {
                    {{ 'corporate_insurance.label.lapsed' | translate }}
                  } @else {
                    {{ policy.renewal.days_to_deadline }}
                    {{ 'corporate_insurance.label.days' | translate }}
                  }
                </nz-tag>
              </nz-descriptions-item>
              @if (policy.is_adjustable) {
                <nz-descriptions-item
                  [nzTitle]="'corporate_insurance.label.adjustment_basis' | translate"
                >
                  {{ enumKey('adjustment_basis', policy.adjustment_basis) | translate }} ·
                  {{ policy.adjustment_rate_per_mille }}‰
                  @if (policy.minimum_guaranteed_premium !== null) {
                    · {{ 'corporate_insurance.label.minimum_guaranteed_premium' | translate }}
                    {{ policy.minimum_guaranteed_premium | money: policy.currency }}
                  }
                </nz-descriptions-item>
              }
              @if (policy.notes) {
                <nz-descriptions-item [nzTitle]="'corporate_insurance.label.notes' | translate">{{
                  policy.notes
                }}</nz-descriptions-item>
              }
            </nz-descriptions>

            @if (policy.sub_limits.length > 0) {
              <h4 class="section">{{ 'corporate_insurance.label.sub_limits' | translate }}</h4>
              <nz-table
                #limits
                nzSize="small"
                [nzData]="policy.sub_limits"
                [nzShowPagination]="false"
              >
                <thead>
                  <tr>
                    <th scope="col">
                      {{ 'corporate_insurance.label.sub_limit_label' | translate }}
                    </th>
                    <th scope="col">
                      {{ 'corporate_insurance.label.sub_limit_amount' | translate }}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  @for (limit of limits.data; track limit.label) {
                    <tr>
                      <td>{{ limit.label }}</td>
                      <td>{{ limit.amount | money: policy.currency }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
          </nz-tab>

          <!-- Covered assets and fleet matrix -->
          <nz-tab [nzTitle]="'corporate_insurance.tab.assets' | translate">
            <div class="toolbar">
              <button nz-button nzType="primary" (click)="gapOpen.set(true)">
                {{ 'corporate_insurance.action.detect_gaps' | translate }}
              </button>
            </div>

            <h4 class="section">{{ 'corporate_insurance.label.coverage_matrix' | translate }}</h4>
            @if (store.assets().length === 0) {
              <nz-empty
                [nzNotFoundContent]="'corporate_insurance.label.no_assets' | translate"
              ></nz-empty>
            } @else {
              <nz-table
                #links
                nzSize="small"
                nzTableLayout="auto"
                [nzData]="store.assets()"
                [nzShowPagination]="false"
              >
                <thead>
                  <tr>
                    <th scope="col">{{ 'corporate_insurance.label.asset_type' | translate }}</th>
                    <th scope="col">{{ 'corporate_insurance.label.asset' | translate }}</th>
                    <th scope="col">
                      {{ 'corporate_insurance.label.declared_value' | translate }}
                    </th>
                    <th scope="col">{{ 'corporate_insurance.label.sub_limit' | translate }}</th>
                    <th scope="col">
                      {{ 'corporate_insurance.label.coverage_start' | translate }}
                    </th>
                    <th scope="col">{{ 'corporate_insurance.label.coverage_end' | translate }}</th>
                    <th scope="col">{{ 'corporate_insurance.label.actions' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (link of links.data; track link.id) {
                    <tr>
                      <td>
                        <nz-tag>{{
                          enumKey('covered_asset_type', link.asset_type) | translate
                        }}</nz-tag>
                      </td>
                      <td>{{ link.asset_label ?? link.asset_id }}</td>
                      <td>{{ link.declared_value | money: policy.currency }}</td>
                      <td>{{ link.sub_limit | money: policy.currency }}</td>
                      <td>{{ link.coverage_start }}</td>
                      <td>{{ link.coverage_end }}</td>
                      <td>
                        <button
                          nz-button
                          nzSize="small"
                          nzDanger
                          nz-popconfirm
                          [nzPopconfirmTitle]="'corporate_insurance.action.detach' | translate"
                          (nzOnConfirm)="detach(link.id)"
                        >
                          {{ 'corporate_insurance.action.detach' | translate }}
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }

            <h4 class="section">{{ 'corporate_insurance.label.attach_asset' | translate }}</h4>
            <div class="attach">
              <nz-select
                [attr.aria-label]="'corporate_insurance.label.asset_type' | translate"
                [ngModel]="attachType()"
                (ngModelChange)="attachType.set($event)"
              >
                @for (type of assetTypes; track type) {
                  <nz-option
                    [nzValue]="type"
                    [nzLabel]="enumKey('covered_asset_type', type) | translate"
                  ></nz-option>
                }
              </nz-select>
              <input
                nz-input
                [attr.aria-label]="'corporate_insurance.label.asset' | translate"
                [placeholder]="'corporate_insurance.label.asset' | translate"
                [ngModel]="attachId()"
                (ngModelChange)="attachId.set($event)"
              />
              <nz-input-number
                [attr.aria-label]="'corporate_insurance.label.declared_value' | translate"
                [nzPlaceHolder]="'corporate_insurance.label.declared_value' | translate"
                [nzMin]="0"
                [nzPrecision]="2"
                [ngModel]="attachValue()"
                (ngModelChange)="attachValue.set($event)"
              ></nz-input-number>
              <button nz-button nzType="primary" [disabled]="!canAttach()" (click)="attach()">
                {{ 'corporate_insurance.action.attach' | translate }}
              </button>
            </div>
          </nz-tab>

          <!-- Deferrals and accruals -->
          <nz-tab [nzTitle]="'corporate_insurance.tab.deferrals' | translate">
            @if (store.plan(); as plan) {
              <div nz-row [nzGutter]="[16, 16]">
                <div nz-col nzXs="24" nzMd="8">
                  <nz-statistic
                    [nzValue]="plan.summary.posted_amount | money: policy.currency"
                    [nzTitle]="'corporate_insurance.label.posted_amount' | translate"
                  ></nz-statistic>
                </div>
                <div nz-col nzXs="24" nzMd="8">
                  <nz-statistic
                    [nzValue]="plan.summary.pending_amount | money: policy.currency"
                    [nzTitle]="'corporate_insurance.label.pending_amount' | translate"
                  ></nz-statistic>
                </div>
                <div nz-col nzXs="24" nzMd="8">
                  <nz-statistic
                    [nzValue]="plan.summary.total_amount | money: policy.currency"
                    [nzTitle]="'corporate_insurance.label.total_amount' | translate"
                  ></nz-statistic>
                </div>
              </div>

              @if (plan.summary.by_fiscal_year.length > 0) {
                <nz-table
                  #years
                  nzSize="small"
                  [nzData]="plan.summary.by_fiscal_year"
                  [nzShowPagination]="false"
                >
                  <thead>
                    <tr>
                      <th scope="col">{{ 'corporate_insurance.label.fiscal_year' | translate }}</th>
                      <th scope="col">
                        {{ 'corporate_insurance.label.posted_amount' | translate }}
                      </th>
                      <th scope="col">
                        {{ 'corporate_insurance.label.pending_amount' | translate }}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (year of years.data; track year.fiscal_year) {
                      <tr>
                        <td>{{ year.fiscal_year }}</td>
                        <td>{{ year.posted | money: policy.currency }}</td>
                        <td>{{ year.pending | money: policy.currency }}</td>
                      </tr>
                    }
                  </tbody>
                </nz-table>
              }
            }

            <nz-card
              class="card"
              nzSize="small"
              [nzTitle]="'corporate_insurance.label.deferral_plan' | translate"
            >
              <div class="attach">
                <nz-input-number
                  [attr.aria-label]="'corporate_insurance.label.deferral_total_cost' | translate"
                  [nzPlaceHolder]="'corporate_insurance.label.deferral_total_cost' | translate"
                  [nzMin]="0"
                  [nzPrecision]="2"
                  [ngModel]="totalCost()"
                  (ngModelChange)="totalCost.set($event)"
                ></nz-input-number>
                <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                <label
                  nz-checkbox
                  [ngModel]="regenerate()"
                  (ngModelChange)="regenerate.set($event)"
                >
                  {{ 'corporate_insurance.label.regenerate' | translate }}
                </label>
                <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                <label
                  nz-checkbox
                  [ngModel]="bookInception()"
                  (ngModelChange)="bookInception.set($event)"
                >
                  {{ 'corporate_insurance.label.book_inception' | translate }}
                </label>
                <button nz-button nzType="primary" (click)="generate()">
                  {{ 'corporate_insurance.action.generate_schedule' | translate }}
                </button>
              </div>
              <div class="attach">
                <label for="d-as-of">{{ 'corporate_insurance.label.as_of' | translate }}</label>
                <input
                  id="d-as-of"
                  nz-input
                  type="date"
                  class="date"
                  [ngModel]="asOf()"
                  (ngModelChange)="asOf.set($event)"
                />
                <button nz-button [disabled]="pendingCount() === 0" (click)="postPending()">
                  {{ 'corporate_insurance.action.post_pending' | translate }}
                </button>
              </div>
            </nz-card>

            @if ((store.plan()?.rows ?? []).length === 0) {
              <nz-empty
                [nzNotFoundContent]="'corporate_insurance.label.no_schedule' | translate"
              ></nz-empty>
            } @else {
              <nz-table
                #rows
                nzSize="small"
                nzTableLayout="auto"
                [nzData]="store.plan()?.rows ?? []"
                [nzPageSize]="12"
              >
                <thead>
                  <tr>
                    <th scope="col">
                      {{ 'corporate_insurance.label.deferral_month' | translate }}
                    </th>
                    <th scope="col">{{ 'corporate_insurance.label.fiscal_year' | translate }}</th>
                    <th scope="col">{{ 'corporate_insurance.label.deferral_days' | translate }}</th>
                    <th scope="col">
                      {{ 'corporate_insurance.label.deferral_amount' | translate }}
                    </th>
                    <th scope="col">
                      {{ 'corporate_insurance.label.deferral_status' | translate }}
                    </th>
                    <th scope="col">{{ 'corporate_insurance.label.journal_entry' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of rows.data; track row.id) {
                    <tr>
                      <td>{{ row.period_start }} → {{ row.period_end }}</td>
                      <td>{{ row.fiscal_year }}</td>
                      <td>{{ row.days }} / {{ row.total_days }}</td>
                      <td>{{ row.amount | money: policy.currency }}</td>
                      <td>
                        <nz-tag [nzColor]="deferralColor(row.status)">{{
                          enumKey('deferral_status', row.status) | translate
                        }}</nz-tag>
                      </td>
                      <td>
                        @if (row.journal_entry_id; as entry) {
                          <code>{{ entry }}</code>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
          </nz-tab>

          <!-- Claims -->
          <nz-tab [nzTitle]="'corporate_insurance.tab.claims' | translate">
            @if (store.claims().length === 0) {
              <nz-empty
                [nzNotFoundContent]="'corporate_insurance.label.empty' | translate"
              ></nz-empty>
            } @else {
              <nz-table
                #claims
                nzSize="small"
                nzTableLayout="auto"
                [nzData]="store.claims()"
                [nzShowPagination]="false"
              >
                <thead>
                  <tr>
                    <th scope="col">{{ 'corporate_insurance.label.dossier_code' | translate }}</th>
                    <th scope="col">{{ 'corporate_insurance.label.direction' | translate }}</th>
                    <th scope="col">{{ 'corporate_insurance.label.event_date' | translate }}</th>
                    <th scope="col">{{ 'corporate_insurance.label.status' | translate }}</th>
                    <th scope="col">
                      {{ 'corporate_insurance.label.initial_damage_estimate' | translate }}
                    </th>
                    <th scope="col">
                      {{ 'corporate_insurance.label.net_indemnity_expected' | translate }}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  @for (claim of claims.data; track claim.id) {
                    <tr>
                      <td>
                        <a
                          routerLink="/corporate-insurance/claims"
                          [queryParams]="{ open: claim.id }"
                          >{{ claim.dossier_code }}</a
                        >
                      </td>
                      <td>{{ enumKey('claim_direction', claim.direction) | translate }}</td>
                      <td>{{ claim.event_date }}</td>
                      <td>
                        <nz-tag [nzColor]="claimColor(claim.status)">{{
                          enumKey('claim_status', claim.status) | translate
                        }}</nz-tag>
                      </td>
                      <td>{{ claim.initial_damage_estimate | money: claim.currency }}</td>
                      <td>{{ claim.net_indemnity_expected | money: claim.currency }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
          </nz-tab>
        </nz-tabs>

        <app-ci-policy-form
          [open]="formOpen()"
          [policy]="policy"
          [presets]="store.presets()"
          (closed)="formOpen.set(false)"
          (saved)="onSaved()"
        />
        <app-ci-uncovered-assets-drawer
          [open]="gapOpen()"
          [policyId]="policy.id"
          (closed)="gapOpen.set(false)"
          (assigned)="onAssigned()"
        />
      }
    </nz-spin>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 16px;
    }
    .section {
      margin: 16px 0 8px;
    }
    .attach {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin: 8px 0;
    }
    .attach nz-select,
    .attach input {
      min-width: 200px;
      width: auto;
    }
    .attach .date {
      min-width: 160px;
    }
    .card {
      margin: 16px 0;
    }
  `,
})
export class PolicyDetailComponent implements OnInit {
  protected readonly store = inject(PolicyDetailStore);
  private readonly route = inject(ActivatedRoute);
  private readonly feedback = inject(CiFeedback);

  protected readonly enumKey = enumKey;
  protected readonly statusColor = policyStatusColor;
  protected readonly alertColor = alertColor;
  protected readonly deferralColor = deferralStatusColor;
  protected readonly claimColor = claimStatusColor;
  protected readonly assetTypes = CI_COVERED_ASSET_TYPES;

  protected readonly tab = signal(0);
  protected readonly formOpen = signal(false);
  protected readonly gapOpen = signal(false);

  protected readonly attachType = signal<CiCoveredAssetType>('fixed_asset');
  protected readonly attachId = signal('');
  protected readonly attachValue = signal<number | null>(null);
  protected readonly canAttach = computed(() => isUuid(this.attachId().trim()));

  protected readonly totalCost = signal<number | null>(null);
  protected readonly regenerate = signal(false);
  protected readonly bookInception = signal(false);
  protected readonly asOf = signal(todayParam());
  protected readonly pendingCount = computed(
    () => (this.store.plan()?.rows ?? []).filter((row) => row.status === 'pending').length,
  );

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      void this.store.load(id);
    }
  }

  protected onSaved(): void {
    this.formOpen.set(false);
    void this.store.reloadPolicy();
  }

  protected onAssigned(): void {
    this.gapOpen.set(false);
    void this.store.refreshAssets();
  }

  protected async attach(): Promise<void> {
    const outcome = await this.store.attach({
      asset_type: this.attachType(),
      asset_id: this.attachId().trim(),
      declared_value: this.attachValue(),
    });
    if (outcome.ok) {
      this.attachId.set('');
      this.attachValue.set(null);
      this.feedback.success('corporate_insurance.message.assets_attached');
    } else {
      this.feedback.failure(outcome);
    }
  }

  protected async detach(linkId: string): Promise<void> {
    const outcome = await this.store.detach(linkId);
    if (outcome.ok) {
      this.feedback.success('corporate_insurance.message.asset_detached');
    } else {
      this.feedback.failure(outcome);
    }
  }

  protected async generate(): Promise<void> {
    const outcome = await this.store.generate({
      total_cost: this.totalCost(),
      regenerate: this.regenerate(),
      book_inception: this.bookInception(),
    });
    if (outcome.ok) {
      this.feedback.success('corporate_insurance.message.schedule_generated');
    } else {
      this.feedback.failure(outcome);
    }
  }

  protected async postPending(): Promise<void> {
    const { outcome, result } = await this.store.postPending(this.asOf() || null);
    if (outcome.ok && result !== null) {
      this.feedback.success('corporate_insurance.message.deferrals_result', {
        posted: result.posted,
        skipped: result.skipped,
      });
    } else {
      this.feedback.failure(outcome);
    }
  }
}
