import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { catchError, debounceTime, firstValueFrom, map, of, Subject, switchMap } from 'rxjs';
import {
  BankImportApiService,
  BSI_ACTION_TYPES,
  BSI_DIRECTIONS,
  BSI_MATCH_FIELDS,
  BsiRule,
  BsiRuleTestResponse,
  BsiRuleTestResult,
  BsiTestSample,
  I18nService,
} from '@core';
import { TranslatePipe } from '@shared';
import {
  BankImportEnumPipe,
  BankImportGlSelectComponent,
  BankImportHighlightComponent,
  BankImportProblemComponent,
} from './bank-import-shared.components';
import { BankImportLookup } from './bank-import.stores';
import {
  attempt,
  ruleDisplayName,
  blankRuleDraft,
  BsiOutcome,
  capturedGroups,
  draftOfRule,
  failureOf,
  highlightSegments,
  isRuleDraftValid,
  RuleDraft,
  rulePayloadOf,
  ruleNeedsGl,
  ruleTestRequestOf,
  TESTER_DEBOUNCE_MS,
} from './bank-import.util';

interface TestRow {
  result: BsiRuleTestResult;
  segments: ReturnType<typeof highlightSegments>;
  groups: { name: string; value: string }[];
}

/**
 * Create or edit a regex rule, with the live tester: while the user types, the draft rule is tried (after a 300 ms
 * pause) on the lines of the current preview and every line shows the matched part, the capture groups, the extracted
 * value and the action the rule would take. System rules are read only.
 */
@Component({
  selector: 'app-bank-import-rule-form',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTagModule,
    TranslatePipe,
    BankImportEnumPipe,
    BankImportGlSelectComponent,
    BankImportHighlightComponent,
    BankImportProblemComponent,
  ],
  template: `
    <nz-drawer
      [nzVisible]="visible()"
      [nzWidth]="1040"
      [nzTitle]="title() | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <div class="layout">
          <section class="form" data-test="rule-form">
            @if (readOnly()) {
              <nz-alert
                nzShowIcon
                nzType="info"
                class="block"
                data-test="rule-readonly"
                [nzMessage]="'BANK_IMPORT.HINT.RULE_SYSTEM_READONLY' | translate"
              ></nz-alert>
            }
            <app-bank-import-problem [problem]="problem()" />

            <div class="field">
              <label for="bi-rule-name">{{ 'BANK_IMPORT.F.RULE_NAME' | translate }}</label>
              <input
                nz-input
                id="bi-rule-name"
                [disabled]="readOnly()"
                [ngModel]="draft().name"
                (ngModelChange)="patch({ name: $event })"
              />
            </div>

            <div class="row">
              <div class="field">
                <label for="bi-rule-field">{{ 'BANK_IMPORT.F.MATCH_FIELD' | translate }}</label>
                <nz-select
                  nzId="bi-rule-field"
                  [nzDisabled]="readOnly()"
                  [ngModel]="draft().match_field"
                  (ngModelChange)="patch({ match_field: $event })"
                >
                  @for (field of matchFields; track field) {
                    <nz-option
                      [nzValue]="field"
                      [nzLabel]="field | biEnum: 'MATCH_FIELD'"
                    ></nz-option>
                  }
                </nz-select>
              </div>
              <div class="field">
                <label for="bi-rule-action">{{ 'BANK_IMPORT.F.ACTION_TYPE' | translate }}</label>
                <nz-select
                  nzId="bi-rule-action"
                  [nzDisabled]="readOnly()"
                  [ngModel]="draft().action_type"
                  (ngModelChange)="patch({ action_type: $event })"
                >
                  @for (action of actionTypes; track action) {
                    <nz-option
                      [nzValue]="action"
                      [nzLabel]="action | biEnum: 'ACTION_TYPE'"
                    ></nz-option>
                  }
                </nz-select>
              </div>
            </div>

            <div class="field">
              <label for="bi-rule-pattern">{{ 'BANK_IMPORT.F.PATTERN' | translate }}</label>
              <input
                nz-input
                id="bi-rule-pattern"
                class="mono"
                data-test="rule-pattern"
                spellcheck="false"
                autocomplete="off"
                [attr.maxlength]="maxPatternLength()"
                [disabled]="readOnly()"
                [ngModel]="draft().pattern"
                (ngModelChange)="patch({ pattern: $event })"
              />
              <small class="hint">{{ 'BANK_IMPORT.HINT.PATTERN' | translate }}</small>
            </div>

            <div class="field narrow">
              <label for="bi-rule-group">{{ 'BANK_IMPORT.F.EXTRACTION_GROUP' | translate }}</label>
              <input
                nz-input
                id="bi-rule-group"
                [disabled]="readOnly()"
                [ngModel]="draft().extraction_group"
                (ngModelChange)="patch({ extraction_group: $event })"
              />
              <small class="hint">{{ 'BANK_IMPORT.HINT.EXTRACTION_GROUP' | translate }}</small>
            </div>

            <fieldset class="conditions">
              <legend>{{ 'BANK_IMPORT.TITLE.RULE_CONDITIONS' | translate }}</legend>
              <div class="row">
                <div class="field">
                  <label for="bi-rule-direction">{{ 'BANK_IMPORT.F.DIRECTION' | translate }}</label>
                  <nz-select
                    nzId="bi-rule-direction"
                    [nzDisabled]="readOnly()"
                    [ngModel]="draft().direction"
                    (ngModelChange)="patch({ direction: $event })"
                  >
                    @for (direction of directions; track direction) {
                      <nz-option
                        [nzValue]="direction"
                        [nzLabel]="direction | biEnum: 'DIRECTION'"
                      ></nz-option>
                    }
                  </nz-select>
                </div>
                <div class="field">
                  <label for="bi-rule-currency">{{ 'BANK_IMPORT.F.CURRENCY' | translate }}</label>
                  <input
                    nz-input
                    id="bi-rule-currency"
                    maxlength="3"
                    [disabled]="readOnly()"
                    [ngModel]="draft().currency"
                    (ngModelChange)="patch({ currency: $event })"
                  />
                </div>
              </div>
              <div class="row">
                <div class="field">
                  <label for="bi-rule-min">{{ 'BANK_IMPORT.F.MIN_AMOUNT' | translate }}</label>
                  <nz-input-number
                    nzId="bi-rule-min"
                    [nzDisabled]="readOnly()"
                    [ngModel]="draft().min_amount"
                    (ngModelChange)="patch({ min_amount: $event })"
                  />
                </div>
                <div class="field">
                  <label for="bi-rule-max">{{ 'BANK_IMPORT.F.MAX_AMOUNT' | translate }}</label>
                  <nz-input-number
                    nzId="bi-rule-max"
                    [nzDisabled]="readOnly()"
                    [ngModel]="draft().max_amount"
                    (ngModelChange)="patch({ max_amount: $event })"
                  />
                </div>
              </div>
            </fieldset>

            @if (usesLedger()) {
              <div class="field">
                <label for="bi-rule-gl">{{ 'BANK_IMPORT.F.TARGET_GL' | translate }}</label>
                <app-bank-import-gl-select
                  inputId="bi-rule-gl"
                  [disabled]="readOnly() || draft().bank_expense"
                  [value]="draft().target_gl_account_id"
                  (valueChange)="patch({ target_gl_account_id: $event })"
                />
              </div>
              <label
                nz-checkbox
                nzId="bi-rule-bank-expense"
                [nzDisabled]="readOnly()"
                [ngModel]="draft().bank_expense"
                (ngModelChange)="patch({ bank_expense: $event })"
              >
                {{ 'BANK_IMPORT.F.BANK_EXPENSE' | translate }}
              </label>
              <small class="hint block">{{ 'BANK_IMPORT.HINT.BANK_EXPENSE' | translate }}</small>
            }

            <div class="switches">
              <div class="switch">
                <nz-switch
                  nzId="bi-rule-stop"
                  [nzDisabled]="readOnly()"
                  [ngModel]="draft().stop_on_match"
                  (ngModelChange)="patch({ stop_on_match: $event })"
                />
                <label for="bi-rule-stop">{{ 'BANK_IMPORT.F.STOP_ON_MATCH' | translate }}</label>
              </div>
              <div class="switch">
                <nz-switch
                  nzId="bi-rule-active"
                  [nzDisabled]="readOnly()"
                  [ngModel]="draft().is_active"
                  (ngModelChange)="patch({ is_active: $event })"
                />
                <label for="bi-rule-active">{{ 'BANK_IMPORT.F.ACTIVE' | translate }}</label>
              </div>
            </div>
          </section>

          <section class="tester" data-test="rule-tester" aria-live="polite">
            <h3>{{ 'BANK_IMPORT.TITLE.TESTER' | translate }}</h3>
            @if (samples().length === 0) {
              <nz-alert
                nzShowIcon
                nzType="info"
                [nzMessage]="'BANK_IMPORT.EMPTY.TESTER_NO_SAMPLES' | translate"
              ></nz-alert>
            } @else if (draft().pattern.trim() === '') {
              <nz-alert
                nzShowIcon
                nzType="info"
                [nzMessage]="'BANK_IMPORT.HINT.TESTER_TYPE_PATTERN' | translate"
              ></nz-alert>
            } @else {
              <nz-spin [nzSpinning]="testing()">
                @if (response(); as answer) {
                  @if (!answer.valid) {
                    <nz-alert
                      nzShowIcon
                      nzType="error"
                      data-test="pattern-error"
                      [nzMessage]="patternError() ?? ''"
                    ></nz-alert>
                  } @else {
                    <p class="summary" data-test="tester-summary">
                      {{
                        'BANK_IMPORT.HINT.TESTER_SUMMARY'
                          | translate: { matched: matchedCount(), total: answer.results.length }
                      }}
                    </p>
                    <label
                      nz-checkbox
                      nzId="bi-rule-only-matches"
                      [ngModel]="onlyMatches()"
                      (ngModelChange)="onlyMatches.set($event)"
                    >
                      {{ 'BANK_IMPORT.F.ONLY_MATCHES' | translate }}
                    </label>
                    <ul class="results">
                      @for (row of rows(); track row.result.index) {
                        <li [class.hit]="row.result.matched" data-test="tester-row">
                          <span class="index">#{{ row.result.index }}</span>
                          <app-bank-import-highlight [segments]="row.segments" />
                          @if (row.result.matched) {
                            <div class="detail">
                              @for (group of row.groups; track group.name) {
                                <nz-tag>{{ group.name }}: {{ group.value }}</nz-tag>
                              }
                              @if (row.result.extracted) {
                                <span class="extracted" data-test="extracted">
                                  {{ 'BANK_IMPORT.COL.EXTRACTED' | translate }}:
                                  <strong>{{ row.result.extracted }}</strong>
                                </span>
                              }
                              @if (row.result.simulated; as action) {
                                <nz-tag nzColor="blue">{{
                                  action.action_type | biEnum: 'ACTION_TYPE'
                                }}</nz-tag>
                                @if (action.posting_mode) {
                                  <nz-tag>{{
                                    action.posting_mode | biEnum: 'POSTING_MODE'
                                  }}</nz-tag>
                                }
                                @if (action.target_gl_account_id) {
                                  <nz-tag>{{ glLabel(action.target_gl_account_id) }}</nz-tag>
                                }
                              }
                            </div>
                          }
                        </li>
                      } @empty {
                        <li class="none">
                          {{ 'BANK_IMPORT.EMPTY.TESTER_NO_MATCHES' | translate }}
                        </li>
                      }
                    </ul>
                  }
                }
              </nz-spin>
            }
          </section>
        </div>

        <div class="footer">
          <button nz-button type="button" (click)="closed.emit()">
            {{ 'BANK_IMPORT.BTN.CANCEL' | translate }}
          </button>
          @if (readOnly()) {
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="clone-profile"
              (click)="cloneProfile.emit()"
            >
              {{ 'BANK_IMPORT.BTN.CLONE_PROFILE' | translate }}
            </button>
          } @else {
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="save-rule"
              [disabled]="!valid()"
              [nzLoading]="busy()"
              (click)="save()"
            >
              {{ 'BANK_IMPORT.BTN.SAVE' | translate }}
            </button>
          }
        </div>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
      gap: 24px;
    }
    .form,
    .tester {
      min-width: 0;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 12px;
      min-width: 0;
      flex: 1;
    }
    .field.narrow {
      max-width: 240px;
    }
    .row {
      display: flex;
      gap: 12px;
    }
    .block {
      margin-bottom: 12px;
    }
    .hint {
      color: var(--ant-color-text-secondary, #666);
    }
    .hint.block {
      display: block;
      margin-bottom: 12px;
    }
    .mono {
      font-family: var(--font-mono, monospace);
    }
    .conditions {
      border: 1px solid var(--ant-color-border, #d9d9d9);
      border-radius: 6px;
      padding: 8px 12px;
      margin-bottom: 12px;
    }
    .switches {
      display: flex;
      gap: 24px;
      margin-top: 8px;
    }
    .switch {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .results {
      list-style: none;
      margin: 8px 0 0;
      padding: 0;
      max-height: 520px;
      overflow: auto;
    }
    .results li {
      padding: 6px 8px;
      border-bottom: 1px solid var(--ant-color-border-secondary, #f0f0f0);
    }
    .results li.hit {
      background: var(--ant-color-success-bg, #f6ffed);
    }
    .results li.none {
      color: var(--ant-color-text-secondary, #666);
    }
    .index {
      color: var(--ant-color-text-secondary, #666);
      margin-right: 8px;
    }
    .detail {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 8px;
      align-items: center;
      margin-top: 4px;
    }
    .footer {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 24px;
    }
    .summary {
      margin: 0 0 8px;
    }
    :host ::ng-deep nz-input-number {
      width: 100%;
    }
    @media (max-width: 900px) {
      .layout {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class BankImportRuleFormComponent {
  private readonly api = inject(BankImportApiService);
  private readonly lookup = inject(BankImportLookup);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = input<boolean>(false);
  /** Rule to edit; null creates a new one. */
  readonly rule = input<BsiRule | null>(null);
  /** Starting values of a new rule (for example the line of the preview it is created from). */
  readonly prefill = input<RuleDraft | null>(null);
  /** Profile a new rule belongs to; null for a rule without a profile. */
  readonly profileId = input<string | null>(null);
  /** Lines the live tester runs on (the current preview, at most 500). */
  readonly samples = input<BsiTestSample[]>([]);

  readonly saved = output<BsiRule | null>();
  readonly closed = output<void>();
  /** A system rule is read only: the user clones the profile instead. */
  readonly cloneProfile = output<void>();

  protected readonly matchFields = BSI_MATCH_FIELDS;
  protected readonly actionTypes = BSI_ACTION_TYPES;
  protected readonly directions = BSI_DIRECTIONS;

  protected readonly draft = signal<RuleDraft>(blankRuleDraft());
  protected readonly busy = signal(false);
  protected readonly problem = signal<BsiOutcome | null>(null);
  protected readonly testing = signal(false);
  protected readonly response = signal<BsiRuleTestResponse | null>(null);
  protected readonly onlyMatches = signal(true);

  protected readonly readOnly = computed(() => this.rule()?.is_system === true);
  protected readonly usesLedger = computed(
    () =>
      this.draft().action_type === 'direct_gl_posting' ||
      this.draft().action_type === 'fx_difference',
  );
  protected readonly valid = computed(() => isRuleDraftValid(this.draft()));
  protected readonly maxPatternLength = computed(
    () => this.lookup.meta()?.regex?.max_pattern_length ?? 500,
  );
  protected readonly title = computed(() => {
    if (this.readOnly()) {
      return 'BANK_IMPORT.TITLE.RULE_SYSTEM';
    }
    return this.rule() ? 'BANK_IMPORT.TITLE.RULE_EDIT' : 'BANK_IMPORT.TITLE.RULE_NEW';
  });

  protected readonly matchedCount = computed(
    () => this.response()?.results.filter((result) => result.matched).length ?? 0,
  );

  protected readonly rows = computed<TestRow[]>(() => {
    const answer = this.response();
    if (!answer?.valid) {
      return [];
    }
    return answer.results
      .filter((result) => !this.onlyMatches() || result.matched)
      .map((result) => ({
        result,
        segments: highlightSegments(result.text, result.start, result.length),
        groups: capturedGroups(result),
      }));
  });

  protected readonly patternError = computed(() => {
    const answer = this.response();
    if (!answer || answer.valid) {
      return null;
    }
    const key = `BANK_IMPORT.ERR.${answer.error ?? 'regex_invalid'}`;
    const text = this.i18n.translate(key, { detail: answer.error_detail ?? '' });
    return text === key ? (answer.error_detail ?? answer.error) : text;
  });

  private readonly requests = new Subject<{ draft: RuleDraft; samples: BsiTestSample[] }>();

  constructor() {
    // Loads the draft every time the drawer opens.
    effect(() => {
      if (!this.visible()) {
        return;
      }
      const rule = this.rule();
      const prefill = this.prefill();
      untracked(() => {
        this.draft.set(
          rule
            ? {
                ...draftOfRule(rule),
                name: ruleDisplayName(rule.name, (key, params) => this.i18n.translate(key, params)),
              }
            : (prefill ?? blankRuleDraft()),
        );
        this.problem.set(null);
        this.response.set(null);
        this.onlyMatches.set(true);
      });
    });

    // Runs the tester after a pause in the typing: a newer draft cancels the call of an older one.
    effect(() => {
      const draft = this.draft();
      const samples = this.samples();
      if (this.visible()) {
        this.requests.next({ draft, samples });
      }
    });

    this.requests
      .pipe(
        debounceTime(TESTER_DEBOUNCE_MS),
        switchMap(({ draft, samples }) => {
          const request = ruleTestRequestOf(draft, samples);
          if (!request) {
            this.testing.set(false);
            return of<BsiRuleTestResponse | null>(null);
          }
          this.testing.set(true);
          return this.api.testRule(request).pipe(
            map((res) => res.data),
            catchError((error: unknown) => {
              this.problem.set(failureOf(error));
              return of<BsiRuleTestResponse | null>(null);
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((answer) => {
        this.testing.set(false);
        this.response.set(answer);
      });
  }

  protected patch(change: Partial<RuleDraft>): void {
    this.draft.update((current) => {
      const next = { ...current, ...change };
      return ruleNeedsGl(next) || next.bank_expense
        ? next
        : { ...next, target_gl_account_id: null };
    });
  }

  protected glLabel(id: string | null): string {
    return this.lookup.glAccountLabel(id);
  }

  protected async save(): Promise<void> {
    if (this.readOnly() || !this.valid()) {
      return;
    }
    this.busy.set(true);
    this.problem.set(null);
    const rule = this.rule();
    const payload = rulePayloadOf(
      this.draft(),
      rule ? rule.bank_import_profile_id : this.profileId(),
    );
    let result: BsiRule | null = null;
    const outcome = await attempt(async () => {
      const call = rule ? this.api.updateRule(rule.id, payload) : this.api.createRule(payload);
      result = (await firstValueFrom(call)).data;
    });
    this.busy.set(false);
    if (outcome.ok) {
      this.saved.emit(result);
    } else {
      this.problem.set(outcome);
    }
  }
}
