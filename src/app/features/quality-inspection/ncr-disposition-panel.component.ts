import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { QiChosenDisposition, QiDispositionPayload, QiNcr } from '@core';
import { TranslatePipe } from '@shared';

/** The dispositions in display order, each with the document the ERP generates for it. */
export const DISPOSITION_CHOICES: readonly QiChosenDisposition[] = [
  'use_as_is',
  'rework',
  'scrap',
  'return_to_vendor',
];

/**
 * The disposition action panel of an NCR: use as is (a recorded concession), rework (a production order), scrap (an
 * inventory write-off) or return to vendor (a purchase return). Once executed it shows the documents the ERP generated.
 */
@Component({
  selector: 'app-qi-disposition-panel',
  imports: [FormsModule, NzButtonModule, NzInputModule, NzTagModule, TranslatePipe],
  styleUrl: './quality-inspection.scss',
  template: `
    @let current = ncr();
    @if (current.status === 'open') {
      <fieldset class="choices" [disabled]="!canApprove()">
        <legend class="section-title">{{ 'QI.S.disposition' | translate }}</legend>
        @for (choice of choices; track choice) {
          <label class="choice" [attr.data-test]="'choice-' + choice">
            <input
              type="radio"
              name="qi-disposition"
              [value]="choice"
              [checked]="selected() === choice"
              (change)="selected.set(choice)"
            />
            <strong>{{ 'QI.V.' + choice | translate }}</strong>
            <span class="muted">{{ 'QI.HINT.disposition_' + choice | translate }}</span>
          </label>
        }
      </fieldset>

      @if (selected() === 'use_as_is') {
        <label class="field" for="qi-disp-notes">
          <span>{{ 'QI.F.disposition_notes' | translate }}</span>
          <textarea
            nz-input
            id="qi-disp-notes"
            rows="3"
            maxlength="2000"
            data-test="notes"
            [ngModel]="notes()"
            (ngModelChange)="notes.set($event)"
          ></textarea>
        </label>
      } @else if (selected() !== null) {
        <label class="field" for="qi-disp-notes-optional">
          <span>{{ 'QI.F.disposition_notes' | translate }}</span>
          <textarea
            nz-input
            id="qi-disp-notes-optional"
            rows="2"
            maxlength="2000"
            data-test="notes"
            [ngModel]="notes()"
            (ngModelChange)="notes.set($event)"
          ></textarea>
        </label>
      }

      @if (canApprove()) {
        <p>
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="execute"
            [disabled]="!valid() || saving()"
            [nzLoading]="saving()"
            (click)="execute()"
          >
            {{ 'QI.A.execute_disposition' | translate }}
          </button>
        </p>
      } @else {
        <p class="muted">{{ 'QI.HINT.disposition_restricted' | translate }}</p>
      }
    } @else {
      <h4 class="section-title">{{ 'QI.S.disposition' | translate }}</h4>
      <p>
        <nz-tag data-test="disposition-result">{{
          'QI.V.' + current.disposition | translate
        }}</nz-tag>
        @if (current.concession_granted) {
          <nz-tag nzColor="gold" data-test="concession">{{
            'QI.F.concession_granted' | translate
          }}</nz-tag>
        }
      </p>
      @if (current.disposition_notes) {
        <p>{{ current.disposition_notes }}</p>
      }
      <ul class="document-list" data-test="documents">
        @if (current.documents.rework_order_id; as id) {
          <li data-test="doc-rework">
            <span>{{ 'QI.F.rework_order' | translate }}</span>
            <code>{{ id }}</code>
          </li>
        }
        @if (current.documents.scrap_writeoff_id; as id) {
          <li data-test="doc-scrap">
            <span>{{ 'QI.F.scrap_writeoff' | translate }}</span>
            <code>{{ id }}</code>
          </li>
        }
        @if (current.documents.supplier_return_id; as id) {
          <li data-test="doc-return">
            <span>{{ 'QI.F.supplier_return' | translate }}</span>
            <code>{{ id }}</code>
          </li>
        }
      </ul>
      @if (current.status === 'dispositioned' && canApprove()) {
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="close-ncr"
          [nzLoading]="saving()"
          (click)="closeNcr.emit()"
        >
          {{ 'QI.A.close_ncr' | translate }}
        </button>
      }
    }
  `,
})
export class NcrDispositionPanelComponent {
  readonly ncr = input.required<QiNcr>();
  readonly saving = input(false);
  /** Whether the user may sign off dispositions (owners, administrators and quality approvers). */
  readonly canApprove = input(true);

  readonly dispose = output<QiDispositionPayload>();
  readonly closeNcr = output<void>();

  protected readonly choices = DISPOSITION_CHOICES;
  protected readonly selected = signal<QiChosenDisposition | null>(null);
  protected readonly notes = signal('');

  /** The concession of "use as is" needs the notes that justify it. */
  protected readonly valid = computed(() => {
    const choice = this.selected();

    return choice !== null && (choice !== 'use_as_is' || this.notes().trim() !== '');
  });

  protected execute(): void {
    const choice = this.selected();
    if (choice === null || !this.valid()) {
      return;
    }
    const notes = this.notes().trim();
    this.dispose.emit({ disposition: choice, disposition_notes: notes === '' ? null : notes });
  }
}
