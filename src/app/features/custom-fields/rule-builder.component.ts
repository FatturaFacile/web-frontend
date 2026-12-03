import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { CF_OPERATORS, CfCombinator, CfCondition, CfOperator, CfRuleGroup } from '@core';
import { TranslatePipe } from '@shared';

export interface CfFieldChoice {
  value: string;
  label: string;
}

const isGroup = (node: CfCondition | CfRuleGroup): node is CfRuleGroup => 'conditions' in node;

/**
 * Editor of a conditional rule: AND / OR groups (nestable) of comparisons between a field of the entity (or another custom field) and a value.
 * Used for conditional visibility, conditional required and the visibility of template blocks.
 */
@Component({
  selector: 'app-cf-rule-builder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzButtonModule, NzInputModule, NzSelectModule, TranslatePipe],
  template: `
    <div class="rule-group" [class.nested]="depth() > 0">
      <div class="rule-head">
        <nz-select
          class="rule-combinator"
          [ngModel]="rule().combinator"
          (ngModelChange)="setCombinator($event)"
          [attr.aria-label]="'CUSTOM_FIELDS.UI.rule_combinator' | translate"
        >
          <nz-option nzValue="and" [nzLabel]="'CUSTOM_FIELDS.COMBINATOR.and' | translate" />
          <nz-option nzValue="or" [nzLabel]="'CUSTOM_FIELDS.COMBINATOR.or' | translate" />
        </nz-select>
        @if (depth() > 0) {
          <button
            nz-button
            nzType="text"
            nzDanger
            nzSize="small"
            type="button"
            (click)="removed.emit()"
          >
            {{ 'CUSTOM_FIELDS.UI.rule_remove_group' | translate }}
          </button>
        }
      </div>

      @for (node of rule().conditions; track $index; let index = $index) {
        @if (asGroup(node); as group) {
          <app-cf-rule-builder
            [rule]="group"
            (ruleChange)="replace(index, $event)"
            [fields]="fields()"
            [depth]="depth() + 1"
            (removed)="remove(index)"
          />
        } @else {
          <div class="rule-row">
            <nz-select
              class="rule-field"
              nzShowSearch
              [ngModel]="asCondition(node).field"
              (ngModelChange)="patch(index, { field: $event })"
              [nzPlaceHolder]="'CUSTOM_FIELDS.UI.rule_field' | translate"
            >
              @for (choice of fields(); track choice.value) {
                <nz-option [nzValue]="choice.value" [nzLabel]="choice.label" />
              }
            </nz-select>
            <nz-select
              class="rule-operator"
              [ngModel]="asCondition(node).operator"
              (ngModelChange)="patch(index, { operator: $event })"
            >
              @for (operator of operators; track operator) {
                <nz-option
                  [nzValue]="operator"
                  [nzLabel]="'CUSTOM_FIELDS.OP.' + operator | translate"
                />
              }
            </nz-select>
            @if (needsValue(asCondition(node).operator)) {
              <input
                nz-input
                class="rule-value"
                [ngModel]="valueText(asCondition(node))"
                (ngModelChange)="setValue(index, $event)"
                [placeholder]="
                  (isList(asCondition(node).operator)
                    ? 'CUSTOM_FIELDS.UI.rule_value_list'
                    : 'CUSTOM_FIELDS.UI.rule_value'
                  ) | translate
                "
              />
            }
            <button
              nz-button
              nzType="text"
              nzDanger
              nzSize="small"
              type="button"
              (click)="remove(index)"
            >
              {{ 'CUSTOM_FIELDS.UI.rule_remove' | translate }}
            </button>
          </div>
        }
      }

      <div class="rule-actions">
        <button nz-button nzSize="small" type="button" (click)="addCondition()">
          {{ 'CUSTOM_FIELDS.UI.rule_add_condition' | translate }}
        </button>
        @if (depth() < 3) {
          <button nz-button nzSize="small" type="button" (click)="addGroup()">
            {{ 'CUSTOM_FIELDS.UI.rule_add_group' | translate }}
          </button>
        }
      </div>
    </div>
  `,
  styles: `
    .rule-group {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .rule-group.nested {
      margin-left: 16px;
      padding: 8px;
      border-left: 3px solid rgba(0, 0, 0, 0.12);
    }
    .rule-head,
    .rule-row,
    .rule-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    .rule-combinator {
      min-width: 220px;
    }
    .rule-field {
      min-width: 200px;
    }
    .rule-operator {
      min-width: 180px;
    }
    .rule-value {
      width: 200px;
    }
  `,
})
export class RuleBuilderComponent {
  readonly rule = model.required<CfRuleGroup>();
  /** Fields a condition can read: the standard fields of the entity and `custom.<key>` for the custom fields. */
  readonly fields = input<CfFieldChoice[]>([]);
  readonly depth = input(0);
  readonly removed = output<void>();

  protected readonly operators: readonly CfOperator[] = CF_OPERATORS;

  protected asGroup(node: CfCondition | CfRuleGroup): CfRuleGroup | null {
    return isGroup(node) ? node : null;
  }

  protected asCondition(node: CfCondition | CfRuleGroup): CfCondition {
    return node as CfCondition;
  }

  protected needsValue(operator: CfOperator): boolean {
    return operator !== 'empty' && operator !== 'not_empty';
  }

  protected isList(operator: CfOperator): boolean {
    return operator === 'in' || operator === 'not_in';
  }

  protected valueText(condition: CfCondition): string {
    return Array.isArray(condition.value)
      ? condition.value.join(', ')
      : String(condition.value ?? '');
  }

  protected setCombinator(combinator: CfCombinator): void {
    this.rule.update((current) => ({ ...current, combinator }));
  }

  protected addCondition(): void {
    const first = this.fields()[0]?.value ?? '';
    this.rule.update((current) => ({
      ...current,
      conditions: [...current.conditions, { field: first, operator: 'eq', value: '' }],
    }));
  }

  protected addGroup(): void {
    this.rule.update((current) => ({
      ...current,
      conditions: [...current.conditions, { combinator: 'and', conditions: [] }],
    }));
  }

  protected remove(index: number): void {
    this.rule.update((current) => ({
      ...current,
      conditions: current.conditions.filter((_, position) => position !== index),
    }));
  }

  protected replace(index: number, group: CfRuleGroup): void {
    this.rule.update((current) => ({
      ...current,
      conditions: current.conditions.map((node, position) => (position === index ? group : node)),
    }));
  }

  protected patch(index: number, change: Partial<CfCondition>): void {
    this.rule.update((current) => ({
      ...current,
      conditions: current.conditions.map((node, position) =>
        position === index && !isGroup(node) ? { ...node, ...change } : node,
      ),
    }));
  }

  protected setValue(index: number, text: string): void {
    const condition = this.rule().conditions[index];
    if (!condition || isGroup(condition)) {
      return;
    }
    const value = this.isList(condition.operator)
      ? text
          .split(',')
          .map((item) => item.trim())
          .filter((item) => item !== '')
      : text;
    this.patch(index, { value });
  }
}
