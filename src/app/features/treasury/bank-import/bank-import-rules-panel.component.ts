import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { BsiProfile, BsiRule, BsiTestSample, I18nService } from '@core';
import { TranslatePipe } from '@shared';
import { BankImportRuleFormComponent } from './bank-import-rule-form.component';
import {
  BankImportEnumPipe,
  BankImportProblemComponent,
  BankImportRuleNamePipe,
} from './bank-import-shared.components';
import { BankImportLookup, BankImportRulesStore } from './bank-import.stores';
import { RuleDraft } from './bank-import.util';

/**
 * Rules of a profile (or the rules that belong to no profile): ordered list with drag and drop (and move buttons),
 * enable / disable, create / edit with the live tester, delete. The rules of a system preset are read only.
 */
@Component({
  selector: 'app-bank-import-rules-panel',
  providers: [BankImportRulesStore],
  imports: [
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    FormsModule,
    NzButtonModule,
    NzPopconfirmModule,
    NzSpinModule,
    NzSwitchModule,
    NzTagModule,
    TranslatePipe,
    BankImportEnumPipe,
    BankImportProblemComponent,
    BankImportRuleNamePipe,
    BankImportRuleFormComponent,
  ],
  template: `
    <div class="head">
      <h3>{{ 'BANK_IMPORT.TITLE.RULES' | translate }}</h3>
      <button nz-button nzType="primary" type="button" data-test="new-rule" (click)="openNew()">
        {{ 'BANK_IMPORT.BTN.NEW_RULE' | translate }}
      </button>
    </div>
    <app-bank-import-problem [problem]="store.problem()" />

    <nz-spin [nzSpinning]="store.loading() || store.busy()">
      @if (store.rules().length === 0 && !store.loading()) {
        <p class="empty" data-test="rules-empty">{{ 'BANK_IMPORT.EMPTY.RULES' | translate }}</p>
      } @else {
        <table class="rules">
          <thead>
            <tr>
              <th scope="col">
                <span class="sr-only">{{ 'BANK_IMPORT.COL.ORDER' | translate }}</span>
              </th>
              <th scope="col">{{ 'BANK_IMPORT.COL.PRIORITY' | translate }}</th>
              <th scope="col">{{ 'BANK_IMPORT.COL.NAME' | translate }}</th>
              <th scope="col">{{ 'BANK_IMPORT.COL.FIELD' | translate }}</th>
              <th scope="col">{{ 'BANK_IMPORT.COL.PATTERN' | translate }}</th>
              <th scope="col">{{ 'BANK_IMPORT.COL.ACTION' | translate }}</th>
              <th scope="col">{{ 'BANK_IMPORT.COL.GL' | translate }}</th>
              <th scope="col">{{ 'BANK_IMPORT.COL.LEARNED' | translate }}</th>
              <th scope="col">{{ 'BANK_IMPORT.COL.ACTIVE' | translate }}</th>
              <th scope="col">
                <span class="sr-only">{{ 'BANK_IMPORT.COL.ACTIONS' | translate }}</span>
              </th>
            </tr>
          </thead>
          <tbody cdkDropList [cdkDropListDisabled]="readOnly()" (cdkDropListDropped)="drop($event)">
            @for (
              rule of store.rules();
              track rule.id;
              let index = $index;
              let first = $first;
              let last = $last
            ) {
              <tr cdkDrag [cdkDragDisabled]="readOnly() || rule.is_system" data-test="rule-row">
                <td>
                  @if (!readOnly() && !rule.is_system) {
                    <span cdkDragHandle class="handle" aria-hidden="true">&#8942;&#8942;</span>
                  }
                </td>
                <td>{{ rule.priority }}</td>
                <td>
                  {{ rule.name | biRuleName }}
                  @if (rule.is_system) {
                    <nz-tag nzColor="default">{{ 'BANK_IMPORT.TAG.SYSTEM' | translate }}</nz-tag>
                  }
                </td>
                <td>{{ rule.match_field | biEnum: 'MATCH_FIELD' }}</td>
                <td class="mono">{{ rule.pattern }}</td>
                <td>{{ rule.action_type | biEnum: 'ACTION_TYPE' }}</td>
                <td>{{ lookup.glAccountLabel(rule.target_gl_account_id) }}</td>
                <td>
                  @if (rule.is_learned) {
                    <nz-tag nzColor="purple" data-test="learned-tag">{{
                      'BANK_IMPORT.TAG.LEARNED' | translate
                    }}</nz-tag>
                  }
                  {{ rule.learned_from_count }}
                </td>
                <td>
                  <nz-switch
                    nzSize="small"
                    [attr.aria-label]="'BANK_IMPORT.COL.ACTIVE' | translate"
                    [nzDisabled]="readOnly() || rule.is_system"
                    [ngModel]="rule.is_active"
                    (ngModelChange)="toggle(rule, $event)"
                  />
                </td>
                <td class="actions">
                  @if (!readOnly() && !rule.is_system) {
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      [disabled]="first"
                      [attr.aria-label]="'BANK_IMPORT.BTN.MOVE_UP' | translate"
                      (click)="move(index, -1)"
                    >
                      &#8593;
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      [disabled]="last"
                      [attr.aria-label]="'BANK_IMPORT.BTN.MOVE_DOWN' | translate"
                      (click)="move(index, 1)"
                    >
                      &#8595;
                    </button>
                  }
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="edit-rule"
                    (click)="openEdit(rule)"
                  >
                    {{
                      (rule.is_system || readOnly()
                        ? 'BANK_IMPORT.BTN.VIEW'
                        : 'BANK_IMPORT.BTN.EDIT'
                      ) | translate
                    }}
                  </button>
                  @if (!readOnly() && !rule.is_system) {
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'BANK_IMPORT.CONFIRM.DELETE_RULE' | translate"
                      [nzOkText]="'BANK_IMPORT.BTN.DELETE' | translate"
                      [nzCancelText]="'BANK_IMPORT.BTN.CANCEL' | translate"
                      (nzOnConfirm)="remove(rule)"
                    >
                      {{ 'BANK_IMPORT.BTN.DELETE' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    </nz-spin>

    <app-bank-import-rule-form
      [visible]="formOpen()"
      [rule]="editing()"
      [prefill]="prefill()"
      [profileId]="profileId()"
      [samples]="samples()"
      (saved)="onSaved()"
      (closed)="closeForm()"
      (cloneProfile)="cloneProfile.emit()"
    />
  `,
  styles: `
    :host {
      display: block;
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
    }
    .head h3 {
      margin: 0;
    }
    .empty {
      color: var(--ant-color-text-secondary, #666);
      padding: 16px 0;
    }
    table.rules {
      width: 100%;
      border-collapse: collapse;
    }
    table.rules th,
    table.rules td {
      padding: 8px;
      text-align: left;
      border-bottom: 1px solid var(--ant-color-border-secondary, #f0f0f0);
      vertical-align: middle;
    }
    .mono {
      font-family: var(--font-mono, monospace);
      max-width: 260px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .handle {
      cursor: grab;
      color: var(--ant-color-text-secondary, #666);
      letter-spacing: -2px;
    }
    .actions {
      white-space: nowrap;
    }
    .actions button {
      margin-right: 4px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
    .cdk-drag-preview {
      background: var(--ant-color-bg-container, #fff);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    }
    .cdk-drag-placeholder {
      opacity: 0.3;
    }
  `,
})
export class BankImportRulesPanelComponent {
  protected readonly store = inject(BankImportRulesStore);
  protected readonly lookup = inject(BankImportLookup);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  /** Profile whose rules are listed; null lists the rules that belong to no profile. */
  readonly profile = input<BsiProfile | null>(null);
  /** Lines the live tester runs on. */
  readonly samples = input<BsiTestSample[]>([]);
  /** The user asked to clone the (system) profile instead of changing a read only rule. */
  readonly cloneProfile = output<void>();
  /** The rules changed (saved, deleted, reordered or toggled): the preview should be run again. */
  readonly changed = output<void>();

  protected readonly profileId = computed(() => this.profile()?.id ?? null);
  protected readonly readOnly = computed(() => this.profile()?.is_system_preset === true);
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<BsiRule | null>(null);
  protected readonly prefill = signal<RuleDraft | null>(null);

  constructor() {
    this.lookup.loadGlAccounts();
    this.lookup.loadMeta();
    effect(() => {
      const id = this.profileId();
      untracked(() => void this.store.load(id));
    });
  }

  /** Opens the form on a new rule, optionally pre-filled (for example from a line of the preview). */
  openNew(prefill: RuleDraft | null = null): void {
    this.editing.set(null);
    this.prefill.set(prefill);
    this.formOpen.set(true);
  }

  protected openEdit(rule: BsiRule): void {
    this.editing.set(rule);
    this.prefill.set(null);
    this.formOpen.set(true);
  }

  protected closeForm(): void {
    this.formOpen.set(false);
  }

  protected async onSaved(): Promise<void> {
    this.formOpen.set(false);
    await this.store.load(this.profileId());
    this.notify('BANK_IMPORT.MSG.rule_saved');
    this.changed.emit();
  }

  protected async toggle(rule: BsiRule, active: boolean): Promise<void> {
    const outcome = await this.store.toggle(rule, active);
    if (outcome.ok) {
      this.changed.emit();
    }
  }

  protected async remove(rule: BsiRule): Promise<void> {
    const outcome = await this.store.remove(rule.id);
    if (outcome.ok) {
      this.notify('BANK_IMPORT.MSG.rule_deleted');
      this.changed.emit();
    }
  }

  protected async drop(event: CdkDragDrop<unknown>): Promise<void> {
    if (event.previousIndex === event.currentIndex) {
      return;
    }
    await this.persistOrder(event.previousIndex, event.currentIndex);
  }

  protected async move(index: number, delta: number): Promise<void> {
    const target = index + delta;
    if (target < 0 || target >= this.store.rules().length) {
      return;
    }
    await this.persistOrder(index, target);
  }

  private async persistOrder(from: number, to: number): Promise<void> {
    const ids = this.store.rules().map((rule) => rule.id);
    moveItemInArray(ids, from, to);
    const outcome = await this.store.reorder(ids);
    if (outcome.ok) {
      this.notify('BANK_IMPORT.MSG.rules_reordered');
      this.changed.emit();
    }
  }

  private notify(key: string): void {
    this.message.success(this.i18n.translate(key));
  }
}
