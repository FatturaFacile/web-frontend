import { Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { GoodsReceivingApiService } from '@data-access/goods-receiving/goods-receiving-api.service';
import {
  GR_QUALITY_OUTCOMES,
  GrLine,
  GrLocationOption,
  GrQualityOutcome,
  QualityResolutionPayload,
} from '@domain/goods-receiving/goods-receiving.models';
import { TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { formatQuantity, outcomeKey } from './goods-receiving.labels';

/** Quality resolution of a quarantined line: approve to stock, downgrade to another bin, or reject for return. */
@Component({
  selector: 'app-gr-quality-resolution-modal',
  imports: [
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzRadioModule,
    NzSelectModule,
    TranslatePipe,
  ],
  template: `
    <nz-modal
      [nzVisible]="line() !== null"
      [nzTitle]="'GR.QUALITY_MODAL.TITLE' | translate"
      [nzFooter]="footer"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        @if (line(); as current) {
          <p data-testid="resolution-line">
            {{ current.item_sku }} {{ current.description }} -
            {{ 'GR.QUALITY_MODAL.QUARANTINED' | translate }}: <strong>{{ quantityText(current.quarantined_quantity) }}</strong>
          </p>
        }
        <nz-radio-group [ngModel]="outcome()" (ngModelChange)="outcome.set($event)" nzId="gr-resolution-outcome">
          @for (value of outcomes; track value) {
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label nz-radio [nzValue]="value">{{ outcomeLabel(value) | translate }}</label>
          }
        </nz-radio-group>

        <div class="field">
          <label for="gr-resolution-qty">{{ 'GR.QUALITY_MODAL.QUANTITY' | translate }}</label>
          <nz-input-number
            nzId="gr-resolution-qty"
            [nzMin]="0"
            [nzMax]="maxQuantity()"
            [ngModel]="quantity()"
            (ngModelChange)="quantity.set($event ?? 0)"
          />
        </div>

        @if (outcome() === 'downgrade') {
          <div class="field">
            <label for="gr-resolution-location">{{ 'GR.QUALITY_MODAL.DESTINATION' | translate }}</label>
            <nz-select
              nzId="gr-resolution-location"
              nzShowSearch
              [nzPlaceHolder]="'GR.QUALITY_MODAL.DESTINATION_PLACEHOLDER' | translate"
              [ngModel]="destination()"
              (ngModelChange)="destination.set($event)"
            >
              @for (location of locations(); track location.id) {
                <nz-option [nzValue]="location.id" [nzLabel]="location.code" />
              }
            </nz-select>
          </div>
        }

        <div class="field">
          <label for="gr-resolution-notes">{{ 'GR.QUALITY_MODAL.NOTES' | translate }}</label>
          <textarea nz-input id="gr-resolution-notes" rows="3" [ngModel]="notes()" (ngModelChange)="notes.set($event)"></textarea>
        </div>
      </ng-container>
    </nz-modal>
    <ng-template #footer>
      <button nz-button type="button" (click)="closed.emit()">{{ 'GR.ACTION.CLOSE' | translate }}</button>
      <button
        nz-button
        nzType="primary"
        type="button"
        [disabled]="!valid() || saving()"
        (click)="submit()"
        data-testid="resolution-submit"
      >
        {{ 'GR.QUALITY_MODAL.CONFIRM' | translate }}
      </button>
    </ng-template>
  `,
  styles: `
    .field {
      margin-top: 16px;
    }
    .field label {
      display: block;
      margin-bottom: 4px;
    }
    nz-select {
      width: 100%;
    }
  `,
})
export class GrQualityResolutionModalComponent {
  private readonly api = inject(GoodsReceivingApiService);
  private readonly destroyRef = inject(DestroyRef);

  /** The quarantined line to resolve; the modal is open while there is one. */
  readonly line = input<GrLine | null>(null);
  readonly warehouseId = input<string | null>(null);
  readonly saving = input(false);
  readonly resolved = output<QualityResolutionPayload>();
  readonly closed = output<void>();

  protected readonly outcomes = GR_QUALITY_OUTCOMES;
  protected readonly outcomeLabel = outcomeKey;
  protected readonly quantityText = formatQuantity;

  protected readonly outcome = signal<GrQualityOutcome>('approve');
  protected readonly quantity = signal(0);
  protected readonly destination = signal<string | null>(null);
  protected readonly notes = signal('');
  protected readonly locations = signal<GrLocationOption[]>([]);

  protected readonly maxQuantity = computed(() => this.line()?.quarantined_quantity ?? 0);
  protected readonly valid = computed(() => {
    const quantity = this.quantity();
    const quantityOk = quantity > 0 && quantity <= this.maxQuantity();
    const destinationOk = this.outcome() !== 'downgrade' || this.destination() !== null;
    return quantityOk && destinationOk;
  });

  constructor() {
    // A new line starts from the whole quarantined quantity and an approval.
    effect(() => {
      const current = this.line();
      untracked(() => {
        this.outcome.set('approve');
        this.quantity.set(current?.quarantined_quantity ?? 0);
        this.destination.set(null);
        this.notes.set('');
      });
    });
    effect(() => {
      const warehouse = this.warehouseId();
      if (!warehouse) {
        return;
      }
      untracked(() => {
        this.api
          .locations(warehouse)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({ next: (locations) => this.locations.set(locations), error: () => this.locations.set([]) });
      });
    });
  }

  submit(): void {
    if (!this.valid()) {
      return;
    }
    const notes = this.notes().trim();
    this.resolved.emit({
      outcome: this.outcome(),
      quantity: this.quantity(),
      ...(this.outcome() === 'downgrade' ? { destination_location_id: this.destination() } : {}),
      ...(notes !== '' ? { notes } : {}),
    });
  }
}
