import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  SVY_AGGREGATIONS,
  SVY_AUTHORITIES,
  SVY_ROUNDING_RULES,
  SVY_SOURCE_DOMAINS,
  SvyAggregation,
  SvyAuthority,
  SvyMapping,
  SvyMappingPayload,
  SvyRoundingRule,
  SvySourceDomain,
  SvySurveyCode,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SvyCatalogStore, SvyMappingsStore } from './statistical-surveys.stores';
import {
  authorityFlag,
  authorityOfSurvey,
  feedbackOf,
  isMappingEditable,
  parseFilterJson,
  SvyFeedback,
  stringifyFilter,
  surveyOf,
  surveysOf,
} from './statistical-surveys.util';

/** The values of the rule form while the user types: the selects are empty until picked. */
export interface MappingDraft {
  authority: SvyAuthority | null;
  survey_code: SvySurveyCode | null;
  section_code: string | null;
  field_code: string;
  source_domain: SvySourceDomain | null;
  filter_text: string;
  aggregation_method: SvyAggregation | null;
  rounding_rule: SvyRoundingRule | null;
  sign_multiplier: 1 | -1;
}

export function draftOfMapping(mapping: SvyMapping | null): MappingDraft {
  return {
    authority: mapping?.authority ?? null,
    survey_code: mapping?.survey_code ?? null,
    section_code: mapping?.section_code ?? null,
    field_code: mapping?.field_code ?? '',
    source_domain: mapping?.source_domain ?? null,
    filter_text: stringifyFilter(mapping?.source_filter_criteria),
    aggregation_method: mapping?.aggregation_method ?? null,
    rounding_rule: mapping?.rounding_rule ?? null,
    sign_multiplier: mapping?.sign_multiplier ?? 1,
  };
}

/** The payload of a complete draft; null while a required value is missing or the filter text is not a JSON object. */
export function payloadOfMappingDraft(draft: MappingDraft): SvyMappingPayload | null {
  const filters = parseFilterJson(draft.filter_text);
  if (
    !filters.ok ||
    draft.authority === null ||
    draft.survey_code === null ||
    draft.section_code === null ||
    draft.field_code.trim() === '' ||
    draft.source_domain === null ||
    draft.aggregation_method === null ||
    draft.rounding_rule === null
  ) {
    return null;
  }
  return {
    authority: draft.authority,
    survey_code: draft.survey_code,
    section_code: draft.section_code,
    field_code: draft.field_code.trim(),
    source_domain: draft.source_domain,
    source_filter_criteria: filters.value,
    aggregation_method: draft.aggregation_method,
    rounding_rule: draft.rounding_rule,
    sign_multiplier: draft.sign_multiplier,
  };
}

/** Mapping configuration: which source data feeds which field of which survey. System default rules are read-only. */
@Component({
  selector: 'app-svy-mappings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [SvyMappingsStore],
  styleUrl: './statistical-surveys.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.STATSURVEYS_MAPPINGS' | translate"
      [subtitle]="'STATSURVEY.UI.mapping.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('STATSURVEY.UI.error.unknown' | translate)"
      ></nz-alert>
    }

    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        [nzType]="f.type"
        nzShowIcon
        nzCloseable
        [nzMessage]="f.text ?? (f.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }

    <div class="toolbar">
      <a nz-button routerLink="/statistical-surveys">{{
        'STATSURVEY.UI.action.backToList' | translate
      }}</a>
      <label class="field" for="ss-map-authority">
        <span>{{ 'STATSURVEY.UI.field.authority' | translate }}</span>
        <nz-select
          nzId="ss-map-authority"
          nzAllowClear
          [nzPlaceHolder]="'STATSURVEY.UI.filter.all' | translate"
          [ngModel]="authority()"
          (ngModelChange)="onAuthority($event)"
        >
          @for (item of authorities; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'STATSURVEY.V.AUTHORITY.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="ss-map-survey">
        <span>{{ 'STATSURVEY.UI.field.survey' | translate }}</span>
        <nz-select
          nzId="ss-map-survey"
          nzAllowClear
          [nzPlaceHolder]="'STATSURVEY.UI.filter.all' | translate"
          [ngModel]="survey()"
          (ngModelChange)="survey.set($event ?? null); apply()"
        >
          @for (item of surveyOptions(); track item.survey_code) {
            <nz-option
              [nzValue]="item.survey_code"
              [nzLabel]="'STATSURVEY.V.SURVEY.' + item.survey_code | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      <button nz-button nzType="primary" data-test="new-mapping" (click)="openDrawer(null)">
        {{ 'STATSURVEY.UI.mapping.new' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        [nzFrontPagination]="false"
        [nzData]="store.items()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzShowPagination]="(store.meta()?.last_page ?? 1) > 1"
        [nzNoResult]="'STATSURVEY.UI.empty.mappings' | translate"
        (nzPageIndexChange)="goTo($event)"
      >
        <thead>
          <tr>
            <th>{{ 'STATSURVEY.UI.column.survey' | translate }}</th>
            <th>{{ 'STATSURVEY.UI.column.section' | translate }}</th>
            <th>{{ 'STATSURVEY.UI.column.field' | translate }}</th>
            <th>{{ 'STATSURVEY.UI.field.sourceDomain' | translate }}</th>
            <th>{{ 'STATSURVEY.UI.field.aggregation' | translate }}</th>
            <th>{{ 'STATSURVEY.UI.field.rounding' | translate }}</th>
            <th>{{ 'STATSURVEY.UI.field.sign' | translate }}</th>
            <th>{{ 'STATSURVEY.UI.column.origin' | translate }}</th>
            <th>{{ 'STATSURVEY.UI.column.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (rule of table.data; track rule.id) {
            <tr data-test="mapping-row">
              <td>
                <span class="authority-flag" aria-hidden="true">{{ flag(rule.authority) }}</span>
                {{ 'STATSURVEY.V.SURVEY.' + rule.survey_code | translate }}
              </td>
              <td>{{ 'STATSURVEY.SECTION.' + rule.section_code | translate }}</td>
              <td>
                <code>{{ rule.field_code }}</code>
              </td>
              <td>{{ 'STATSURVEY.V.SOURCE_DOMAIN.' + rule.source_domain | translate }}</td>
              <td>{{ 'STATSURVEY.V.AGGREGATION.' + rule.aggregation_method | translate }}</td>
              <td>{{ 'STATSURVEY.V.ROUNDING.' + rule.rounding_rule | translate }}</td>
              <td>{{ rule.sign_multiplier === 1 ? '+1' : '−1' }}</td>
              <td>
                @if (rule.is_system_default) {
                  <nz-tag data-test="system-tag">{{
                    'STATSURVEY.UI.mapping.system' | translate
                  }}</nz-tag>
                } @else {
                  <nz-tag nzColor="blue">{{ 'STATSURVEY.UI.mapping.custom' | translate }}</nz-tag>
                }
              </td>
              <td>
                <div class="row-actions">
                  <button nz-button nzSize="small" data-test="open-rule" (click)="openDrawer(rule)">
                    {{
                      (editable(rule) ? 'STATSURVEY.UI.action.edit' : 'STATSURVEY.UI.action.view')
                        | translate
                    }}
                  </button>
                  @if (editable(rule)) {
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      data-test="delete-rule"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'STATSURVEY.UI.mapping.confirmDelete' | translate"
                      (nzOnConfirm)="remove(rule)"
                    >
                      {{ 'STATSURVEY.UI.action.delete' | translate }}
                    </button>
                  }
                </div>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      [nzTitle]="
        (editing() === null
          ? 'STATSURVEY.UI.mapping.createTitle'
          : readOnly()
            ? 'STATSURVEY.UI.mapping.viewTitle'
            : 'STATSURVEY.UI.mapping.editTitle'
        ) | translate
      "
      nzPlacement="right"
      nzWidth="min(640px, 100vw)"
      [nzFooter]="drawerFooter"
      (nzOnClose)="drawerOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        @if (readOnly()) {
          <nz-alert
            class="feedback"
            data-test="readonly-note"
            nzType="info"
            nzShowIcon
            [nzMessage]="'STATSURVEY.UI.mapping.systemReadOnly' | translate"
          ></nz-alert>
        }
        @if (dialogError(); as f) {
          <nz-alert
            class="feedback"
            data-test="form-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate)"
          ></nz-alert>
        }
        <div class="stack">
          <label class="field" for="ss-mf-authority">
            <span>{{ 'STATSURVEY.UI.field.authority' | translate }}</span>
            <nz-select
              nzId="ss-mf-authority"
              [nzDisabled]="readOnly()"
              [ngModel]="draft().authority"
              (ngModelChange)="patch({ authority: $event, survey_code: null, section_code: null })"
            >
              @for (item of authorities; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'STATSURVEY.V.AUTHORITY.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ss-mf-survey">
            <span>{{ 'STATSURVEY.UI.field.survey' | translate }}</span>
            <nz-select
              nzId="ss-mf-survey"
              [nzDisabled]="readOnly()"
              [ngModel]="draft().survey_code"
              (ngModelChange)="patch({ survey_code: $event, section_code: null })"
            >
              @for (item of formSurveys(); track item.survey_code) {
                <nz-option
                  [nzValue]="item.survey_code"
                  [nzLabel]="'STATSURVEY.V.SURVEY.' + item.survey_code | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ss-mf-section">
            <span>{{ 'STATSURVEY.UI.column.section' | translate }}</span>
            <nz-select
              nzId="ss-mf-section"
              [nzDisabled]="readOnly()"
              [ngModel]="draft().section_code"
              (ngModelChange)="patch({ section_code: $event })"
            >
              @for (code of formSections(); track code) {
                <nz-option
                  [nzValue]="code"
                  [nzLabel]="'STATSURVEY.SECTION.' + code | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ss-mf-field">
            <span>{{ 'STATSURVEY.UI.mapping.fieldCode' | translate }}</span>
            <input
              nz-input
              id="ss-mf-field"
              [disabled]="readOnly()"
              [ngModel]="draft().field_code"
              (ngModelChange)="patch({ field_code: $event })"
            />
          </label>
          <label class="field" for="ss-mf-domain">
            <span>{{ 'STATSURVEY.UI.field.sourceDomain' | translate }}</span>
            <nz-select
              nzId="ss-mf-domain"
              [nzDisabled]="readOnly()"
              [ngModel]="draft().source_domain"
              (ngModelChange)="patch({ source_domain: $event })"
            >
              @for (item of domains; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'STATSURVEY.V.SOURCE_DOMAIN.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ss-mf-aggregation">
            <span>{{ 'STATSURVEY.UI.field.aggregation' | translate }}</span>
            <nz-select
              nzId="ss-mf-aggregation"
              [nzDisabled]="readOnly()"
              [ngModel]="draft().aggregation_method"
              (ngModelChange)="patch({ aggregation_method: $event })"
            >
              @for (item of aggregations; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'STATSURVEY.V.AGGREGATION.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ss-mf-rounding">
            <span>{{ 'STATSURVEY.UI.field.rounding' | translate }}</span>
            <nz-select
              nzId="ss-mf-rounding"
              [nzDisabled]="readOnly()"
              [ngModel]="draft().rounding_rule"
              (ngModelChange)="patch({ rounding_rule: $event })"
            >
              @for (item of roundings; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'STATSURVEY.V.ROUNDING.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ss-mf-sign">
            <span>{{ 'STATSURVEY.UI.field.sign' | translate }}</span>
            <nz-select
              nzId="ss-mf-sign"
              [nzDisabled]="readOnly()"
              [ngModel]="draft().sign_multiplier"
              (ngModelChange)="patch({ sign_multiplier: $event })"
            >
              <nz-option
                [nzValue]="1"
                [nzLabel]="'STATSURVEY.UI.mapping.signPositive' | translate"
              ></nz-option>
              <nz-option
                [nzValue]="-1"
                [nzLabel]="'STATSURVEY.UI.mapping.signNegative' | translate"
              ></nz-option>
            </nz-select>
          </label>
          <label class="field" for="ss-mf-filters">
            <span>{{ 'STATSURVEY.UI.field.filters' | translate }}</span>
            <textarea
              nz-input
              id="ss-mf-filters"
              class="json-input"
              rows="6"
              data-test="filters-input"
              [disabled]="readOnly()"
              [attr.aria-invalid]="filtersInvalid()"
              [ngModel]="draft().filter_text"
              (ngModelChange)="patch({ filter_text: $event })"
            ></textarea>
            <span class="hint">{{ 'STATSURVEY.UI.mapping.filtersHint' | translate }}</span>
            @if (filtersInvalid()) {
              <span class="error" role="alert" data-test="filters-error">{{
                'STATSURVEY.UI.mapping.filtersInvalid' | translate
              }}</span>
            }
          </label>
        </div>
      </ng-container>
    </nz-drawer>

    <ng-template #drawerFooter>
      <div class="row-actions">
        <button nz-button data-test="drawer-cancel" (click)="drawerOpen.set(false)">
          {{ 'STATSURVEY.UI.action.close' | translate }}
        </button>
        @if (!readOnly()) {
          <button
            nz-button
            nzType="primary"
            data-test="drawer-save"
            [disabled]="!valid()"
            [nzLoading]="saving()"
            (click)="save()"
          >
            {{ 'STATSURVEY.UI.action.save' | translate }}
          </button>
        }
      </div>
    </ng-template>
  `,
})
export class SvyMappingsComponent implements OnInit {
  protected readonly store = inject(SvyMappingsStore);
  private readonly catalog = inject(SvyCatalogStore);

  protected readonly authorities = SVY_AUTHORITIES;
  protected readonly domains = SVY_SOURCE_DOMAINS;
  protected readonly aggregations = SVY_AGGREGATIONS;
  protected readonly roundings = SVY_ROUNDING_RULES;
  protected readonly flag = authorityFlag;
  protected readonly editable = isMappingEditable;

  protected readonly authority = signal<SvyAuthority | null>(null);
  protected readonly survey = signal<SvySurveyCode | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly editing = signal<SvyMapping | null>(null);
  protected readonly saving = signal(false);
  protected readonly dialogError = signal<SvyFeedback | null>(null);
  protected readonly feedback = signal<SvyFeedback | null>(null);

  protected readonly surveyOptions = computed(() =>
    surveysOf(this.catalog.catalog(), this.authority()),
  );

  /** The form starts again from the rule (or empty) each time the drawer opens. */
  protected readonly draft = linkedSignal<{ open: boolean; rule: SvyMapping | null }, MappingDraft>(
    {
      source: () => ({ open: this.drawerOpen(), rule: this.editing() }),
      computation: (source) => draftOfMapping(source.rule),
    },
  );

  protected readonly readOnly = computed(() => {
    const rule = this.editing();
    return rule !== null && !isMappingEditable(rule);
  });
  protected readonly formSurveys = computed(() =>
    surveysOf(this.catalog.catalog(), this.draft().authority),
  );
  protected readonly formSections = computed(
    () => surveyOf(this.catalog.catalog(), this.draft().survey_code)?.sections ?? [],
  );
  protected readonly filtersInvalid = computed(() => !parseFilterJson(this.draft().filter_text).ok);
  protected readonly valid = computed(() => payloadOfMappingDraft(this.draft()) !== null);

  async ngOnInit(): Promise<void> {
    await Promise.all([this.catalog.load(), this.apply()]);
  }

  protected apply(): Promise<void> {
    return this.store.load({
      authority: this.authority() ?? '',
      survey_code: this.survey() ?? '',
    });
  }

  protected goTo(page: number): Promise<void> {
    return this.store.load({ page });
  }

  /** A survey of another authority is dropped from the filter. */
  protected onAuthority(authority: SvyAuthority | null): void {
    this.authority.set(authority ?? null);
    const survey = this.survey();
    if (
      survey !== null &&
      authorityOfSurvey(this.catalog.catalog(), survey) !== (authority ?? null)
    ) {
      this.survey.set(null);
    }
    void this.apply();
  }

  protected patch(change: Partial<MappingDraft>): void {
    this.draft.update((current) => ({ ...current, ...change }));
  }

  protected openDrawer(rule: SvyMapping | null): void {
    this.editing.set(rule);
    this.dialogError.set(null);
    this.drawerOpen.set(true);
  }

  protected async save(): Promise<void> {
    const payload = payloadOfMappingDraft(this.draft());
    if (payload === null || this.readOnly()) {
      return;
    }
    this.saving.set(true);
    this.dialogError.set(null);
    const editing = this.editing();
    const outcome =
      editing === null
        ? await this.store.create(payload)
        : await this.store.update(editing.id, payload);
    this.saving.set(false);

    if (outcome.ok) {
      this.drawerOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'STATSURVEY.UI.msg.mappingSaved'));
      return;
    }
    this.dialogError.set(feedbackOf(outcome, 'STATSURVEY.UI.msg.mappingSaved'));
  }

  protected async remove(rule: SvyMapping): Promise<void> {
    const outcome = await this.store.remove(rule.id);
    this.feedback.set(feedbackOf(outcome, 'STATSURVEY.UI.msg.mappingDeleted'));
  }
}
