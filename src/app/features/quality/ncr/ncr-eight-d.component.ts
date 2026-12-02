import { ChangeDetectionStrategy, Component, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { EIGHT_D_DISCIPLINES, EightDContent, FIVE_W_TWO_H, NcrAnalysis } from '@core';
import { TranslatePipe } from '@shared';

const MEASURE_TYPES = ['fmea', 'control_plan', 'sop', 'training', 'other'] as const;

type Measure = EightDContent['d7']['measures'][number];

/** 8D report: the eight disciplines as a clickable stepper with one structured section each. */
@Component({
  selector: 'app-ncr-eight-d',
  styleUrl: './ncr.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslatePipe,
    NzButtonModule,

    NzInputModule,
    NzSelectModule,
    NzStepsModule,
  ],
  template: `
    <nz-steps [nzCurrent]="step()" nzSize="small" (nzIndexChange)="step.set($event)">
      @for (discipline of disciplines; track discipline) {
        <nz-step
          [nzTitle]="discipline.toUpperCase()"
          [nzDescription]="'QUALITY_NCR.EIGHT_D_' + discipline.toUpperCase() | translate"
        ></nz-step>
      }
    </nz-steps>

    <div class="eight-d-card">
      @switch (step()) {
        @case (0) {
          <div class="form-row">
            <input
              nz-input
              [disabled]="readonly()"
              [ngModel]="content().d1.leader"
              (ngModelChange)="patch('d1', { leader: $event })"
              [placeholder]="'QUALITY_NCR.TEAM_LEADER' | translate"
              maxlength="190"
            />
            <input
              nz-input
              [disabled]="readonly()"
              [ngModel]="content().d1.sponsor"
              (ngModelChange)="patch('d1', { sponsor: $event })"
              [placeholder]="'QUALITY_NCR.SPONSOR' | translate"
              maxlength="190"
            />
          </div>
          <h4>{{ 'QUALITY_NCR.TEAM_MEMBERS' | translate }}</h4>
          @for (member of content().d1.members; track $index; let at = $index) {
            <div class="toolbar">
              <input
                nz-input
                [disabled]="readonly()"
                [ngModel]="member.name"
                (ngModelChange)="setMember(at, { name: $event })"
                [placeholder]="'QUALITY_NCR.MEMBER_NAME' | translate"
                maxlength="190"
              />
              <input
                nz-input
                [disabled]="readonly()"
                [ngModel]="member.role"
                (ngModelChange)="setMember(at, { role: $event })"
                [placeholder]="'QUALITY_NCR.MEMBER_ROLE' | translate"
                maxlength="190"
              />
              @if (!readonly()) {
                <button nz-button nzType="text" nzDanger type="button" (click)="removeMember(at)">
                  {{ 'QUALITY_NCR.REMOVE' | translate }}
                </button>
              }
            </div>
          }
          @if (!readonly()) {
            <button nz-button type="button" (click)="addMember()">
              {{ 'QUALITY_NCR.ADD_MEMBER' | translate }}
            </button>
          }
        }
        @case (1) {
          @for (key of fiveWTwoH; track key) {
            <div class="toolbar">
              <strong style="width: 90px">{{
                'QUALITY_NCR.W_' + key.toUpperCase() | translate
              }}</strong>
              <input
                nz-input
                [disabled]="readonly()"
                [ngModel]="content().d2[key]"
                (ngModelChange)="setW(key, $event)"
                maxlength="1000"
              />
            </div>
          }
        }
        @case (2) {
          @for (action of content().d3.actions; track $index; let at = $index) {
            <div class="toolbar">
              <input
                nz-input
                [disabled]="readonly()"
                [ngModel]="action.description"
                (ngModelChange)="setIca(at, { description: $event })"
                [placeholder]="'QUALITY_NCR.ICA_DESCRIPTION' | translate"
                maxlength="1000"
              />
              <input
                nz-input
                [disabled]="readonly()"
                [ngModel]="action.owner"
                (ngModelChange)="setIca(at, { owner: $event })"
                [placeholder]="'QUALITY_NCR.OWNER' | translate"
                maxlength="190"
              />
              <label>
                <input
                  type="checkbox"
                  [disabled]="readonly()"
                  [ngModel]="action.verified"
                  (ngModelChange)="setIca(at, { verified: $event })"
                />
                {{ 'QUALITY_NCR.VERIFIED' | translate }}
              </label>
              @if (!readonly()) {
                <button nz-button nzType="text" nzDanger type="button" (click)="removeIca(at)">
                  {{ 'QUALITY_NCR.REMOVE' | translate }}
                </button>
              }
            </div>
          }
          @if (!readonly()) {
            <button nz-button type="button" (click)="addIca()">
              {{ 'QUALITY_NCR.ADD_ICA' | translate }}
            </button>
          }
        }
        @case (3) {
          <textarea
            nz-input
            rows="3"
            [disabled]="readonly()"
            [ngModel]="content().d4.root_cause"
            (ngModelChange)="patch('d4', { root_cause: $event })"
            [placeholder]="'QUALITY_NCR.ROOT_CAUSE' | translate"
            maxlength="2000"
          ></textarea>
          <textarea
            nz-input
            rows="3"
            [disabled]="readonly()"
            [ngModel]="content().d4.escape_point"
            (ngModelChange)="patch('d4', { escape_point: $event })"
            [placeholder]="'QUALITY_NCR.ESCAPE_POINT' | translate"
            maxlength="2000"
          ></textarea>
          <nz-select
            nzMode="multiple"
            style="width: 100%"
            [nzDisabled]="readonly()"
            [ngModel]="content().d4.analysis_ids"
            (ngModelChange)="patch('d4', { analysis_ids: $event })"
            [nzPlaceHolder]="'QUALITY_NCR.LINKED_ANALYSES' | translate"
          >
            @for (analysis of linkable(); track analysis.id) {
              <nz-option
                [nzValue]="analysis.id"
                [nzLabel]="
                  ('QUALITY_NCR.METHOD_' + analysis.method.toUpperCase() | translate) +
                  ' · ' +
                  analysis.problem_statement
                "
              ></nz-option>
            }
          </nz-select>
        }
        @case (4) {
          @for (action of content().d5.selected_actions; track $index; let at = $index) {
            <div class="toolbar">
              <input
                nz-input
                [ngModel]="action"
                [disabled]="readonly()"
                (ngModelChange)="setPca(at, $event)"
                maxlength="1000"
              />
              @if (!readonly()) {
                <button nz-button nzType="text" nzDanger type="button" (click)="removePca(at)">
                  {{ 'QUALITY_NCR.REMOVE' | translate }}
                </button>
              }
            </div>
          }
          @if (!readonly()) {
            <button nz-button type="button" (click)="addPca()">
              {{ 'QUALITY_NCR.ADD_PCA' | translate }}
            </button>
          }
        }
        @case (5) {
          <textarea
            nz-input
            rows="3"
            [disabled]="readonly()"
            [ngModel]="content().d6.implementation"
            (ngModelChange)="patch('d6', { implementation: $event })"
            [placeholder]="'QUALITY_NCR.IMPLEMENTATION' | translate"
            maxlength="2000"
          ></textarea>
          <textarea
            nz-input
            rows="3"
            [disabled]="readonly()"
            [ngModel]="content().d6.validation"
            (ngModelChange)="patch('d6', { validation: $event })"
            [placeholder]="'QUALITY_NCR.VALIDATION' | translate"
            maxlength="2000"
          ></textarea>
        }
        @case (6) {
          @for (measure of content().d7.measures; track $index; let at = $index) {
            <div class="toolbar">
              <nz-select
                style="width: 180px"
                [nzDisabled]="readonly()"
                [ngModel]="measure.type"
                (ngModelChange)="setMeasure(at, { type: $event })"
              >
                @for (type of measureTypes; track type) {
                  <nz-option
                    [nzValue]="type"
                    [nzLabel]="'QUALITY_NCR.MEASURE_' + type.toUpperCase() | translate"
                  ></nz-option>
                }
              </nz-select>
              <input
                nz-input
                [disabled]="readonly()"
                [ngModel]="measure.description"
                (ngModelChange)="setMeasure(at, { description: $event })"
                maxlength="1000"
              />
              @if (!readonly()) {
                <button nz-button nzType="text" nzDanger type="button" (click)="removeMeasure(at)">
                  {{ 'QUALITY_NCR.REMOVE' | translate }}
                </button>
              }
            </div>
          }
          @if (!readonly()) {
            <button nz-button type="button" (click)="addMeasure()">
              {{ 'QUALITY_NCR.ADD_MEASURE' | translate }}
            </button>
          }
        }
        @case (7) {
          <textarea
            nz-input
            rows="3"
            [disabled]="readonly()"
            [ngModel]="content().d8.recognition"
            (ngModelChange)="patch('d8', { recognition: $event })"
            [placeholder]="'QUALITY_NCR.RECOGNITION' | translate"
            maxlength="2000"
          ></textarea>
          <input
            nz-input
            [disabled]="readonly()"
            [ngModel]="content().d8.signed_off_by"
            (ngModelChange)="patch('d8', { signed_off_by: $event })"
            [placeholder]="'QUALITY_NCR.SIGNED_OFF_BY' | translate"
            maxlength="190"
          />
          <label>
            <input
              type="checkbox"
              [disabled]="readonly()"
              [ngModel]="content().d8.closed"
              (ngModelChange)="patch('d8', { closed: $event })"
            />
            {{ 'QUALITY_NCR.EIGHT_D_CLOSED' | translate }}
          </label>
        }
      }
    </div>
  `,
})
export class NcrEightDComponent {
  readonly content = model.required<EightDContent>();
  readonly analyses = input<NcrAnalysis[]>([]);
  readonly currentId = input<string | null>(null);
  readonly readonly = input(false);

  readonly step = signal(0);
  readonly disciplines = EIGHT_D_DISCIPLINES;
  readonly fiveWTwoH = FIVE_W_TWO_H;
  readonly measureTypes = MEASURE_TYPES;

  /** The other analyses of the non-conformity that D4 can reference. */
  linkable(): NcrAnalysis[] {
    return this.analyses().filter(
      (analysis) => analysis.method !== 'eight_d' && analysis.id !== this.currentId(),
    );
  }

  patch<K extends keyof EightDContent>(discipline: K, change: Partial<EightDContent[K]>): void {
    this.content.update((current) => ({
      ...current,
      [discipline]: { ...current[discipline], ...change },
    }));
  }

  setW(key: string, value: string): void {
    this.patch('d2', { [key]: value });
  }

  addMember(): void {
    this.patch('d1', { members: [...this.content().d1.members, { name: '', role: null }] });
  }

  setMember(index: number, change: Partial<EightDContent['d1']['members'][number]>): void {
    this.patch('d1', {
      members: this.content().d1.members.map((member, at) =>
        at === index ? { ...member, ...change } : member,
      ),
    });
  }

  removeMember(index: number): void {
    this.patch('d1', { members: this.content().d1.members.filter((_, at) => at !== index) });
  }

  addIca(): void {
    this.patch('d3', {
      actions: [...this.content().d3.actions, { description: '', owner: null, verified: false }],
    });
  }

  setIca(index: number, change: Partial<EightDContent['d3']['actions'][number]>): void {
    this.patch('d3', {
      actions: this.content().d3.actions.map((action, at) =>
        at === index ? { ...action, ...change } : action,
      ),
    });
  }

  removeIca(index: number): void {
    this.patch('d3', { actions: this.content().d3.actions.filter((_, at) => at !== index) });
  }

  addPca(): void {
    this.patch('d5', { selected_actions: [...this.content().d5.selected_actions, ''] });
  }

  setPca(index: number, value: string): void {
    this.patch('d5', {
      selected_actions: this.content().d5.selected_actions.map((action, at) =>
        at === index ? value : action,
      ),
    });
  }

  removePca(index: number): void {
    this.patch('d5', {
      selected_actions: this.content().d5.selected_actions.filter((_, at) => at !== index),
    });
  }

  addMeasure(): void {
    this.patch('d7', {
      measures: [...this.content().d7.measures, { type: 'sop', description: '' }],
    });
  }

  setMeasure(index: number, change: Partial<Measure>): void {
    this.patch('d7', {
      measures: this.content().d7.measures.map((measure, at) =>
        at === index ? { ...measure, ...change } : measure,
      ),
    });
  }

  removeMeasure(index: number): void {
    this.patch('d7', { measures: this.content().d7.measures.filter((_, at) => at !== index) });
  }
}
