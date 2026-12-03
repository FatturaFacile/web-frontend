import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { GrDossierPayload } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { GrantsCalculatorComponent } from './grants-calculator.component';
import { GrantsFeedbackComponent } from './grants-shared.components';
import { GrantsDossierStore } from './grants.stores';
import { feedbackOf, GrFeedback } from './grants.util';

/** Transizione 5.0 simulator: the credit of an investment before any project exists (nothing is saved). */
@Component({
  selector: 'app-grants-simulator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GrantsCalculatorComponent, GrantsFeedbackComponent, PageHeaderComponent, TranslatePipe],
  providers: [GrantsDossierStore],
  styleUrl: './grants.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.GRANTS_SIMULATOR' | translate"
      [subtitle]="'GRANTS.CALC.subtitle' | translate"
    ></app-page-header>

    <app-grants-feedback [feedback]="feedback()"></app-grants-feedback>

    <app-grants-calculator
      [simulation]="store.simulation()"
      (simulate)="simulate($event)"
    ></app-grants-calculator>
  `,
})
export class GrantsSimulatorComponent {
  protected readonly store = inject(GrantsDossierStore);
  protected readonly feedback = signal<GrFeedback | null>(null);

  protected async simulate(payload: GrDossierPayload): Promise<void> {
    const outcome = await this.store.simulate(payload);
    this.feedback.set(outcome.ok ? null : feedbackOf(outcome, 'GRANTS.MSG.simulated'));
  }
}
