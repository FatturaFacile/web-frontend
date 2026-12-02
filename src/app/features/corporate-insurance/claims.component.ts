import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CI_CLAIM_STATUSES, CiClaim } from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { CiFeedback } from './ci-feedback';
import { ClaimDossierComponent } from './claim-dossier.component';
import { ClaimFormComponent } from './claim-form.component';
import { ClaimsStore, ClaimsTab, ClaimsView } from './claims.store';
import {
  claimActions,
  claimStatusColor,
  enumKey,
  groupClaimsByStatus,
} from './corporate-insurance.util';

const TABS: readonly ClaimsTab[] = ['all', 'active', 'passive'];

/**
 * The claim dossiers (Mod 225): table or board by status, the tabs for the damage suffered and the third party liability, the filters, the create / edit
 * form and the dossier drawer.
 */
@Component({
  selector: 'app-ci-claims',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ClaimDossierComponent,
    ClaimFormComponent,
    FormsModule,
    MoneyPipe,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzPopconfirmModule,
    NzRadioModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  providers: [ClaimsStore],
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.CORPORATE_INSURANCE_CLAIMS' | translate"
    ></app-page-header>

    @if (store.error(); as key) {
      <nz-alert
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="key | translate"
        (nzOnClose)="store.clearError()"
      ></nz-alert>
    }

    <nz-tabs [nzSelectedIndex]="tabIndex()" (nzSelectedIndexChange)="selectTab($event)">
      <nz-tab [nzTitle]="'corporate_insurance.label.all_claims' | translate"></nz-tab>
      <nz-tab [nzTitle]="'corporate_insurance.label.active_claims' | translate"></nz-tab>
      <nz-tab [nzTitle]="'corporate_insurance.label.passive_claims' | translate"></nz-tab>
    </nz-tabs>

    <div class="toolbar">
      <input
        nz-input
        type="search"
        [attr.aria-label]="'corporate_insurance.label.search_claims' | translate"
        [placeholder]="'corporate_insurance.label.search_claims' | translate"
        [ngModel]="store.filters().q ?? ''"
        (ngModelChange)="store.setFilters({ q: $event })"
      />
      <nz-select
        nzAllowClear
        [nzPlaceHolder]="'corporate_insurance.label.status' | translate"
        [ngModel]="store.filters().status ?? null"
        (ngModelChange)="store.setFilters({ status: $event ?? null })"
      >
        @for (status of statuses; track status) {
          <nz-option
            [nzValue]="status"
            [nzLabel]="enumKey('claim_status', status) | translate"
          ></nz-option>
        }
      </nz-select>
      <nz-select
        nzAllowClear
        nzShowSearch
        [nzPlaceHolder]="'corporate_insurance.label.policy' | translate"
        [ngModel]="store.filters().policy_id ?? null"
        (ngModelChange)="store.setFilters({ policy_id: $event ?? null })"
      >
        @for (policy of store.policies(); track policy.id) {
          <nz-option [nzValue]="policy.id" [nzLabel]="policy.policy_number"></nz-option>
        }
      </nz-select>
      <nz-radio-group
        [ngModel]="store.view()"
        (ngModelChange)="setView($event)"
        nzButtonStyle="solid"
      >
        <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
        <label nz-radio-button nzValue="table">{{
          'corporate_insurance.label.view_table' | translate
        }}</label>
        <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
        <label nz-radio-button nzValue="board">{{
          'corporate_insurance.label.view_board' | translate
        }}</label>
      </nz-radio-group>
      <button nz-button nzType="primary" (click)="openNew()">
        {{ 'corporate_insurance.action.create_claim' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.rows().length === 0 && !store.loading()) {
        <nz-empty [nzNotFoundContent]="'corporate_insurance.label.empty' | translate"></nz-empty>
      } @else if (store.view() === 'table') {
        <nz-table
          #table
          nzSize="small"
          nzTableLayout="auto"
          [nzScroll]="{ x: '1000px' }"
          [nzData]="store.rows()"
          [nzFrontPagination]="false"
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          [nzPageSize]="store.meta()?.per_page ?? 20"
          (nzPageIndexChange)="store.setPage($event)"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'corporate_insurance.label.dossier_code' | translate }}</th>
              <th scope="col">{{ 'corporate_insurance.label.direction' | translate }}</th>
              <th scope="col">{{ 'corporate_insurance.label.policy' | translate }}</th>
              <th scope="col">{{ 'corporate_insurance.label.event_date' | translate }}</th>
              <th scope="col">{{ 'corporate_insurance.label.status' | translate }}</th>
              <th scope="col">
                {{ 'corporate_insurance.label.initial_damage_estimate' | translate }}
              </th>
              <th scope="col">
                {{ 'corporate_insurance.label.net_indemnity_expected' | translate }}
              </th>
              <th scope="col">
                {{ 'corporate_insurance.label.indemnity_outstanding' | translate }}
              </th>
              <th scope="col">{{ 'corporate_insurance.label.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (claim of table.data; track claim.id) {
              <tr>
                <td>
                  <a
                    (click)="openDossier(claim.id)"
                    (keydown.enter)="openDossier(claim.id)"
                    tabindex="0"
                    >{{ claim.dossier_code }}</a
                  >
                </td>
                <td>{{ enumKey('claim_direction', claim.direction) | translate }}</td>
                <td>{{ claim.policy?.policy_number ?? claim.policy_id }}</td>
                <td>{{ claim.event_date }}</td>
                <td>
                  <nz-tag [nzColor]="statusColor(claim.status)">{{
                    enumKey('claim_status', claim.status) | translate
                  }}</nz-tag>
                </td>
                <td>{{ claim.initial_damage_estimate | money: claim.currency }}</td>
                <td>{{ claim.net_indemnity_expected | money: claim.currency }}</td>
                <td>{{ claim.indemnity_outstanding | money: claim.currency }}</td>
                <td>
                  <div class="row-actions">
                    <button nz-button nzSize="small" (click)="openDossier(claim.id)">
                      {{ 'corporate_insurance.action.view' | translate }}
                    </button>
                    @if (canEdit(claim)) {
                      <button nz-button nzSize="small" (click)="openEdit(claim)">
                        {{ 'corporate_insurance.action.edit' | translate }}
                      </button>
                    }
                    @if (canRemove(claim)) {
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        nz-popconfirm
                        [nzPopconfirmTitle]="
                          'corporate_insurance.action.confirm_delete' | translate
                        "
                        (nzOnConfirm)="remove(claim)"
                      >
                        {{ 'corporate_insurance.action.delete' | translate }}
                      </button>
                    }
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      } @else {
        <div class="board" role="list">
          @for (status of statuses; track status) {
            <section
              class="column"
              role="listitem"
              [attr.aria-label]="enumKey('claim_status', status) | translate"
            >
              <header>
                <nz-tag [nzColor]="statusColor(status)">{{
                  enumKey('claim_status', status) | translate
                }}</nz-tag>
                <span class="count">{{ columns()[status].length }}</span>
              </header>
              @for (claim of columns()[status]; track claim.id) {
                <button type="button" class="card" (click)="openDossier(claim.id)">
                  <strong>{{ claim.dossier_code }}</strong>
                  <span>{{ claim.policy?.policy_number ?? claim.policy_id }}</span>
                  <span>{{ claim.event_date }}</span>
                  <span>{{ claim.initial_damage_estimate | money: claim.currency }}</span>
                  <small>{{ enumKey('claim_direction', claim.direction) | translate }}</small>
                </button>
              }
            </section>
          }
        </div>
      }
    </nz-spin>

    <app-ci-claim-form
      [open]="formOpen()"
      [claim]="editing()"
      [policies]="store.policies()"
      (closed)="formOpen.set(false)"
      (saved)="onSaved($event)"
    />
    <app-ci-claim-dossier
      [claimId]="dossierId()"
      (closed)="dossierId.set(null)"
      (changed)="store.load()"
    />
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-bottom: 16px;
    }
    .toolbar nz-select,
    .toolbar input {
      min-width: 180px;
      width: auto;
    }
    .row-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .board {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(240px, 1fr);
      gap: 12px;
      overflow-x: auto;
      padding-bottom: 8px;
    }
    .column {
      background: rgba(127, 127, 127, 0.08);
      border-radius: 6px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 8px;
    }
    .column header {
      align-items: center;
      display: flex;
      justify-content: space-between;
    }
    .card {
      background: var(--ant-color-bg-container, #fff);
      border: 1px solid rgba(127, 127, 127, 0.3);
      border-radius: 6px;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 8px 12px;
      text-align: left;
    }
    .card:focus-visible {
      outline: 2px solid #1677ff;
    }
  `,
})
export class ClaimsComponent implements OnInit {
  protected readonly store = inject(ClaimsStore);
  private readonly route = inject(ActivatedRoute);
  private readonly feedback = inject(CiFeedback);

  protected readonly statuses = CI_CLAIM_STATUSES;
  protected readonly enumKey = enumKey;
  protected readonly statusColor = claimStatusColor;

  protected readonly formOpen = signal(false);
  protected readonly editing = signal<CiClaim | null>(null);
  protected readonly dossierId = signal<string | null>(null);

  protected readonly tabIndex = computed(() => TABS.indexOf(this.store.tab()));
  protected readonly columns = computed(() =>
    groupClaimsByStatus(this.store.rows(), this.statuses),
  );

  ngOnInit(): void {
    void this.store.init();
    const open = this.route.snapshot.queryParamMap.get('open');
    if (open) {
      this.dossierId.set(open);
    }
  }

  protected selectTab(index: number): void {
    void this.store.setTab(TABS[index] ?? 'all');
  }

  protected setView(view: ClaimsView): void {
    void this.store.setView(view);
  }

  protected canEdit(claim: CiClaim): boolean {
    return claimActions(claim).edit;
  }

  protected canRemove(claim: CiClaim): boolean {
    return claimActions(claim).remove;
  }

  protected openNew(): void {
    this.editing.set(null);
    this.formOpen.set(true);
  }

  protected openEdit(claim: CiClaim): void {
    this.editing.set(claim);
    this.formOpen.set(true);
  }

  protected openDossier(id: string): void {
    this.dossierId.set(id);
  }

  protected onSaved(claim: CiClaim): void {
    this.formOpen.set(false);
    void this.store.load();
    this.dossierId.set(claim.id);
  }

  protected async remove(claim: CiClaim): Promise<void> {
    const outcome = await this.store.remove(claim.id);
    if (outcome.ok) {
      this.feedback.success('corporate_insurance.message.claim_deleted');
    } else {
      this.feedback.failure(outcome);
    }
  }
}
