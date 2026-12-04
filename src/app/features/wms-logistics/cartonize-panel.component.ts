import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import { WlCartonPlan, WmsLogisticsApiService } from '@core';
import { TranslatePipe } from '@shared';
import { failure, WpFeedback } from '../wms-picking/wms-picking.util';
import { dimensions, fillColor, itemsText } from './wms-logistics.util';

/**
 * Automatic cartonization inside the packing workbench: proposes the parcels of what is left to pack (carton type and content
 * of each, with its fill and weight), warns about items that fit no carton or have no dimensions, and creates the parcels
 * with one click. The packer can still change every parcel afterwards.
 */
@Component({
  selector: 'app-cartonize-panel',
  imports: [FormsModule, NzAlertModule, NzButtonModule, NzSwitchModule, NzTableModule, NzTagModule, TranslatePipe],
  template: `
    <section class="carton-panel" data-test="carton-panel">
      <div class="carton-actions">
        <button
          nz-button
          nzSize="large"
          data-test="carton-propose"
          [nzLoading]="busy()"
          (click)="propose()"
        >
          <i class="fa-solid fa-box-open" aria-hidden="true"></i>
          {{ 'WMSLOG.UI.carton.propose' | translate }}
        </button>
        @if (plan() !== null) {
          <label class="carton-replace" for="carton-replace">
            <nz-switch nzId="carton-replace" [ngModel]="replaceOpen()" (ngModelChange)="replaceOpen.set($event); propose()"></nz-switch>
            <span>{{ 'WMSLOG.UI.carton.replaceOpen' | translate }}</span>
          </label>
        }
      </div>

      @if (feedback(); as f) {
        <nz-alert
          class="carton-feedback"
          data-test="carton-panel-feedback"
          role="alert"
          [nzType]="f.type"
          nzShowIcon
          [nzMessage]="f.text ?? (f.key | translate: f.params)"
        ></nz-alert>
      }

      @if (plan(); as proposal) {
        <div class="carton-plan" data-test="carton-plan">
          <h3>{{ 'WMSLOG.UI.carton.title' | translate }}</h3>
          <p class="hint">
            {{ 'WMSLOG.UI.carton.summary' | translate: { parcels: proposal.summary.parcel_count, weight: proposal.summary.gross_weight_kg } }}
          </p>

          @if (proposal.missing_dimensions.length > 0) {
            <nz-alert
              nzType="warning"
              nzShowIcon
              data-test="carton-missing"
              [nzMessage]="'WMSLOG.UI.carton.missingDimensions' | translate: { skus: proposal.missing_dimensions.join(', ') }"
            ></nz-alert>
          }

          @if (proposal.unpackable.length > 0) {
            <nz-alert
              nzType="error"
              nzShowIcon
              data-test="carton-unpackable"
              [nzMessage]="'WMSLOG.UI.carton.unpackable' | translate"
              [nzDescription]="unpackable"
            ></nz-alert>
            <ng-template #unpackable>
              <ul class="plain-list">
                @for (row of proposal.unpackable; track row.sales_order_line_id) {
                  <li>
                    {{ row.sku }} ×{{ row.quantity }} ·
                    {{ 'WMSLOG.UI.carton.reason.' + row.reason | translate }}
                  </li>
                }
              </ul>
            </ng-template>
          }

          <nz-table nzSize="small" [nzData]="proposal.parcels" [nzShowPagination]="false" data-test="carton-parcels">
            <thead>
              <tr>
                <th>#</th>
                <th>{{ 'WMSLOG.UI.carton.carton' | translate }}</th>
                <th>{{ 'WMSLOG.UI.column.dimensions' | translate }}</th>
                <th>{{ 'WMSLOG.UI.carton.fill' | translate }}</th>
                <th>{{ 'WMSLOG.UI.carton.gross' | translate }}</th>
                <th>{{ 'WMSLOG.UI.carton.content' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (parcel of proposal.parcels; track $index) {
                <tr>
                  <td>{{ $index + 1 }}</td>
                  <td class="mono">{{ parcel.carton_code }}</td>
                  <td>{{ dims(parcel) }}</td>
                  <td>
                    <nz-tag [nzColor]="color(parcel.fill_percent)">{{ parcel.fill_percent }} %</nz-tag>
                  </td>
                  <td>{{ parcel.gross_weight_kg }} kg</td>
                  <td>{{ content(parcel) }}</td>
                </tr>
              }
            </tbody>
          </nz-table>

          <div class="carton-actions">
            <button
              nz-button
              nzType="primary"
              nzSize="large"
              data-test="carton-apply"
              [disabled]="proposal.parcels.length === 0"
              [nzLoading]="busy()"
              (click)="apply()"
            >
              {{ 'WMSLOG.UI.carton.apply' | translate }}
            </button>
            <button nz-button nzSize="large" data-test="carton-dismiss" (click)="plan.set(null)">
              {{ 'WMSLOG.UI.carton.dismiss' | translate }}
            </button>
          </div>
        </div>
      }
    </section>
  `,
  styles: [
    `
      .carton-panel {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .carton-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 12px;
      }
      .carton-actions button {
        min-height: 48px;
      }
      .carton-replace {
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }
      .carton-plan {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 16px;
        border: 1px solid var(--ff-color-border, var(--ant-color-border));
        border-radius: 12px;
      }
    `,
  ],
})
export class CartonizePanelComponent {
  private readonly api = inject(WmsLogisticsApiService);

  /** The packing session whose remaining content is cartonized. */
  readonly sessionId = input.required<string>();
  /** Emitted after the parcels were created, so the workbench reloads the session. */
  readonly applied = output<void>();

  protected readonly plan = signal<WlCartonPlan | null>(null);
  protected readonly busy = signal(false);
  protected readonly feedback = signal<WpFeedback | null>(null);
  protected readonly replaceOpen = signal(false);

  protected readonly dims = dimensions;
  protected readonly content = itemsText;
  protected readonly color = fillColor;

  /** Asks the API for the proposal without creating anything. */
  protected async propose(): Promise<void> {
    this.busy.set(true);
    this.feedback.set(null);
    try {
      const response = await firstValueFrom(
        this.api.cartonize(this.sessionId(), { apply: false, replace_open: this.replaceOpen() }),
      );
      this.plan.set(response.data.plan);
    } catch (error) {
      this.plan.set(null);
      this.feedback.set(failure(error));
    } finally {
      this.busy.set(false);
    }
  }

  /** Creates the proposed parcels. */
  protected async apply(): Promise<void> {
    this.busy.set(true);
    this.feedback.set(null);
    try {
      const response = await firstValueFrom(
        this.api.cartonize(this.sessionId(), { apply: true, replace_open: this.replaceOpen() }),
      );
      this.plan.set(null);
      this.feedback.set({
        type: 'success',
        key: 'WMSLOG.UI.carton.applied',
        params: { count: response.data.parcels.length },
      });
      this.applied.emit();
    } catch (error) {
      this.feedback.set(failure(error));
    } finally {
      this.busy.set(false);
    }
  }
}
