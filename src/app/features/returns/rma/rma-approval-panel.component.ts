import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { apiErrorText } from '../returns.util';
import { RmaApiService } from './rma-api.service';
import { RMA_CARRIERS, RmaAuthorization, RmaCarrier } from './rma.models';
import { labelDataUrl } from './rma.util';

/** Approval of a requested return (per line approved quantity, rejection) and the prepaid return label of the carrier. */
@Component({
  selector: 'app-rma-approval-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TranslatePipe, NzAlertModule, NzButtonModule, NzInputModule, NzInputNumberModule, NzSelectModule, NzTableModule, NzTagModule],
  template: `
    @if (rma().status === 'requested') {
      <nz-table [nzData]="rma().lines ?? []" nzSize="small" [nzShowPagination]="false">
        <thead>
          <tr>
            <th>{{ 'RMA_ENGINE.PRODUCT' | translate }}</th>
            <th>{{ 'RMA_ENGINE.REASON' | translate }}</th>
            <th class="num">{{ 'RMA_ENGINE.QTY_REQUESTED' | translate }}</th>
            <th class="num">{{ 'RMA_ENGINE.APPROVED_QTY' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (line of rma().lines ?? []; track line.id) {
            <tr>
              <td>{{ line.description }}</td>
              <td>{{ 'RMA_ENGINE.REASON_' + line.return_reason_code.toUpperCase() | translate }}</td>
              <td class="num">{{ line.requested_qty }}</td>
              <td class="num">
                <nz-input-number [nzMin]="0" [nzMax]="+line.requested_qty" [ngModel]="approved()[line.id]" (ngModelChange)="setApproved(line.id, $event)" />
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      <div class="panel-row">
        <nz-select style="width: 220px" [ngModel]="carrier()" (ngModelChange)="carrier.set($event)" [nzPlaceHolder]="'RMA_ENGINE.SELECT_CARRIER' | translate">
          @for (code of carriers; track code) {
            <nz-option [nzValue]="code" [nzLabel]="'RMA_ENGINE.CARRIER_' + code.toUpperCase() | translate"></nz-option>
          }
        </nz-select>
        <button nz-button nzType="primary" [nzLoading]="busy()" (click)="approve()">{{ 'RMA_ENGINE.APPROVE' | translate }}</button>
      </div>

      <div class="panel-row">
        <input nz-input style="max-width: 360px" [ngModel]="reason()" (ngModelChange)="reason.set($event)" [placeholder]="'RMA_ENGINE.REJECTION_REASON' | translate" />
        <button nz-button nzDanger [disabled]="reason().trim() === ''" [nzLoading]="busy()" (click)="reject()">{{ 'RMA_ENGINE.REJECT' | translate }}</button>
      </div>
    } @else if (rma().status === 'rejected') {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="'RMA_ENGINE.STATUS_REJECTED' | translate" [nzDescription]="rma().rejection_reason"></nz-alert>
    } @else {
      <div class="panel-row">
        <nz-tag>{{ 'RMA_ENGINE.APPROVED_OK' | translate }}</nz-tag>
        @if (rma().tracking_number) {
          <span>{{ 'RMA_ENGINE.TRACKING' | translate }}: <strong>{{ rma().tracking_number }}</strong> ({{ 'RMA_ENGINE.CARRIER_' + (rma().carrier_code ?? '').toUpperCase() | translate }})</span>
        }
        @if (rma().rma_barcode) {
          <span>{{ 'RMA_ENGINE.RMA_BARCODE' | translate }}: <strong>{{ rma().rma_barcode }}</strong></span>
        }
      </div>

      @if (rma().status === 'approved') {
        <div class="panel-row">
          <nz-select style="width: 220px" [ngModel]="carrier()" (ngModelChange)="carrier.set($event)" [nzPlaceHolder]="'RMA_ENGINE.SELECT_CARRIER' | translate">
            @for (code of carriers; track code) {
              <nz-option [nzValue]="code" [nzLabel]="'RMA_ENGINE.CARRIER_' + code.toUpperCase() | translate"></nz-option>
            }
          </nz-select>
          <button nz-button nzType="primary" [disabled]="carrier() === null" [nzLoading]="busy()" (click)="generateLabel()">{{ 'RMA_ENGINE.GENERATE_LABEL' | translate }}</button>
        </div>
      }

      @if (rma().tracking_number) {
        <div class="panel-row">
          <button nz-button (click)="loadLabel()">{{ 'RMA_ENGINE.PREVIEW_LABEL' | translate }}</button>
          @if (labelUrl(); as url) {
            <a nz-button nzType="link" [href]="url" download="rma-label.html">{{ 'RMA_ENGINE.DOWNLOAD_LABEL' | translate }}</a>
          }
        </div>
        @if (labelFrame(); as frame) {
          <iframe class="label-frame" [src]="frame" [title]="'RMA_ENGINE.PREVIEW_LABEL' | translate"></iframe>
        }
      }
    }
  `,
  styles: `
    .panel-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-top: 12px;
    }
    .num {
      text-align: right;
    }
    .label-frame {
      width: 100%;
      height: 340px;
      margin-top: 12px;
      border: 1px solid var(--border-color, #d9d9d9);
      border-radius: 6px;
    }
  `,
})
export class RmaApprovalPanelComponent {
  private readonly api = inject(RmaApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly rma = input.required<RmaAuthorization>();
  readonly updated = output<RmaAuthorization>();

  protected readonly carriers = RMA_CARRIERS;
  protected readonly carrier = signal<RmaCarrier | null>(null);
  protected readonly reason = signal('');
  protected readonly busy = signal(false);
  protected readonly approved = signal<Record<string, number>>({});
  protected readonly labelUrl = signal<string | null>(null);
  protected readonly labelFrame = computed<SafeResourceUrl | null>(() => {
    const url = this.labelUrl();
    return url === null ? null : this.sanitizer.bypassSecurityTrustResourceUrl(url);
  });

  constructor() {
    effect(() => {
      const rma = this.rma();
      this.approved.set(Object.fromEntries((rma.lines ?? []).map((line) => [line.id, +line.requested_qty])));
      this.carrier.set(rma.carrier_code);
      this.labelUrl.set(null);
    });
  }

  protected setApproved(lineId: string, value: number | null): void {
    this.approved.update((current) => ({ ...current, [lineId]: value ?? 0 }));
  }

  protected approve(): void {
    this.run(
      this.api.approve(this.rma().id, {
        lines: Object.entries(this.approved()).map(([line_id, approved_qty]) => ({ line_id, approved_qty })),
        carrier_code: this.carrier(),
        generate_label: this.carrier() !== null,
      }),
      'RMA_ENGINE.APPROVED_OK',
    );
  }

  protected reject(): void {
    this.run(this.api.approve(this.rma().id, { rejection_reason: this.reason().trim() }), 'RMA_ENGINE.REJECTED_OK');
  }

  protected generateLabel(): void {
    const carrier = this.carrier();
    if (carrier !== null) {
      this.run(this.api.generateLabel(this.rma().id, carrier), 'RMA_ENGINE.LABEL_OK');
    }
  }

  protected loadLabel(): void {
    this.api.getLabelHtml(this.rma().id).subscribe({
      next: (html) => this.labelUrl.set(labelDataUrl(html)),
      error: (error: unknown) => this.message.error(apiErrorText(error) ?? this.translate.instant('RMA_ENGINE.ACTION_ERROR')),
    });
  }

  private run(call: ReturnType<RmaApiService['approve']>, successKey: string): void {
    this.busy.set(true);
    call.subscribe({
      next: (response) => {
        this.busy.set(false);
        this.message.success(this.translate.instant(successKey));
        this.updated.emit(response.data);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.message.error(apiErrorText(error) ?? this.translate.instant('RMA_ENGINE.ACTION_ERROR'));
      },
    });
  }
}
