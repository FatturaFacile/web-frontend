import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CUT_GRAIN_DIRECTIONS,
  CutDemandItem,
  CutDemandPayload,
  CutImportSource,
  CutJob,
  ManufacturingApiService,
  SalesApiService,
} from '@core';
import { TranslatePipe } from '@shared';
import {
  blankDemand,
  CutFeedback,
  demandPayload,
  DemandDraft,
  failureOf,
  feedbackOf,
  isDemandValid,
  isLinear,
  parseContour,
} from './cutting.util';

/** A source (production order or quote) picked for the batch import with the lines taken from it. */
export interface ImportBatch {
  type: 'ProductionOrder' | 'Quote';
  id: string;
  label: string;
  lines: CutDemandPayload[];
}

/**
 * Demand of a job: the required pieces in a table (with how many the solution placed), manual entry with angles, grain and a true-shape
 * contour (JSON, `x,y` pairs or a pasted DXF polyline), and the batch import of the cut lines of several production orders (Mod 064) or quotes.
 */
@Component({
  selector: 'app-cutting-demand-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NgTemplateOutlet,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './cutting.scss',
  template: `
    <div class="toolbar">
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="add-piece"
        [disabled]="!editable()"
        (click)="openAdd()"
      >
        {{ 'CUTTING.UI.demand.add' | translate }}
      </button>
      <button
        nz-button
        type="button"
        data-test="import-open"
        [disabled]="!editable()"
        (click)="openImport()"
      >
        {{ 'CUTTING.UI.demand.import' | translate }}
      </button>
      <span class="spacer"></span>
      <span class="hint" data-test="piece-count"
        >{{ 'CUTTING.UI.demand.pieces' | translate }}: {{ allocated() }} / {{ pieces() }}</span
      >
    </div>

    <nz-table
      #table
      [nzData]="items()"
      [nzShowPagination]="false"
      [nzFrontPagination]="false"
      nzSize="small"
    >
      <thead>
        <tr>
          <th>{{ 'CUTTING.UI.field.label' | translate }}</th>
          <th>{{ 'CUTTING.UI.field.quantity' | translate }}</th>
          <th>{{ 'CUTTING.UI.field.length_mm' | translate }}</th>
          @if (!linear()) {
            <th>{{ 'CUTTING.UI.field.width_mm' | translate }}</th>
          }
          <th>{{ 'CUTTING.UI.field.angles' | translate }}</th>
          <th>{{ 'CUTTING.UI.field.grain_direction' | translate }}</th>
          <th>{{ 'CUTTING.UI.field.assembly_position' | translate }}</th>
          <th>{{ 'CUTTING.UI.field.customer_reference' | translate }}</th>
          <th>{{ 'CUTTING.UI.field.source_reference' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (item of table.data; track item.id) {
          <tr data-test="demand-row">
            <td>
              {{ item.label }}
              @if (item.contour_json) {
                <nz-tag nzColor="geekblue">DXF</nz-tag>
              }
            </td>
            <td>
              {{ item.quantity }}
              @if (item.allocated_quantity < item.quantity && solved()) {
                <nz-tag nzColor="red" data-test="short">{{ item.allocated_quantity }}</nz-tag>
              }
            </td>
            <td>{{ item.length_mm }}</td>
            @if (!linear()) {
              <td>{{ item.width_mm }}</td>
            }
            <td>{{ item.left_angle_deg }}° / {{ item.right_angle_deg }}°</td>
            <td>{{ 'CUTTING.V.' + item.grain_direction | translate }}</td>
            <td>{{ item.assembly_position }}</td>
            <td>{{ item.customer_reference }}</td>
            <td>{{ item.source_reference }}</td>
            <td>
              <button
                nz-button
                nzSize="small"
                nzDanger
                type="button"
                data-test="remove-item"
                [disabled]="!editable()"
                nz-popconfirm
                [nzPopconfirmTitle]="'CUTTING.UI.confirm.delete' | translate"
                (nzOnConfirm)="removed.emit(item.id)"
              >
                {{ 'CUTTING.UI.action.delete' | translate }}
              </button>
            </td>
          </tr>
        } @empty {
          <tr>
            <td [attr.colspan]="linear() ? 9 : 10" class="hint">
              {{ 'CUTTING.UI.demand.empty' | translate }}
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      [nzVisible]="addOpen()"
      [nzTitle]="'CUTTING.UI.demand.add' | translate"
      [nzOkText]="'CUTTING.UI.action.save' | translate"
      [nzCancelText]="'CUTTING.UI.action.cancel' | translate"
      [nzOkDisabled]="!draftValid() || busy()"
      [nzOkLoading]="busy()"
      (nzOnOk)="saveManual()"
      (nzOnCancel)="addOpen.set(false)"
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
        <ng-container *ngTemplateOutlet="lineForm"></ng-container>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="importOpen()"
      [nzTitle]="'CUTTING.UI.demand.import' | translate"
      [nzOkText]="'CUTTING.UI.demand.import_do' | translate"
      [nzCancelText]="'CUTTING.UI.action.cancel' | translate"
      [nzOkDisabled]="batches().length === 0 || busy()"
      [nzOkLoading]="busy()"
      nzWidth="720px"
      (nzOnOk)="doImport()"
      (nzOnCancel)="importOpen.set(false)"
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
          <label class="field" for="cut-src-type">
            <span>{{ 'CUTTING.UI.demand.source_type' | translate }}</span>
            <nz-select
              nzId="cut-src-type"
              data-test="source-type"
              [ngModel]="sourceType()"
              (ngModelChange)="pickType($event)"
            >
              <nz-option
                nzValue="ProductionOrder"
                [nzLabel]="'CUTTING.V.ProductionOrder' | translate"
              ></nz-option>
              <nz-option nzValue="Quote" [nzLabel]="'CUTTING.V.Quote' | translate"></nz-option>
            </nz-select>
          </label>
          <label class="field" for="cut-src-id">
            <span>{{ 'CUTTING.UI.demand.source' | translate }}</span>
            <nz-select
              nzShowSearch
              nzId="cut-src-id"
              data-test="source-id"
              [ngModel]="sourceId()"
              (ngModelChange)="sourceId.set($event)"
            >
              @for (source of sources(); track source.id) {
                <nz-option [nzValue]="source.id" [nzLabel]="source.label"></nz-option>
              }
            </nz-select>
          </label>
        </div>
        <h4 class="section-title">{{ 'CUTTING.UI.demand.line' | translate }}</h4>
        <ng-container *ngTemplateOutlet="lineForm"></ng-container>
        <button
          nz-button
          type="button"
          data-test="add-line"
          [disabled]="!draftValid() || sourceId() === null"
          (click)="addLine()"
        >
          {{ 'CUTTING.UI.demand.add_line' | translate }}
        </button>

        <nz-table
          #batchTable
          [nzData]="batches()"
          [nzShowPagination]="false"
          [nzFrontPagination]="false"
          nzSize="small"
        >
          <thead>
            <tr>
              <th>{{ 'CUTTING.UI.demand.source' | translate }}</th>
              <th>{{ 'CUTTING.UI.demand.lines' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (batch of batchTable.data; track batch.id) {
              <tr data-test="batch-row">
                <td>{{ 'CUTTING.V.' + batch.type | translate }} {{ batch.label }}</td>
                <td>{{ batch.lines.length }}</td>
                <td>
                  <button nz-button nzSize="small" type="button" (click)="dropBatch(batch.id)">
                    {{ 'CUTTING.UI.action.delete' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </ng-container>
    </nz-modal>

    <ng-template #lineForm>
      <div class="form-grid">
        <label class="field wide" for="cut-d-label">
          <span>{{ 'CUTTING.UI.field.label' | translate }}</span>
          <input
            nz-input
            id="cut-d-label"
            [ngModel]="draft().label"
            (ngModelChange)="patch({ label: $event })"
          />
        </label>
        <label class="field" for="cut-d-qty">
          <span>{{ 'CUTTING.UI.field.quantity' | translate }} *</span>
          <nz-input-number
            nzId="cut-d-qty"
            data-test="draft-quantity"
            [nzMin]="1"
            [ngModel]="draft().quantity"
            (ngModelChange)="patch({ quantity: $event ?? 1 })"
          ></nz-input-number>
        </label>
        <label class="field" for="cut-d-length">
          <span>{{ 'CUTTING.UI.field.length_mm' | translate }} *</span>
          <nz-input-number
            nzId="cut-d-length"
            data-test="draft-length"
            [nzMin]="0"
            [ngModel]="draft().length_mm"
            (ngModelChange)="patch({ length_mm: $event })"
          ></nz-input-number>
        </label>
        <label class="field" for="cut-d-width">
          <span>{{ 'CUTTING.UI.field.width_mm' | translate }}</span>
          <nz-input-number
            nzId="cut-d-width"
            data-test="draft-width"
            [nzMin]="0"
            [ngModel]="draft().width_mm"
            (ngModelChange)="patch({ width_mm: $event })"
          ></nz-input-number>
        </label>
        @if (linear()) {
          <label class="field" for="cut-d-left">
            <span>{{ 'CUTTING.UI.field.left_angle_deg' | translate }}</span>
            <nz-input-number
              nzId="cut-d-left"
              data-test="draft-left"
              [nzMin]="10"
              [nzMax]="170"
              [ngModel]="draft().left_angle_deg"
              (ngModelChange)="patch({ left_angle_deg: $event ?? 90 })"
            ></nz-input-number>
          </label>
          <label class="field" for="cut-d-right">
            <span>{{ 'CUTTING.UI.field.right_angle_deg' | translate }}</span>
            <nz-input-number
              nzId="cut-d-right"
              data-test="draft-right"
              [nzMin]="10"
              [nzMax]="170"
              [ngModel]="draft().right_angle_deg"
              (ngModelChange)="patch({ right_angle_deg: $event ?? 90 })"
            ></nz-input-number>
          </label>
        } @else {
          <label class="field" for="cut-d-grain">
            <span>{{ 'CUTTING.UI.field.grain_direction' | translate }}</span>
            <nz-select
              nzId="cut-d-grain"
              [ngModel]="draft().grain_direction"
              (ngModelChange)="patch({ grain_direction: $event })"
            >
              @for (grain of grains; track grain) {
                <nz-option
                  [nzValue]="grain"
                  [nzLabel]="'CUTTING.V.' + grain | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
        }
        <label class="field" for="cut-d-assembly">
          <span>{{ 'CUTTING.UI.field.assembly_position' | translate }}</span>
          <input
            nz-input
            id="cut-d-assembly"
            [ngModel]="draft().assembly_position"
            (ngModelChange)="patch({ assembly_position: $event })"
          />
        </label>
        <label class="field" for="cut-d-customer">
          <span>{{ 'CUTTING.UI.field.customer_reference' | translate }}</span>
          <input
            nz-input
            id="cut-d-customer"
            [ngModel]="draft().customer_reference"
            (ngModelChange)="patch({ customer_reference: $event })"
          />
        </label>
        @if (trueShape()) {
          <label class="field wide" for="cut-d-contour">
            <span>{{ 'CUTTING.UI.field.contour' | translate }}</span>
            <textarea
              nz-input
              id="cut-d-contour"
              rows="4"
              data-test="draft-contour"
              [ngModel]="draft().contour_text"
              (ngModelChange)="patch({ contour_text: $event })"
            ></textarea>
            <small class="hint"
              >{{ 'CUTTING.UI.field.contour_hint' | translate }} ({{ contourPoints() }})</small
            >
          </label>
        }
      </div>
    </ng-template>
  `,
})
export class CuttingDemandPanelComponent {
  private readonly manufacturing = inject(ManufacturingApiService);
  private readonly sales = inject(SalesApiService);

  readonly job = input.required<CutJob>();
  readonly items = input<readonly CutDemandItem[]>([]);
  readonly editable = input<boolean>(true);
  readonly busy = input<boolean>(false);

  readonly added = output<CutDemandPayload[]>();
  readonly imported = output<CutImportSource[]>();
  readonly removed = output<string>();

  protected readonly grains = CUT_GRAIN_DIRECTIONS;
  protected readonly addOpen = signal(false);
  protected readonly importOpen = signal(false);
  protected readonly draft = signal<DemandDraft>(blankDemand());
  protected readonly dialogError = signal<CutFeedback | null>(null);
  protected readonly sourceType = signal<'ProductionOrder' | 'Quote'>('ProductionOrder');
  protected readonly sourceId = signal<string | null>(null);
  protected readonly sources = signal<{ id: string; label: string }[]>([]);
  protected readonly batches = signal<ImportBatch[]>([]);

  protected readonly linear = computed(() => isLinear(this.job().optimization_type));
  protected readonly trueShape = computed(() => this.job().optimization_type === '2D_TrueShapeDxf');
  protected readonly solved = computed(() => this.job().status !== 'Draft');
  protected readonly pieces = computed(() =>
    this.items().reduce((sum, item) => sum + item.quantity, 0),
  );
  protected readonly allocated = computed(() =>
    this.items().reduce((sum, item) => sum + item.allocated_quantity, 0),
  );
  protected readonly draftValid = computed(() => isDemandValid(this.draft()));
  protected readonly contourPoints = computed(() => parseContour(this.draft().contour_text).length);

  protected patch(change: Partial<DemandDraft>): void {
    this.draft.update((current) => ({ ...current, ...change }));
  }

  protected openAdd(): void {
    this.draft.set(blankDemand());
    this.dialogError.set(null);
    this.addOpen.set(true);
  }

  protected saveManual(): void {
    this.added.emit([demandPayload(this.draft())]);
    this.addOpen.set(false);
  }

  protected async openImport(): Promise<void> {
    this.draft.set(blankDemand());
    this.batches.set([]);
    this.dialogError.set(null);
    this.importOpen.set(true);
    await this.loadSources();
  }

  protected async pickType(type: 'ProductionOrder' | 'Quote'): Promise<void> {
    this.sourceType.set(type);
    this.sourceId.set(null);
    await this.loadSources();
  }

  /** The production orders or quotes the lines can come from. */
  private async loadSources(): Promise<void> {
    try {
      if (this.sourceType() === 'ProductionOrder') {
        const page = await firstValueFrom(this.manufacturing.getProductionOrders({ per_page: 50 }));
        this.sources.set(page.data.map((order) => ({ id: order.id, label: order.order_number })));
      } else {
        const page = await firstValueFrom(this.sales.getQuotes({ per_page: 50 }));
        this.sources.set(page.data.map((quote) => ({ id: quote.id, label: quote.quote_number })));
      }
    } catch (error) {
      this.sources.set([]);
      this.dialogError.set(feedbackOf(failureOf(error), ''));
    }
  }

  protected addLine(): void {
    const id = this.sourceId();
    if (id === null) {
      return;
    }
    const label = this.sources().find((source) => source.id === id)?.label ?? id;
    const line = demandPayload(this.draft());

    this.batches.update((batches) => {
      const existing = batches.find((batch) => batch.id === id && batch.type === this.sourceType());
      return existing
        ? batches.map((batch) =>
            batch === existing ? { ...batch, lines: [...batch.lines, line] } : batch,
          )
        : [...batches, { type: this.sourceType(), id, label, lines: [line] }];
    });
    this.draft.set(blankDemand());
  }

  protected dropBatch(id: string): void {
    this.batches.update((batches) => batches.filter((batch) => batch.id !== id));
  }

  protected doImport(): void {
    this.imported.emit(this.batches().map(({ type, id, lines }) => ({ type, id, lines })));
    this.importOpen.set(false);
  }
}
