import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  linkedSignal,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  EQ_FOOD_CHAIN_STATUSES,
  EqComplianceStatus,
  EqDossierPayload,
  EqFoodChainStatus,
  EqRevStatus,
  EqSharePayload,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EquineIdentityFormComponent } from './equine-identity-form.component';
import { EquineSharesEditorComponent } from './equine-shares-editor.component';
import { EquineDossiersStore } from './equine.stores';
import {
  complianceColor,
  EqFeedback,
  feedbackOf,
  foodChainColor,
  hoursUntil,
  revStatusColor,
} from './equine.util';

/**
 * 360 degree view of a horse: identity and passport with the FEI silhouette, the compliance timeline, the co-ownership syndicate,
 * clinical visits, medications, farrier work, reproduction and what is still to bill. The food chain status is high-visibility:
 * DPA (horse may enter the food chain) is green, NON_DPA (never for human consumption) is red and, once set, cannot be reverted.
 */
@Component({
  selector: 'app-equine-dossier-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    EquineIdentityFormComponent,
    EquineSharesEditorComponent,
    FormsModule,
    NzAlertModule,
    NzBadgeModule,
    NzButtonModule,
    NzCardModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [EquineDossiersStore],
  styleUrl: './equine.scss',
  template: `
    <app-page-header
      [title]="store.detail()?.name ?? ('PAGE_TITLE.EQUINE_DOSSIER' | translate)"
      [subtitle]="'EQUINE.UI.detail.subtitle' | translate"
    ></app-page-header>

    <div class="toolbar">
      <a nz-button routerLink="/equine/dossiers">{{ 'EQUINE.UI.action.backToList' | translate }}</a>
    </div>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('EQUINE.UI.error.unknown' | translate)"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.text ?? (f.key | translate)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.detail(); as dossier) {
        <nz-card class="food-chain-card" [class.non-dpa]="dossier.food_chain_status === 'NON_DPA'">
          <div class="food-chain" data-test="food-chain">
            <nz-badge
              [nzStatus]="dossier.food_chain_status === 'NON_DPA' ? 'error' : 'success'"
              [nzText]="'EQUINE.V.' + dossier.food_chain_status | translate"
            ></nz-badge>
            <nz-tag
              class="big-tag"
              data-test="food-chain-tag"
              [nzColor]="foodColor(dossier.food_chain_status)"
              >{{ 'EQUINE.V.' + dossier.food_chain_status | translate }}</nz-tag
            >
            <nz-select
              class="food-chain-select"
              data-test="food-chain-select"
              [ngModel]="choice()"
              [nzDisabled]="dossier.food_chain_locked"
              (ngModelChange)="onChoice($event)"
            >
              @for (status of foodChainStatuses; track status) {
                <nz-option
                  [nzValue]="status"
                  [nzLabel]="'EQUINE.V.' + status | translate"
                ></nz-option>
              }
            </nz-select>
            @if (dossier.food_chain_locked) {
              <span class="hint" data-test="food-chain-locked">{{
                'EQUINE.UI.foodChain.locked' | translate
              }}</span>
            }
            @if (dossier.antidoping_clearance_at; as clearance) {
              @if (clearanceHours(clearance) > 0) {
                <nz-tag nzColor="orange" data-test="clearance-tag">
                  {{ 'EQUINE.UI.foodChain.antidopingUntil' | translate }}
                  {{ clearance | date: 'short' }}
                </nz-tag>
              }
            }
          </div>
        </nz-card>

        <nz-tabs>
          <nz-tab [nzTitle]="'EQUINE.UI.tab.identity' | translate">
            <app-equine-identity-form
              [dossier]="dossier"
              [saving]="saving()"
              (save)="saveIdentity($event)"
            ></app-equine-identity-form>
          </nz-tab>

          <nz-tab [nzTitle]="'EQUINE.UI.tab.compliance' | translate">
            <nz-table
              nzSize="small"
              [nzData]="dossier.compliance"
              [nzShowPagination]="false"
              [nzNoResult]="'EQUINE.UI.empty.compliance' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'EQUINE.UI.column.deadline' | translate }}</th>
                  <th>{{ 'EQUINE.UI.column.dueDate' | translate }}</th>
                  <th>{{ 'EQUINE.UI.column.daysLeft' | translate }}</th>
                  <th>{{ 'EQUINE.UI.column.status' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (item of dossier.compliance; track item.key) {
                  <tr data-test="timeline-row">
                    <td>{{ 'EQUINE.V.' + item.key | translate }}</td>
                    <td>{{ item.due_date ?? '—' }}</td>
                    <td>{{ item.days_left ?? '—' }}</td>
                    <td>
                      <nz-tag [nzColor]="statusColor(item.status)">{{
                        'EQUINE.V.' + item.status | translate
                      }}</nz-tag>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <h4 class="section-title">{{ 'EQUINE.UI.detail.endorsements' | translate }}</h4>
            <ul class="plain-list" data-test="endorsements">
              @for (
                endorsement of dossier.passport_endorsements;
                track endorsement.substance_code + endorsement.annotated_at
              ) {
                <li>
                  {{ 'EQUINE.SUBSTANCE.' + endorsement.substance_code | translate }} ·
                  {{ endorsement.annotated_at | date: 'mediumDate' }}
                </li>
              } @empty {
                <li class="hint">{{ 'EQUINE.UI.empty.endorsements' | translate }}</li>
              }
            </ul>
          </nz-tab>

          <nz-tab [nzTitle]="'EQUINE.UI.tab.shares' | translate">
            <app-equine-shares-editor
              [shares]="dossier.shares"
              [saving]="saving()"
              (save)="saveShares($event)"
            ></app-equine-shares-editor>
          </nz-tab>

          <nz-tab [nzTitle]="'EQUINE.UI.tab.visits' | translate">
            <nz-table
              nzSize="small"
              [nzData]="dossier.visits"
              [nzShowPagination]="false"
              [nzNoResult]="'EQUINE.UI.empty.visits' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'EQUINE.UI.column.date' | translate }}</th>
                  <th>{{ 'EQUINE.UI.column.visitType' | translate }}</th>
                  <th>{{ 'EQUINE.UI.field.veterinarian' | translate }}</th>
                  <th>{{ 'EQUINE.UI.field.hospitalization' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (visit of dossier.visits; track visit.id) {
                  <tr data-test="visit-row">
                    <td>{{ visit.visited_at | date: 'short' }}</td>
                    <td>{{ 'EQUINE.V.' + visit.visit_type | translate }}</td>
                    <td>{{ visit.veterinarian_name ?? '—' }}</td>
                    <td>{{ 'EQUINE.V.' + visit.hospitalization_status | translate }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>

          <nz-tab [nzTitle]="'EQUINE.UI.tab.medications' | translate">
            <nz-table
              nzSize="small"
              [nzData]="dossier.medications"
              [nzShowPagination]="false"
              [nzNoResult]="'EQUINE.UI.empty.medications' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'EQUINE.UI.column.date' | translate }}</th>
                  <th>{{ 'EQUINE.UI.field.substance' | translate }}</th>
                  <th>{{ 'EQUINE.UI.field.route' | translate }}</th>
                  <th>{{ 'EQUINE.UI.field.doseMl' | translate }}</th>
                  <th>{{ 'EQUINE.UI.column.clearance' | translate }}</th>
                  <th>{{ 'EQUINE.UI.column.revStatus' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (medication of dossier.medications; track medication.id) {
                  <tr data-test="medication-row">
                    <td>{{ medication.administered_at | date: 'short' }}</td>
                    <td>{{ 'EQUINE.SUBSTANCE.' + medication.substance_code | translate }}</td>
                    <td>{{ 'EQUINE.V.' + medication.route | translate }}</td>
                    <td>{{ medication.dose_ml }}</td>
                    <td>{{ medication.fei_antidoping_clearance_at | date: 'short' }}</td>
                    <td>
                      <nz-tag [nzColor]="revColor(medication.rev_status)">{{
                        'EQUINE.V.' + medication.rev_status | translate
                      }}</nz-tag>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>

          <nz-tab [nzTitle]="'EQUINE.UI.tab.farrier' | translate">
            <nz-table
              nzSize="small"
              [nzData]="dossier.farrier_logs"
              [nzShowPagination]="false"
              [nzNoResult]="'EQUINE.UI.empty.farrier' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'EQUINE.UI.column.date' | translate }}</th>
                  <th>{{ 'EQUINE.UI.field.serviceType' | translate }}</th>
                  <th>{{ 'EQUINE.UI.field.intervalWeeks' | translate }}</th>
                  <th>{{ 'EQUINE.UI.column.nextDue' | translate }}</th>
                  <th>{{ 'EQUINE.UI.field.farrierName' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (log of dossier.farrier_logs; track log.id) {
                  <tr data-test="farrier-row">
                    <td>{{ log.performed_on }}</td>
                    <td>{{ 'EQUINE.V.' + log.service_type | translate }}</td>
                    <td>{{ log.interval_weeks }}</td>
                    <td>{{ log.next_due_date }}</td>
                    <td>{{ log.farrier_name ?? '—' }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>

          <nz-tab [nzTitle]="'EQUINE.UI.tab.reproduction' | translate">
            <nz-table
              nzSize="small"
              [nzData]="dossier.reproduction_cycles"
              [nzShowPagination]="false"
              [nzNoResult]="'EQUINE.UI.empty.cycles' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'EQUINE.UI.column.season' | translate }}</th>
                  <th>{{ 'EQUINE.UI.field.stallion' | translate }}</th>
                  <th>{{ 'EQUINE.UI.field.contractType' | translate }}</th>
                  <th>{{ 'EQUINE.UI.column.lfgStatus' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (cycle of dossier.reproduction_cycles; track cycle.id) {
                  <tr data-test="cycle-row">
                    <td>{{ cycle.season_year }}</td>
                    <td>{{ cycle.stallion_name ?? '—' }}</td>
                    <td>{{ 'EQUINE.V.' + cycle.contract_type | translate }}</td>
                    <td>{{ 'EQUINE.V.' + cycle.lfg_status | translate }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <div class="toolbar section-title">
              <a nz-button routerLink="/equine/reproduction">{{
                'NAV.EQUINE_REPRODUCTION' | translate
              }}</a>
            </div>
          </nz-tab>

          <nz-tab [nzTitle]="'EQUINE.UI.tab.billing' | translate">
            <nz-card>
              <nz-statistic
                data-test="unbilled-total"
                [nzTitle]="'EQUINE.UI.detail.unbilledTotal' | translate"
                [nzValue]="(dossier.unbilled_total_net | number: '1.2-2')!"
              ></nz-statistic>
            </nz-card>
            <div class="toolbar section-title">
              <a
                nz-button
                nzType="primary"
                routerLink="/equine/billing"
                [queryParams]="{ dossier: dossier.id }"
                >{{ 'NAV.EQUINE_BILLING' | translate }}</a
              >
            </div>
          </nz-tab>
        </nz-tabs>
      }
    </nz-spin>

    <nz-modal
      [nzVisible]="confirmOpen()"
      [nzTitle]="'EQUINE.UI.foodChain.confirmTitle' | translate"
      [nzOkText]="'EQUINE.UI.foodChain.confirmOk' | translate"
      [nzCancelText]="'EQUINE.UI.action.cancel' | translate"
      nzOkDanger
      (nzOnOk)="confirmNonDpa()"
      (nzOnCancel)="cancelNonDpa()"
    >
      <ng-container *nzModalContent>
        <nz-alert
          data-test="non-dpa-warning"
          nzType="warning"
          nzShowIcon
          [nzMessage]="'EQUINE.UI.foodChain.irreversibleTitle' | translate"
          [nzDescription]="'EQUINE.UI.foodChain.irreversible' | translate"
        ></nz-alert>
      </ng-container>
    </nz-modal>
  `,
})
export class EquineDossierDetailComponent implements OnInit {
  protected readonly store = inject(EquineDossiersStore);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly foodChainStatuses = EQ_FOOD_CHAIN_STATUSES;
  protected readonly saving = signal(false);
  protected readonly feedback = signal<EqFeedback | null>(null);
  protected readonly confirmOpen = signal(false);

  /** What the selector shows: the saved status, until the user picks the other one. */
  protected readonly choice = linkedSignal<EqFoodChainStatus>(
    () => this.store.detail()?.food_chain_status ?? 'DPA',
  );

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = params.get('id');
      if (id) {
        void this.store.open(id);
      }
    });
  }

  protected foodColor(status: EqFoodChainStatus): string {
    return foodChainColor(status);
  }

  protected statusColor(status: EqComplianceStatus): string {
    return complianceColor(status);
  }

  protected revColor(status: EqRevStatus): string {
    return revStatusColor(status);
  }

  protected clearanceHours(clearance: string): number {
    return hoursUntil(clearance) ?? 0;
  }

  /** NON_DPA asks for a confirmation (it is irreversible); DPA is applied at once while the status is not locked. */
  protected onChoice(status: EqFoodChainStatus): void {
    this.choice.set(status);
    if (status === this.store.detail()?.food_chain_status) {
      return;
    }
    if (status === 'NON_DPA') {
      this.confirmOpen.set(true);
      return;
    }
    void this.applyFoodChain(status);
  }

  protected cancelNonDpa(): void {
    this.confirmOpen.set(false);
    this.choice.set(this.store.detail()?.food_chain_status ?? 'DPA');
  }

  protected async confirmNonDpa(): Promise<void> {
    this.confirmOpen.set(false);
    await this.applyFoodChain('NON_DPA');
  }

  private async applyFoodChain(status: EqFoodChainStatus): Promise<void> {
    const id = this.store.detail()?.id;
    if (!id) {
      return;
    }
    const outcome = await this.store.setFoodChain(id, status);
    this.feedback.set(feedbackOf(outcome, 'EQUINE.UI.msg.foodChainSaved'));
    // A refusal (food_chain_locked) leaves the selector on the saved status.
    this.choice.set(this.store.detail()?.food_chain_status ?? 'DPA');
  }

  protected async saveIdentity(payload: EqDossierPayload): Promise<void> {
    const id = this.store.detail()?.id;
    if (!id) {
      return;
    }
    this.saving.set(true);
    const outcome = await this.store.save(payload, id);
    this.saving.set(false);
    this.feedback.set(feedbackOf(outcome, 'EQUINE.UI.msg.saved'));
  }

  protected async saveShares(shares: EqSharePayload[]): Promise<void> {
    const id = this.store.detail()?.id;
    if (!id) {
      return;
    }
    this.saving.set(true);
    const outcome = await this.store.saveShares(id, shares);
    this.saving.set(false);
    this.feedback.set(feedbackOf(outcome, 'EQUINE.UI.msg.sharesSaved'));
  }
}
