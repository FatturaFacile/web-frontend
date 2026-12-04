import { DecimalPipe } from '@angular/common';
import { Component, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CONSORTIUM_ALLOCATION_METHODS,
  ConsortiumAllocationMethod,
  ConsortiumPriceBreak,
} from '@core';
import { TranslatePipe } from '@shared';
import { ConsortiumStore } from './io-consortium.store';

interface BreakRow {
  item_sku: string;
  min_quantity: number | null;
  unit_price: number | null;
}

/** Tab "Consortium": purchasing consortium of several companies (consent, price break, consolidated run, cost allocation and statements). */
@Component({
  selector: 'app-io-consortium',
  imports: [
    DecimalPipe,
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './io.scss',
  template: `
    <h3 class="section-title">{{ 'MEIO.UI.cons.title' | translate }}</h3>
    <p class="hint">{{ 'MEIO.UI.cons.hint' | translate }}</p>

    @if (store.invitations().length > 0) {
      <h4>{{ 'MEIO.UI.cons.invitations' | translate }}</h4>
      <nz-table nzSize="small" [nzData]="store.invitations()" [nzFrontPagination]="false">
        <thead>
          <tr>
            <th>{{ 'MEIO.UI.cons.code' | translate }}</th>
            <th>{{ 'MEIO.UI.cons.status' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (invitation of store.invitations(); track invitation.id) {
            <tr data-test="invitation-row">
              <td>{{ invitation.consortium_code }} {{ invitation.consortium_name }}</td>
              <td>
                <nz-tag>{{ 'MEIO.V.cons_member_' + invitation.status | translate }}</nz-tag>
              </td>
              <td>
                @if (invitation.status === 'INVITED') {
                  <button
                    nz-button
                    nzType="primary"
                    nzSize="small"
                    data-test="accept"
                    (click)="store.respond(invitation.id, 'accept')"
                  >
                    {{ 'MEIO.UI.cons.accept' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    data-test="decline"
                    (click)="store.respond(invitation.id, 'decline')"
                  >
                    {{ 'MEIO.UI.cons.decline' | translate }}
                  </button>
                } @else if (invitation.status === 'ACCEPTED') {
                  <button
                    nz-button
                    nzSize="small"
                    data-test="withdraw"
                    (click)="store.respond(invitation.id, 'withdraw')"
                  >
                    {{ 'MEIO.UI.cons.withdraw' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    }

    @if (store.ownStatements().length > 0) {
      <h4>{{ 'MEIO.UI.cons.ownStatements' | translate }}</h4>
      <nz-table nzSize="small" [nzData]="store.ownStatements()" [nzFrontPagination]="false">
        <thead>
          <tr>
            <th>{{ 'MEIO.UI.cons.code' | translate }}</th>
            <th>{{ 'MEIO.UI.cons.runDate' | translate }}</th>
            <th class="num">{{ 'MEIO.UI.cons.baseAmount' | translate }}</th>
            <th class="num">{{ 'MEIO.UI.cons.amount' | translate }}</th>
            <th class="num">{{ 'MEIO.UI.cons.savings' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of store.ownStatements(); track row.run_id) {
            <tr data-test="own-statement-row">
              <td>{{ row.consortium_code }} {{ row.consortium_name }}</td>
              <td>{{ row.run_date }}</td>
              <td class="num">{{ row.base_amount | number: '1.2-2' }} {{ row.currency }}</td>
              <td class="num">{{ row.amount | number: '1.2-2' }} {{ row.currency }}</td>
              <td class="num">{{ row.savings_amount | number: '1.2-2' }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    }

    <h4>{{ 'MEIO.UI.cons.mine' | translate }}</h4>
    <div class="toolbar">
      <div class="field">
        <label for="cons-select">{{ 'MEIO.UI.cons.select' | translate }}</label>
        <nz-select
          nzId="cons-select"
          nzAllowClear
          style="min-width: 260px"
          [ngModel]="store.selected()?.id ?? null"
          (ngModelChange)="store.select($event ?? null)"
          [nzPlaceHolder]="'MEIO.UI.cons.selectPlaceholder' | translate"
        >
          @for (consortium of store.consortia(); track consortium.id) {
            <nz-option
              [nzValue]="consortium.id"
              [nzLabel]="consortium.code + ' ' + consortium.name"
            ></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="cons-code">{{ 'MEIO.UI.cons.code' | translate }}</label>
        <input nz-input id="cons-code" data-test="new-code" [(ngModel)]="newCode" />
      </div>
      <div class="field">
        <label for="cons-name">{{ 'MEIO.UI.cons.name' | translate }}</label>
        <input nz-input id="cons-name" data-test="new-name" [(ngModel)]="newName" />
      </div>
      <div class="field">
        <label for="cons-method">{{ 'MEIO.UI.cons.method' | translate }}</label>
        <nz-select nzId="cons-method" style="min-width: 190px" [(ngModel)]="newMethod">
          @for (method of methods; track method) {
            <nz-option
              [nzValue]="method"
              [nzLabel]="'MEIO.V.cons_method_' + method | translate"
            ></nz-option>
          }
        </nz-select>
      </div>
      <button
        nz-button
        nzType="primary"
        data-test="create-consortium"
        [disabled]="!newCode().trim() || !newName().trim() || store.busy()"
        (click)="create()"
      >
        {{ 'MEIO.UI.cons.create' | translate }}
      </button>
    </div>

    @if (store.selected(); as consortium) {
      <h4>{{ 'MEIO.UI.cons.members' | translate }}</h4>
      <nz-table nzSize="small" [nzData]="store.members()" [nzFrontPagination]="false">
        <thead>
          <tr>
            <th>{{ 'MEIO.UI.cons.company' | translate }}</th>
            <th>{{ 'MEIO.UI.cons.status' | translate }}</th>
            <th class="num">{{ 'MEIO.UI.cons.share' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (member of store.members(); track member.id) {
            <tr data-test="member-row">
              <td>{{ member.member_name ?? member.member_tenant_id }}</td>
              <td>
                <nz-tag>{{ 'MEIO.V.cons_member_' + member.status | translate }}</nz-tag>
              </td>
              <td class="num">
                @if (consortium.allocation_method === 'fixed_share') {
                  <nz-input-number
                    nzSize="small"
                    [nzMin]="0"
                    [nzMax]="100"
                    [ngModel]="member.share_pct"
                    (ngModelChange)="store.setShare(member.id, $event)"
                  ></nz-input-number>
                } @else {
                  {{ member.share_pct ?? '-' }}
                }
              </td>
              <td>
                @if (!member.is_coordinator) {
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    data-test="remove-member"
                    (click)="store.removeMember(member.id)"
                  >
                    {{ 'MEIO.UI.cons.remove' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (consortium.allocation_method === 'fixed_share') {
        <p class="hint" data-test="unassigned">
          {{ 'MEIO.UI.cons.unassigned' | translate: { share: store.unassigned() } }}
        </p>
      }
      <div class="toolbar">
        <div class="field">
          <label for="cons-invite">{{ 'MEIO.UI.cons.inviteId' | translate }}</label>
          <input
            nz-input
            id="cons-invite"
            data-test="invite-id"
            style="min-width: 320px"
            [(ngModel)]="inviteId"
          />
        </div>
        <button
          nz-button
          data-test="invite"
          [disabled]="!inviteId().trim() || store.busy()"
          (click)="invite()"
        >
          {{ 'MEIO.UI.cons.invite' | translate }}
        </button>
      </div>

      <h4>{{ 'MEIO.UI.cons.breaks' | translate }}</h4>
      <p class="hint">{{ 'MEIO.UI.cons.breaksHint' | translate }}</p>
      @for (row of breaks(); track $index) {
        <div class="toolbar" data-test="break-row">
          <input
            nz-input
            style="width: 160px"
            [attr.aria-label]="'MEIO.UI.cons.breakSku' | translate"
            [placeholder]="'MEIO.UI.cons.breakSku' | translate"
            [ngModel]="row.item_sku"
            (ngModelChange)="setBreak($index, { item_sku: $event })"
          />
          <nz-input-number
            [nzMin]="0"
            [attr.aria-label]="'MEIO.UI.cons.breakQuantity' | translate"
            [ngModel]="row.min_quantity"
            (ngModelChange)="setBreak($index, { min_quantity: $event })"
          ></nz-input-number>
          <nz-input-number
            [nzMin]="0"
            [nzStep]="0.01"
            [attr.aria-label]="'MEIO.UI.cons.breakPrice' | translate"
            [ngModel]="row.unit_price"
            (ngModelChange)="setBreak($index, { unit_price: $event })"
          ></nz-input-number>
          <button nz-button nzSize="small" nzDanger (click)="removeBreak($index)">
            {{ 'MEIO.UI.cons.remove' | translate }}
          </button>
        </div>
      }
      <div class="toolbar">
        <button nz-button data-test="add-break" (click)="addBreak()">
          {{ 'MEIO.UI.cons.addBreak' | translate }}
        </button>
        <button nz-button data-test="save-breaks" (click)="saveBreaks()">
          {{ 'MEIO.UI.cons.saveBreaks' | translate }}
        </button>
      </div>

      <h4>{{ 'MEIO.UI.cons.runs' | translate }}</h4>
      <div class="toolbar">
        <button
          nz-button
          nzType="primary"
          data-test="generate-run"
          [disabled]="store.busy()"
          (click)="store.generateRun()"
        >
          {{ 'MEIO.UI.cons.generate' | translate }}
        </button>
      </div>
      <nz-table nzSize="small" [nzData]="store.runs()" [nzFrontPagination]="false">
        <thead>
          <tr>
            <th>{{ 'MEIO.UI.cons.runDate' | translate }}</th>
            <th>{{ 'MEIO.UI.cons.status' | translate }}</th>
            <th class="num">{{ 'MEIO.UI.cons.amount' | translate }}</th>
            <th class="num">{{ 'MEIO.UI.cons.savings' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (item of store.runs(); track item.id) {
            <tr data-test="run-row">
              <td>{{ item.run_date }}</td>
              <td>
                <nz-tag>{{ 'MEIO.V.cons_run_' + item.status | translate }}</nz-tag>
              </td>
              <td class="num">{{ item.total_amount | number: '1.2-2' }} {{ item.currency }}</td>
              <td class="num">{{ item.savings_amount | number: '1.2-2' }}</td>
              <td>
                <button nz-button nzSize="small" (click)="store.openRun(item.id)">
                  {{ 'MEIO.UI.cons.open' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    }

    @if (store.run(); as selectedRun) {
      <h4>{{ 'MEIO.UI.cons.runDetail' | translate }}</h4>
      <div class="toolbar">
        <nz-tag data-test="run-status">{{ 'MEIO.V.cons_run_' + selectedRun.status | translate }}</nz-tag>
        @if (selectedRun.purchase_requisition_number) {
          <span class="hint" data-test="run-requisition">
            {{
              'MEIO.UI.cons.requisition'
                | translate: { number: selectedRun.purchase_requisition_number }
            }}
          </span>
        }
        <div class="spacer"></div>
        <button
          nz-button
          nzType="primary"
          data-test="approve-run"
          [disabled]="!store.canApprove() || store.busy()"
          (click)="store.decideRun('approve')"
        >
          {{ 'MEIO.UI.cons.approve' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          data-test="order-run"
          [disabled]="!store.canOrder() || store.busy()"
          (click)="store.decideRun('order')"
        >
          {{ 'MEIO.UI.cons.order' | translate }}
        </button>
        <button
          nz-button
          nzDanger
          data-test="cancel-run"
          [disabled]="!(store.canApprove() || store.canOrder()) || store.busy()"
          (click)="store.decideRun('cancel')"
        >
          {{ 'MEIO.UI.cons.cancel' | translate }}
        </button>
      </div>
      <nz-table nzSize="small" [nzData]="selectedRun.lines ?? []" [nzFrontPagination]="false">
        <thead>
          <tr>
            <th>{{ 'MEIO.UI.common.name' | translate }}</th>
            <th class="num">{{ 'MEIO.UI.cons.quantity' | translate }}</th>
            <th class="num">{{ 'MEIO.UI.cons.baseUnitPrice' | translate }}</th>
            <th class="num">{{ 'MEIO.UI.cons.unitPrice' | translate }}</th>
            <th class="num">{{ 'MEIO.UI.cons.amount' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (line of selectedRun.lines ?? []; track line.id) {
            <tr data-test="run-line">
              <td>{{ line.item_sku }} {{ line.item_name }}</td>
              <td class="num">{{ line.total_quantity | number: '1.0-2' }}</td>
              <td class="num">{{ line.base_unit_price | number: '1.2-4' }}</td>
              <td class="num">{{ line.unit_price | number: '1.2-4' }}</td>
              <td class="num">{{ line.total_amount | number: '1.2-2' }}</td>
            </tr>
          }
        </tbody>
      </nz-table>

      <h4>{{ 'MEIO.UI.cons.statements' | translate }}</h4>
      <nz-table nzSize="small" [nzData]="store.statements()" [nzFrontPagination]="false">
        <thead>
          <tr>
            <th>{{ 'MEIO.UI.cons.company' | translate }}</th>
            <th class="num">{{ 'MEIO.UI.cons.quantity' | translate }}</th>
            <th class="num">{{ 'MEIO.UI.cons.baseAmount' | translate }}</th>
            <th class="num">{{ 'MEIO.UI.cons.amount' | translate }}</th>
            <th class="num">{{ 'MEIO.UI.cons.savings' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (statement of store.statements(); track statement.member_tenant_id) {
            <tr data-test="statement-row">
              <td>{{ statement.member_name ?? statement.member_tenant_id }}</td>
              <td class="num">{{ statement.demand_quantity | number: '1.0-2' }}</td>
              <td class="num">{{ statement.base_amount | number: '1.2-2' }}</td>
              <td class="num">{{ statement.amount | number: '1.2-2' }}</td>
              <td class="num">{{ statement.savings_amount | number: '1.2-2' }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    }
  `,
})
export class IoConsortiumComponent implements OnInit {
  protected readonly store = inject(ConsortiumStore);
  protected readonly methods = CONSORTIUM_ALLOCATION_METHODS;

  protected readonly newCode = signal('');
  protected readonly newName = signal('');
  protected readonly newMethod = signal<ConsortiumAllocationMethod>('quantity');
  protected readonly inviteId = signal('');
  protected readonly breaks = signal<BreakRow[]>([]);

  constructor() {
    effect(() => {
      this.store.selected();
      untracked(() => this.syncBreaks());
    });
  }

  ngOnInit(): void {
    void this.store.loadConsortia();
  }

  protected async create(): Promise<void> {
    const ok = await this.store.createConsortium({
      code: this.newCode().trim(),
      name: this.newName().trim(),
      allocation_method: this.newMethod(),
    });
    if (ok) {
      this.newCode.set('');
      this.newName.set('');
      this.syncBreaks();
    }
  }

  protected async invite(): Promise<void> {
    const ok = await this.store.invite(this.inviteId().trim(), null);
    if (ok) {
      this.inviteId.set('');
    }
  }

  protected addBreak(): void {
    this.breaks.update((rows) => [...rows, { item_sku: '', min_quantity: null, unit_price: null }]);
  }

  protected removeBreak(index: number): void {
    this.breaks.update((rows) => rows.filter((_, position) => position !== index));
  }

  protected setBreak(index: number, patch: Partial<BreakRow>): void {
    this.breaks.update((rows) =>
      rows.map((row, position) => (position === index ? { ...row, ...patch } : row)),
    );
  }

  protected async saveBreaks(): Promise<void> {
    const payload: ConsortiumPriceBreak[] = this.breaks()
      .filter((row) => (row.min_quantity ?? 0) > 0 && row.unit_price !== null)
      .map((row) => ({
        item_sku: row.item_sku.trim() === '' ? null : row.item_sku.trim(),
        min_quantity: Number(row.min_quantity),
        unit_price: Number(row.unit_price),
      }));
    await this.store.savePriceBreaks(payload);
    this.syncBreaks();
  }

  private syncBreaks(): void {
    this.breaks.set(
      (this.store.selected()?.price_breaks ?? []).map((item) => ({
        item_sku: item.item_sku ?? '',
        min_quantity: item.min_quantity,
        unit_price: item.unit_price,
      })),
    );
  }
}
