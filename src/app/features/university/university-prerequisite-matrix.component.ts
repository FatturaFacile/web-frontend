import { Component, computed, input, output } from '@angular/core';
import { UniCourse, UniPrerequisite, UniPrerequisitePayload, UniPrerequisiteRule } from '@core';
import { TranslatePipe } from '@shared';

/** The edge of the matrix between a course (row) and its prerequisite (column), if any. */
export function edgeOf(
  edges: readonly UniPrerequisite[],
  courseId: string,
  prerequisiteId: string,
): UniPrerequisite | null {
  return (
    edges.find(
      (edge) =>
        edge.course_module_id === courseId && edge.prerequisite_course_module_id === prerequisiteId,
    ) ?? null
  );
}

/** Next state of a cell on click: nothing -> blocking pass -> attendance only -> nothing. */
export function nextRule(current: UniPrerequisiteRule | null): UniPrerequisiteRule | null {
  if (current === null) {
    return 'blocking_pass';
  }
  return current === 'blocking_pass' ? 'attendance_only' : null;
}

/**
 * Interactive prerequisite matrix of a program: a click on a cell cycles the rule (blocking pass, attendance only, none). A cell is disabled on the diagonal
 * and where the reverse edge exists (a direct cycle); longer cycles are refused by the API and shown by the page with its translated error.
 */
@Component({
  selector: 'app-uni-prerequisite-matrix',
  imports: [TranslatePipe],
  styleUrl: './university.scss',
  template: `
    <div class="legend hint">
      <span class="blocking">&nbsp;B&nbsp;</span>
      {{ 'UNI.V.PREREQ_RULE.blocking_pass' | translate }} ·
      <span class="attendance">&nbsp;A&nbsp;</span>
      {{ 'UNI.V.PREREQ_RULE.attendance_only' | translate }}
    </div>
    <div style="overflow-x: auto">
      <table class="matrix" data-test="matrix">
        <caption class="hint">
          {{
            'UNI.UI.matrix.caption' | translate
          }}
        </caption>
        <thead>
          <tr>
            <th scope="col">{{ 'UNI.UI.matrix.course' | translate }}</th>
            @for (column of courses(); track column.id) {
              <th scope="col" [title]="column.name">{{ column.code }}</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of courses(); track row.id) {
            <tr>
              <th scope="row" class="row-head" [title]="row.name">{{ row.code }}</th>
              @for (column of courses(); track column.id) {
                @let edge = edgeAt(row.id, column.id);
                <td
                  [class.blocking]="edge?.rule_type === 'blocking_pass'"
                  [class.attendance]="edge?.rule_type === 'attendance_only'"
                >
                  @if (
                    row.id === column.id || (edge === null && edgeAt(column.id, row.id) !== null)
                  ) {
                    <span aria-hidden="true">·</span>
                  } @else {
                    <button
                      type="button"
                      class="cell-button"
                      [disabled]="readonly()"
                      [attr.data-test]="'cell-' + row.code + '-' + column.code"
                      [attr.aria-label]="
                        row.code +
                        ' ← ' +
                        column.code +
                        ': ' +
                        (edge === null
                          ? ('UNI.UI.matrix.none' | translate)
                          : ('UNI.V.PREREQ_RULE.' + edge.rule_type | translate))
                      "
                      (click)="toggle(row, column, edge)"
                    >
                      {{ edge === null ? '' : edge.rule_type === 'blocking_pass' ? 'B' : 'A' }}
                    </button>
                  }
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class UniPrerequisiteMatrixComponent {
  readonly courses = input.required<UniCourse[]>();
  readonly edges = input.required<UniPrerequisite[]>();
  readonly readonly = input(false);
  readonly save = output<UniPrerequisitePayload>();
  readonly remove = output<string>();

  protected readonly lookup = computed(() => {
    const map = new Map<string, UniPrerequisite>();
    for (const edge of this.edges()) {
      map.set(`${edge.course_module_id}|${edge.prerequisite_course_module_id}`, edge);
    }
    return map;
  });

  protected edgeAt(courseId: string, prerequisiteId: string): UniPrerequisite | null {
    return this.lookup().get(`${courseId}|${prerequisiteId}`) ?? null;
  }

  protected toggle(row: UniCourse, column: UniCourse, edge: UniPrerequisite | null): void {
    const next = nextRule(edge?.rule_type ?? null);
    if (next === null) {
      if (edge !== null) {
        this.remove.emit(edge.id);
      }
      return;
    }
    this.save.emit({
      course_module_id: row.id,
      prerequisite_course_module_id: column.id,
      rule_type: next,
    });
  }
}
