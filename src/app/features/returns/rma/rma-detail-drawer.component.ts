import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { apiErrorText } from '../returns.util';
import { RmaApiService } from './rma-api.service';
import { RmaApprovalPanelComponent } from './rma-approval-panel.component';
import { RmaInspectionPanelComponent } from './rma-inspection-panel.component';
import { RmaSettlementPanelComponent } from './rma-settlement-panel.component';
import { RMA_LIFECYCLE, RmaAuthorization } from './rma.models';
import { countryColor, documentLink, lifecycleIndex, statusColor } from './rma.util';

/** Detail drawer of a return: the lifecycle tracker and the approval, inspection and settlement panels, the status history and the documents. */
@Component({
  selector: 'app-rma-detail-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    NzCardModule,
    NzDrawerModule,
    NzSpinModule,
    NzStepsModule,
    NzTagModule,
    RmaApprovalPanelComponent,
    RmaInspectionPanelComponent,
    RmaSettlementPanelComponent,
  ],
  template: `
    <nz-drawer [nzVisible]="rmaId() !== null" [nzWidth]="980" [nzTitle]="('RMA_ENGINE.DETAIL_TITLE' | translate) + (rma() ? ' ' + rma()!.rma_number : '')" (nzOnClose)="closed.emit()">
      <ng-container *nzDrawerContent>
        <nz-spin [nzSpinning]="loading()">
          @if (rma(); as r) {
            <div class="head">
              <nz-tag [nzColor]="color(r.status)">{{ 'RMA_ENGINE.STATUS_' + r.status.toUpperCase() | translate }}</nz-tag>
              <nz-tag [nzColor]="country(r.fiscal_country)">{{ r.fiscal_country }}</nz-tag>
              <nz-tag>{{ 'RMA_ENGINE.CHANNEL_' + r.return_channel.toUpperCase() | translate }}</nz-tag>
              <strong>{{ r.customer_name }}</strong>
            </div>

            <nz-steps nzSize="small" [nzCurrent]="index(r.status)" [nzStatus]="r.status === 'rejected' ? 'error' : 'process'">
              @for (step of lifecycle; track step) {
                <nz-step [nzTitle]="'RMA_ENGINE.STATUS_' + step.toUpperCase() | translate"></nz-step>
              }
            </nz-steps>

            <nz-card class="card" [nzTitle]="'RMA_ENGINE.PANEL_APPROVAL' | translate">
              <app-rma-approval-panel [rma]="r" (updated)="apply($event)" />
            </nz-card>

            @if (['approved', 'in_transit', 'received', 'inspected', 'settled'].includes(r.status)) {
              <nz-card class="card" [nzTitle]="'RMA_ENGINE.PANEL_INSPECTION' | translate">
                <app-rma-inspection-panel [rma]="r" (updated)="apply($event)" />
              </nz-card>
            }

            @if (['inspected', 'settled'].includes(r.status)) {
              <nz-card class="card" [nzTitle]="'RMA_ENGINE.PANEL_SETTLEMENT' | translate">
                <app-rma-settlement-panel [rma]="r" (updated)="apply($event)" />
              </nz-card>
            }

            <nz-card class="card" [nzTitle]="'RMA_ENGINE.PANEL_DOCUMENTS' | translate">
              <ul class="plain">
                @for (document of r.documents ?? []; track document.id) {
                  <li>
                    <nz-tag>{{ 'RMA_ENGINE.DOC_TYPE_' + document.document_type.toUpperCase() | translate }}</nz-tag>
                    @if (link(document); as target) {
                      <a [routerLink]="target.commands" [queryParams]="target.query">{{ document.reference ?? '-' }}</a>
                    } @else {
                      {{ document.reference ?? '-' }}
                    }
                  </li>
                } @empty {
                  <li class="muted">{{ 'RMA_ENGINE.NO_DATA' | translate }}</li>
                }
              </ul>
            </nz-card>

            <nz-card class="card" [nzTitle]="'RMA_ENGINE.PANEL_HISTORY' | translate">
              <ul class="plain">
                @for (entry of r.history ?? []; track entry.id) {
                  <li>
                    <span class="muted">{{ entry.created_at }}</span>
                    {{ entry.from_status ? ('RMA_ENGINE.STATUS_' + entry.from_status.toUpperCase() | translate) : '' }}
                    &rarr; <strong>{{ 'RMA_ENGINE.STATUS_' + entry.to_status.toUpperCase() | translate }}</strong>
                  </li>
                }
              </ul>
            </nz-card>
          }
        </nz-spin>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .head {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 16px;
    }
    .card {
      margin-top: 16px;
      border-radius: 8px;
    }
    .plain {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .plain li {
      padding: 4px 0;
    }
    .muted {
      color: var(--text-secondary);
      font-size: 13px;
    }
  `,
})
export class RmaDetailDrawerComponent {
  private readonly api = inject(RmaApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly rmaId = input<string | null>(null);
  readonly closed = output<void>();
  readonly changed = output<RmaAuthorization>();

  protected readonly rma = signal<RmaAuthorization | null>(null);
  protected readonly loading = signal(false);
  protected readonly lifecycle = RMA_LIFECYCLE;
  protected readonly color = statusColor;
  protected readonly country = countryColor;
  protected readonly index = lifecycleIndex;
  protected readonly link = documentLink;

  constructor() {
    effect(() => {
      const id = this.rmaId();
      this.rma.set(null);

      if (id !== null) {
        this.load(id);
      }
    });
  }

  protected apply(rma: RmaAuthorization): void {
    this.rma.set(rma);
    this.changed.emit(rma);
  }

  private load(id: string): void {
    this.loading.set(true);
    this.api.getRma(id).subscribe({
      next: (response) => {
        this.rma.set(response.data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.message.error(apiErrorText(error) ?? this.translate.instant('RMA_ENGINE.LOAD_ERROR'));
      },
    });
  }
}
