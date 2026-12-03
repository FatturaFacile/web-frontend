import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import {
  AiBudgetPayload,
  AiCapability,
  AiConnectivityPayload,
  AiPolicyPayload,
  AiResidencyMode,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { AiCapabilityMatrixComponent } from './ai-capability-matrix.component';
import { AiControlPlaneStore } from './ai-orchestrator.store';
import { AiSovereigntyCardComponent } from './ai-sovereignty-card.component';
import { AiTelemetryDashboardComponent } from './ai-telemetry-dashboard.component';

/** AI Control Plane and Model Router (Mod 119): data sovereignty and budget, the router of every task capability, and the telemetry. */
@Component({
  selector: 'app-ai-control-plane',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AiCapabilityMatrixComponent,
    AiSovereigntyCardComponent,
    AiTelemetryDashboardComponent,
    NzAlertModule,
    NzSpinModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [AiControlPlaneStore],
  template: `
    <app-page-header
      [title]="'AI_ORCH.TITLE' | translate"
      [subtitle]="'AI_ORCH.SUBTITLE' | translate"
    ></app-page-header>

    @if (store.feedback(); as feedback) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="feedback.type"
        [nzMessage]="feedback.text ?? (feedback.key | translate)"
        (nzOnClose)="store.dismissFeedback()"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <app-ai-sovereignty-card
        [mode]="store.residencyMode()"
        [policies]="store.policies()"
        [catalog]="store.providers()"
        [budgetCap]="store.budgetCap()"
        [budgetCurrency]="store.budgetCurrency()"
        [degradeToLocal]="store.degradeToLocal()"
        [consumption]="store.consumption()"
        [saving]="store.saving() === 'residency' || store.saving() === 'budget'"
        (residencyApply)="applyResidency($event)"
        (budgetSave)="saveBudget($event)"
      />

      <app-ai-capability-matrix
        [capabilities]="store.capabilities()"
        [policies]="store.policies()"
        [catalog]="store.providers()"
        [mode]="store.residencyMode()"
        [saving]="store.saving()"
        [testing]="store.testing()"
        [tests]="store.tests()"
        (policySave)="savePolicy($event)"
        (connectivityTest)="testConnection($event)"
      />
    </nz-spin>

    <app-ai-telemetry-dashboard
      [consumption]="store.consumption()"
      [loading]="store.loadingTelemetry()"
    />
  `,
  styles: `
    :host {
      display: block;
    }
    .feedback {
      margin-bottom: 16px;
    }
  `,
})
export class AiControlPlaneComponent {
  protected readonly store = inject(AiControlPlaneStore);

  constructor() {
    void this.store.loadPolicies();
    void this.store.loadTelemetry();
  }

  protected applyResidency(mode: AiResidencyMode): void {
    void this.store
      .setResidency(mode)
      .then((saved) => (saved ? this.store.loadTelemetry() : undefined));
  }

  protected saveBudget(payload: AiBudgetPayload): void {
    void this.store.setBudget(payload);
  }

  protected savePolicy(event: { capability: AiCapability; payload: AiPolicyPayload }): void {
    void this.store.savePolicy(event.capability, event.payload);
  }

  protected testConnection(payload: AiConnectivityPayload): void {
    void this.store.testConnection(payload);
  }
}
