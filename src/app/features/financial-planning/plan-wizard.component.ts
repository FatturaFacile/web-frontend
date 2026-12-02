import { ChangeDetectionStrategy, Component, computed, inject, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { SFP_OPENING_FIELDS, SfpJurisdiction, SfpOpeningField, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { FinancialPlanningStore } from './financial-planning.store';
import { firstOfNextMonth } from './financial-planning.util';
import { buildPlanPayload, emptyPlanForm, isBasicsValid, isOpeningValid, PlanForm } from './plan-form';

const AUTO = 'auto';

/** Plan creation wizard: plan details, opening balances (ledger import or guided manual entry) and review. */
@Component({
  selector: 'app-sfp-plan-wizard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzRadioModule,
    NzSelectModule,
    NzStepsModule,
  ],
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'sfp.plan.new' | translate"
      [nzWidth]="760"
      [nzFooter]="footer"
      (nzOnCancel)="close()"
    >
      <ng-container *nzModalContent>
        <nz-steps class="steps" nzSize="small" [nzCurrent]="step()" data-testid="sfp-wizard-steps">
          <nz-step [nzTitle]="'sfp.plan.wizard_step_basics' | translate"></nz-step>
          <nz-step [nzTitle]="'sfp.plan.wizard_step_opening' | translate"></nz-step>
          <nz-step [nzTitle]="'sfp.plan.wizard_step_review' | translate"></nz-step>
        </nz-steps>

        @if (store.error(); as key) {
          <nz-alert nzType="error" nzShowIcon [nzMessage]="key | translate"></nz-alert>
        }

        @switch (step()) {
          @case (0) {
            <section class="grid" data-testid="sfp-wizard-basics">
              <label class="field wide" for="sfp-plan-name">
                <span>{{ 'sfp.plan.name' | translate }}</span>
                <input id="sfp-plan-name" nz-input name="name" [ngModel]="form().name" (ngModelChange)="patch({ name: $event })" />
              </label>
              <label class="field wide" for="sfp-plan-description">
                <span>{{ 'sfp.plan.description' | translate }}</span>
                <textarea id="sfp-plan-description" nz-input rows="2" name="description" [ngModel]="form().description" (ngModelChange)="patch({ description: $event })"></textarea>
              </label>
              <label class="field" for="sfp-plan-jurisdiction">
                <span>{{ 'sfp.plan.jurisdiction' | translate }}</span>
                <nz-select nzId="sfp-plan-jurisdiction" [ngModel]="jurisdictionValue()" (ngModelChange)="setJurisdiction($event)">
                  <nz-option [nzValue]="auto" [nzLabel]="'sfp.plan.jurisdiction_auto' | translate"></nz-option>
                  <nz-option nzValue="IT_OIC" [nzLabel]="'sfp.jurisdiction.IT_OIC' | translate"></nz-option>
                  <nz-option nzValue="CH_FER" [nzLabel]="'sfp.jurisdiction.CH_FER' | translate"></nz-option>
                </nz-select>
              </label>
              <label class="field" for="sfp-plan-currency">
                <span>{{ 'sfp.plan.currency' | translate }}</span>
                <nz-select nzId="sfp-plan-currency" [ngModel]="form().currency" (ngModelChange)="patch({ currency: $event })">
                  <nz-option nzValue="EUR" nzLabel="EUR"></nz-option>
                  <nz-option nzValue="CHF" nzLabel="CHF"></nz-option>
                </nz-select>
              </label>
              <div class="field">
                <span id="sfp-plan-horizon-label">{{ 'sfp.plan.horizon' | translate }}</span>
                <nz-radio-group aria-labelledby="sfp-plan-horizon-label" [ngModel]="form().horizon" (ngModelChange)="patch({ horizon: $event })">
                  <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                  <label nz-radio-button [nzValue]="36">{{ 'sfp.plan.horizon_36' | translate }}</label>
                  <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                  <label nz-radio-button [nzValue]="60">{{ 'sfp.plan.horizon_60' | translate }}</label>
                </nz-radio-group>
                <nz-input-number [nzMin]="12" [nzMax]="60" [nzStep]="1" [ngModel]="form().horizon" (ngModelChange)="patch({ horizon: $event ?? 36 })"></nz-input-number>
              </div>
              <label class="field" for="sfp-plan-start">
                <span>{{ 'sfp.plan.start_month' | translate }}</span>
                <input id="sfp-plan-start" nz-input type="month" name="start" [ngModel]="form().startMonth" (ngModelChange)="patch({ startMonth: $event })" />
              </label>
              <label class="field" for="sfp-plan-fx">
                <span>{{ 'sfp.plan.fx_rate' | translate }}</span>
                <nz-input-number nzId="sfp-plan-fx" [nzMin]="0.01" [nzMax]="10" [nzStep]="0.01" [ngModel]="form().fxChfEur" (ngModelChange)="patch({ fxChfEur: $event })"></nz-input-number>
              </label>
            </section>
          }
          @case (1) {
            <section data-testid="sfp-wizard-opening">
              <nz-radio-group class="source" [ngModel]="form().openingSource" (ngModelChange)="patch({ openingSource: $event })">
                <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                <label nz-radio nzValue="ledger">{{ 'sfp.opening_source.ledger' | translate }}</label>
                <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                <label nz-radio nzValue="manual">{{ 'sfp.opening_source.manual' | translate }}</label>
              </nz-radio-group>
              <label class="field" for="sfp-plan-as-of">
                <span>{{ 'sfp.plan.opening_as_of' | translate }}</span>
                <input id="sfp-plan-as-of" nz-input type="date" name="asOf" [ngModel]="form().openingAsOf" (ngModelChange)="patch({ openingAsOf: $event })" />
              </label>
              @if (form().openingSource === 'manual') {
                <div class="grid" data-testid="sfp-wizard-manual">
                  @for (field of openingFields; track field) {
                    <label class="field" [for]="'sfp-opening-' + field">
                      <span>{{ 'sfp.opening_field.' + field | translate }}</span>
                      <nz-input-number [nzId]="'sfp-opening-' + field" [ngModel]="form().opening[field] ?? null" (ngModelChange)="setOpening(field, $event)"></nz-input-number>
                    </label>
                  }
                </div>
              }
              <p class="hint">{{ 'sfp.plan.opening_hint' | translate }}</p>
            </section>
          }
          @default {
            <dl class="review" data-testid="sfp-wizard-review">
              <dt>{{ 'sfp.plan.name' | translate }}</dt>
              <dd>{{ form().name }}</dd>
              <dt>{{ 'sfp.plan.jurisdiction' | translate }}</dt>
              <dd>{{ (form().jurisdiction === null ? 'sfp.plan.jurisdiction_auto' : 'sfp.jurisdiction.' + form().jurisdiction) | translate }}</dd>
              <dt>{{ 'sfp.plan.currency' | translate }}</dt>
              <dd>{{ form().currency }}</dd>
              <dt>{{ 'sfp.plan.horizon' | translate }}</dt>
              <dd>{{ form().horizon }}</dd>
              <dt>{{ 'sfp.plan.start_month' | translate }}</dt>
              <dd>{{ form().startMonth }}</dd>
              <dt>{{ 'sfp.plan.opening_source' | translate }}</dt>
              <dd>{{ 'sfp.opening_source.' + form().openingSource | translate }}</dd>
              @if (form().openingAsOf !== '') {
                <dt>{{ 'sfp.plan.opening_as_of' | translate }}</dt>
                <dd>{{ form().openingAsOf }}</dd>
              }
            </dl>
          }
        }
      </ng-container>
      <ng-template #footer>
        <button nz-button type="button" (click)="close()">{{ 'sfp.action.cancel' | translate }}</button>
        @if (step() > 0) {
          <button nz-button type="button" data-testid="sfp-wizard-back" (click)="step.set(step() - 1)">{{ 'sfp.action.back' | translate }}</button>
        }
        @if (step() < 2) {
          <button nz-button nzType="primary" type="button" data-testid="sfp-wizard-next" [disabled]="!canAdvance()" (click)="step.set(step() + 1)">
            {{ 'sfp.action.next' | translate }}
          </button>
        } @else {
          <button nz-button nzType="primary" type="button" data-testid="sfp-wizard-create" [nzLoading]="store.saving()" (click)="create()">
            {{ 'sfp.action.create' | translate }}
          </button>
        }
      </ng-template>
    </nz-modal>
  `,
  styles: `
    .steps {
      margin-bottom: 16px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .wide {
      grid-column: 1 / -1;
    }
    .source {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 12px;
    }
    .hint {
      margin-top: 12px;
      opacity: 0.7;
    }
    .review {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 8px 16px;
    }
    .review dt {
      font-weight: 600;
    }
    .review dd {
      margin: 0;
    }
  `,
})
export class PlanWizardComponent {
  protected readonly store = inject(FinancialPlanningStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly open = model(false);

  protected readonly auto = AUTO;
  protected readonly openingFields: readonly SfpOpeningField[] = SFP_OPENING_FIELDS;
  protected readonly step = signal(0);
  protected readonly form = signal<PlanForm>(emptyPlanForm(firstOfNextMonth().slice(0, 7)));
  protected readonly jurisdictionValue = computed(() => this.form().jurisdiction ?? AUTO);
  protected readonly canAdvance = computed(() => (this.step() === 0 ? isBasicsValid(this.form()) : isOpeningValid(this.form())));

  protected patch(change: Partial<PlanForm>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  protected setJurisdiction(value: string): void {
    this.patch({ jurisdiction: value === AUTO ? null : (value as SfpJurisdiction) });
  }

  protected setOpening(field: SfpOpeningField, value: number | null): void {
    this.form.update((form) => ({ ...form, opening: { ...form.opening, [field]: value } }));
  }

  protected close(): void {
    this.open.set(false);
    this.step.set(0);
    this.store.clearError();
  }

  protected async create(): Promise<void> {
    if (!isBasicsValid(this.form()) || !isOpeningValid(this.form())) {
      return;
    }
    const ok = await this.store.createPlan(buildPlanPayload(this.form()));
    if (ok) {
      this.message.success(this.translate.instant('sfp.msg.plan_created'));
      this.form.set(emptyPlanForm(firstOfNextMonth().slice(0, 7)));
      this.close();
    }
  }
}
