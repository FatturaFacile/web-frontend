import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ConsGoodwill, PermissionsService, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { ConsAmountPipe } from './cons-amount.pipe';
import { GroupConsolidationStore } from './group-consolidation.store';
import { CONS_MODULE, enumKey, num } from './group-consolidation.util';

interface ImpairmentForm {
  nodeId: string;
  nodeName: string;
  amount: string;
  reason: string;
}

/** First consolidation differential per entity (goodwill, badwill or consolidation reserve) with the amortization schedule and the impairment write-downs. */
@Component({
  selector: 'app-cons-goodwill',
  imports: [
    FormsModule,
    ConsAmountPipe,
    TranslatePipe,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <div class="cons-head">
      <h3>{{ 'CONS.UI.GOODWILL_TITLE' | translate }}</h3>
      <button
        nz-button
        (click)="store.loadGoodwill()"
        [nzLoading]="store.loading()"
        data-testid="cons-goodwill-refresh"
      >
        {{ 'CONS.UI.REFRESH' | translate }}
      </button>
    </div>
    @for (item of store.goodwill(); track item.node_id) {
      <section class="cons-block" data-testid="cons-goodwill-block">
        <h4>
          {{ item.node_name }}
          <nz-tag>{{ methodKey(item) | translate }}</nz-tag>
          <nz-tag [nzColor]="item.kind === 'badwill' ? 'purple' : 'blue'">
            {{ 'CONS.UI.GOODWILL_KIND_' + item.kind.toUpperCase() | translate }}
          </nz-tag>
        </h4>
        <dl class="cons-summary">
          <dt>{{ 'CONS.UI.GOODWILL_DIFFERENCE' | translate }}</dt>
          <dd>{{ item.initial_difference | consAmount }}</dd>
          <dt>{{ 'CONS.UI.FAIR_VALUE_STEPUP' | translate }}</dt>
          <dd>{{ item.fair_value_stepup | consAmount }}</dd>
          <dt>{{ 'CONS.UI.GOODWILL_POLICY' | translate }}</dt>
          <dd>
            {{ policyKey(item) | translate }}
            @if (item.years !== null) {
              · {{ item.years }}
            }
          </dd>
        </dl>
        <nz-table
          [nzData]="item.rows"
          [nzShowPagination]="false"
          nzSize="small"
          data-testid="cons-goodwill-schedule"
        >
          <thead>
            <tr>
              <th>{{ 'CONS.UI.COL_FISCAL_YEAR' | translate }}</th>
              <th class="num">{{ 'CONS.UI.GW_OPENING' | translate }}</th>
              <th class="num">{{ 'CONS.UI.GW_AMORTIZATION' | translate }}</th>
              <th class="num">{{ 'CONS.UI.GW_IMPAIRMENT' | translate }}</th>
              <th class="num">{{ 'CONS.UI.GW_ACCUMULATED' | translate }}</th>
              <th class="num">{{ 'CONS.UI.GW_NBV' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of item.rows; track row.fiscal_year) {
              <tr data-testid="cons-goodwill-row">
                <td>{{ row.fiscal_year }}</td>
                <td class="num">{{ row.opening | consAmount }}</td>
                <td class="num">{{ row.amortization | consAmount }}</td>
                <td class="num">{{ row.impairment | consAmount }}</td>
                <td class="num">{{ row.accumulated_amortization | consAmount }}</td>
                <td class="num">{{ row.net_book_value | consAmount }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
        @if (editable() && item.kind === 'goodwill') {
          <button
            nz-button
            nzSize="small"
            (click)="openImpairment(item)"
            data-testid="cons-impairment-open"
          >
            {{ 'CONS.UI.GW_RECORD_IMPAIRMENT' | translate }}
          </button>
        }
      </section>
    } @empty {
      <p>{{ 'CONS.UI.GOODWILL_EMPTY' | translate }}</p>
    }

    <nz-modal
      [nzVisible]="impairment() !== null"
      [nzTitle]="'CONS.UI.GW_RECORD_IMPAIRMENT' | translate"
      [nzOkText]="'CONS.UI.SAVE' | translate"
      [nzCancelText]="'CONS.UI.CANCEL' | translate"
      [nzOkDisabled]="!impairmentValid()"
      [nzOkLoading]="store.saving()"
      (nzOnOk)="saveImpairment()"
      (nzOnCancel)="impairment.set(null)"
    >
      <ng-container *nzModalContent>
        @if (impairment(); as form) {
          <div class="cons-form" data-testid="cons-impairment-form">
            <span>{{ 'CONS.UI.COL_ENTITY' | translate }}</span>
            <strong>{{ form.nodeName }}</strong>
            <label for="cons-i-amount">{{ 'CONS.UI.GW_IMPAIRMENT_AMOUNT' | translate }}</label>
            <input
              nz-input
              id="cons-i-amount"
              inputmode="decimal"
              [ngModel]="form.amount"
              (ngModelChange)="patch({ amount: $event })"
            />
            <label for="cons-i-reason">{{ 'CONS.UI.GW_IMPAIRMENT_REASON' | translate }}</label>
            <input
              nz-input
              id="cons-i-reason"
              [ngModel]="form.reason"
              (ngModelChange)="patch({ reason: $event })"
            />
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: [
    '.cons-head{display:flex;justify-content:space-between;align-items:center}.cons-block{margin-top:20px}.cons-summary{display:grid;grid-template-columns:240px 1fr;gap:4px 12px}.cons-summary dd{margin:0}.num{text-align:right;white-space:nowrap}.cons-form{display:grid;grid-template-columns:200px 1fr;gap:10px 12px;align-items:center}',
  ],
})
export class ConsGoodwillComponent implements OnInit {
  protected readonly store = inject(GroupConsolidationStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);

  private readonly canWrite = inject(PermissionsService).canWrite(CONS_MODULE);
  protected readonly editable = computed(() => this.canWrite && !this.store.locked());
  protected readonly impairment = signal<ImpairmentForm | null>(null);
  protected readonly impairmentValid = computed(() => {
    const form = this.impairment();

    return form !== null && num(form.amount) > 0 && form.reason.trim() !== '';
  });

  ngOnInit(): void {
    void this.store.loadGoodwill();
  }

  protected methodKey(item: ConsGoodwill): string {
    return enumKey('METHOD', item.method);
  }

  protected policyKey(item: ConsGoodwill): string {
    return enumKey('GOODWILL_POLICY', item.goodwill_policy);
  }

  protected openImpairment(item: ConsGoodwill): void {
    this.impairment.set({ nodeId: item.node_id, nodeName: item.node_name, amount: '', reason: '' });
  }

  protected patch(change: Partial<ImpairmentForm>): void {
    this.impairment.update((current) => (current === null ? current : { ...current, ...change }));
  }

  protected async saveImpairment(): Promise<void> {
    const form = this.impairment();

    if (form === null || !this.impairmentValid()) {
      return;
    }

    if (await this.store.recordImpairment(form.nodeId, form.amount, form.reason.trim())) {
      this.impairment.set(null);
      this.message.success(this.i18n.translate('CONS.UI.SAVED'));
    }
  }
}
