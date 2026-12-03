import { DatePipe } from '@angular/common';
import { Component, computed, effect, input, output, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import {
  SC_CHECKLIST_PHASES,
  ScChecklist,
  ScChecklistAnswer,
  ScChecklistPhase,
  ScProcedure,
} from '@core';
import { TranslatePipe } from '@shared';
import {
  answersOf,
  countsDifference,
  missingMandatory,
  phaseGate,
  ScGateReason,
  wizardStepOf,
} from './surgery-clinic.util';

/** What the wizard asks the registry to sign. */
export interface ScSignRequest {
  phase: ScChecklistPhase;
  items: ScChecklistAnswer[];
}

/**
 * Touch wizard of the WHO Surgical Safety Checklist: Sign-In, Time-Out, Sign-Out. A phase is signed in order; the Sign button is blocked (with the
 * reason shown) while the procedure is not in the state that precedes the phase, while a mandatory item is open, and at the Sign-Out while the
 * final counts do not match the initial ones.
 */
@Component({
  selector: 'app-surgery-checklist-wizard',
  imports: [DatePipe, NzAlertModule, NzButtonModule, NzStepsModule, TranslatePipe],
  styleUrl: './surgery-clinic.scss',
  template: `
    <nz-steps
      [nzCurrent]="step()"
      nzSize="default"
      data-test="steps"
      (nzIndexChange)="goTo($event)"
    >
      @for (phase of phases; track phase) {
        <nz-step
          [nzTitle]="'SURGERY.V.CHECKLIST_PHASE.' + phase | translate"
          [nzStatus]="statusOf(phase)"
          [nzDisabled]="false"
        ></nz-step>
      }
    </nz-steps>

    @if (current(); as checklist) {
      <section
        [attr.aria-label]="'SURGERY.V.CHECKLIST_PHASE.' + checklist.phase | translate"
        data-test="phase"
      >
        @if (checklist.status === 'completed') {
          <nz-alert
            class="blocker"
            data-test="signed"
            nzType="success"
            nzShowIcon
            [nzMessage]="'SURGERY.UI.checklist.signed' | translate"
            [nzDescription]="
              checklist.completed_at ? (checklist.completed_at | date: 'medium') : null
            "
          ></nz-alert>
        }

        @for (item of checklist.items; track item.key) {
          <label
            class="check-row"
            [class.mandatory-open]="item.mandatory && !isChecked(item.key, item.checked)"
          >
            <input
              type="checkbox"
              class="touch"
              style="width: 28px; height: 28px"
              [checked]="isChecked(item.key, item.checked)"
              [disabled]="checklist.status === 'completed'"
              [attr.data-test]="'item-' + item.key"
              (change)="toggle(item.key, $event)"
            />
            <span>
              {{ 'SURGERY.CHECKLIST.' + checklist.phase + '.' + item.key | translate }}
              @if (item.mandatory) {
                <span class="hint"> · {{ 'SURGERY.UI.checklist.mandatory' | translate }}</span>
              }
            </span>
          </label>
        }

        @if (gate(); as reason) {
          <nz-alert
            class="blocker"
            data-test="blocker"
            [attr.data-reason]="reason"
            nzType="warning"
            nzShowIcon
            [nzMessage]="
              'SURGERY.UI.checklist.blocked.' + reason | translate: { count: missing().length }
            "
            [nzDescription]="reason === 'counts' ? countsText() : null"
          ></nz-alert>
        }

        @if (checklist.status !== 'completed') {
          <button
            nz-button
            nzType="primary"
            nzSize="large"
            class="touch"
            data-test="sign"
            [disabled]="gate() !== null || busy()"
            [nzLoading]="busy()"
            (click)="sign(checklist)"
          >
            {{
              'SURGERY.UI.checklist.sign'
                | translate: { phase: ('SURGERY.V.CHECKLIST_PHASE.' + checklist.phase | translate) }
            }}
          </button>
        }
      </section>
    }
  `,
})
export class SurgeryChecklistWizardComponent {
  readonly procedure = input.required<ScProcedure>();
  readonly checklists = input.required<readonly ScChecklist[]>();
  readonly busy = input(false);
  readonly signed = output<ScSignRequest>();

  protected readonly phases = SC_CHECKLIST_PHASES;
  protected readonly step = signal(0);
  protected readonly answers = signal<Record<string, boolean>>({});

  protected readonly current = computed(() =>
    this.checklists().find((checklist) => checklist.phase === this.phases[this.step()]),
  );
  protected readonly missing = computed(() => {
    const checklist = this.current();

    return checklist ? missingMandatory(checklist.items, this.answers()) : [];
  });
  protected readonly gate = computed<ScGateReason>(() => {
    const phase = this.phases[this.step()];

    return phase ? phaseGate(this.procedure(), phase, this.current(), this.missing()) : null;
  });
  protected readonly countsText = computed(() => {
    const difference = countsDifference(this.procedure().counts);

    return difference ? `${difference.gauze} / ${difference.instruments}` : null;
  });

  constructor() {
    // Open the first phase that is not signed yet whenever the procedure moves.
    effect(() => {
      this.step.set(Math.min(wizardStepOf(this.checklists()), this.phases.length - 1));
      this.answers.set({});
    });
  }

  protected goTo(index: number): void {
    this.step.set(index);
    this.answers.set({});
  }

  protected statusOf(phase: ScChecklistPhase): 'wait' | 'process' | 'finish' {
    const checklist = this.checklists().find((item) => item.phase === phase);
    if (checklist?.status === 'completed') {
      return 'finish';
    }

    return this.phases[this.step()] === phase ? 'process' : 'wait';
  }

  protected isChecked(key: string, stored: boolean): boolean {
    return this.answers()[key] ?? stored;
  }

  protected toggle(key: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.answers.update((answers) => ({ ...answers, [key]: checked }));
  }

  protected sign(checklist: ScChecklist): void {
    if (this.gate() !== null) {
      return;
    }
    this.signed.emit({ phase: checklist.phase, items: answersOf(checklist.items, this.answers()) });
  }
}
