import { DecimalPipe } from '@angular/common';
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
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import {
  PW_CONSUMABLE_UNITS,
  PW_PARAMETER_KEYS,
  PW_PHOTO_KINDS,
  PwChecklistItem,
  PwConsumableUnit,
  PwInputParameterKey,
  PwParameterKey,
  PwPhotoKind,
  PwReadingsInput,
  PwVisit,
  PwVisitCompletePayload,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { PoolWellnessLookupStore, PoolWellnessVisitsStore } from './pool-wellness.stores';
import {
  blankChecklist,
  blankToNull,
  checklistCodes,
  checklistPayload,
  checklistProgress,
  consumableUnitOf,
  feedbackOf,
  invoiceChannelLabel,
  isAcceptablePhoto,
  localToIso,
  parameterDefinition,
  PW_INPUT_PARAMETER_KEYS,
  PW_PHOTO_MAX_BYTES,
  PwFeedback,
  readAsDataUrl,
  readingsPayload,
  toLocalDateTime,
} from './pool-wellness.util';

/** A consumable line of the form. */
export interface PwConsumableDraft {
  chemical_code: string | null;
  description: string;
  quantity: number | null;
  unit: PwConsumableUnit;
  unit_price: number | null;
  from_van_stock: boolean;
}

export function blankConsumable(): PwConsumableDraft {
  return {
    chemical_code: null,
    description: '',
    quantity: null,
    unit: 'G',
    unit_price: null,
    from_van_stock: false,
  };
}

/** A photo waiting to be sent: the kind, the data URL and the name of the file. */
export interface PwPhotoDraft {
  kind: PwPhotoKind;
  data_url: string;
  name: string;
}

/** What the execution form holds. */
export interface PwExecutionDraft {
  completed_at: string;
  checklist: PwChecklistItem[];
  readings: PwReadingsInput;
  consumables: PwConsumableDraft[];
  van_warehouse_id: string | null;
  photos: PwPhotoDraft[];
  technician_notes: string;
  backwash_performed: boolean;
  water_makeup_m3: number | null;
}

/** The form of a visit: the checklist of its type merged with what the visit stored, and the readings of its chemistry log. */
export function executionDraftOf(
  visit: PwVisit | null,
  codes: readonly string[],
  now: Date = new Date(),
): PwExecutionDraft {
  const readings: PwReadingsInput = {};
  for (const key of PW_INPUT_PARAMETER_KEYS) {
    const value = visit?.chemistry_log?.readings[key];
    if (value !== null && value !== undefined) {
      readings[key] = value;
    }
  }
  return {
    completed_at: toLocalDateTime(now),
    checklist: blankChecklist(codes, visit?.checklist ?? []),
    readings,
    consumables: [],
    van_warehouse_id: null,
    photos: [],
    technician_notes: visit?.technician_notes ?? '',
    backwash_performed: visit?.backwash_performed ?? false,
    water_makeup_m3: visit?.water_makeup_m3 ?? null,
  };
}

/** The consumable lines that are filled in must have a description and a positive quantity. */
export function consumablesAreValid(consumables: readonly PwConsumableDraft[]): boolean {
  return consumables.every(
    (line) => line.description.trim() !== '' && line.quantity !== null && line.quantity > 0,
  );
}

/** Whether a consumable comes from the van stock, which then needs the van warehouse. */
export function needsVanWarehouse(draft: PwExecutionDraft): boolean {
  return draft.consumables.some((line) => line.from_van_stock);
}

/** The completion request of the form; null while a consumable is incomplete or the van warehouse is missing. */
export function completionPayloadOf(draft: PwExecutionDraft): PwVisitCompletePayload | null {
  if (!consumablesAreValid(draft.consumables)) {
    return null;
  }
  if (needsVanWarehouse(draft) && draft.van_warehouse_id === null) {
    return null;
  }
  const readings = readingsPayload(draft.readings);
  const completedAt = localToIso(draft.completed_at);
  const notes = blankToNull(draft.technician_notes);
  return {
    ...(completedAt === null ? {} : { completed_at: completedAt }),
    ...(Object.keys(readings).length > 0 ? { readings } : {}),
    checklist: checklistPayload(draft.checklist),
    consumables: draft.consumables.map((line) => ({
      ...(line.chemical_code === null ? {} : { chemical_code: line.chemical_code }),
      description: line.description.trim(),
      quantity: line.quantity ?? 0,
      unit: line.unit,
      ...(line.unit_price === null ? {} : { unit_price: line.unit_price }),
      from_van_stock: line.from_van_stock,
    })),
    ...(needsVanWarehouse(draft) && draft.van_warehouse_id !== null
      ? { van_warehouse_id: draft.van_warehouse_id }
      : {}),
    ...(draft.photos.length > 0
      ? { photos: draft.photos.map((photo) => ({ kind: photo.kind, data_url: photo.data_url })) }
      : {}),
    ...(notes === null ? {} : { technician_notes: notes }),
    backwash_performed: draft.backwash_performed,
    ...(draft.water_makeup_m3 === null ? {} : { water_makeup_m3: draft.water_makeup_m3 }),
  };
}

/**
 * Execution of a visit in the field: the checklist of the visit type, the water readings, the consumables (from the van stock or
 * to bill), the photos before and after, the backwash and make-up water, and the notes. Completing posts the readings to the
 * register, moves the van stock and answers with the lines to invoice.
 */
@Component({
  selector: 'app-pool-visit-execution-drawer',
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzProgressModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    TranslatePipe,
  ],
  styleUrl: './pool-wellness.scss',
  template: `
    <nz-drawer
      nzPlacement="right"
      [nzWidth]="720"
      [nzVisible]="open()"
      [nzTitle]="'POOL.UI.visit.executeTitle' | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (visit(); as current) {
          <p data-test="execution-visit">
            <strong>{{ current.number }}</strong> · {{ current.installation_name ?? '' }} ·
            {{ 'POOL.V.' + current.visit_type | translate }}
          </p>
        }

        @if (feedback(); as f) {
          <nz-alert
            class="feedback"
            data-test="execution-feedback"
            [nzType]="f.type"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate: f.params)"
          ></nz-alert>
        }

        @if (store.result(); as result) {
          <nz-alert
            class="feedback"
            data-test="completed-banner"
            nzType="success"
            nzShowIcon
            [nzMessage]="'POOL.UI.visit.completed' | translate"
            [nzDescription]="
              'POOL.UI.visit.stockMovements' | translate: { count: result.stock_movements }
            "
          ></nz-alert>
          <h4 class="section-title">{{ 'POOL.UI.visit.billableLines' | translate }}</h4>
          <nz-table
            #lines
            nzSize="small"
            [nzData]="result.billable_lines"
            [nzShowPagination]="false"
            [nzNoResult]="'POOL.UI.empty.billableLines' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'POOL.UI.column.description' | translate }}</th>
                <th>{{ 'POOL.UI.column.quantity' | translate }}</th>
                <th>{{ 'POOL.UI.column.unitPrice' | translate }}</th>
                <th>{{ 'POOL.UI.column.totalNet' | translate }}</th>
                <th>{{ 'POOL.UI.column.channel' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of lines.data; track line.description + line.quantity) {
                <tr data-test="billable-line">
                  <td>{{ line.description }}</td>
                  <td>{{ line.quantity }} {{ line.unit }}</td>
                  <td>
                    {{ line.unit_price === null ? '—' : (line.unit_price | number: '1.2-2') }}
                  </td>
                  <td>{{ line.total_net === null ? '—' : (line.total_net | number: '1.2-2') }}</td>
                  <td>{{ channelLabel(line.invoice_channel) }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
          <div class="toolbar section-title">
            <button
              nz-button
              nzType="primary"
              data-test="open-report"
              (click)="reportRequested.emit()"
            >
              {{ 'POOL.UI.visit.viewReport' | translate }}
            </button>
            <button nz-button (click)="closed.emit()">
              {{ 'POOL.UI.action.close' | translate }}
            </button>
          </div>
        } @else {
          <h4 class="section-title">{{ 'POOL.UI.visit.checklist' | translate }}</h4>
          <nz-progress
            data-test="checklist-progress"
            [nzPercent]="progress().percent"
            nzSize="small"
          ></nz-progress>
          <span class="hint">{{
            'POOL.UI.visit.checklistProgress'
              | translate: { done: progress().done, total: progress().total }
          }}</span>
          @for (item of draft().checklist; track item.code; let index = $index) {
            <div class="checklist-row" data-test="checklist-row">
              <label
                nz-checkbox
                [attr.for]="'pw-step-' + index"
                [nzId]="'pw-step-' + index"
                [ngModel]="item.done"
                (ngModelChange)="setStep(index, { done: $event })"
              >
                {{ 'POOL.STEP.' + item.code | translate }}
              </label>
              <input
                nz-input
                nzSize="small"
                [attr.aria-label]="
                  ('POOL.UI.visit.stepNote' | translate) +
                  ': ' +
                  ('POOL.STEP.' + item.code | translate)
                "
                [placeholder]="'POOL.UI.visit.stepNote' | translate"
                [ngModel]="item.note ?? ''"
                (ngModelChange)="setStep(index, { note: $event })"
              />
            </div>
          } @empty {
            <p class="hint">{{ 'POOL.UI.empty.checklist' | translate }}</p>
          }

          <h4 class="section-title">{{ 'POOL.UI.visit.readings' | translate }}</h4>
          <div class="form-grid">
            @for (key of readingKeys; track key) {
              <label class="field" [attr.for]="'pw-exec-' + key">
                <span>{{ 'POOL.PARAM.' + key | translate }} ({{ unitOf(key) }})</span>
                <nz-input-number
                  [nzId]="'pw-exec-' + key"
                  [nzStep]="0.1"
                  [nzPrecision]="decimalsOf(key)"
                  [ngModel]="draft().readings[key]"
                  (ngModelChange)="setReading(key, $event)"
                ></nz-input-number>
              </label>
            }
          </div>

          <h4 class="section-title">{{ 'POOL.UI.visit.consumables' | translate }}</h4>
          @for (line of draft().consumables; track $index; let index = $index) {
            <div class="consumable-row" data-test="consumable-row">
              <label class="field" [attr.for]="'pw-cons-chem-' + index">
                <span>{{ 'POOL.UI.visit.chemical' | translate }}</span>
                <nz-select
                  nzAllowClear
                  nzShowSearch
                  [nzId]="'pw-cons-chem-' + index"
                  [ngModel]="line.chemical_code"
                  (ngModelChange)="chooseChemical(index, $event ?? null)"
                >
                  @for (chemical of lookup.chemicals(); track chemical.code) {
                    <nz-option
                      [nzValue]="chemical.code"
                      [nzLabel]="'POOL.CHEM.' + chemical.code | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" [attr.for]="'pw-cons-desc-' + index">
                <span>{{ 'POOL.UI.column.description' | translate }} *</span>
                <input
                  nz-input
                  [id]="'pw-cons-desc-' + index"
                  [ngModel]="line.description"
                  (ngModelChange)="setConsumable(index, { description: $event })"
                />
              </label>
              <label class="field" [attr.for]="'pw-cons-qty-' + index">
                <span>{{ 'POOL.UI.column.quantity' | translate }} *</span>
                <nz-input-number
                  [nzId]="'pw-cons-qty-' + index"
                  [nzMin]="0"
                  [nzStep]="1"
                  [ngModel]="line.quantity"
                  (ngModelChange)="setConsumable(index, { quantity: $event })"
                ></nz-input-number>
              </label>
              <label class="field" [attr.for]="'pw-cons-unit-' + index">
                <span>{{ 'POOL.UI.rule.unit' | translate }}</span>
                <nz-select
                  [nzId]="'pw-cons-unit-' + index"
                  [ngModel]="line.unit"
                  (ngModelChange)="setConsumable(index, { unit: $event })"
                >
                  @for (unit of units; track unit) {
                    <nz-option
                      [nzValue]="unit"
                      [nzLabel]="'POOL.UI.unit.' + unit | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" [attr.for]="'pw-cons-price-' + index">
                <span>{{ 'POOL.UI.column.unitPrice' | translate }}</span>
                <nz-input-number
                  [nzId]="'pw-cons-price-' + index"
                  [nzMin]="0"
                  [nzStep]="0.1"
                  [ngModel]="line.unit_price"
                  (ngModelChange)="setConsumable(index, { unit_price: $event })"
                ></nz-input-number>
              </label>
              <label [attr.for]="'pw-cons-van-' + index">
                <nz-switch
                  [nzId]="'pw-cons-van-' + index"
                  data-test="van-stock"
                  [ngModel]="line.from_van_stock"
                  (ngModelChange)="setConsumable(index, { from_van_stock: $event })"
                ></nz-switch>
                {{ 'POOL.UI.visit.fromVanStock' | translate }}
              </label>
              <button
                nz-button
                nzDanger
                nzSize="small"
                [attr.aria-label]="('POOL.UI.action.remove' | translate) + ' ' + (index + 1)"
                (click)="removeConsumable(index)"
              >
                {{ 'POOL.UI.action.remove' | translate }}
              </button>
            </div>
          }
          <button nz-button data-test="add-consumable" (click)="addConsumable()">
            {{ 'POOL.UI.visit.addConsumable' | translate }}
          </button>
          @if (needsVan()) {
            <label class="field section-title" for="pw-exec-van">
              <span>{{ 'POOL.UI.visit.vanWarehouse' | translate }} *</span>
              <nz-select
                nzId="pw-exec-van"
                data-test="van-warehouse"
                [ngModel]="draft().van_warehouse_id"
                (ngModelChange)="patch({ van_warehouse_id: $event ?? null })"
              >
                @for (warehouse of lookup.vanWarehouses(); track warehouse.id) {
                  <nz-option [nzValue]="warehouse.id" [nzLabel]="warehouse.name"></nz-option>
                }
              </nz-select>
              @if (draft().van_warehouse_id === null) {
                <small class="error" data-test="van-required">{{
                  'POOL.UI.visit.vanWarehouseRequired' | translate
                }}</small>
              }
            </label>
          }

          <h4 class="section-title">{{ 'POOL.UI.visit.photos' | translate }}</h4>
          <div class="form-grid">
            @for (kind of photoKinds; track kind) {
              <label class="field" [attr.for]="'pw-photo-' + kind">
                <span>{{ 'POOL.V.' + kind | translate }}</span>
                <input
                  nz-input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  [id]="'pw-photo-' + kind"
                  [attr.data-test]="'photo-input-' + kind"
                  (change)="addPhoto(kind, $event)"
                />
              </label>
            }
          </div>
          <small class="hint">{{
            'POOL.UI.visit.photoHint' | translate: { size: maxPhotoMb }
          }}</small>
          <div class="photo-grid section-title">
            @for (photo of draft().photos; track $index; let index = $index) {
              <figure data-test="photo-preview">
                <img
                  class="photo-preview"
                  [src]="photo.data_url"
                  [alt]="('POOL.V.' + photo.kind | translate) + ' ' + photo.name"
                />
                <figcaption>
                  {{ 'POOL.V.' + photo.kind | translate }}
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    [attr.aria-label]="('POOL.UI.action.remove' | translate) + ' ' + photo.name"
                    (click)="removePhoto(index)"
                  >
                    {{ 'POOL.UI.action.remove' | translate }}
                  </button>
                </figcaption>
              </figure>
            }
          </div>

          <h4 class="section-title">{{ 'POOL.UI.visit.closing' | translate }}</h4>
          <div class="form-grid">
            <label class="field" for="pw-exec-completed-at">
              <span>{{ 'POOL.UI.visit.completedAt' | translate }}</span>
              <input
                nz-input
                id="pw-exec-completed-at"
                type="datetime-local"
                [ngModel]="draft().completed_at"
                (ngModelChange)="patch({ completed_at: $event })"
              />
            </label>
            <label class="field" for="pw-exec-makeup">
              <span>{{ 'POOL.UI.visit.waterMakeup' | translate }}</span>
              <nz-input-number
                nzId="pw-exec-makeup"
                [nzMin]="0"
                [nzStep]="0.5"
                [ngModel]="draft().water_makeup_m3"
                (ngModelChange)="patch({ water_makeup_m3: $event })"
              ></nz-input-number>
            </label>
            <label for="pw-exec-backwash">
              <nz-switch
                nzId="pw-exec-backwash"
                data-test="backwash"
                [ngModel]="draft().backwash_performed"
                (ngModelChange)="patch({ backwash_performed: $event })"
              ></nz-switch>
              {{ 'POOL.UI.visit.backwash' | translate }}
            </label>
          </div>
          <label class="field section-title" for="pw-exec-notes">
            <span>{{ 'POOL.UI.visit.notes' | translate }}</span>
            <textarea
              nz-input
              id="pw-exec-notes"
              rows="3"
              [ngModel]="draft().technician_notes"
              (ngModelChange)="patch({ technician_notes: $event })"
            ></textarea>
          </label>

          <div class="toolbar section-title">
            <button
              nz-button
              nzType="primary"
              data-test="complete-visit"
              [disabled]="payload() === null"
              [nzLoading]="saving()"
              (click)="complete()"
            >
              <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
              {{ 'POOL.UI.visit.complete' | translate }}
            </button>
            <button nz-button (click)="closed.emit()">
              {{ 'POOL.UI.action.cancel' | translate }}
            </button>
          </div>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class PoolVisitExecutionDrawerComponent {
  protected readonly store = inject(PoolWellnessVisitsStore);
  protected readonly lookup = inject(PoolWellnessLookupStore);
  private readonly i18n = inject(TranslateService);

  readonly open = input(false);
  readonly visit = input<PwVisit | null>(null);
  readonly closed = output<void>();
  readonly reportRequested = output<void>();

  protected readonly units = PW_CONSUMABLE_UNITS;
  protected readonly photoKinds = PW_PHOTO_KINDS;
  protected readonly maxPhotoMb = PW_PHOTO_MAX_BYTES / (1024 * 1024);
  /** The readings the technician can take in the field (the combined chlorine is computed by the API). */
  protected readonly readingKeys: readonly PwInputParameterKey[] = PW_PARAMETER_KEYS.filter(
    (key): key is PwInputParameterKey => key !== 'combined_chlorine_mg_l',
  );

  protected readonly draft = signal<PwExecutionDraft>(executionDraftOf(null, []));
  protected readonly saving = signal(false);
  protected readonly feedback = signal<PwFeedback | null>(null);

  protected readonly progress = computed(() => checklistProgress(this.draft().checklist));
  protected readonly payload = computed(() => completionPayloadOf(this.draft()));
  protected readonly needsVan = computed(() => needsVanWarehouse(this.draft()));

  constructor() {
    // The form starts from the visit each time the drawer opens.
    effect(() => {
      const visit = this.visit();
      if (this.open()) {
        untracked(() => {
          this.store.clearResult();
          this.feedback.set(null);
          this.draft.set(
            executionDraftOf(
              visit,
              visit === null ? [] : checklistCodes(this.lookup.checklists(), visit.visit_type),
            ),
          );
        });
      }
    });
  }

  protected channelLabel = invoiceChannelLabel;

  protected unitOf(key: PwParameterKey): string {
    return parameterDefinition(this.lookup.parameters(), key).unit;
  }

  protected decimalsOf(key: PwParameterKey): number {
    return parameterDefinition(this.lookup.parameters(), key).decimals;
  }

  protected patch(change: Partial<PwExecutionDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  protected setStep(index: number, change: Partial<PwChecklistItem>): void {
    this.draft.update((draft) => ({
      ...draft,
      checklist: draft.checklist.map((item, position) =>
        position === index ? { ...item, ...change } : item,
      ),
    }));
  }

  protected setReading(key: PwInputParameterKey, value: number | null): void {
    this.draft.update((draft) => ({ ...draft, readings: { ...draft.readings, [key]: value } }));
  }

  protected addConsumable(): void {
    this.draft.update((draft) => ({
      ...draft,
      consumables: [...draft.consumables, blankConsumable()],
    }));
  }

  protected removeConsumable(index: number): void {
    this.draft.update((draft) => ({
      ...draft,
      consumables: draft.consumables.filter((_, position) => position !== index),
    }));
  }

  protected setConsumable(index: number, change: Partial<PwConsumableDraft>): void {
    this.draft.update((draft) => ({
      ...draft,
      consumables: draft.consumables.map((line, position) =>
        position === index ? { ...line, ...change } : line,
      ),
    }));
  }

  /** A chemical of the catalog names the line and brings its unit when the technician has not typed a description yet. */
  protected chooseChemical(index: number, code: string | null): void {
    const chemical = this.lookup.chemicals().find((item) => item.code === code);
    const current = this.draft().consumables[index];
    this.setConsumable(index, {
      chemical_code: code,
      ...(chemical === undefined
        ? {}
        : {
            unit: consumableUnitOf(chemical.default_unit),
            ...(current.description.trim() === ''
              ? { description: this.i18n.translate(`POOL.CHEM.${chemical.code}`) }
              : {}),
          }),
    });
  }

  /** Reads a photo of the file input: only JPEG, PNG and WebP of at most 3 MB are accepted. */
  protected async addPhoto(kind: PwPhotoKind, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.item(0) ?? null;
    input.value = '';
    if (file === null) {
      return;
    }
    if (!isAcceptablePhoto(file)) {
      this.feedback.set({
        type: 'error',
        key: 'POOL.UI.visit.photoRejected',
        params: { size: this.maxPhotoMb },
        text: null,
      });
      return;
    }
    const data_url = await readAsDataUrl(file);
    this.feedback.set(null);
    this.draft.update((draft) => ({
      ...draft,
      photos: [...draft.photos, { kind, data_url, name: file.name }],
    }));
  }

  protected removePhoto(index: number): void {
    this.draft.update((draft) => ({
      ...draft,
      photos: draft.photos.filter((_, position) => position !== index),
    }));
  }

  protected async complete(): Promise<void> {
    const visit = this.visit();
    const payload = this.payload();
    if (visit === null || payload === null) {
      return;
    }
    this.saving.set(true);
    this.feedback.set(null);
    const outcome = await this.store.complete(visit.id, payload);
    this.saving.set(false);
    if (!outcome.ok) {
      this.feedback.set(feedbackOf(outcome, 'POOL.UI.visit.completed'));
    }
  }
}
