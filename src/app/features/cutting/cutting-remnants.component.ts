import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CUT_REMNANT_STATUSES,
  CUT_STOCK_KINDS,
  CutDefectZone,
  CutRemnantLot,
  CutRemnantPayload,
  CutRemnantStatus,
  CutStockKind,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CuttingDefectEditorComponent } from './cutting-defect-editor.component';
import { CuttingLookupStore, CuttingRemnantsStore } from './cutting.stores';
import {
  blankToNull,
  CutFeedback,
  feedbackOf,
  groupByLocation,
  remnantMeasure,
  remnantStatusColor,
  toNumber,
} from './cutting.util';

/** Editable copy of a remnant lot. */
export interface RemnantDraft {
  id: string | null;
  barcode: string;
  kind: CutStockKind;
  material: string;
  alloy: string;
  length_mm: number | null;
  width_mm: number | null;
  thickness_mm: number | null;
  finish: string;
  color: string;
  location: string;
  unit_cost: number | null;
  status: CutRemnantStatus;
}

export function draftOfRemnant(lot: CutRemnantLot | null): RemnantDraft {
  return {
    id: lot?.id ?? null,
    barcode: lot?.barcode ?? '',
    kind: lot?.kind ?? 'LINEAR',
    material: lot?.material ?? '',
    alloy: lot?.alloy ?? '',
    length_mm: lot?.length_mm ?? null,
    width_mm: lot?.width_mm ?? null,
    thickness_mm: lot?.thickness_mm ?? null,
    finish: lot?.finish ?? '',
    color: lot?.color ?? '',
    location: lot?.location ?? '',
    unit_cost: lot?.unit_cost ?? null,
    status: lot?.status ?? 'Available',
  };
}

export function remnantPayload(draft: RemnantDraft): CutRemnantPayload {
  const create = draft.id === null;
  return {
    ...(create ? { barcode: blankToNull(draft.barcode) } : {}),
    kind: draft.kind,
    material: draft.material.trim(),
    alloy: blankToNull(draft.alloy),
    length_mm: toNumber(draft.length_mm),
    width_mm: draft.width_mm === null ? null : toNumber(draft.width_mm),
    thickness_mm: draft.thickness_mm === null ? null : toNumber(draft.thickness_mm),
    finish: blankToNull(draft.finish),
    color: blankToNull(draft.color),
    location: blankToNull(draft.location),
    unit_cost: draft.unit_cost === null ? null : toNumber(draft.unit_cost),
    ...(create ? {} : { status: draft.status }),
  };
}

/**
 * Rack manager of the reusable remnants (Reststücke): a searchable, filterable table and a visual rack view grouped by location, with barcode
 * badges, dimensions, valuation and status, plus the interactive defect zone editor for slabs of wood, marble and glass.
 */
@Component({
  selector: 'app-cutting-remnants',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CuttingDefectEditorComponent,
    CurrencyPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [CuttingRemnantsStore],
  styleUrl: './cutting.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.CUTTING_REMNANTS' | translate"
      [subtitle]="'CUTTING.UI.remnants.subtitle' | translate"
    >
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-remnant"
        (click)="openEdit(null)"
      >
        {{ 'CUTTING.UI.remnants.new' | translate }}
      </button>
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('CUTTING.UI.error.unknown' | translate)"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.text ?? (f.key | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field grow" for="cut-r-search">
        <span>{{ 'CUTTING.UI.filter.search' | translate }}</span>
        <input
          nz-input
          id="cut-r-search"
          data-test="search"
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          (keydown.enter)="reload()"
        />
      </label>
      <label class="field" for="cut-r-status">
        <span>{{ 'CUTTING.UI.column.status' | translate }}</span>
        <nz-select
          nzAllowClear
          nzId="cut-r-status"
          [nzPlaceHolder]="'CUTTING.UI.filter.all' | translate"
          [ngModel]="status()"
          (ngModelChange)="status.set($event ?? null); reload()"
        >
          @for (value of statuses; track value) {
            <nz-option [nzValue]="value" [nzLabel]="'CUTTING.V.' + value | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="cut-r-kind">
        <span>{{ 'CUTTING.UI.field.kind' | translate }}</span>
        <nz-select
          nzAllowClear
          nzId="cut-r-kind"
          [nzPlaceHolder]="'CUTTING.UI.filter.all' | translate"
          [ngModel]="kind()"
          (ngModelChange)="kind.set($event ?? null); reload()"
        >
          @for (value of kinds; track value) {
            <nz-option [nzValue]="value" [nzLabel]="'CUTTING.V.' + value | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="cut-r-location">
        <span>{{ 'CUTTING.UI.field.location' | translate }}</span>
        <input
          nz-input
          id="cut-r-location"
          [ngModel]="location()"
          (ngModelChange)="location.set($event)"
          (keydown.enter)="reload()"
        />
      </label>
      <label class="field" for="cut-r-min">
        <span>{{ 'CUTTING.UI.filter.min_length' | translate }}</span>
        <nz-input-number
          nzId="cut-r-min"
          [nzMin]="0"
          [ngModel]="minLength()"
          (ngModelChange)="minLength.set($event)"
        ></nz-input-number>
      </label>
      <button nz-button type="button" data-test="search-go" (click)="reload()">
        {{ 'CUTTING.UI.action.search' | translate }}
      </button>
    </div>

    <p class="hint" data-test="summary">
      {{ 'CUTTING.UI.remnants.available' | translate }}: {{ store.available().length }} ·
      {{ 'CUTTING.UI.remnants.value' | translate }}:
      {{ store.totalValue() | currency: 'EUR' : 'symbol' : '1.2-2' }}
    </p>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-tabs>
        <nz-tab [nzTitle]="'CUTTING.UI.tab.table' | translate">
          <nz-table
            #table
            [nzData]="store.items()"
            [nzShowPagination]="false"
            [nzFrontPagination]="false"
            nzSize="small"
          >
            <thead>
              <tr>
                <th>{{ 'CUTTING.UI.column.barcode' | translate }}</th>
                <th>{{ 'CUTTING.UI.field.kind' | translate }}</th>
                <th>{{ 'CUTTING.UI.field.material' | translate }}</th>
                <th>{{ 'CUTTING.UI.column.dimensions' | translate }}</th>
                <th>{{ 'CUTTING.UI.field.location' | translate }}</th>
                <th>{{ 'CUTTING.UI.column.value' | translate }}</th>
                <th>{{ 'CUTTING.UI.column.status' | translate }}</th>
                <th>{{ 'CUTTING.UI.column.defects' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (lot of table.data; track lot.id) {
                <tr data-test="remnant-row">
                  <td>
                    <code>{{ lot.barcode }}</code>
                  </td>
                  <td>{{ 'CUTTING.V.' + lot.kind | translate }}</td>
                  <td>
                    {{ lot.material }}
                    @if (lot.alloy) {
                      {{ lot.alloy }}
                    }
                  </td>
                  <td>{{ measure(lot) }} mm</td>
                  <td>{{ lot.location }}</td>
                  <td>{{ lot.unit_cost | currency: 'EUR' : 'symbol' : '1.2-2' }}</td>
                  <td>
                    <nz-tag [nzColor]="statusColor(lot.status)">{{
                      'CUTTING.V.' + lot.status | translate
                    }}</nz-tag>
                  </td>
                  <td>{{ lot.defect_zones.length }}</td>
                  <td>
                    @if (isOpen(lot)) {
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        data-test="edit-remnant"
                        (click)="openEdit(lot)"
                      >
                        {{ 'CUTTING.UI.action.edit' | translate }}
                      </button>
                      @if (lot.kind === 'SHEET') {
                        <button
                          nz-button
                          nzSize="small"
                          type="button"
                          data-test="edit-defects"
                          (click)="openDefects(lot)"
                        >
                          {{ 'CUTTING.UI.defect.edit' | translate }}
                        </button>
                      }
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        type="button"
                        data-test="remove-remnant"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'CUTTING.UI.confirm.delete' | translate"
                        (nzOnConfirm)="remove(lot)"
                      >
                        {{ 'CUTTING.UI.action.delete' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="9" class="hint">{{ 'CUTTING.UI.remnants.empty' | translate }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'CUTTING.UI.tab.rack' | translate">
          <div class="rack" data-test="rack">
            @for (slot of rack(); track slot[0]) {
              <section class="rack-slot" data-test="rack-slot">
                <h4>
                  {{ slot[0] || ('CUTTING.UI.remnants.no_location' | translate) }} ({{
                    slot[1].length
                  }})
                </h4>
                @for (lot of slot[1]; track lot.id) {
                  <div class="lot">
                    <code>{{ lot.barcode }}</code>
                    <span>{{ measure(lot) }} mm</span>
                    <nz-tag [nzColor]="statusColor(lot.status)">{{
                      'CUTTING.V.' + lot.status | translate
                    }}</nz-tag>
                    @if (lot.defect_zones.length > 0) {
                      <nz-tag nzColor="orange"
                        >{{ lot.defect_zones.length }}
                        {{ 'CUTTING.UI.defect.zones' | translate }}</nz-tag
                      >
                    }
                  </div>
                }
              </section>
            }
          </div>
        </nz-tab>
      </nz-tabs>
    </nz-spin>

    <nz-modal
      [nzVisible]="editOpen()"
      [nzTitle]="
        (draft().id === null ? 'CUTTING.UI.remnants.new' : 'CUTTING.UI.remnants.edit') | translate
      "
      [nzOkText]="'CUTTING.UI.action.save' | translate"
      [nzCancelText]="'CUTTING.UI.action.cancel' | translate"
      [nzOkDisabled]="!draftValid() || saving()"
      [nzOkLoading]="saving()"
      (nzOnOk)="save()"
      (nzOnCancel)="editOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as f) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate)"
          ></nz-alert>
        }
        <div class="form-grid">
          @if (draft().id === null) {
            <label class="field wide" for="cut-rem-barcode">
              <span>{{ 'CUTTING.UI.column.barcode' | translate }}</span>
              <input
                nz-input
                id="cut-rem-barcode"
                [placeholder]="'CUTTING.UI.remnants.barcode_auto' | translate"
                [ngModel]="draft().barcode"
                (ngModelChange)="patch({ barcode: $event })"
              />
            </label>
          }
          <label class="field" for="cut-rem-kind">
            <span>{{ 'CUTTING.UI.field.kind' | translate }}</span>
            <nz-select
              nzId="cut-rem-kind"
              [ngModel]="draft().kind"
              (ngModelChange)="patch({ kind: $event })"
            >
              @for (value of kinds; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'CUTTING.V.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="cut-rem-material">
            <span>{{ 'CUTTING.UI.field.material' | translate }} *</span>
            <input
              nz-input
              id="cut-rem-material"
              data-test="rem-material"
              list="cut-rem-materials"
              [ngModel]="draft().material"
              (ngModelChange)="patch({ material: $event })"
            />
            <datalist id="cut-rem-materials">
              @for (material of lookup.materials(); track material) {
                <option [value]="material"></option>
              }
            </datalist>
          </label>
          <label class="field" for="cut-rem-alloy">
            <span>{{ 'CUTTING.UI.field.alloy' | translate }}</span>
            <input
              nz-input
              id="cut-rem-alloy"
              [ngModel]="draft().alloy"
              (ngModelChange)="patch({ alloy: $event })"
            />
          </label>
          <label class="field" for="cut-rem-length">
            <span>{{ 'CUTTING.UI.field.length_mm' | translate }} *</span>
            <nz-input-number
              nzId="cut-rem-length"
              data-test="rem-length"
              [nzMin]="0"
              [ngModel]="draft().length_mm"
              (ngModelChange)="patch({ length_mm: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="cut-rem-width">
            <span>{{ 'CUTTING.UI.field.width_mm' | translate }}</span>
            <nz-input-number
              nzId="cut-rem-width"
              [nzMin]="0"
              [ngModel]="draft().width_mm"
              (ngModelChange)="patch({ width_mm: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="cut-rem-thickness">
            <span>{{ 'CUTTING.UI.field.thickness_mm' | translate }}</span>
            <nz-input-number
              nzId="cut-rem-thickness"
              [nzMin]="0"
              [ngModel]="draft().thickness_mm"
              (ngModelChange)="patch({ thickness_mm: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="cut-rem-finish">
            <span>{{ 'CUTTING.UI.field.finish' | translate }}</span>
            <input
              nz-input
              id="cut-rem-finish"
              [ngModel]="draft().finish"
              (ngModelChange)="patch({ finish: $event })"
            />
          </label>
          <label class="field" for="cut-rem-color">
            <span>{{ 'CUTTING.UI.field.color' | translate }}</span>
            <input
              nz-input
              id="cut-rem-color"
              [ngModel]="draft().color"
              (ngModelChange)="patch({ color: $event })"
            />
          </label>
          <label class="field" for="cut-rem-location">
            <span>{{ 'CUTTING.UI.field.location' | translate }}</span>
            <input
              nz-input
              id="cut-rem-location"
              [ngModel]="draft().location"
              (ngModelChange)="patch({ location: $event })"
            />
          </label>
          <label class="field" for="cut-rem-cost">
            <span>{{ 'CUTTING.UI.column.value' | translate }}</span>
            <nz-input-number
              nzId="cut-rem-cost"
              [nzMin]="0"
              [ngModel]="draft().unit_cost"
              (ngModelChange)="patch({ unit_cost: $event })"
            ></nz-input-number>
          </label>
          @if (draft().id !== null) {
            <label class="field" for="cut-rem-status">
              <span>{{ 'CUTTING.UI.column.status' | translate }}</span>
              <nz-select
                nzId="cut-rem-status"
                [ngModel]="draft().status"
                (ngModelChange)="patch({ status: $event })"
              >
                <nz-option
                  nzValue="Available"
                  [nzLabel]="'CUTTING.V.Available' | translate"
                ></nz-option>
                <nz-option
                  nzValue="Scrapped"
                  [nzLabel]="'CUTTING.V.Scrapped' | translate"
                ></nz-option>
              </nz-select>
            </label>
          }
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="defectLot() !== null"
      [nzTitle]="'CUTTING.UI.defect.edit' | translate"
      [nzFooter]="null"
      nzWidth="760px"
      (nzOnCancel)="defectLot.set(null)"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as f) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate)"
          ></nz-alert>
        }
        @if (defectLot(); as lot) {
          <app-cutting-defect-editor
            [lot]="lot"
            [busy]="saving()"
            (saved)="saveDefects(lot, $event)"
          ></app-cutting-defect-editor>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class CuttingRemnantsComponent implements OnInit {
  protected readonly store = inject(CuttingRemnantsStore);
  protected readonly lookup = inject(CuttingLookupStore);

  protected readonly statuses = CUT_REMNANT_STATUSES;
  protected readonly kinds = CUT_STOCK_KINDS;
  protected readonly search = signal('');
  protected readonly status = signal<CutRemnantStatus | null>(null);
  protected readonly kind = signal<CutStockKind | null>(null);
  protected readonly location = signal('');
  protected readonly minLength = signal<number | null>(null);
  protected readonly editOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly draft = signal<RemnantDraft>(draftOfRemnant(null));
  protected readonly defectLot = signal<CutRemnantLot | null>(null);
  protected readonly feedback = signal<CutFeedback | null>(null);
  protected readonly dialogError = signal<CutFeedback | null>(null);

  protected readonly rack = computed(() => [...groupByLocation(this.store.items()).entries()]);
  protected readonly draftValid = computed(
    () => this.draft().material.trim() !== '' && toNumber(this.draft().length_mm) > 0,
  );

  protected readonly measure = remnantMeasure;
  protected readonly statusColor = remnantStatusColor;
  protected readonly isOpen = (lot: CutRemnantLot): boolean =>
    lot.status === 'Available' || lot.status === 'Scrapped';

  ngOnInit(): void {
    void this.lookup.load();
    void this.reload();
  }

  protected reload(): Promise<void> {
    return this.store.load({
      search: this.search().trim() || undefined,
      status: this.status() ?? undefined,
      kind: this.kind() ?? undefined,
      location: this.location().trim() || undefined,
      min_length: this.minLength() ?? undefined,
    });
  }

  protected patch(change: Partial<RemnantDraft>): void {
    this.draft.update((current) => ({ ...current, ...change }));
  }

  protected openEdit(lot: CutRemnantLot | null): void {
    this.draft.set(draftOfRemnant(lot));
    this.dialogError.set(null);
    this.editOpen.set(true);
  }

  protected openDefects(lot: CutRemnantLot): void {
    this.dialogError.set(null);
    this.defectLot.set(lot);
  }

  protected async save(): Promise<void> {
    const draft = this.draft();
    this.saving.set(true);
    const outcome = await this.store.save(remnantPayload(draft), draft.id);
    this.saving.set(false);

    if (!outcome.ok) {
      this.dialogError.set(feedbackOf(outcome, ''));
      return;
    }
    this.editOpen.set(false);
    this.feedback.set(feedbackOf(outcome, 'CUTTING.UI.remnants.saved'));
  }

  protected async saveDefects(lot: CutRemnantLot, zones: CutDefectZone[]): Promise<void> {
    this.saving.set(true);
    const outcome = await this.store.saveDefects(lot.id, zones);
    this.saving.set(false);

    if (!outcome.ok) {
      this.dialogError.set(feedbackOf(outcome, ''));
      return;
    }
    this.defectLot.set(null);
    this.feedback.set(feedbackOf(outcome, 'CUTTING.UI.defect.saved'));
  }

  protected async remove(lot: CutRemnantLot): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.remove(lot.id), 'CUTTING.UI.remnants.deleted'));
  }
}
