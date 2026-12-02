import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TaxF24Delegation, RavvedimentoInput, TaxPaymentsApiService } from '@core';
import { TranslatePipe } from '@shared';
import { RavvedimentoStore } from './tax-payments.stores';
import { isoDate } from './tax-payments.util';

const TIER_COLORS: Readonly<Record<string, string>> = {
  sprint_within_14_days: 'green',
  breve_15_30_days: 'lime',
  intermedio_31_90_days: 'gold',
  lungo_within_1_year: 'orange',
  lunghissimo_over_1_year: 'red',
};

/**
 * One-click ravvedimento operoso calculator and simulator: tax code, amount, original due date and planned payment date give the reduced sanction band, the
 * penalty, and the day by day legal interest across the calendar years; "Apply to F24" appends the tax, penalty and interest rows to a delegation. It is a
 * drawer inside the F24 editor (with `f24Id`) and the body of the simulator page (`inline`).
 */
@Component({
  selector: 'app-ravvedimento-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NgTemplateOutlet,
    NzAlertModule,
    NzButtonModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  providers: [RavvedimentoStore],
  styleUrl: './tax-payments.scss',
  template: `
    <ng-template #body>
      <p class="hint">{{ 'TAXPAY.UI.ravv_hint' | translate }}</p>
      @if (feedback(); as notice) {
        <nz-alert
          class="feedback"
          data-test="ravv-feedback"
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
          data-test="ravv-error"
          nzType="error"
          nzShowIcon
          [nzMessage]="error.detail ?? ('TAXPAY.UI.ravv_failed' | translate)"
        ></nz-alert>
      }

      <div class="form-grid" data-test="ravv-form">
        <label class="field">
          <span>{{ 'TAXPAY.UI.f_tax_code' | translate }}</span>
          <nz-select nzShowSearch data-test="ravv-code" [(ngModel)]="code">
            @for (entry of store.payableCodes(); track entry.id) {
              <nz-option
                [nzValue]="entry.code"
                [nzLabel]="entry.code + ' — ' + (entry.translation_key | translate)"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field">
          <span>{{ 'TAXPAY.UI.f_amount' | translate }}</span>
          <input
            nz-input
            type="number"
            min="0"
            step="0.01"
            data-test="ravv-amount"
            [(ngModel)]="amount"
          />
        </label>
        <label class="field">
          <span>{{ 'TAXPAY.UI.f_original_due_date' | translate }}</span>
          <input nz-input type="date" data-test="ravv-due" [(ngModel)]="dueDate" />
        </label>
        <label class="field">
          <span>{{ 'TAXPAY.UI.f_planned_payment_date' | translate }}</span>
          <input nz-input type="date" data-test="ravv-paid" [(ngModel)]="paymentDate" />
        </label>
        @if (f24Id() !== null || inline()) {
          <label class="field">
            <span>{{ 'TAXPAY.DOC.COL_ENTITY' | translate }}</span>
            <input nz-input data-test="ravv-entity" [(ngModel)]="entityCode" />
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.DOC.COL_INSTALLMENT' | translate }}</span>
            <input nz-input data-test="ravv-installment" [(ngModel)]="installment" />
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.DOC.COL_YEAR' | translate }}</span>
            <input nz-input maxlength="4" data-test="ravv-year" [(ngModel)]="referenceYear" />
          </label>
        }
      </div>
      <button
        nz-button
        nzType="primary"
        type="button"
        style="margin: 12px 0"
        data-test="ravv-simulate"
        [nzLoading]="store.simulating()"
        (click)="simulate()"
      >
        {{ 'TAXPAY.UI.ravv_simulate' | translate }}
      </button>

      <nz-spin [nzSpinning]="store.simulating()">
        @if (store.simulation(); as sim) {
          <div data-test="ravv-result">
            <nz-descriptions nzBordered nzSize="small" [nzColumn]="2">
              <nz-descriptions-item [nzTitle]="'TAXPAY.UI.ravv_tier' | translate">
                <nz-tag
                  class="tier-badge"
                  data-test="ravv-tier"
                  [nzColor]="tierColor(sim.ravvedimento_tier)"
                >
                  {{ 'TAXPAY.V.tier.' + sim.ravvedimento_tier | translate }}
                </nz-tag>
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'TAXPAY.UI.ravv_regime' | translate">
                {{ 'TAXPAY.V.regime.' + sim.regime | translate }} ({{ sim.base_sanction_percent }}%)
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'TAXPAY.UI.ravv_delay_days' | translate">
                <span data-test="ravv-days">{{ sim.delay_days_count }}</span>
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'TAXPAY.UI.ravv_penalty_percent' | translate">
                {{ sim.reduced_penalty_percentage | number: '1.2-4' }}%
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'TAXPAY.UI.ravv_penalty' | translate">
                <strong data-test="ravv-penalty">{{
                  sim.calculated_penalty_amount | number: '1.2-2'
                }}</strong>
                ({{ sim.penalty_tax_code }})
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'TAXPAY.UI.ravv_interest' | translate">
                <strong data-test="ravv-interest">{{
                  sim.calculated_interest_amount | number: '1.2-2'
                }}</strong>
                @if (sim.interest_added_to_tax) {
                  <span class="hint">{{ 'TAXPAY.UI.ravv_interest_added' | translate }}</span>
                } @else {
                  ({{ sim.interest_tax_code }})
                }
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'TAXPAY.UI.ravv_total' | translate" [nzSpan]="2">
                <strong data-test="ravv-total">{{ sim.total_to_pay | number: '1.2-2' }}</strong>
              </nz-descriptions-item>
            </nz-descriptions>

            <h4 style="margin-top: 16px">{{ 'TAXPAY.UI.ravv_breakdown_title' | translate }}</h4>
            <nz-table
              nzSize="small"
              data-test="ravv-breakdown"
              [nzData]="store.segments()"
              [nzShowPagination]="false"
            >
              <thead>
                <tr>
                  <th>{{ 'TAXPAY.UI.col_year' | translate }}</th>
                  <th>{{ 'TAXPAY.UI.col_period' | translate }}</th>
                  <th class="num">{{ 'TAXPAY.UI.col_days' | translate }}</th>
                  <th class="num">{{ 'TAXPAY.UI.col_rate' | translate }}</th>
                  <th class="num">{{ 'TAXPAY.UI.col_amount' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (segment of store.segments(); track segment.from) {
                  <tr>
                    <td>{{ segment.year }}</td>
                    <td>{{ segment.from }} → {{ segment.to }}</td>
                    <td class="num">{{ segment.days }} / {{ segment.days_in_year }}</td>
                    <td class="num">{{ segment.annual_percent | number: '1.2-4' }}%</td>
                    <td class="num">{{ segment.amount | number: '1.2-2' }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>

            @if (f24Id() !== null || targetId) {
              <button
                nz-button
                nzType="primary"
                type="button"
                style="margin-top: 12px"
                data-test="ravv-apply"
                (click)="apply()"
              >
                {{ 'TAXPAY.UI.ravv_apply' | translate }}
              </button>
            }
            @if (inline() && f24Id() === null) {
              <label class="field" style="margin-top: 12px; max-width: 360px">
                <span>{{ 'TAXPAY.UI.ravv_target' | translate }}</span>
                <nz-select nzAllowClear data-test="ravv-target" [(ngModel)]="targetId">
                  @for (target of targets(); track target.id) {
                    <nz-option
                      [nzValue]="target.id"
                      [nzLabel]="target.reference + ' — ' + target.payment_due_date"
                    ></nz-option>
                  }
                </nz-select>
              </label>
            }
          </div>
        }
      </nz-spin>
    </ng-template>

    @if (inline()) {
      <ng-container [ngTemplateOutlet]="body" />
    } @else {
      <nz-drawer
        nzPlacement="right"
        [nzWidth]="760"
        [nzVisible]="open()"
        [nzTitle]="'TAXPAY.UI.ravv_title' | translate"
        (nzOnClose)="closed.emit()"
      >
        <ng-container *nzDrawerContent>
          <ng-container [ngTemplateOutlet]="body" />
        </ng-container>
      </nz-drawer>
    }
  `,
})
export class RavvedimentoPanelComponent implements OnInit {
  readonly open = input(false);
  readonly inline = input(false);
  readonly f24Id = input<string | null>(null);
  readonly closed = output<void>();
  readonly applied = output<TaxF24Delegation>();

  protected readonly store = inject(RavvedimentoStore);
  private readonly api = inject(TaxPaymentsApiService);

  protected readonly feedback = signal<{
    type: 'success' | 'error';
    key: string;
    text: string | null;
  } | null>(null);
  protected readonly targets = signal<TaxF24Delegation[]>([]);

  protected code: string | null = null;
  protected amount = '';
  protected dueDate = '';
  protected paymentDate = isoDate(new Date());
  protected entityCode = '';
  protected installment = '';
  protected referenceYear = '';
  protected targetId: string | null = null;

  ngOnInit(): void {
    void this.store.loadCatalog();
    if (this.inline()) {
      this.api
        .listF24({ status: 'draft' })
        .subscribe({ next: (response) => this.targets.set(response.data) });
    }
  }

  protected tierColor(tier: string): string {
    return TIER_COLORS[tier] ?? 'default';
  }

  protected input(): RavvedimentoInput | null {
    if (!this.code || !this.amount || !this.dueDate || !this.paymentDate) {
      this.feedback.set({ type: 'error', key: 'TAXPAY.UI.ravv_fill_all', text: null });
      return null;
    }
    return {
      original_tax_code: this.code,
      original_tax_amount: this.amount,
      original_due_date: this.dueDate,
      planned_late_payment_date: this.paymentDate,
      entity_code: this.entityCode || null,
      installment: this.installment || null,
      reference_year: this.referenceYear || null,
    };
  }

  protected async simulate(): Promise<void> {
    const input = this.input();
    if (input) {
      this.feedback.set(null);
      await this.store.simulate(input);
    }
  }

  protected async apply(): Promise<void> {
    const input = this.input();
    const target = this.f24Id() ?? this.targetId;
    if (!input || !target) {
      return;
    }
    const outcome = await this.store.apply(target, input);
    if (outcome.value) {
      this.applied.emit(outcome.value);
      this.feedback.set({ type: 'success', key: 'TAXPAY.UI.ravv_applied', text: null });
    } else {
      this.feedback.set({
        type: 'error',
        key: 'TAXPAY.UI.ravv_failed',
        text: outcome.problem?.detail ?? null,
      });
    }
  }
}
