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
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { map } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { FxpBreachProposal, FxpPriceList } from '@core';
import { TranslatePipe } from '@shared';
import { FxCorridorTagComponent, FxPricingFeedbackComponent } from './fx-pricing-shared.components';
import { FxPricingDetailStore, FxPricingLookupStore } from './fx-pricing.stores';
import {
  corridorFormOf,
  corridorFormValid,
  corridorPayloadOf,
  corridorPosition,
  feedbackOf,
  FxpFeedback,
  proposalColor,
  rateText,
  signedPercentText,
} from './fx-pricing.util';

/** The FX corridor of a price list: reference rate, tolerances and bounds, the breach streak, on-demand evaluation and the proposals history. */
@Component({
  selector: 'app-fx-price-list-corridor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FxCorridorTagComponent,
    FxPricingFeedbackComponent,
    NzAlertModule,
    NzButtonModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './fx-pricing.scss',
  template: `
    <app-fx-pricing-feedback [feedback]="feedback()"></app-fx-pricing-feedback>

    @if (rule(); as corridor) {
      <section data-test="corridor-state">
        <div class="tag-row">
          <app-fx-corridor-tag [status]="list().corridor_status ?? null"></app-fx-corridor-tag>
          @if (corridor.last_breach_direction; as direction) {
            <nz-tag nzColor="orange" data-test="breach-direction">{{
              'FXP.V.BREACH_DIRECTION.' + direction | translate
            }}</nz-tag>
          }
          @if (position(); as place) {
            <nz-tag [nzColor]="place === 'inside' ? 'green' : 'orange'" data-test="spot-position">{{
              'FXP.UI.corridor.position.' + place | translate
            }}</nz-tag>
          }
        </div>

        <dl class="facts">
          <div>
            <dt>{{ 'FXP.UI.corridor.reference' | translate }}</dt>
            <dd data-test="corridor-reference">{{ rate(corridor.reference_fx_rate) }}</dd>
          </div>
          <div>
            <dt>{{ 'FXP.UI.corridor.lowerBound' | translate }}</dt>
            <dd data-test="corridor-lower">{{ rate(corridor.lower_bound) }}</dd>
          </div>
          <div>
            <dt>{{ 'FXP.UI.corridor.upperBound' | translate }}</dt>
            <dd data-test="corridor-upper">{{ rate(corridor.upper_bound) }}</dd>
          </div>
          <div>
            <dt>{{ 'FXP.UI.corridor.lastSpot' | translate }}</dt>
            <dd data-test="corridor-spot">
              {{ corridor.last_spot_rate ? rate(corridor.last_spot_rate) : '—' }}
            </dd>
          </div>
          <div>
            <dt>{{ 'FXP.UI.corridor.lastEvaluated' | translate }}</dt>
            <dd>{{ corridor.last_evaluated_rate_date ?? '—' }}</dd>
          </div>
          <div>
            <dt>{{ 'FXP.UI.corridor.streak' | translate }}</dt>
            <dd data-test="corridor-streak">
              {{ corridor.current_breach_streak_days }} /
              {{ corridor.consecutive_breach_days_threshold }}
            </dd>
          </div>
        </dl>
        <nz-progress
          [nzPercent]="streakPercent()"
          [nzStatus]="streakPercent() >= 100 ? 'exception' : 'active'"
          [nzShowInfo]="false"
          [attr.aria-label]="'FXP.UI.corridor.streak' | translate"
        ></nz-progress>
      </section>
    }

    @if (store.lastEvaluation(); as evaluation) {
      <nz-alert
        class="feedback"
        nzShowIcon
        data-test="evaluation-result"
        [nzType]="
          evaluation.outcome === 'NO_RATE' || evaluation.outcome === 'INACTIVE' ? 'warning' : 'info'
        "
        [nzMessage]="'FXP.UI.outcome.' + evaluation.outcome | translate"
        [nzDescription]="
          evaluation.spot_rate
            ? ('FXP.UI.corridor.evaluationText'
              | translate
                : {
                    spot: rate(evaluation.spot_rate),
                    deviation: signedPercent(evaluation.deviation_pct),
                    date: evaluation.spot_rate_date ?? '—',
                  })
            : null
        "
      ></nz-alert>
    }

    @if (canWrite()) {
      <h4 class="section-title">{{ 'FXP.UI.corridor.rule' | translate }}</h4>
      <form [formGroup]="form" (ngSubmit)="save()" data-test="corridor-form" novalidate>
        <div class="form-grid">
          <label class="field" for="fxp-cor-ref">
            <span>{{ 'FXP.UI.corridor.reference' | translate }} *</span>
            <nz-input-number
              nzId="fxp-cor-ref"
              [nzMin]="0"
              [nzStep]="0.0001"
              formControlName="reference_fx_rate"
            ></nz-input-number>
          </label>
          <label class="field" for="fxp-cor-lower">
            <span>{{ 'FXP.UI.corridor.lowerTolerance' | translate }} (%) *</span>
            <nz-input-number
              nzId="fxp-cor-lower"
              [nzMin]="0.01"
              [nzMax]="99.99"
              [nzStep]="0.1"
              formControlName="lower_tolerance_pct"
            ></nz-input-number>
          </label>
          <label class="field" for="fxp-cor-upper">
            <span>{{ 'FXP.UI.corridor.upperTolerance' | translate }} (%) *</span>
            <nz-input-number
              nzId="fxp-cor-upper"
              [nzMin]="0.01"
              [nzMax]="1000"
              [nzStep]="0.1"
              formControlName="upper_tolerance_pct"
            ></nz-input-number>
          </label>
          <label class="field" for="fxp-cor-days">
            <span>{{ 'FXP.UI.corridor.daysThreshold' | translate }} *</span>
            <nz-input-number
              nzId="fxp-cor-days"
              [nzMin]="1"
              [nzMax]="60"
              [nzStep]="1"
              formControlName="consecutive_breach_days_threshold"
            ></nz-input-number>
          </label>
          <label class="field inline" for="fxp-cor-auto">
            <nz-switch nzId="fxp-cor-auto" formControlName="auto_propose_recalculation"></nz-switch>
            <span>{{ 'FXP.UI.corridor.autoPropose' | translate }}</span>
          </label>
          <label class="field inline" for="fxp-cor-active">
            <nz-switch nzId="fxp-cor-active" formControlName="is_active"></nz-switch>
            <span>{{ 'FXP.UI.field.active' | translate }}</span>
          </label>
        </div>
        <div class="row-actions">
          <button
            nz-button
            nzType="primary"
            type="submit"
            data-test="save-corridor"
            [disabled]="!canSave() || store.busy()"
            [nzLoading]="store.busy()"
          >
            {{ 'FXP.UI.btn.save' | translate }}
          </button>
          <button
            nz-button
            type="button"
            data-test="evaluate"
            [disabled]="!rule() || store.busy()"
            (click)="evaluate()"
          >
            {{ 'FXP.UI.corridor.evaluate' | translate }}
          </button>
        </div>
      </form>
    }

    <h4 class="section-title">{{ 'FXP.UI.corridor.proposals' | translate }}</h4>
    <nz-table
      #table
      nzSize="small"
      [nzData]="store.proposals()"
      [nzPageSize]="10"
      [nzScroll]="{ x: '860px' }"
      [nzNoResult]="'FXP.UI.empty.proposals' | translate"
    >
      <thead>
        <tr>
          <th>{{ 'FXP.UI.col.date' | translate }}</th>
          <th>{{ 'FXP.UI.col.state' | translate }}</th>
          <th class="amount">{{ 'FXP.UI.banner.reference' | translate }}</th>
          <th class="amount">{{ 'FXP.UI.banner.spot' | translate }}</th>
          <th class="amount">{{ 'FXP.UI.banner.deviation' | translate }}</th>
          <th class="amount">{{ 'FXP.UI.banner.days' | translate }}</th>
          <th class="amount">{{ 'FXP.UI.banner.proposed' | translate }}</th>
          <th>{{ 'FXP.UI.col.actions' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (proposal of table.data; track proposal.id) {
          <tr data-test="proposal-row">
            <td>{{ (proposal.created_at ?? '').slice(0, 10) }}</td>
            <td>
              <nz-tag [nzColor]="color(proposal)">{{
                'FXP.V.PROPOSAL_STATUS.' + proposal.status | translate
              }}</nz-tag>
            </td>
            <td class="amount">{{ rate(proposal.reference_rate) }}</td>
            <td class="amount">{{ rate(proposal.detected_spot_rate) }}</td>
            <td class="amount">{{ signedPercent(proposal.deviation_pct) }}</td>
            <td class="amount">{{ proposal.breach_days }}</td>
            <td class="amount">{{ rate(proposal.proposed_new_fx_rate) }}</td>
            <td>
              @if (canWrite() && proposal.status === 'PENDING') {
                <div class="row-actions">
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    data-test="proposal-reprice"
                    (click)="reprice.emit(list())"
                  >
                    {{ 'FXP.UI.banner.reprice' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    data-test="proposal-dismiss"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'FXP.UI.banner.dismissConfirm' | translate"
                    (nzOnConfirm)="dismiss(proposal)"
                  >
                    {{ 'FXP.UI.banner.dismiss' | translate }}
                  </button>
                </div>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
})
export class FxPriceListCorridorComponent {
  protected readonly store = inject(FxPricingDetailStore);
  private readonly lookup = inject(FxPricingLookupStore);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly list = input.required<FxpPriceList>();
  readonly canWrite = input<boolean>(true);
  /** Opens the guided repricing wizard. */
  readonly reprice = output<FxpPriceList>();

  protected readonly feedback = signal<FxpFeedback | null>(null);
  protected readonly rule = computed(() => this.list().corridor ?? null);

  protected readonly form = this.fb.group({
    reference_fx_rate: this.fb.control<number | null>(null, [Validators.required]),
    lower_tolerance_pct: this.fb.control<number | null>(null, [Validators.required]),
    upper_tolerance_pct: this.fb.control<number | null>(null, [Validators.required]),
    consecutive_breach_days_threshold: this.fb.control<number | null>(null, [Validators.required]),
    auto_propose_recalculation: this.fb.control(true),
    is_active: this.fb.control(true),
  });

  private readonly value = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );

  protected readonly canSave = computed(() => corridorFormValid(this.value()));

  protected readonly position = computed(() => {
    const rule = this.rule();
    return rule ? corridorPosition(rule) : null;
  });

  /** Share of the breach days threshold reached by the current streak (0 to 100). */
  protected readonly streakPercent = computed(() => {
    const rule = this.rule();
    return rule && rule.consecutive_breach_days_threshold > 0
      ? Math.min(
          100,
          Math.round(
            (rule.current_breach_streak_days / rule.consecutive_breach_days_threshold) * 100,
          ),
        )
      : 0;
  });

  constructor() {
    effect(() => {
      const rule = this.rule();
      const list = this.list();
      const defaults = this.lookup.defaults();

      untracked(() => {
        this.form.reset(
          corridorFormOf(rule, {
            rate: list.pegged_fx_rate,
            tolerance: defaults?.corridor_tolerance_pct ?? '',
            days: defaults?.breach_days_threshold ?? 3,
          }),
        );
      });
    });
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) {
      return;
    }
    const outcome = await this.store.saveCorridor(corridorPayloadOf(this.value()));
    this.feedback.set(feedbackOf(outcome, 'FXP.UI.feedback.corridorSaved'));
  }

  protected async evaluate(): Promise<void> {
    const outcome = await this.store.evaluate();
    this.feedback.set(outcome.ok ? null : feedbackOf(outcome, 'FXP.UI.feedback.corridorEvaluated'));
  }

  protected async dismiss(proposal: FxpBreachProposal): Promise<void> {
    this.feedback.set(
      feedbackOf(
        await this.store.dismissProposal(proposal.id),
        'FXP.UI.feedback.proposalDismissed',
      ),
    );
  }

  protected rate(value: string): string {
    return rateText(value);
  }

  protected signedPercent(value: string | null): string {
    return signedPercentText(value);
  }

  protected color(proposal: FxpBreachProposal): string {
    return proposalColor(proposal.status);
  }
}
