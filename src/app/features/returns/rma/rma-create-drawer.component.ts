import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzUploadFile, NzUploadModule } from 'ng-zorro-antd/upload';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { ReturnsLookupsService } from '../returns-lookups.service';
import { apiErrorText } from '../returns.util';
import { RmaApiService } from './rma-api.service';
import { RMA_CHANNELS, RMA_REASONS, RmaAuthorization, RmaChannel, RmaCreateLine, RmaReason, RmaSource, RmaSourceLine, RmaSourceType } from './rma.models';

interface LineDraft {
  source: RmaSourceLine;
  selected: boolean;
  quantity: number;
  reason: RmaReason;
  lot: string;
  serial: string;
}

/**
 * Create RMA wizard: pick the customer and the original invoice, order or POS receipt, load the returnable lines with their remaining quantity,
 * choose reason, lot or serial per line and attach evidence photos.
 */
@Component({
  selector: 'app-rma-create-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzStepsModule,
    NzTableModule,
    NzTagModule,
    NzUploadModule,
  ],
  template: `
    <nz-drawer [nzVisible]="visible()" [nzWidth]="900" [nzTitle]="'RMA_ENGINE.WIZARD_TITLE' | translate" (nzOnClose)="closed.emit()">
      <ng-container *nzDrawerContent>
        <nz-steps nzSize="small" [nzCurrent]="step()">
          <nz-step [nzTitle]="'RMA_ENGINE.WIZARD_STEP_SOURCE' | translate"></nz-step>
          <nz-step [nzTitle]="'RMA_ENGINE.WIZARD_STEP_LINES' | translate"></nz-step>
          <nz-step [nzTitle]="'RMA_ENGINE.WIZARD_STEP_EVIDENCE' | translate"></nz-step>
        </nz-steps>

        @switch (step()) {
          @case (0) {
            <div class="form-grid">
              <label>
                {{ 'RMA_ENGINE.CUSTOMER' | translate }}
                <nz-select nzShowSearch nzAllowClear [ngModel]="customerId()" (ngModelChange)="customerId.set($event)" (nzOnSearch)="lookups.searchCustomers($event)" [nzPlaceHolder]="'RMA_ENGINE.CUSTOMER' | translate">
                  @for (customer of lookups.customers(); track customer.id) {
                    <nz-option [nzValue]="customer.id" [nzLabel]="customer.label"></nz-option>
                  }
                </nz-select>
              </label>
              <label>
                {{ 'RMA_ENGINE.CHANNEL' | translate }}
                <nz-select [ngModel]="channel()" (ngModelChange)="channel.set($event)">
                  @for (value of channels; track value) {
                    <nz-option [nzValue]="value" [nzLabel]="'RMA_ENGINE.CHANNEL_' + value.toUpperCase() | translate"></nz-option>
                  }
                </nz-select>
              </label>
              <label>
                {{ 'RMA_ENGINE.SOURCE_TYPE' | translate }}
                <nz-select nzAllowClear [ngModel]="sourceType()" (ngModelChange)="sourceType.set($event)">
                  <nz-option nzValue="invoice" [nzLabel]="'RMA_ENGINE.SOURCE_INVOICE' | translate"></nz-option>
                  <nz-option nzValue="sales_order" [nzLabel]="'RMA_ENGINE.SOURCE_SALES_ORDER' | translate"></nz-option>
                  <nz-option nzValue="pos_sale" [nzLabel]="'RMA_ENGINE.SOURCE_POS_SALE' | translate"></nz-option>
                </nz-select>
              </label>
              <label>
                {{ 'RMA_ENGINE.SEARCH_SOURCE' | translate }}
                <input nz-input [ngModel]="search()" (ngModelChange)="search.set($event)" (keyup.enter)="loadSources()" />
              </label>
            </div>
            <button nz-button nzType="primary" [nzLoading]="loading()" (click)="loadSources()">{{ 'RMA_ENGINE.LOAD_SOURCES' | translate }}</button>

            <nz-table class="sources" [nzData]="sources()" nzSize="small" [nzShowPagination]="false">
              <tbody>
                @for (source of sources(); track source.id) {
                  <tr [class.selected]="selectedSource()?.id === source.id" (click)="pick(source)">
                    <td>{{ 'RMA_ENGINE.SOURCE_' + source.type.toUpperCase() | translate }} {{ source.number }}</td>
                    <td>{{ source.date }}</td>
                    <td><nz-tag [nzColor]="source.fiscal_country === 'CH' ? 'red' : 'green'">{{ source.fiscal_country }}</nz-tag></td>
                    <td>
                      <nz-tag [nzColor]="source.within_window ? 'green' : 'orange'">{{ (source.within_window ? 'RMA_ENGINE.WITHIN_WINDOW' : 'RMA_ENGINE.WINDOW_EXPIRED') | translate }}</nz-tag>
                    </td>
                  </tr>
                } @empty {
                  <tr><td class="muted">{{ 'RMA_ENGINE.NO_SOURCES' | translate }}</td></tr>
                }
              </tbody>
            </nz-table>
          }
          @case (1) {
            @if (selectedSource(); as source) {
              <p class="muted">
                {{ source.number }} · {{ 'RMA_ENGINE.DAYS_SINCE_SALE' | translate }}: {{ source.days_since_sale }} · {{ 'RMA_ENGINE.WARRANTY_UNTIL' | translate }}: {{ source.warranty_ends_on }}
              </p>
              @if (!source.within_window) {
                <nz-alert nzType="warning" nzShowIcon [nzMessage]="'RMA_ENGINE.WINDOW_EXPIRED' | translate"></nz-alert>
                <label for="rma-override-window" nzId="rma-override-window" nz-checkbox [ngModel]="override()" (ngModelChange)="override.set($event)">{{ 'RMA_ENGINE.OVERRIDE_WINDOW' | translate }}</label>
              }
            }
            <nz-table [nzData]="drafts()" nzSize="small" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th></th>
                  <th>{{ 'RMA_ENGINE.PRODUCT' | translate }}</th>
                  <th class="num">{{ 'RMA_ENGINE.QTY_SOLD' | translate }}</th>
                  <th class="num">{{ 'RMA_ENGINE.QTY_RETURNED' | translate }}</th>
                  <th class="num">{{ 'RMA_ENGINE.QTY_AVAILABLE' | translate }}</th>
                  <th>{{ 'RMA_ENGINE.QTY_REQUESTED' | translate }}</th>
                  <th>{{ 'RMA_ENGINE.REASON' | translate }}</th>
                  <th>{{ 'RMA_ENGINE.LOT' | translate }}</th>
                  <th>{{ 'RMA_ENGINE.SERIAL' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (draft of drafts(); track draft.source.source_line_id; let index = $index) {
                  <tr>
                    <td><label [attr.for]="'rma-line-' + index" [nzId]="'rma-line-' + index" nz-checkbox [ngModel]="draft.selected" (ngModelChange)="patch(index, { selected: $event })" [nzDisabled]="+draft.source.quantity_available <= 0"></label></td>
                    <td>{{ draft.source.description }}</td>
                    <td class="num">{{ draft.source.quantity_sold }}</td>
                    <td class="num">{{ draft.source.quantity_returned }}</td>
                    <td class="num">{{ draft.source.quantity_available }}</td>
                    <td><nz-input-number [nzMin]="0" [nzMax]="+draft.source.quantity_available" [ngModel]="draft.quantity" (ngModelChange)="patch(index, { quantity: $event ?? 0 })" /></td>
                    <td>
                      <nz-select style="width: 190px" [ngModel]="draft.reason" (ngModelChange)="patch(index, { reason: $event })">
                        @for (value of reasons; track value) {
                          <nz-option [nzValue]="value" [nzLabel]="'RMA_ENGINE.REASON_' + value.toUpperCase() | translate"></nz-option>
                        }
                      </nz-select>
                    </td>
                    <td><input nz-input style="width: 110px" [ngModel]="draft.lot" (ngModelChange)="patch(index, { lot: $event })" /></td>
                    <td><input nz-input style="width: 110px" [ngModel]="draft.serial" (ngModelChange)="patch(index, { serial: $event })" /></td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
          @default {
            <nz-upload [nzBeforeUpload]="collect" [nzFileList]="files()" nzListType="picture" nzAccept="image/*" [nzMultiple]="true" (nzChange)="noop()">
              <button nz-button>{{ 'RMA_ENGINE.UPLOAD_PHOTOS' | translate }}</button>
            </nz-upload>
            <label class="notes">
              {{ 'RMA_ENGINE.NOTES' | translate }}
              <textarea nz-input rows="4" [ngModel]="notes()" (ngModelChange)="notes.set($event)"></textarea>
            </label>
          }
        }

        <div class="footer">
          <button nz-button (click)="closed.emit()">{{ 'RMA_ENGINE.CANCEL' | translate }}</button>
          @if (step() > 0) {
            <button nz-button (click)="step.set(step() - 1)">{{ 'RMA_ENGINE.BACK' | translate }}</button>
          }
          @if (step() < 2) {
            <button nz-button nzType="primary" [disabled]="!canAdvance()" (click)="step.set(step() + 1)">{{ 'RMA_ENGINE.NEXT' | translate }}</button>
          } @else {
            <button nz-button nzType="primary" [nzLoading]="loading()" [disabled]="!canCreate()" (click)="create()">{{ 'RMA_ENGINE.CREATE' | translate }}</button>
          }
        </div>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .form-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin: 16px 0;
    }
    .form-grid label,
    .notes {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .notes {
      margin-top: 16px;
    }
    .sources {
      margin-top: 16px;
    }
    .selected {
      background: var(--primary-1, #e6f4ff);
    }
    tr {
      cursor: default;
    }
    .num {
      text-align: right;
    }
    .muted {
      color: var(--text-secondary);
      font-size: 13px;
    }
    .footer {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 24px;
    }
  `,
})
export class RmaCreateDrawerComponent {
  private readonly api = inject(RmaApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  protected readonly lookups = inject(ReturnsLookupsService);

  readonly visible = input(false);
  readonly closed = output<void>();
  readonly created = output<RmaAuthorization>();

  protected readonly channels = RMA_CHANNELS;
  protected readonly reasons = RMA_REASONS;
  protected readonly step = signal(0);
  protected readonly loading = signal(false);
  protected readonly customerId = signal<string | null>(null);
  protected readonly channel = signal<RmaChannel>('b2b_call');
  protected readonly sourceType = signal<RmaSourceType | null>(null);
  protected readonly search = signal('');
  protected readonly sources = signal<RmaSource[]>([]);
  protected readonly selectedSource = signal<RmaSource | null>(null);
  protected readonly drafts = signal<LineDraft[]>([]);
  protected readonly override = signal(false);
  protected readonly notes = signal('');
  protected readonly files = signal<NzUploadFile[]>([]);
  protected readonly canAdvance = computed(() => (this.step() === 0 ? this.selectedSource() !== null : this.chosen().length > 0));
  protected readonly canCreate = computed(() => this.customerId() !== null && this.chosen().length > 0);

  protected readonly collect = (file: NzUploadFile): boolean => {
    this.files.update((current) => [...current, file]);
    return false;
  };

  constructor() {
    effect(() => {
      if (this.visible()) {
        this.reset();
        this.lookups.searchCustomers();
      }
    });
  }

  protected noop(): void {
    // The files are kept by `collect`; nothing is uploaded until the return is created.
  }

  protected loadSources(): void {
    this.loading.set(true);
    this.selectedSource.set(null);
    this.api.getSources(this.customerId(), this.sourceType(), this.search().trim() === '' ? null : this.search().trim()).subscribe({
      next: (response) => {
        this.loading.set(false);
        this.sources.set(response.data);
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected pick(source: RmaSource): void {
    this.selectedSource.set(source);
    this.override.set(false);
    this.drafts.set(
      source.lines.map((line) => ({
        source: line,
        selected: false,
        quantity: Math.min(1, +line.quantity_available),
        reason: 'defective' as RmaReason,
        lot: '',
        serial: '',
      })),
    );

    if (this.customerId() === null && source.customer_id !== null) {
      this.customerId.set(source.customer_id);
    }
  }

  protected patch(index: number, change: Partial<LineDraft>): void {
    this.drafts.update((current) => current.map((draft, position) => (position === index ? { ...draft, ...change } : draft)));
  }

  protected create(): void {
    const source = this.selectedSource();
    const customer = this.customerId();

    if (source === null || customer === null) {
      return;
    }

    this.loading.set(true);
    const submit = (photos: RmaCreateLine['photo_attachments']): void => {
      this.api
        .createRma({
          customer_id: customer,
          return_channel: this.channel(),
          source_type: source.type,
          source_id: source.id,
          notes: this.notes().trim() === '' ? null : this.notes().trim(),
          override_window: this.override(),
          lines: this.chosen().map((draft) => ({
            source_line_id: draft.source.source_line_id,
            requested_qty: draft.quantity,
            return_reason_code: draft.reason,
            lot_number: draft.lot === '' ? null : draft.lot,
            serial_number: draft.serial === '' ? null : draft.serial,
            photo_attachments: photos,
          })),
        })
        .subscribe({
          next: (response) => {
            this.loading.set(false);
            this.message.success(this.translate.instant('RMA_ENGINE.CREATED_OK'));
            this.created.emit(response.data);
          },
          error: (error: unknown) => this.fail(error),
        });
    };

    const files = this.files() as unknown as File[];

    if (files.length === 0) {
      submit([]);
      return;
    }

    this.api.uploadPhotos(files, 'customer').subscribe({ next: (response) => submit(response.data), error: (error: unknown) => this.fail(error) });
  }

  private chosen(): LineDraft[] {
    return this.drafts().filter((draft) => draft.selected && draft.quantity > 0);
  }

  private reset(): void {
    this.step.set(0);
    this.sources.set([]);
    this.selectedSource.set(null);
    this.drafts.set([]);
    this.files.set([]);
    this.notes.set('');
    this.customerId.set(null);
    this.override.set(false);
  }

  private fail(error: unknown): void {
    this.loading.set(false);
    this.message.error(apiErrorText(error) ?? this.translate.instant('RMA_ENGINE.ACTION_ERROR'));
  }
}
