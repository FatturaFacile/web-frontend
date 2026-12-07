import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CrAccountingMode, CrBatchType, TranslateService } from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { CastellettoBarComponent } from './castelletto-bar.component';
import { allowedModes, isFactoring, needsMandate } from './collection-remittances.util';
import { WorkbenchStore } from './workbench.store';

/**
 * Remittance workbench (Mod 146): the open receivables by payment type (Ri.Ba. CBI, SEPA SDD Core / B2B, LSV+ / BDD, invoice advance SBF, factoring) with the
 * mandate and ABI / CAB validation of every line, the castelletto of the bank with the live effect of the selection, the simulation and the creation of the
 * remittance with its bank file and Prima Nota.
 */
@Component({
  selector: 'app-cr-workbench',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MoneyPipe,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
    CastellettoBarComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [WorkbenchStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.COLLECTION_REMITTANCES_WORKBENCH' | translate"></app-page-header>

    @if (store.error(); as key) {
      <nz-alert nzType="error" nzShowIcon nzCloseable [nzMessage]="key | translate" (nzOnClose)="store.clearError()"></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="cr-type">
        <span>{{ 'collections.field.batchType' | translate }}</span>
        <nz-select nzId="cr-type" [ngModel]="store.batchType()" (ngModelChange)="onType($event)">
          @for (type of store.dictionary()?.batch_types ?? []; track type) {
            <nz-option [nzValue]="type" [nzLabel]="'collections.batchType.' + type | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="cr-mode">
        <span>{{ 'collections.field.accountingMode' | translate }}</span>
        <nz-select nzId="cr-mode" [ngModel]="mode()" (ngModelChange)="store.setFilters({ accountingMode: $event })">
          @for (value of modes(); track value) {
            <nz-option [nzValue]="value" [nzLabel]="'collections.mode.' + value | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="cr-bank">
        <span>{{ 'collections.field.bank' | translate }}</span>
        <nz-select nzId="cr-bank" [ngModel]="store.bankAccountId()" (ngModelChange)="store.setFilters({ bankAccountId: $event })">
          @for (bank of store.banks(); track bank.id) {
            <nz-option [nzValue]="bank.id" [nzLabel]="bank.bank_name + ' · ' + bank.iban"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="cr-from">
        <span>{{ 'collections.field.dueFrom' | translate }}</span>
        <input id="cr-from" nz-input type="date" [ngModel]="store.dueFrom()" (ngModelChange)="store.setFilters({ dueFrom: $event || null })" />
      </label>
      <label class="field" for="cr-to">
        <span>{{ 'collections.field.dueTo' | translate }}</span>
        <input id="cr-to" nz-input type="date" [ngModel]="store.dueTo()" (ngModelChange)="store.setFilters({ dueTo: $event || null })" />
      </label>
      <label class="field" for="cr-method">
        <span>{{ 'collections.field.paymentMethod' | translate }}</span>
        <input id="cr-method" nz-input [ngModel]="store.paymentMethod() ?? ''" (ngModelChange)="store.setFilters({ paymentMethod: $event || null })" />
      </label>
      <label class="field" for="cr-exec">
        <span>{{ 'collections.field.executionDate' | translate }}</span>
        <input id="cr-exec" nz-input type="date" [ngModel]="store.executionDate()" (ngModelChange)="store.setFilters({ executionDate: $event })" />
      </label>
    </div>

    <div class="layout">
      <div class="main">
        <nz-spin [nzSpinning]="store.loading()">
          @if (store.rows().length === 0 && !store.loading()) {
            <nz-empty [nzNotFoundContent]="'collections.workbench.empty' | translate"></nz-empty>
          } @else {
            <nz-table #table [nzData]="store.rows()" nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
              <thead>
                <tr>
                  <th scope="col" nzWidth="40px">
                    <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                    <label
                      nz-checkbox
                      [nzChecked]="allValidSelected()"
                      [nzDisabled]="store.validIds().length === 0"
                      (nzCheckedChange)="store.selectAllValid($event)"
                      [attr.aria-label]="'collections.action.selectAllValid' | translate"
                    ></label>
                  </th>
                  <th scope="col">{{ 'collections.field.invoice' | translate }}</th>
                  <th scope="col">{{ 'collections.field.customer' | translate }}</th>
                  <th scope="col">{{ 'collections.field.dueDate' | translate }}</th>
                  <th scope="col">{{ 'collections.field.openAmount' | translate }}</th>
                  <th scope="col">{{ 'collections.field.validation' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of table.data; track row.installment_id) {
                  <tr [class.invalid]="!row.valid">
                    <td>
                      <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                      <label
                        nz-checkbox
                        [nzChecked]="store.selectedIds().includes(row.installment_id)"
                        [nzDisabled]="!row.valid"
                        (nzCheckedChange)="store.toggle(row.installment_id, $event)"
                        [attr.aria-label]="row.invoice_number"
                      ></label>
                    </td>
                    <td>{{ row.invoice_number }} · {{ row.sequence }}</td>
                    <td>{{ row.customer_name ?? row.customer_id }}</td>
                    <td>{{ row.due_date }}</td>
                    <td>{{ row.open_amount | money: row.currency }}</td>
                    <td>
                      @if (row.valid) {
                        <nz-tag nzColor="green">
                          @if (row.mandate_reference) {
                            {{ row.mandate_reference }}
                          } @else {
                            {{ 'collections.validation.ok' | translate }}
                          }
                        </nz-tag>
                      } @else {
                        @for (code of row.errors; track code) {
                          <nz-tag nzColor="red">{{ 'collections.validation.' + code | translate }}</nz-tag>
                        }
                        @if (mandateIssue(row.errors)) {
                          <a [routerLink]="['/collection-remittances/mandates']" [queryParams]="{ customer_id: row.customer_id }">{{
                            'collections.action.fixMandate' | translate
                          }}</a>
                        }
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
        </nz-spin>
      </div>

      <aside class="side">
        <nz-card nzSize="small" [nzTitle]="'collections.castelletto.title' | translate">
          <app-cr-castelletto-bar [bank]="store.bankCastelletto()" [impact]="store.simulation()?.credit_line ?? null"></app-cr-castelletto-bar>
        </nz-card>

        <nz-card nzSize="small" [nzTitle]="'collections.workbench.selection' | translate">
          <p>
            {{ 'collections.workbench.selected' | translate: { count: store.selectedIds().length } }} ·
            <strong>{{ store.selectedTotal() | money: currency() }}</strong>
          </p>
          @if (mode() !== 'AFTER_COLLECTION') {
            <label class="field" for="cr-advance">
              <span>{{ 'collections.field.advancePercentage' | translate }}</span>
              <nz-input-number
                nzId="cr-advance"
                [nzMin]="1"
                [nzMax]="100"
                [ngModel]="store.advancePercentage()"
                (ngModelChange)="store.setField({ advancePercentage: $event })"
              ></nz-input-number>
            </label>
          }
          @if (factoring()) {
            <label class="field" for="cr-factor">
              <span>{{ 'collections.field.factorName' | translate }}</span>
              <input id="cr-factor" nz-input [ngModel]="store.factorName()" (ngModelChange)="store.setField({ factorName: $event })" />
            </label>
            <label class="field" for="cr-factor-iban">
              <span>{{ 'collections.field.factorIban' | translate }}</span>
              <input id="cr-factor-iban" nz-input [ngModel]="store.factorIban()" (ngModelChange)="store.setField({ factorIban: $event })" />
            </label>
          }
          <div class="actions">
            <button nz-button [disabled]="store.selectedIds().length === 0" [nzLoading]="store.simulating()" (click)="simulate()">
              {{ 'collections.action.simulate' | translate }}
            </button>
            <button nz-button nzType="primary" [disabled]="!canCreate()" [nzLoading]="store.creating()" (click)="create()">
              {{ 'collections.action.createRemittance' | translate }}
            </button>
          </div>

          @if (store.simulation(); as sim) {
            <dl class="sim">
              <dt>{{ 'collections.sim.total' | translate }}</dt>
              <dd>{{ sim.total_amount | money: sim.currency }}</dd>
              <dt>{{ 'collections.sim.advance' | translate }}</dt>
              <dd>{{ sim.advance_amount | money: sim.currency }}</dd>
              <dt>{{ 'collections.sim.interest' | translate }}</dt>
              <dd>{{ sim.accrued_interest_estimate | money: sim.currency }}</dd>
              <dt>{{ 'collections.sim.commission' | translate }}</dt>
              <dd>{{ sim.commission_amount | money: sim.currency }}</dd>
            </dl>
          }
        </nz-card>
      </aside>
    </div>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 16px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 160px;
    }
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 340px;
      gap: 16px;
    }
    .side nz-card {
      margin-bottom: 12px;
    }
    .actions {
      display: flex;
      gap: 8px;
      margin-top: 8px;
    }
    .sim {
      display: grid;
      grid-template-columns: auto auto;
      gap: 4px 12px;
      margin-top: 12px;
    }
    tr.invalid td {
      background: rgba(207, 19, 34, 0.04);
    }
    @media (max-width: 1100px) {
      .layout {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class WorkbenchComponent implements OnInit {
  protected readonly store = inject(WorkbenchStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);

  protected readonly modes = computed<readonly CrAccountingMode[]>(() => allowedModes(this.store.batchType()));
  protected readonly mode = computed<CrAccountingMode | null>(() => this.store.accountingMode() ?? this.modes()[0] ?? null);
  protected readonly factoring = computed(() => isFactoring(this.store.batchType()));
  protected readonly currency = computed(() => this.store.banks().find((bank) => bank.id === this.store.bankAccountId())?.currency ?? 'EUR');
  protected readonly allValidSelected = computed(
    () => this.store.validIds().length > 0 && this.store.validIds().every((id) => this.store.selectedIds().includes(id)),
  );
  protected readonly canCreate = computed(() => {
    const sim = this.store.simulation();
    return this.store.selectedIds().length > 0 && sim !== null && sim.valid && !(sim.credit_line?.exceeds ?? false) && (!this.factoring() || this.store.factorName().trim() !== '');
  });

  ngOnInit(): void {
    void this.store.init();
  }

  protected onType(type: CrBatchType): void {
    const first = allowedModes(type)[0] ?? null;
    void this.store.setFilters({ batchType: type, accountingMode: first });
  }

  protected mandateIssue(errors: readonly string[]): boolean {
    return needsMandate(this.store.batchType()) && errors.some((code) => code.includes('mandate') || code.startsWith('b2b_') || code === 'ebill_direct_debit_active');
  }

  protected async simulate(): Promise<void> {
    const outcome = await this.store.simulate();
    if (!outcome.ok && outcome.errorKey) {
      this.message.error(this.translate.instant(outcome.errorKey));
    }
  }

  protected async create(): Promise<void> {
    const { outcome, batch } = await this.store.create();
    if (!outcome.ok) {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'collections.error.generic'));
      return;
    }
    if (batch !== null) {
      this.message.success(this.translate.instant('collections.message.batchCreated'));
      await this.router.navigate(['/collection-remittances/batches'], { queryParams: { open: batch.id } });
    }
  }
}
