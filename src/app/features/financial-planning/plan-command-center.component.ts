import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { SfpScenario, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { FinancialPlanningStore } from './financial-planning.store';
import { scenarioLabel } from './financial-planning.util';
import { PlanWizardComponent } from './plan-wizard.component';

/** Plan and scenario command center: plan selector with the creation wizard, scenario switcher, new scenario and compare all. */
@Component({
  selector: 'app-sfp-command-center',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslatePipe,
    PlanWizardComponent,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzRadioModule,
    NzSelectModule,
    NzTagModule,
  ],
  template: `
    <section class="center" data-testid="sfp-command-center">
      <div class="row">
        <label class="plan" for="sfp-plan-select">
          <span class="caption">{{ 'sfp.plan.title' | translate }}</span>
          <nz-select
            nzId="sfp-plan-select"
            class="select"
            [nzPlaceHolder]="'sfp.plan.select' | translate"
            [ngModel]="store.plan()?.id ?? null"
            (ngModelChange)="selectPlan($event)"
            data-testid="sfp-plan-select"
          >
            @for (plan of store.plans(); track plan.id) {
              <nz-option [nzValue]="plan.id" [nzLabel]="plan.name"></nz-option>
            }
          </nz-select>
        </label>
        @if (store.plan(); as plan) {
          <nz-tag data-testid="sfp-jurisdiction">{{ 'sfp.jurisdiction.' + plan.jurisdiction | translate }}</nz-tag>
          <nz-tag>{{ plan.currency }} · {{ plan.horizon_months }}</nz-tag>
          <nz-tag>{{ 'sfp.status.' + plan.status | translate }}</nz-tag>
        }
        @if (!readonly()) {
          <button nz-button nzType="primary" type="button" data-testid="sfp-new-plan" (click)="wizardOpen.set(true)">
            {{ 'sfp.plan.new' | translate }}
          </button>
          @if (store.plan(); as plan) {
            <button
              nz-button
              nzDanger
              type="button"
              nz-popconfirm
              data-testid="sfp-delete-plan"
              [nzPopconfirmTitle]="'sfp.msg.confirm_delete' | translate"
              [nzOkText]="'sfp.action.delete' | translate"
              [nzCancelText]="'sfp.action.cancel' | translate"
              (nzOnConfirm)="deletePlan(plan.id)"
            >
              {{ 'sfp.action.delete' | translate }}
            </button>
          }
        }
      </div>

      @if (store.plan() === null && !store.loading()) {
        <p class="empty" data-testid="sfp-plan-empty">{{ 'sfp.plan.empty' | translate }}</p>
      }

      @if (store.plan()) {
        <div class="row scenarios">
          <nz-radio-group
            [ngModel]="store.compareMode() ? null : store.scenarioId()"
            (ngModelChange)="selectScenario($event)"
            [attr.aria-label]="'sfp.tab.workbench' | translate"
            data-testid="sfp-scenario-tabs"
          >
            @for (scenario of store.scenarios(); track scenario.id) {
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label nz-radio-button [nzValue]="scenario.id" [attr.data-testid]="'sfp-scenario-' + scenario.kind">{{ labelOf(scenario) }}</label>
            }
          </nz-radio-group>
          @if (!readonly()) {
            <button nz-button type="button" data-testid="sfp-new-scenario" (click)="openScenarioModal()">+ {{ 'sfp.scenario.new' | translate }}</button>
          }
          <button
            nz-button
            type="button"
            data-testid="sfp-compare-all"
            [nzType]="store.compareMode() ? 'primary' : 'default'"
            [attr.aria-pressed]="store.compareMode()"
            (click)="store.setCompareMode(!store.compareMode())"
          >
            {{ 'sfp.scenario.compare_all' | translate }}
          </button>
          @if (!readonly() && store.scenario(); as scenario) {
            @if (scenario.kind === 'custom') {
              <button
                nz-button
                nzDanger
                type="button"
                nz-popconfirm
                data-testid="sfp-delete-scenario"
                [nzPopconfirmTitle]="'sfp.msg.confirm_delete' | translate"
                [nzOkText]="'sfp.action.delete' | translate"
                [nzCancelText]="'sfp.action.cancel' | translate"
                (nzOnConfirm)="deleteScenario(scenario.id)"
              >
                {{ 'sfp.action.delete' | translate }}
              </button>
            }
          }
        </div>
        @if (activeDescriptionKey(); as key) {
          <p class="description">{{ key | translate }}</p>
        }
      }
    </section>

    <app-sfp-plan-wizard [(open)]="wizardOpen" />

    <nz-modal
      [nzVisible]="scenarioModalOpen()"
      [nzTitle]="'sfp.scenario.new' | translate"
      [nzOkText]="'sfp.action.create' | translate"
      [nzCancelText]="'sfp.action.cancel' | translate"
      [nzOkDisabled]="newName().trim() === ''"
      [nzOkLoading]="store.saving()"
      (nzOnOk)="createScenario()"
      (nzOnCancel)="scenarioModalOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <label class="field" for="sfp-scenario-name">
          <span>{{ 'sfp.scenario.name' | translate }}</span>
          <input id="sfp-scenario-name" nz-input data-testid="sfp-scenario-name" [ngModel]="newName()" (ngModelChange)="newName.set($event)" />
        </label>
        <label class="field" for="sfp-scenario-copy">
          <span>{{ 'sfp.scenario.clone_from' | translate }}</span>
          <nz-select nzId="sfp-scenario-copy" [ngModel]="copyFrom()" (ngModelChange)="copyFrom.set($event)">
            @for (scenario of store.scenarios(); track scenario.id) {
              <nz-option [nzValue]="scenario.id" [nzLabel]="labelOf(scenario)"></nz-option>
            }
          </nz-select>
        </label>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .center {
      margin-bottom: 16px;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 12px;
    }
    .plan {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .select {
      min-width: 260px;
    }
    .scenarios {
      align-items: center;
    }
    .description {
      opacity: 0.7;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 12px;
    }
  `,
})
export class PlanCommandCenterComponent {
  protected readonly store = inject(FinancialPlanningStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly readonly = input(false);

  protected readonly wizardOpen = signal(false);
  protected readonly scenarioModalOpen = signal(false);
  protected readonly newName = signal('');
  protected readonly copyFrom = signal<string | null>(null);

  protected readonly activeDescriptionKey = computed(() => {
    const scenario = this.store.scenario();

    return scenario !== null && scenario.kind !== 'custom' ? `sfp.scenario.desc.${scenario.kind}` : null;
  });

  protected labelOf(scenario: SfpScenario): string {
    return scenarioLabel(scenario, (key) => this.translate.instant(key));
  }

  protected selectPlan(id: string | null): void {
    if (id !== null && id !== this.store.plan()?.id) {
      void this.store.selectPlan(id);
    }
  }

  protected selectScenario(id: string | null): void {
    if (id === null) {
      return;
    }
    if (this.store.compareMode()) {
      void this.store.setCompareMode(false);
    }
    this.store.selectScenario(id);
  }

  protected openScenarioModal(): void {
    this.newName.set('');
    this.copyFrom.set(this.store.scenarioId());
    this.scenarioModalOpen.set(true);
  }

  protected async createScenario(): Promise<void> {
    if (await this.store.createScenario(this.newName().trim(), this.copyFrom())) {
      this.scenarioModalOpen.set(false);
      this.message.success(this.translate.instant('sfp.msg.saved'));
    }
  }

  protected async deleteScenario(id: string): Promise<void> {
    if (await this.store.deleteScenario(id)) {
      this.message.success(this.translate.instant('sfp.msg.deleted'));
    }
  }

  protected async deletePlan(id: string): Promise<void> {
    if (await this.store.deletePlan(id)) {
      this.message.success(this.translate.instant('sfp.msg.deleted'));
    }
  }
}
