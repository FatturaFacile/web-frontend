import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  EightDContent,
  FiveWhysContent,
  IshikawaContent,
  NcrAnalysis,
  NcrRcaContent,
  NcrRcaMethod,
  QualityNcrApiService,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { apiErrorText, blankToNull } from '../../fleet/fleet.util';
import { NcrEightDComponent } from './ncr-eight-d.component';
import { NcrFiveWhysComponent } from './ncr-five-whys.component';
import { NcrIshikawaComponent } from './ncr-ishikawa.component';
import { emptyContent } from './ncr.util';

interface Draft {
  problem_statement: string;
  root_cause: string;
  verification_notes: string;
  content: NcrRcaContent;
}

const METHODS: readonly NcrRcaMethod[] = ['five_whys', 'ishikawa', 'eight_d'];

/** Root cause analysis tab: any number of 5 Whys, Ishikawa and 8D analyses per non-conformity. */
@Component({
  selector: 'app-ncr-rca',
  styleUrl: './ncr.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NcrEightDComponent,
    NcrFiveWhysComponent,
    NcrIshikawaComponent,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzTagModule,
  ],
  template: `
    @if (editable()) {
      <div class="toolbar">
        <nz-select style="width: 200px" [(ngModel)]="newMethod">
          @for (method of methods; track method) {
            <nz-option
              [nzValue]="method"
              [nzLabel]="'QUALITY_NCR.METHOD_' + method.toUpperCase() | translate"
            ></nz-option>
          }
        </nz-select>
        <input
          nz-input
          style="width: 360px"
          [(ngModel)]="newProblem"
          [placeholder]="'QUALITY_NCR.PROBLEM_STATEMENT' | translate"
          maxlength="1000"
        />
        <button nz-button nzType="primary" [disabled]="newProblem.trim() === ''" (click)="create()">
          {{ 'QUALITY_NCR.OPEN_ANALYSIS' | translate }}
        </button>
      </div>
    }

    @for (analysis of analyses(); track analysis.id) {
      <nz-card
        class="main-card"
        [nzTitle]="
          ('QUALITY_NCR.METHOD_' + analysis.method.toUpperCase() | translate) +
          ' · ' +
          analysis.problem_statement
        "
        [nzExtra]="extra"
      >
        <ng-template #extra>
          <nz-tag [nzColor]="analysis.status === 'concluded' ? 'green' : 'blue'">{{
            'QUALITY_NCR.ANALYSIS_' + analysis.status.toUpperCase() | translate
          }}</nz-tag>
        </ng-template>

        @let draft = drafts()[analysis.id];
        @if (draft) {
          @switch (analysis.method) {
            @case ('five_whys') {
              <app-ncr-five-whys
                [content]="asFiveWhys(draft.content)"
                (contentChange)="setContent(analysis.id, $event)"
                [readonly]="!editable()"
              />
            }
            @case ('ishikawa') {
              <app-ncr-ishikawa
                [content]="asIshikawa(draft.content)"
                (contentChange)="setContent(analysis.id, $event)"
                [problem]="draft.problem_statement"
                [readonly]="!editable()"
              />
            }
            @case ('eight_d') {
              <app-ncr-eight-d
                [content]="asEightD(draft.content)"
                (contentChange)="setContent(analysis.id, $event)"
                [analyses]="analyses()"
                [currentId]="analysis.id"
                [readonly]="!editable()"
              />
            }
          }

          <div class="form-row" style="margin-top: 16px">
            <textarea
              nz-input
              rows="2"
              [disabled]="!editable()"
              [ngModel]="draft.root_cause"
              (ngModelChange)="setField(analysis.id, 'root_cause', $event)"
              [placeholder]="'QUALITY_NCR.ROOT_CAUSE' | translate"
              maxlength="4000"
            ></textarea>
            <textarea
              nz-input
              rows="2"
              [disabled]="!editable()"
              [ngModel]="draft.verification_notes"
              (ngModelChange)="setField(analysis.id, 'verification_notes', $event)"
              [placeholder]="'QUALITY_NCR.VERIFICATION_NOTES' | translate"
              maxlength="4000"
            ></textarea>
          </div>

          @if (editable()) {
            <div class="toolbar" style="margin-top: 12px">
              <button nz-button nzType="primary" (click)="save(analysis)">
                {{ 'QUALITY_NCR.SAVE' | translate }}
              </button>
              <button nz-button (click)="conclude(analysis)">
                {{ 'QUALITY_NCR.CONCLUDE_ANALYSIS' | translate }}
              </button>
              <button nz-button nzDanger (click)="remove(analysis)">
                {{ 'QUALITY_NCR.DELETE' | translate }}
              </button>
            </div>
          }
        }
      </nz-card>
    } @empty {
      <nz-empty [nzNotFoundContent]="'QUALITY_NCR.NO_ANALYSES' | translate"></nz-empty>
    }
  `,
})
export class NcrRcaComponent {
  private readonly api = inject(QualityNcrApiService);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);
  private readonly translate = inject(TranslateService);

  readonly nonconformityId = input.required<string>();
  readonly analyses = input<NcrAnalysis[]>([]);
  readonly editable = input(false);
  readonly changed = output<void>();

  readonly methods = METHODS;
  newMethod: NcrRcaMethod = 'five_whys';
  newProblem = '';

  private readonly edits = signal<Record<string, Draft>>({});
  /** The local drafts of the analyses, seeded from the stored ones and replaced by the user's edits. */
  readonly drafts = computed<Record<string, Draft>>(() => {
    const edits = this.edits();

    return Object.fromEntries(
      this.analyses().map((analysis) => [
        analysis.id,
        edits[analysis.id] ?? {
          problem_statement: analysis.problem_statement,
          root_cause: analysis.root_cause ?? '',
          verification_notes: analysis.verification_notes ?? '',
          content: analysis.content,
        },
      ]),
    );
  });

  asFiveWhys(content: NcrRcaContent): FiveWhysContent {
    return content as FiveWhysContent;
  }

  asIshikawa(content: NcrRcaContent): IshikawaContent {
    return content as IshikawaContent;
  }

  asEightD(content: NcrRcaContent): EightDContent {
    return content as EightDContent;
  }

  setContent(id: string, content: NcrRcaContent): void {
    this.edits.update((current) => ({ ...current, [id]: { ...this.drafts()[id], content } }));
  }

  setField(id: string, field: 'root_cause' | 'verification_notes', value: string): void {
    this.edits.update((current) => ({
      ...current,
      [id]: { ...this.drafts()[id], [field]: value },
    }));
  }

  create(): void {
    this.api
      .createAnalysis(this.nonconformityId(), {
        method: this.newMethod,
        problem_statement: this.newProblem.trim(),
        content: emptyContent(this.newMethod),
      })
      .subscribe({
        next: () => {
          this.newProblem = '';
          this.done();
        },
        error: (error: unknown) => this.fail(error),
      });
  }

  save(analysis: NcrAnalysis): void {
    const draft = this.drafts()[analysis.id];
    this.api
      .updateAnalysis(analysis.id, {
        problem_statement: draft.problem_statement,
        root_cause: blankToNull(draft.root_cause),
        verification_notes: blankToNull(draft.verification_notes),
        content: draft.content,
      })
      .subscribe({
        next: () => this.done(analysis.id),
        error: (error: unknown) => this.fail(error),
      });
  }

  conclude(analysis: NcrAnalysis): void {
    const draft = this.drafts()[analysis.id];
    this.api
      .updateAnalysis(analysis.id, {
        problem_statement: draft.problem_statement,
        root_cause: blankToNull(draft.root_cause),
        verification_notes: blankToNull(draft.verification_notes),
        content: draft.content,
      })
      .subscribe({
        next: () =>
          this.api.concludeAnalysis(analysis.id, blankToNull(draft.root_cause)).subscribe({
            next: () => this.done(analysis.id),
            error: (error: unknown) => this.fail(error),
          }),
        error: (error: unknown) => this.fail(error),
      });
  }

  remove(analysis: NcrAnalysis): void {
    this.modal.confirm({
      nzTitle: this.translate.instant('QUALITY_NCR.CONFIRM_DELETE_ANALYSIS'),
      nzOkDanger: true,
      nzOnOk: () =>
        this.api.deleteAnalysis(analysis.id).subscribe({
          next: () => this.done(analysis.id),
          error: (error: unknown) => this.fail(error),
        }),
    });
  }

  private done(id?: string): void {
    if (id) {
      this.edits.update((current) =>
        Object.fromEntries(Object.entries(current).filter(([key]) => key !== id)),
      );
    }

    this.message.success(this.translate.instant('QUALITY_NCR.SAVED'));
    this.changed.emit();
  }

  private fail(error: unknown): void {
    this.message.error(apiErrorText(error) ?? this.translate.instant('QUALITY_NCR.ACTION_ERROR'));
  }
}
