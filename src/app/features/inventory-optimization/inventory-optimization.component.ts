import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { IoBalancingComponent } from './io-balancing.component';
import { IoCapitalComponent } from './io-capital.component';
import { IoConsortiumComponent } from './io-consortium.component';
import { ConsortiumStore } from './io-consortium.store';
import { IoPurchaseDraftsComponent } from './io-purchase-drafts.component';
import { IoMatrixComponent } from './io-matrix.component';
import { IoParametersComponent } from './io-parameters.component';
import { IoPolicyDrawerComponent } from './io-policy-drawer.component';
import { InventoryOptimizationStore } from './io.store';

/** Multi-echelon inventory optimization (Mod 235): the workspace with the matrix, the dynamic parameters, the branch balancing and the capital tabs. */
@Component({
  selector: 'app-inventory-optimization',
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzSelectModule,
    NzTabsModule,
    PageHeaderComponent,
    TranslatePipe,
    IoBalancingComponent,
    IoCapitalComponent,
    IoConsortiumComponent,
    IoMatrixComponent,
    IoParametersComponent,
    IoPolicyDrawerComponent,
    IoPurchaseDraftsComponent,
  ],
  styleUrl: './io.scss',
  template: `
    <app-page-header
      [title]="'MEIO.UI.common.title' | translate"
      [subtitle]="'MEIO.UI.common.subtitle' | translate"
    ></app-page-header>

    @if (store.feedback(); as feedback) {
      <nz-alert
        class="io-feedback"
        data-test="io-feedback"
        nzShowIcon
        nzCloseable
        role="status"
        [nzType]="feedback.type"
        [nzMessage]="feedback.key | translate: feedback.params ?? {}"
        [nzDescription]="feedback.text ?? null"
        (nzOnClose)="store.dismissFeedback()"
      ></nz-alert>
    }

    <div class="toolbar">
      <div class="field">
        <label for="io-warehouse">{{ 'MEIO.UI.common.warehouse' | translate }}</label>
        <nz-select
          nzId="io-warehouse"
          nzAllowClear
          style="min-width: 260px"
          [ngModel]="store.warehouseId()"
          (ngModelChange)="store.selectWarehouse($event ?? null)"
          [nzPlaceHolder]="'MEIO.UI.common.allWarehouses' | translate"
        >
          @for (option of store.warehouses(); track option.id) {
            <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
      </div>
      <span class="hint" data-test="last-calculated">
        @if (store.matrix(); as matrix) {
          @if (matrix.calculated_at) {
            {{
              'MEIO.UI.common.lastCalculated'
                | translate: { date: (matrix.calculated_at | date: 'short') ?? '' }
            }}
          } @else {
            {{ 'MEIO.UI.common.never' | translate }}
          }
        }
      </span>
      <div class="spacer"></div>
      <button nz-button data-test="open-policy" (click)="policyOpen.set(true)">
        <i class="fa-solid fa-sliders" aria-hidden="true"></i>
        {{ 'MEIO.UI.common.policy' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="recalculate"
        [nzLoading]="store.recalculating()"
        (click)="store.recalculate()"
      >
        <i class="fa-solid fa-calculator" aria-hidden="true"></i>
        {{
          (store.recalculating() ? 'MEIO.UI.common.recalculating' : 'MEIO.UI.common.recalculate')
            | translate
        }}
      </button>
    </div>

    <nz-tabs [attr.aria-label]="'MEIO.UI.common.tabs' | translate">
      <nz-tab [nzTitle]="'MEIO.UI.tab.matrix' | translate">
        <app-io-matrix></app-io-matrix>
      </nz-tab>
      <nz-tab [nzTitle]="'MEIO.UI.tab.parameters' | translate">
        <app-io-parameters></app-io-parameters>
      </nz-tab>
      <nz-tab [nzTitle]="'MEIO.UI.tab.balancing' | translate">
        <app-io-balancing></app-io-balancing>
      </nz-tab>
      <nz-tab [nzTitle]="'MEIO.UI.tab.capital' | translate">
        <app-io-capital></app-io-capital>
      </nz-tab>
      <nz-tab [nzTitle]="'MEIO.UI.cons.tab.buy' | translate">
        @if (consortium.feedback(); as feedback) {
          <nz-alert
            class="io-feedback"
            data-test="cons-feedback"
            nzShowIcon
            nzCloseable
            role="status"
            [nzType]="feedback.type"
            [nzMessage]="feedback.key | translate: feedback.params ?? {}"
            [nzDescription]="feedback.text ?? null"
            (nzOnClose)="consortium.dismissFeedback()"
          ></nz-alert>
        }
        <app-io-purchase-drafts></app-io-purchase-drafts>
      </nz-tab>
      <nz-tab [nzTitle]="'MEIO.UI.cons.tab.consortium' | translate">
        <app-io-consortium></app-io-consortium>
      </nz-tab>
    </nz-tabs>

    <app-io-policy-drawer [(open)]="policyOpen"></app-io-policy-drawer>
  `,
})
export class InventoryOptimizationComponent implements OnInit {
  protected readonly store = inject(InventoryOptimizationStore);
  protected readonly consortium = inject(ConsortiumStore);
  protected readonly policyOpen = signal(false);

  ngOnInit(): void {
    void this.store.init();
  }
}
