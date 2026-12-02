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
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CiGapRow, CiSuggestedPolicy } from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';
import { CiFeedback } from './ci-feedback';
import { enumKey, gapKey } from './corporate-insurance.util';
import { UncoveredAssetsStore } from './uncovered-assets.store';

/**
 * "Detect & assign uncovered assets": the active fixed assets and vehicles without a cover in force, each with the policies that fit its category.
 * The selected rows are assigned to the policy of the page (policy detail) or to the policy the user picks among those that suit every row (dashboard).
 */
@Component({
  selector: 'app-ci-uncovered-assets-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MoneyPipe,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzEmptyModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [UncoveredAssetsStore],
  template: `
    <nz-drawer
      [nzVisible]="open()"
      nzPlacement="right"
      [nzWidth]="920"
      [nzTitle]="'corporate_insurance.label.gap_title' | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <p>{{ 'corporate_insurance.label.gap_intro' | translate }}</p>

        @if (store.error(); as key) {
          <nz-alert nzType="error" nzShowIcon [nzMessage]="key | translate"></nz-alert>
        }

        <div class="toolbar">
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label
            nz-checkbox
            [ngModel]="store.includeSites()"
            (ngModelChange)="store.setIncludeSites($event)"
          >
            {{ 'corporate_insurance.label.include_sites' | translate }}
          </label>
        </div>

        <nz-spin [nzSpinning]="store.loading()">
          @if (store.rows().length === 0 && !store.loading()) {
            <nz-empty
              [nzNotFoundContent]="'corporate_insurance.label.gap_empty' | translate"
            ></nz-empty>
          } @else {
            <nz-table
              #table
              nzSize="small"
              [nzData]="store.rows()"
              [nzShowPagination]="false"
              nzTableLayout="auto"
            >
              <thead>
                <tr>
                  <th scope="col" class="check">
                    <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                    <label
                      nz-checkbox
                      [ngModel]="store.allSelected()"
                      (ngModelChange)="store.toggleAll($event)"
                      [attr.aria-label]="'corporate_insurance.label.all' | translate"
                    ></label>
                  </th>
                  <th scope="col">{{ 'corporate_insurance.label.asset' | translate }}</th>
                  <th scope="col">{{ 'corporate_insurance.label.declared_value' | translate }}</th>
                  <th scope="col">{{ 'corporate_insurance.label.acquired_on' | translate }}</th>
                  <th scope="col">
                    {{ 'corporate_insurance.label.required_categories' | translate }}
                  </th>
                  <th scope="col">
                    {{ 'corporate_insurance.label.suggested_policies' | translate }}
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (row of table.data; track key(row)) {
                  <tr>
                    <td class="check">
                      <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                      <label
                        nz-checkbox
                        [ngModel]="store.selectedSet().has(key(row))"
                        (ngModelChange)="store.toggle(row, $event)"
                        [attr.aria-label]="row.asset_label"
                      ></label>
                    </td>
                    <td>
                      <nz-tag>{{
                        enumKey('covered_asset_type', row.asset_type) | translate
                      }}</nz-tag>
                      {{ row.asset_label }}
                    </td>
                    <td>{{ row.suggested_value | money: row.currency }}</td>
                    <td>
                      {{ row.acquired_on }}
                      @if (row.newly_acquired) {
                        <nz-tag nzColor="gold">{{
                          'corporate_insurance.label.newly_acquired' | translate
                        }}</nz-tag>
                      }
                    </td>
                    <td>
                      @for (category of row.required_categories; track category) {
                        <nz-tag>{{ enumKey('policy_category', category) | translate }}</nz-tag>
                      }
                    </td>
                    <td>
                      @for (policy of row.suggested_policies; track policy.id) {
                        <nz-tag nzColor="blue">{{ policy.policy_number }}</nz-tag>
                      } @empty {
                        <small>{{
                          'corporate_insurance.label.no_suggested_policy' | translate
                        }}</small>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
        </nz-spin>

        <div class="footer">
          @if (policyId() === null) {
            <nz-select
              class="target"
              [nzPlaceHolder]="'corporate_insurance.label.suggested_policies' | translate"
              [ngModel]="target()"
              (ngModelChange)="picked.set($event)"
              [nzDisabled]="targets().length === 0"
            >
              @for (policy of targets(); track policy.id) {
                <nz-option
                  [nzValue]="policy.id"
                  [nzLabel]="policy.policy_number + ' · ' + policy.insurer_name"
                ></nz-option>
              }
            </nz-select>
          }
          <button
            nz-button
            nzType="primary"
            [disabled]="!canAssign()"
            [nzLoading]="store.busy()"
            (click)="assign()"
          >
            {{ 'corporate_insurance.action.assign_selected' | translate }} ({{
              store.selected().length
            }})
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .toolbar {
      margin: 8px 0 12px;
    }
    .check {
      width: 40px;
    }
    .footer {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      justify-content: flex-end;
      margin-top: 16px;
    }
    .target {
      min-width: 280px;
    }
  `,
})
export class UncoveredAssetsDrawerComponent {
  protected readonly store = inject(UncoveredAssetsStore);
  private readonly feedback = inject(CiFeedback);

  /** Whether the drawer is shown. */
  readonly open = input.required<boolean>();
  /** The policy that receives the assets; null lets the user pick one that suits every selected row. */
  readonly policyId = input<string | null>(null);
  readonly closed = output<void>();
  readonly assigned = output<void>();

  protected readonly enumKey = enumKey;
  protected readonly key = (row: CiGapRow): string => gapKey(row);
  protected readonly picked = signal<string | null>(null);

  /** The policies that suit every selected row, with their data from the rows. */
  protected readonly targets = computed<CiSuggestedPolicy[]>(() => {
    const ids = new Set(this.store.suggestedPolicyIds());
    const found = new Map<string, CiSuggestedPolicy>();
    for (const row of this.store.rows()) {
      for (const policy of row.suggested_policies) {
        if (ids.has(policy.id)) {
          found.set(policy.id, policy);
        }
      }
    }
    return [...found.values()];
  });

  /** The policy to assign to: the one of the page, else the pick (the only candidate when there is one). */
  protected readonly target = computed<string | null>(() => {
    const fixed = this.policyId();
    if (fixed !== null) {
      return fixed;
    }
    const candidates = this.targets();
    const picked = this.picked();
    if (picked !== null && candidates.some((policy) => policy.id === picked)) {
      return picked;
    }
    return candidates.length === 1 ? candidates[0].id : null;
  });

  protected readonly canAssign = computed(
    () => this.store.selected().length > 0 && this.target() !== null && !this.store.busy(),
  );

  constructor() {
    effect(() => {
      if (this.open()) {
        untracked(() => void this.store.load());
      }
    });
  }

  protected async assign(): Promise<void> {
    const policyId = this.target();
    if (policyId === null) {
      return;
    }
    const outcome = await this.store.assign(policyId);
    if (outcome.ok) {
      this.feedback.success('corporate_insurance.message.assets_attached');
      this.assigned.emit();
    } else {
      this.feedback.failure(outcome);
    }
  }
}
