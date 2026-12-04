import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { EamCatalogService, EamEnumPipe } from './eam-catalog.service';
import { EamAssetSelectComponent } from './eam-selects.component';
import { EamTPipe, EamTranslationService } from './eam-translation.service';
import {
  EAM_JURISDICTIONS,
  EAM_OUTCOMES,
  EamInspectionPayload,
  EamInspectionSchedule,
  EamJurisdiction,
  EamOutcome,
  EamRegisterEntry,
} from './eam.models';
import { EamSafetyStore } from './eam.stores';
import { blankToNull, checklistResults, isoDateOrNull, parseDay } from './eam.util';

/** Draft of the manual inspection modal. */
export interface InspectionDraft {
  assetId: string | null;
  jurisdiction: EamJurisdiction;
  inspectionType: string;
  outcome: EamOutcome | null;
  templateCode: string | null;
  results: Record<string, boolean>;
  nextDate: Date | null;
  inspectorName: string;
  inspectorBody: string;
  notes: string;
}

export function isInspectionValid(draft: InspectionDraft): boolean {
  return (
    draft.assetId !== null &&
    draft.inspectionType.trim() !== '' &&
    draft.outcome !== null &&
    draft.inspectorName.trim() !== '' &&
    draft.inspectorBody.trim() !== ''
  );
}

export function inspectionPayload(draft: InspectionDraft): EamInspectionPayload {
  const next = isoDateOrNull(draft.nextDate);
  const notes = blankToNull(draft.notes);

  return {
    asset_id: draft.assetId as string,
    jurisdiction: draft.jurisdiction,
    inspection_type: draft.inspectionType.trim(),
    outcome: draft.outcome as EamOutcome,
    inspector_name: draft.inspectorName.trim(),
    inspector_license_or_body: draft.inspectorBody.trim(),
    ...(draft.templateCode !== null
      ? { checklist_template_code: draft.templateCode, checklist_results: draft.results }
      : {}),
    ...(next !== null ? { next_mandatory_inspection_date: next } : {}),
    ...(notes !== null ? { notes } : {}),
  };
}

/** Manual recording of an inspection in the signed register (the API signs and hashes the entry). */
@Component({
  selector: 'app-eam-inspection-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EamAssetSelectComponent,
    EamEnumPipe,
    EamTPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
  ],
  styleUrl: './eam.scss',
  template: `
    <nz-modal
      nzWidth="720px"
      [nzVisible]="visible()"
      [nzTitle]="'EAM.UI.record_inspection_title' | eamT"
      [nzFooter]="footerTpl"
      (nzOnCancel)="visible.set(false)"
    >
      <ng-container *nzModalContent>
        @if (error(); as text) {
          <nz-alert
            class="feedback"
            data-test="inspection-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="text"
          ></nz-alert>
        }
        <div class="form-grid" data-test="inspection-form">
          <div class="field wide">
            <span>{{ 'EAM.UI.col_asset' | eamT }}</span>
            <app-eam-asset-select
              testId="inspection-asset"
              [allowClear]="false"
              [value]="draft().assetId"
              (valueChange)="patch({ assetId: $event })"
            />
          </div>
          <label class="field">
            <span>{{ 'EAM.UI.jurisdiction' | eamT }}</span>
            <nz-select
              data-test="inspection-jurisdiction"
              [ngModel]="draft().jurisdiction"
              (ngModelChange)="patch({ jurisdiction: $event, templateCode: null, results: {} })"
            >
              @for (value of jurisdictions; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="value | eamEnum: 'jurisdiction'"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.inspection_type' | eamT }}</span>
            <input
              nz-input
              data-test="inspection-type"
              [ngModel]="draft().inspectionType"
              (ngModelChange)="patch({ inspectionType: $event })"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.col_outcome' | eamT }}</span>
            <nz-select
              data-test="inspection-outcome"
              [ngModel]="draft().outcome"
              (ngModelChange)="patch({ outcome: $event })"
            >
              @for (value of outcomes; track value) {
                <nz-option [nzValue]="value" [nzLabel]="value | eamEnum: 'outcome'"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.next_inspection_date' | eamT }}</span>
            <nz-date-picker
              [ngModel]="draft().nextDate"
              (ngModelChange)="patch({ nextDate: $event })"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.inspector_name' | eamT }}</span>
            <input
              nz-input
              data-test="inspection-inspector"
              [ngModel]="draft().inspectorName"
              (ngModelChange)="patch({ inspectorName: $event })"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.inspector_body' | eamT }}</span>
            <input
              nz-input
              data-test="inspection-body"
              [ngModel]="draft().inspectorBody"
              (ngModelChange)="patch({ inspectorBody: $event })"
            />
          </label>
          <label class="field wide">
            <span>{{ 'EAM.UI.checklist_template' | eamT }}</span>
            <nz-select
              nzAllowClear
              data-test="inspection-template"
              [nzPlaceHolder]="'EAM.UI.select_placeholder' | eamT"
              [ngModel]="draft().templateCode"
              (ngModelChange)="applyTemplate($event)"
            >
              @for (template of templates(); track template.code) {
                <nz-option [nzValue]="template.code" [nzLabel]="template.title"></nz-option>
              }
            </nz-select>
          </label>
          @if (templateSteps().length > 0) {
            <div class="field wide" data-test="inspection-steps">
              @for (step of templateSteps(); track step.step) {
                <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                <label
                  nz-checkbox
                  [ngModel]="draft().results[step.step.toString()] === true"
                  (ngModelChange)="setResult(step.step, $event)"
                  >{{ step.step }}. {{ step.text }}</label
                >
              }
            </div>
          }
          <label class="field wide">
            <span>{{ 'EAM.UI.notes' | eamT }}</span>
            <textarea
              nz-input
              rows="2"
              [ngModel]="draft().notes"
              (ngModelChange)="patch({ notes: $event })"
            ></textarea>
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <ng-template #footerTpl>
      <button nz-button type="button" (click)="visible.set(false)">
        {{ 'EAM.UI.cancel' | eamT }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="inspection-save"
        [disabled]="!valid()"
        [nzLoading]="busy()"
        (click)="submit()"
      >
        {{ 'EAM.UI.sign_and_record' | eamT }}
      </button>
    </ng-template>
  `,
})
export class EamInspectionFormComponent {
  private readonly store = inject(EamSafetyStore);
  private readonly catalog = inject(EamCatalogService);
  private readonly texts = inject(EamTranslationService);

  readonly visible = model(false);
  readonly recorded = output<EamRegisterEntry>();

  protected readonly jurisdictions = EAM_JURISDICTIONS;
  protected readonly outcomes: readonly EamOutcome[] = EAM_OUTCOMES;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly draft = signal<InspectionDraft>(this.emptyDraft());

  protected readonly valid = computed(() => isInspectionValid(this.draft()));
  protected readonly templates = computed(() =>
    this.catalog.templatesFor('inspection', this.draft().jurisdiction),
  );
  protected readonly templateSteps = computed(
    () =>
      this.templates().find((template) => template.code === this.draft().templateCode)?.steps ?? [],
  );

  constructor() {
    effect(() => {
      if (this.visible()) {
        untracked(() => {
          this.draft.set(this.emptyDraft());
          this.error.set(null);
        });
      }
    });
  }

  protected patch(change: Partial<InspectionDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  protected applyTemplate(code: string | null): void {
    const steps = this.templates().find((template) => template.code === code)?.steps ?? [];
    this.patch({ templateCode: code, results: checklistResults(steps) });
  }

  protected setResult(step: number, checked: boolean): void {
    this.draft.update((draft) => ({
      ...draft,
      results: { ...draft.results, [String(step)]: checked },
    }));
  }

  protected async submit(): Promise<void> {
    if (!this.valid()) {
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    const outcome = await this.store.recordInspection(inspectionPayload(this.draft()));
    this.busy.set(false);

    if (outcome.ok && outcome.value !== null) {
      this.visible.set(false);
      this.recorded.emit(outcome.value);
    } else {
      this.error.set(outcome.problem?.detail ?? this.texts.t('EAM.UI.save_error'));
    }
  }

  private emptyDraft(): InspectionDraft {
    return {
      assetId: null,
      jurisdiction: this.store.jurisdiction(),
      inspectionType: '',
      outcome: null,
      templateCode: null,
      results: {},
      nextDate: null,
      inspectorName: '',
      inspectorBody: '',
      notes: '',
    };
  }
}

/** Create / edit of the inspection schedule of an asset (regulation, body, interval in months). */
@Component({
  selector: 'app-eam-schedule-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EamAssetSelectComponent,
    EamEnumPipe,
    EamTPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSwitchModule,
  ],
  styleUrl: './eam.scss',
  template: `
    <nz-modal
      nzWidth="640px"
      [nzVisible]="visible()"
      [nzTitle]="(schedule() ? 'EAM.UI.edit_schedule' : 'EAM.UI.new_schedule') | eamT"
      [nzFooter]="footerTpl"
      (nzOnCancel)="visible.set(false)"
    >
      <ng-container *nzModalContent>
        @if (error(); as text) {
          <nz-alert
            class="feedback"
            data-test="schedule-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="text"
          ></nz-alert>
        }
        <div class="form-grid" data-test="schedule-form">
          <div class="field wide">
            <span>{{ 'EAM.UI.col_asset' | eamT }}</span>
            <app-eam-asset-select
              testId="schedule-asset"
              [allowClear]="false"
              [value]="assetId()"
              (valueChange)="assetId.set($event)"
            />
          </div>
          <label class="field">
            <span>{{ 'EAM.UI.jurisdiction' | eamT }}</span>
            <nz-select
              data-test="schedule-jurisdiction"
              [ngModel]="jurisdiction()"
              (ngModelChange)="jurisdiction.set($event)"
            >
              @for (value of jurisdictions; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="value | eamEnum: 'jurisdiction'"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.inspection_type' | eamT }}</span>
            <input
              nz-input
              data-test="schedule-type"
              [ngModel]="inspectionType()"
              (ngModelChange)="inspectionType.set($event)"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.regulation_reference' | eamT }}</span>
            <input nz-input [ngModel]="regulation()" (ngModelChange)="regulation.set($event)" />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.inspecting_body' | eamT }}</span>
            <input nz-input [ngModel]="body()" (ngModelChange)="body.set($event)" />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.interval_months' | eamT }}</span>
            <nz-input-number
              style="width: 100%"
              data-test="schedule-interval"
              [nzMin]="1"
              [ngModel]="interval()"
              (ngModelChange)="interval.set($event)"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.last_inspected_on' | eamT }}</span>
            <nz-date-picker
              [ngModel]="lastInspected()"
              (ngModelChange)="lastInspected.set($event)"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.col_active' | eamT }}</span>
            <nz-switch [ngModel]="active()" (ngModelChange)="active.set($event)" />
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <ng-template #footerTpl>
      <button nz-button type="button" (click)="visible.set(false)">
        {{ 'EAM.UI.cancel' | eamT }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="schedule-save"
        [disabled]="!valid()"
        [nzLoading]="busy()"
        (click)="submit()"
      >
        {{ 'EAM.UI.save' | eamT }}
      </button>
    </ng-template>
  `,
})
export class EamScheduleFormComponent {
  private readonly store = inject(EamSafetyStore);
  private readonly texts = inject(EamTranslationService);

  readonly visible = model(false);
  readonly schedule = input<EamInspectionSchedule | null>(null);
  readonly saved = output<EamInspectionSchedule>();

  protected readonly jurisdictions = EAM_JURISDICTIONS;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly assetId = signal<string | null>(null);
  protected readonly jurisdiction = signal<EamJurisdiction>('CH_SUVA');
  protected readonly inspectionType = signal('');
  protected readonly regulation = signal('');
  protected readonly body = signal('');
  protected readonly interval = signal<number | null>(12);
  protected readonly lastInspected = signal<Date | null>(null);
  protected readonly active = signal(true);

  protected readonly valid = computed(
    () =>
      this.assetId() !== null && this.inspectionType().trim() !== '' && (this.interval() ?? 0) > 0,
  );

  constructor() {
    effect(() => {
      if (this.visible()) {
        untracked(() => this.reset());
      }
    });
  }

  protected async submit(): Promise<void> {
    const assetId = this.assetId();
    const interval = this.interval();
    if (assetId === null || interval === null) {
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    const outcome = await this.store.saveSchedule(
      {
        asset_id: assetId,
        jurisdiction: this.jurisdiction(),
        inspection_type: this.inspectionType().trim(),
        regulation_reference: blankToNull(this.regulation()),
        inspecting_body: blankToNull(this.body()),
        interval_months: interval,
        last_inspected_on: isoDateOrNull(this.lastInspected()),
        is_active: this.active(),
      },
      this.schedule()?.id ?? null,
    );
    this.busy.set(false);

    if (outcome.ok && outcome.value !== null) {
      this.visible.set(false);
      this.saved.emit(outcome.value);
    } else {
      this.error.set(outcome.problem?.detail ?? this.texts.t('EAM.UI.save_error'));
    }
  }

  private reset(): void {
    const schedule = this.schedule();
    this.error.set(null);
    this.assetId.set(schedule?.asset_id ?? null);
    this.jurisdiction.set(schedule?.jurisdiction ?? this.store.jurisdiction());
    this.inspectionType.set(schedule?.inspection_type ?? '');
    this.regulation.set(schedule?.regulation_reference ?? '');
    this.body.set(schedule?.inspecting_body ?? '');
    this.interval.set(schedule?.interval_months ?? 12);
    this.lastInspected.set(
      schedule?.last_inspected_on ? parseDay(schedule.last_inspected_on) : null,
    );
    this.active.set(schedule?.is_active ?? true);
  }
}
