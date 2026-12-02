import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import {
  MSP_SLA_PHASES,
  MSP_TARGET_OUTCOMES,
  MspApiService,
  MspContract,
  MspSlaMatrix,
  MspSlaMatrixPayload,
  MspSlaPhase,
  MspTargetOutcome,
  TranslateService,
} from '@core';
import { AppMoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { MspNoticeComponent } from './components/msp-notice.component';
import { MspSlaTargetComponent } from './components/msp-sla-target.component';
import { MspTagComponent } from './components/msp-tag.component';
import { MspSlaMatrixDrawerComponent } from './msp-sla-matrix-drawer.component';
import { MspSlaStore } from './msp.stores';
import { feedbackOf, MspFeedback, phaseColor, phaseIcon } from './msp.util';

/** SLA of the service desk: the matrices, the live monitor of the tickets and the service credits of the breaches. */
@Component({
  selector: 'app-msp-sla',
  imports: [
    AppMoneyPipe,
    DatePipe,
    FormsModule,
    MspNoticeComponent,
    MspSlaMatrixDrawerComponent,
    MspSlaTargetComponent,
    MspTagComponent,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [MspSlaStore],
  styleUrl: './msp.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.MSP_SLA' | translate"
      [subtitle]="'MSP.UI.sla.subtitle' | translate"
    ></app-page-header>

    <app-msp-notice [error]="store.error()" [feedback]="feedback()"></app-msp-notice>

    <nz-tabs>
      <nz-tab [nzTitle]="'MSP.UI.sla.tabMonitor' | translate">
        <div class="toolbar">
          <label class="field" for="msp-sla-phase">
            <span>{{ 'MSP.UI.sla.phase' | translate }}</span>
            <nz-select
              nzAllowClear
              nzId="msp-sla-phase"
              data-test="filter-phase"
              [nzPlaceHolder]="'MSP.UI.filter.all' | translate"
              [ngModel]="phase()"
              (ngModelChange)="setPhase($event ?? null)"
            >
              @for (value of phases; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'MSP.V.sla_phase.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="msp-sla-outcome">
            <span>{{ 'MSP.UI.sla.outcome' | translate }}</span>
            <nz-select
              nzAllowClear
              nzId="msp-sla-outcome"
              data-test="filter-outcome"
              [nzPlaceHolder]="'MSP.UI.filter.all' | translate"
              [ngModel]="outcome()"
              (ngModelChange)="setOutcome($event ?? null)"
            >
              @for (value of outcomes; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'MSP.V.target_outcome.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <span class="spacer"></span>
          @if (store.scan(); as scan) {
            <span class="hint" data-test="scan-result">{{
              'MSP.UI.sla.scanResult'
                | translate: { warnings: scan.warnings, breaches: scan.breaches }
            }}</span>
          }
          <button
            nz-button
            nzType="primary"
            data-test="scan-now"
            [nzLoading]="store.scanning()"
            (click)="scan()"
          >
            <i class="fa-solid fa-radar" aria-hidden="true"></i>
            {{ 'MSP.UI.sla.scanNow' | translate }}
          </button>
        </div>
        <nz-spin [nzSpinning]="store.loading()">
          <nz-table
            #monitor
            nzSize="small"
            nzFrontPagination="false"
            [nzData]="store.tickets()"
            [nzTotal]="store.ticketsMeta()?.total ?? 0"
            [nzPageSize]="store.ticketsMeta()?.per_page ?? 25"
            [nzPageIndex]="store.ticketsMeta()?.current_page ?? 1"
            (nzPageIndexChange)="loadTickets($event)"
          >
            <thead>
              <tr>
                <th>{{ 'MSP.UI.column.ticket' | translate }}</th>
                <th>{{ 'MSP.UI.sla.priority' | translate }}</th>
                <th>{{ 'MSP.UI.sla.phase' | translate }}</th>
                <th>{{ 'MSP.UI.sla.frt' | translate }}</th>
                <th>{{ 'MSP.UI.sla.resolution' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (item of monitor.data; track item.id) {
                <tr data-test="sla-ticket-row">
                  <td>
                    {{ item.ticket_number }}
                    <div class="hint">{{ item.ticket_subject }}</div>
                  </td>
                  <td>{{ item.priority }}</td>
                  <td>
                    <app-msp-tag
                      enumName="sla_phase"
                      [value]="item.phase"
                      [color]="phaseColor(item.phase)"
                      [icon]="phaseIcon(item.phase)"
                    ></app-msp-tag>
                  </td>
                  <td>
                    <app-msp-sla-target
                      [target]="item.snapshot.frt"
                      [phase]="item.phase"
                    ></app-msp-sla-target>
                  </td>
                  <td>
                    <app-msp-sla-target
                      [target]="item.snapshot.resolution"
                      [phase]="item.phase"
                    ></app-msp-sla-target>
                  </td>
                </tr>
              } @empty {
                @if (!store.loading()) {
                  <tr>
                    <td colspan="5" class="hint" data-test="monitor-empty">
                      {{ 'MSP.UI.sla.monitorEmpty' | translate }}
                    </td>
                  </tr>
                }
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'MSP.UI.sla.tabMatrices' | translate">
        <div class="toolbar">
          <span class="spacer"></span>
          <button nz-button nzType="primary" data-test="new-matrix" (click)="openMatrix(null)">
            {{ 'MSP.UI.sla.newMatrix' | translate }}
          </button>
        </div>
        <nz-table #matrices nzSize="small" [nzData]="store.matrices()" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'MSP.UI.sla.code' | translate }}</th>
              <th>{{ 'MSP.UI.sla.name' | translate }}</th>
              <th>{{ 'MSP.UI.sla.businessHours' | translate }}</th>
              <th>{{ 'MSP.UI.column.status' | translate }}</th>
              <th>{{ 'MSP.UI.column.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (matrix of matrices.data; track matrix.id) {
              <tr data-test="matrix-row">
                <td class="mono">{{ matrix.code }}</td>
                <td>
                  {{ matrix.name }}
                  @if (matrix.is_default) {
                    <nz-tag nzColor="blue">{{ 'MSP.UI.sla.isDefault' | translate }}</nz-tag>
                  }
                </td>
                <td>
                  {{
                    (matrix.uses_business_hours
                      ? 'MSP.UI.sla.businessHoursOn'
                      : 'MSP.UI.sla.businessHoursOff'
                    ) | translate
                  }}
                </td>
                <td>
                  <nz-tag [nzColor]="matrix.is_active ? 'green' : 'default'">{{
                    (matrix.is_active ? 'MSP.UI.sla.active' : 'MSP.UI.sla.inactive') | translate
                  }}</nz-tag>
                </td>
                <td>
                  <button
                    nz-button
                    nzSize="small"
                    data-test="edit-matrix"
                    [attr.aria-label]="'MSP.UI.action.edit' | translate"
                    (click)="openMatrix(matrix)"
                  >
                    <i class="fa-solid fa-pen" aria-hidden="true"></i>
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    data-test="delete-matrix"
                    [attr.aria-label]="'MSP.UI.action.delete' | translate"
                    (click)="confirmDeleteMatrix(matrix)"
                  >
                    <i class="fa-solid fa-trash" aria-hidden="true"></i>
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="5" class="hint">{{ 'MSP.UI.sla.matricesEmpty' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'MSP.UI.sla.tabCredits' | translate">
        <div class="toolbar">
          <label class="field" for="msp-credit-contract">
            <span>{{ 'MSP.UI.column.contract' | translate }}</span>
            <nz-select
              nzShowSearch
              nzId="msp-credit-contract"
              data-test="credit-contract"
              [ngModel]="creditContract()"
              (ngModelChange)="creditContract.set($event ?? null)"
            >
              @for (contract of contracts(); track contract.id) {
                <nz-option
                  [nzValue]="contract.id"
                  [nzLabel]="contract.contract_number + ' · ' + contract.name"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="msp-credit-start">
            <span>{{ 'MSP.UI.sla.periodStart' | translate }}</span>
            <input
              nz-input
              id="msp-credit-start"
              type="date"
              data-test="credit-start"
              [ngModel]="creditStart()"
              (ngModelChange)="creditStart.set($event)"
            />
          </label>
          <label class="field" for="msp-credit-end">
            <span>{{ 'MSP.UI.sla.periodEnd' | translate }}</span>
            <input
              nz-input
              id="msp-credit-end"
              type="date"
              data-test="credit-end"
              [ngModel]="creditEnd()"
              (ngModelChange)="creditEnd.set($event)"
            />
          </label>
          <button
            nz-button
            nzType="primary"
            data-test="compute-credit"
            [disabled]="!canCompute()"
            (click)="computeCredit()"
          >
            {{ 'MSP.UI.sla.computeCredit' | translate }}
          </button>
        </div>
        <nz-table #credits nzSize="small" [nzData]="store.credits()" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'MSP.UI.column.contract' | translate }}</th>
              <th>{{ 'MSP.UI.column.period' | translate }}</th>
              <th class="right">{{ 'MSP.UI.sla.breachCount' | translate }}</th>
              <th class="right">{{ 'MSP.UI.sla.grossAmount' | translate }}</th>
              <th class="right">{{ 'MSP.UI.sla.creditAmount' | translate }}</th>
              <th>{{ 'MSP.UI.column.status' | translate }}</th>
              <th>{{ 'MSP.UI.column.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (credit of credits.data; track credit.id) {
              <tr data-test="credit-row">
                <td>{{ credit.contract_number }}</td>
                <td>
                  {{ credit.period_start | date: 'mediumDate' }} –
                  {{ credit.period_end | date: 'mediumDate' }}
                </td>
                <td class="right">{{ credit.breach_count }}</td>
                <td class="right">{{ credit.gross_amount | appMoney: 'EUR' }}</td>
                <td class="right">{{ credit.credit_amount | appMoney: 'EUR' }}</td>
                <td>
                  <app-msp-tag
                    enumName="credit_status"
                    [value]="credit.status"
                    [color]="
                      credit.status === 'applied'
                        ? 'green'
                        : credit.status === 'waived'
                          ? 'default'
                          : 'orange'
                    "
                  ></app-msp-tag>
                </td>
                <td>
                  @if (credit.status === 'computed') {
                    <button
                      nz-button
                      nzSize="small"
                      data-test="apply-credit"
                      (click)="decide(credit.id, true)"
                    >
                      {{ 'MSP.UI.sla.applyCredit' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      data-test="waive-credit"
                      (click)="decide(credit.id, false)"
                    >
                      {{ 'MSP.UI.sla.waiveCredit' | translate }}
                    </button>
                  }
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7" class="hint">{{ 'MSP.UI.sla.creditsEmpty' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>

    <app-msp-sla-matrix-drawer
      [open]="drawerOpen()"
      [matrix]="editing()"
      [saving]="saving()"
      [feedback]="drawerFeedback()"
      (save)="saveMatrix($event)"
      (closed)="drawerOpen.set(false)"
    ></app-msp-sla-matrix-drawer>
  `,
})
export class MspSlaComponent implements OnInit {
  protected readonly store = inject(MspSlaStore);
  private readonly api = inject(MspApiService);
  private readonly modal = inject(NzModalService);
  private readonly i18n = inject(TranslateService);

  protected readonly phases = MSP_SLA_PHASES;
  protected readonly outcomes = MSP_TARGET_OUTCOMES;
  protected readonly phaseColor = phaseColor;
  protected readonly phaseIcon = phaseIcon;

  protected readonly phase = signal<MspSlaPhase | null>(null);
  protected readonly outcome = signal<MspTargetOutcome | null>(null);
  protected readonly feedback = signal<MspFeedback | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly editing = signal<MspSlaMatrix | null>(null);
  protected readonly saving = signal(false);
  protected readonly drawerFeedback = signal<MspFeedback | null>(null);

  protected readonly contracts = signal<MspContract[]>([]);
  protected readonly creditContract = signal<string | null>(null);
  protected readonly creditStart = signal('');
  protected readonly creditEnd = signal('');

  ngOnInit(): void {
    void this.store.load(this.filters());
    void this.loadContracts();
  }

  private filters(page = 1) {
    return { phase: this.phase(), outcome: this.outcome(), page };
  }

  private async loadContracts(): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.listContracts({ per_page: 100 }));
      this.contracts.set(page.data);
    } catch {
      this.contracts.set([]);
    }
  }

  protected setPhase(phase: MspSlaPhase | null): void {
    this.phase.set(phase);
    void this.store.loadTickets(this.filters());
  }

  protected setOutcome(outcome: MspTargetOutcome | null): void {
    this.outcome.set(outcome);
    void this.store.loadTickets(this.filters());
  }

  protected loadTickets(page: number): void {
    void this.store.loadTickets(this.filters(page));
  }

  protected async scan(): Promise<void> {
    const outcome = await this.store.scanNow(this.filters());
    this.feedback.set(feedbackOf(outcome, 'MSP.UI.sla.scanned'));
  }

  // --- Matrices ---

  protected openMatrix(matrix: MspSlaMatrix | null): void {
    this.editing.set(matrix);
    this.drawerFeedback.set(null);
    this.drawerOpen.set(true);
  }

  protected async saveMatrix(payload: MspSlaMatrixPayload): Promise<void> {
    this.saving.set(true);
    const outcome = await this.store.saveMatrix(payload, this.editing()?.id ?? null);
    this.saving.set(false);
    if (outcome.ok) {
      this.drawerOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'MSP.UI.sla.saved'));
    } else {
      this.drawerFeedback.set(feedbackOf(outcome, 'MSP.UI.sla.saved'));
    }
  }

  protected confirmDeleteMatrix(matrix: MspSlaMatrix): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('MSP.UI.sla.deleteTitle'),
      nzContent: this.i18n.translate('MSP.UI.sla.deleteContent', { name: matrix.name }),
      nzOkText: this.i18n.translate('MSP.UI.action.delete'),
      nzOkDanger: true,
      nzCancelText: this.i18n.translate('MSP.UI.action.cancel'),
      nzOnOk: async () => {
        const outcome = await this.store.deleteMatrix(matrix.id);
        this.feedback.set(feedbackOf(outcome, 'MSP.UI.sla.deleted'));
      },
    });
  }

  // --- Service credits ---

  protected canCompute(): boolean {
    return this.creditContract() !== null && this.creditStart() !== '' && this.creditEnd() !== '';
  }

  protected async computeCredit(): Promise<void> {
    const contractId = this.creditContract();
    if (contractId === null) {
      return;
    }
    const outcome = await this.store.computeCredit({
      contract_id: contractId,
      period_start: this.creditStart(),
      period_end: this.creditEnd(),
    });
    this.feedback.set(feedbackOf(outcome, 'MSP.UI.sla.creditComputed'));
  }

  protected async decide(id: string, apply: boolean): Promise<void> {
    const outcome = apply ? await this.store.applyCredit(id) : await this.store.waiveCredit(id);
    this.feedback.set(
      feedbackOf(outcome, apply ? 'MSP.UI.sla.creditApplied' : 'MSP.UI.sla.creditWaived'),
    );
  }
}
