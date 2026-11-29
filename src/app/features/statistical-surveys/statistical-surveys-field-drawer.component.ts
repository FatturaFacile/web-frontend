import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { SvyDrilldownStore, SvyRunStore } from './statistical-surveys.stores';
import {
  effectiveValue,
  entriesOf,
  feedbackOf,
  findField,
  formatCell,
  formatValue,
  isNumericColumn,
  isOverrideValid,
  OverrideDraft,
  SvyFeedback,
} from './statistical-surveys.util';

/**
 * Drill-down of one computed number (drawer): the formula and the mapping that produced it, the paginated records behind it, and
 * the inline manual override with its mandatory reason. It reads the field from the `SvyRunStore` of the cockpit, so the value
 * shown always follows the run the API answers after an override (plausibility checks included).
 */
@Component({
  selector: 'app-svy-field-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './statistical-surveys.scss',
  template: `
    <nz-drawer
      [nzVisible]="fieldId() !== null"
      [nzTitle]="title"
      nzPlacement="right"
      nzWidth="min(960px, 100vw)"
      [nzClosable]="true"
      (nzOnClose)="closed.emit()"
    >
      <ng-template #title>
        @if (field(); as f) {
          <span data-test="drawer-title">{{ f.field_label_key | translate }}</span>
        }
      </ng-template>
      <ng-container *nzDrawerContent>
        @if (field(); as f) {
          <p class="hint" data-test="drawer-value">
            {{ 'STATSURVEY.UI.drawer.officialValue' | translate }}:
            <strong>{{ format(effective()) }}</strong>
            @if (f.is_overridden) {
              <nz-tag nzColor="orange">{{ 'STATSURVEY.UI.drawer.overridden' | translate }}</nz-tag>
            }
          </p>

          @if (drill.error(); as error) {
            <nz-alert
              class="feedback"
              data-test="drawer-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="error.message ?? ('STATSURVEY.UI.error.unknown' | translate)"
            ></nz-alert>
          }

          <nz-spin [nzSpinning]="drill.loading()">
            @if (drill.data(); as data) {
              <section class="drawer-section" aria-labelledby="ss-dr-formula">
                <h3 id="ss-dr-formula">{{ 'STATSURVEY.UI.drawer.formula' | translate }}</h3>
                <p data-test="formula">
                  {{ data.formula_key | translate }}
                  <nz-tag>{{ 'STATSURVEY.UI.lineage.' + data.lineage_kind | translate }}</nz-tag>
                </p>
                @if (data.mapping; as mapping) {
                  <nz-descriptions nzSize="small" [nzColumn]="2" data-test="mapping">
                    <nz-descriptions-item
                      [nzTitle]="'STATSURVEY.UI.field.sourceDomain' | translate"
                      >{{
                        'STATSURVEY.V.SOURCE_DOMAIN.' + mapping.source_domain | translate
                      }}</nz-descriptions-item
                    >
                    <nz-descriptions-item
                      [nzTitle]="'STATSURVEY.UI.field.aggregation' | translate"
                      >{{
                        'STATSURVEY.V.AGGREGATION.' + mapping.aggregation_method | translate
                      }}</nz-descriptions-item
                    >
                    <nz-descriptions-item [nzTitle]="'STATSURVEY.UI.field.rounding' | translate">{{
                      'STATSURVEY.V.ROUNDING.' + mapping.rounding_rule | translate
                    }}</nz-descriptions-item>
                    <nz-descriptions-item [nzTitle]="'STATSURVEY.UI.field.sign' | translate">{{
                      mapping.sign_multiplier === 1 ? '+1' : '−1'
                    }}</nz-descriptions-item>
                    <nz-descriptions-item
                      [nzTitle]="'STATSURVEY.UI.field.filters' | translate"
                      [nzSpan]="2"
                    >
                      @for (entry of filters(); track entry.key) {
                        <span class="filter-chip">{{ entry.key }}: {{ entry.text }}</span>
                      } @empty {
                        <span class="hint">{{ 'STATSURVEY.UI.drawer.noFilters' | translate }}</span>
                      }
                    </nz-descriptions-item>
                  </nz-descriptions>
                } @else {
                  <p class="hint">{{ 'STATSURVEY.UI.drawer.noMapping' | translate }}</p>
                }
                @if (summary().length > 0) {
                  <p class="hint">
                    @for (entry of summary(); track entry.key) {
                      <span class="filter-chip">{{ entry.key }}: {{ entry.text }}</span>
                    }
                  </p>
                }
              </section>

              <section class="drawer-section" aria-labelledby="ss-dr-records">
                <h3 id="ss-dr-records">{{ 'STATSURVEY.UI.drawer.records' | translate }}</h3>
                <nz-table
                  #table
                  nzSize="small"
                  data-test="records"
                  [nzFrontPagination]="false"
                  [nzData]="data.rows"
                  [nzTotal]="drill.meta()?.total ?? data.rows.length"
                  [nzPageSize]="drill.meta()?.per_page ?? 25"
                  [nzPageIndex]="drill.meta()?.current_page ?? 1"
                  [nzShowPagination]="(drill.meta()?.last_page ?? 1) > 1"
                  [nzNoResult]="'STATSURVEY.UI.empty.records' | translate"
                  (nzPageIndexChange)="drill.goTo($event)"
                >
                  <thead>
                    <tr>
                      @for (column of data.columns; track column.key) {
                        <th [class.num]="isNumeric(column.type)">
                          {{ column.label_key | translate }}
                        </th>
                      }
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of table.data; track $index) {
                      <tr data-test="record-row">
                        @for (column of data.columns; track column.key) {
                          <td [class.num]="isNumeric(column.type)">
                            {{ cell(row[column.key], column.type) }}
                          </td>
                        }
                      </tr>
                    }
                  </tbody>
                </nz-table>
              </section>
            }
          </nz-spin>

          <section class="drawer-section" aria-labelledby="ss-dr-override">
            <h3 id="ss-dr-override">{{ 'STATSURVEY.UI.override.title' | translate }}</h3>
            @if (f.is_overridden) {
              <p class="hint" data-test="override-current">
                {{ 'STATSURVEY.UI.override.current' | translate }}:
                {{ format(f.manual_override_value) }} — {{ f.override_reason }}
              </p>
            }
            @if (feedback(); as message) {
              <nz-alert
                class="feedback"
                data-test="override-feedback"
                [nzType]="message.type"
                nzShowIcon
                [nzMessage]="message.text ?? (message.key | translate)"
              ></nz-alert>
            }
            <div class="override-form">
              <label class="field" for="ss-ov-value">
                <span>{{ 'STATSURVEY.UI.override.value' | translate }}</span>
                <nz-input-number
                  nzId="ss-ov-value"
                  data-test="override-value"
                  [ngModel]="draft().value"
                  (ngModelChange)="patch({ value: $event })"
                ></nz-input-number>
              </label>
              <label class="field" for="ss-ov-reason">
                <span>{{ 'STATSURVEY.UI.override.reason' | translate }}</span>
                <textarea
                  nz-input
                  id="ss-ov-reason"
                  rows="3"
                  data-test="override-reason"
                  [ngModel]="draft().reason"
                  (ngModelChange)="patch({ reason: $event })"
                ></textarea>
                <span class="hint">{{ 'STATSURVEY.UI.override.reasonHint' | translate }}</span>
              </label>
              <div class="row-actions">
                <button
                  nz-button
                  nzType="primary"
                  data-test="override-save"
                  [disabled]="!valid()"
                  [nzLoading]="run.saving()"
                  (click)="save()"
                >
                  {{ 'STATSURVEY.UI.override.save' | translate }}
                </button>
                @if (f.is_overridden) {
                  <button
                    nz-button
                    data-test="override-clear"
                    [disabled]="run.saving()"
                    (click)="clear()"
                  >
                    {{ 'STATSURVEY.UI.override.clear' | translate }}
                  </button>
                }
              </div>
            </div>
          </section>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class SvyFieldDrawerComponent {
  protected readonly run = inject(SvyRunStore);
  protected readonly drill = inject(SvyDrilldownStore);
  private readonly i18n = inject(TranslateService);

  /** Id of the field to show; null keeps the drawer closed. */
  readonly fieldId = input<string | null>(null);
  readonly runId = input.required<string>();
  readonly closed = output<void>();

  protected readonly feedback = signal<SvyFeedback | null>(null);

  protected readonly field = computed(() => findField(this.run.run(), this.fieldId()));
  protected readonly effective = computed(() => {
    const field = this.field();
    return field === null ? null : effectiveValue(field);
  });
  protected readonly filters = computed(() =>
    entriesOf(this.drill.data()?.mapping?.source_filter_criteria),
  );
  protected readonly summary = computed(() => entriesOf(this.drill.data()?.lineage_summary));

  /** The form starts from the override of the field each time another field opens or the override changes. */
  protected readonly draft = linkedSignal<
    { id: string | null; value: number | null; reason: string | null },
    OverrideDraft
  >({
    source: () => {
      const field = this.field();
      return {
        id: this.fieldId(),
        value: field?.manual_override_value ?? null,
        reason: field?.override_reason ?? null,
      };
    },
    computation: (source) => ({ value: source.value, reason: source.reason ?? '' }),
  });

  protected readonly valid = computed(() => isOverrideValid(this.draft()));
  protected readonly isNumeric = isNumericColumn;

  constructor() {
    effect(() => {
      const id = this.fieldId();
      const runId = this.runId();
      untracked(() => {
        this.feedback.set(null);
        if (id === null) {
          this.drill.clear();
        } else {
          void this.drill.open(runId, id, 1);
        }
      });
    });
  }

  protected format(value: number | null): string {
    const field = this.field();
    return field === null ? '—' : formatValue(value, field.unit, this.i18n.currentLanguage());
  }

  protected cell(value: unknown, type: Parameters<typeof formatCell>[1]): string {
    return formatCell(value, type, this.i18n.currentLanguage());
  }

  protected patch(change: Partial<OverrideDraft>): void {
    this.draft.update((current) => ({ ...current, ...change }));
  }

  protected async save(): Promise<void> {
    const id = this.fieldId();
    const draft = this.draft();
    if (id === null || draft.value === null || !isOverrideValid(draft)) {
      return;
    }
    const outcome = await this.run.saveOverride(id, draft.value, draft.reason);
    this.feedback.set(feedbackOf(outcome, 'STATSURVEY.UI.override.saved'));
    if (outcome.ok) {
      await this.drill.reload();
    }
  }

  protected async clear(): Promise<void> {
    const id = this.fieldId();
    if (id === null) {
      return;
    }
    const outcome = await this.run.clearOverride(id);
    this.feedback.set(feedbackOf(outcome, 'STATSURVEY.UI.override.cleared'));
    if (outcome.ok) {
      await this.drill.reload();
    }
  }
}
