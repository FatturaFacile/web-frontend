import { Component, computed, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { QiWhy } from '@core';
import { TranslatePipe } from '@shared';
import { addWhy, MAX_WHYS, removeWhy, rootCauseOf } from './quality-inspection.util';

/**
 * The 5-Whys drill-down chain of D4: every row asks why and answers it, the next row digs into that answer. The chain
 * has at most seven rows; the answer of the last row is the root cause it leads to.
 */
@Component({
  selector: 'app-qi-five-whys',
  imports: [FormsModule, NzButtonModule, NzInputModule, TranslatePipe],
  styleUrl: './quality-inspection.scss',
  template: `
    @for (row of whys(); track $index; let index = $index) {
      <div class="why-row" [attr.data-test]="'why-' + index">
        <span class="why-index">{{ index + 1 }}.</span>
        <label class="field" [attr.for]="'qi-why-' + index">
          <span>{{ 'QI.F.why_question' | translate }}</span>
          <input
            nz-input
            maxlength="500"
            data-test="why"
            [id]="'qi-why-' + index"
            [disabled]="readonly()"
            [ngModel]="row.why"
            (ngModelChange)="patch(index, { why: $event })"
          />
        </label>
        <label class="field" [attr.for]="'qi-answer-' + index">
          <span>{{ 'QI.F.why_answer' | translate }}</span>
          <input
            nz-input
            maxlength="1000"
            data-test="answer"
            [id]="'qi-answer-' + index"
            [disabled]="readonly()"
            [ngModel]="row.answer"
            (ngModelChange)="patch(index, { answer: $event })"
          />
        </label>
        @if (!readonly()) {
          <button
            nz-button
            nzSize="small"
            nzDanger
            type="button"
            data-test="remove-why"
            (click)="remove(index)"
          >
            {{ 'QI.A.remove' | translate }}
          </button>
        }
      </div>
    }
    @if (!readonly()) {
      <button nz-button type="button" data-test="add-why" [disabled]="!canAdd()" (click)="add()">
        {{ 'QI.A.add_why' | translate }}
      </button>
      @if (!canAdd()) {
        <span class="muted">{{ 'QI.HINT.max_whys' | translate: { max: max } }}</span>
      }
    }
    @if (rootCause(); as cause) {
      <p class="muted" data-test="root-cause">
        {{ 'QI.F.root_cause_found' | translate }}: {{ cause }}
      </p>
    }
  `,
})
export class FiveWhysEditorComponent {
  readonly whys = model<QiWhy[]>([]);
  readonly readonly = input(false);

  protected readonly max = MAX_WHYS;
  protected readonly canAdd = computed(() => this.whys().length < MAX_WHYS);
  protected readonly rootCause = computed(() => rootCauseOf(this.whys()));

  protected add(): void {
    this.whys.set(addWhy(this.whys()));
  }

  protected remove(index: number): void {
    this.whys.set(removeWhy(this.whys(), index));
  }

  protected patch(index: number, change: Partial<QiWhy>): void {
    this.whys.set(
      this.whys().map((row, position) => (position === index ? { ...row, ...change } : row)),
    );
  }
}
