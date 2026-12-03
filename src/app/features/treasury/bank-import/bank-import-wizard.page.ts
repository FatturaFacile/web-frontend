import { Component, computed, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { BankImportStepMapperComponent } from './bank-import-step-mapper.component';
import { BankImportStepPreviewComponent } from './bank-import-step-preview.component';
import { BankImportStepRulesComponent } from './bank-import-step-rules.component';
import { BankImportStepSourceComponent } from './bank-import-step-source.component';
import { BankImportLookup, BankImportWizardStore, WIZARD_STEPS } from './bank-import.stores';

/**
 * Universal bank statement import (Mod 210): source, reader settings and column mapper, rules, preview and confirmation.
 * The file stays in the wizard store until the commit; the API is asked for an inspection, a preview and the commit.
 */
@Component({
  selector: 'app-bank-import-wizard-page',
  imports: [
    RouterLink,
    NzButtonModule,
    NzCardModule,
    NzStepsModule,
    PageHeaderComponent,
    TranslatePipe,
    BankImportStepMapperComponent,
    BankImportStepPreviewComponent,
    BankImportStepRulesComponent,
    BankImportStepSourceComponent,
  ],
  template: `
    <app-page-header [title]="'PAGE_TITLE.BANK_IMPORT' | translate">
      <a
        nz-button
        header-actions
        routerLink="/treasury/bank-import/profiles"
        data-test="manage-link"
      >
        {{ 'BANK_IMPORT.BTN.MANAGE' | translate }}
      </a>
    </app-page-header>

    <nz-steps
      class="steps"
      data-test="steps"
      [nzCurrent]="wizard.step()"
      (nzIndexChange)="goTo($event)"
    >
      @for (step of steps; track step) {
        <nz-step [nzTitle]="'BANK_IMPORT.STEP.' + stepKey(step) | translate"></nz-step>
      }
    </nz-steps>

    <nz-card>
      @switch (wizard.step()) {
        @case (0) {
          <app-bank-import-step-source />
        }
        @case (1) {
          <app-bank-import-step-mapper />
        }
        @case (2) {
          <app-bank-import-step-rules />
        }
        @case (3) {
          <app-bank-import-step-preview />
        }
      }
    </nz-card>

    @if (!wizard.committed()) {
      <div class="nav">
        <button
          nz-button
          type="button"
          data-test="back"
          [disabled]="wizard.step() === 0"
          (click)="wizard.back()"
        >
          {{ 'BANK_IMPORT.BTN.BACK' | translate }}
        </button>
        @if (wizard.step() < lastStep) {
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="next"
            [disabled]="!canProceed()"
            (click)="wizard.next()"
          >
            {{ 'BANK_IMPORT.BTN.NEXT' | translate }}
          </button>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .steps {
      margin: 16px 0 24px;
    }
    .nav {
      display: flex;
      justify-content: space-between;
      margin-top: 16px;
    }
  `,
})
export class BankImportWizardPageComponent implements OnInit {
  protected readonly wizard = inject(BankImportWizardStore);
  private readonly lookup = inject(BankImportLookup);

  protected readonly steps = WIZARD_STEPS;
  protected readonly lastStep = WIZARD_STEPS.length - 1;

  /** The user can leave the current step: the source is complete, the mapping is usable, ... */
  protected readonly canProceed = computed(() => {
    switch (this.wizard.step()) {
      case 0:
        return this.wizard.sourceReady();
      case 1:
        return (
          !this.wizard.isTabular() ||
          (this.wizard.inspect() !== null && this.wizard.mappingMissing().length === 0)
        );
      default:
        return true;
    }
  });

  ngOnInit(): void {
    this.lookup.loadAll();
    if (this.wizard.committed()) {
      this.wizard.reset();
    }
  }

  /** Dictionary key id of a step (`BANK_IMPORT.STEP.<ID>`). */
  protected stepKey(step: string): string {
    return step.toUpperCase();
  }

  /** The user may go back to a step they have already passed; going forward needs the "next" button. */
  protected goTo(index: number): void {
    if (index < this.wizard.step() && !this.wizard.committed()) {
      this.wizard.goTo(index);
    }
  }
}
