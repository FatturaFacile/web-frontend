import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { FiveWhysContent } from '@core';
import { TranslatePipe } from '@shared';

/** 5 Whys builder: an ordered chain of why questions and answers (1 to 10 steps). */
@Component({
  selector: 'app-ncr-five-whys',
  styleUrl: './ncr.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TranslatePipe, NzButtonModule, NzInputModule],
  template: `
    @for (why of content().whys; track $index) {
      <div class="why-row">
        <strong>{{ 'QUALITY_NCR.WHY_N' | translate }} {{ $index + 1 }}</strong>
        <div>
          <input
            nz-input
            class="why-question"
            [disabled]="readonly()"
            [ngModel]="why.question"
            (ngModelChange)="set($index, { question: $event })"
            [placeholder]="'QUALITY_NCR.WHY_QUESTION' | translate"
            maxlength="500"
          />
          <textarea
            nz-input
            rows="2"
            [disabled]="readonly()"
            [ngModel]="why.answer"
            (ngModelChange)="set($index, { answer: $event })"
            [placeholder]="'QUALITY_NCR.WHY_ANSWER' | translate"
            maxlength="1000"
          ></textarea>
        </div>
        @if (!readonly() && content().whys.length > 1) {
          <button nz-button nzType="text" nzDanger type="button" (click)="remove($index)">
            {{ 'QUALITY_NCR.REMOVE' | translate }}
          </button>
        }
      </div>
    }
    @if (!readonly() && content().whys.length < 10) {
      <button nz-button type="button" (click)="add()">
        {{ 'QUALITY_NCR.ADD_WHY' | translate }}
      </button>
    }
  `,
})
export class NcrFiveWhysComponent {
  readonly content = model.required<FiveWhysContent>();
  readonly readonly = input(false);

  set(index: number, change: Partial<FiveWhysContent['whys'][number]>): void {
    this.content.update((current) => ({
      whys: current.whys.map((why, position) => (position === index ? { ...why, ...change } : why)),
    }));
  }

  add(): void {
    this.content.update((current) => ({ whys: [...current.whys, { question: null, answer: '' }] }));
  }

  remove(index: number): void {
    this.content.update((current) => ({
      whys: current.whys.filter((_, position) => position !== index),
    }));
  }
}
