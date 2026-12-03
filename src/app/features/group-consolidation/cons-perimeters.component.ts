import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { ConsPerimeter, ConsPerimeterPayload, PermissionsService, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { ConsErrorComponent } from './cons-error.component';
import { GroupConsolidationStore } from './group-consolidation.store';
import {
  CONS_MODULE,
  CONS_PRESENTATION_CURRENCIES,
  enumKey,
  statusTone,
} from './group-consolidation.util';

interface PerimeterForm extends ConsPerimeterPayload {
  id: string | null;
}

function emptyForm(year: number): PerimeterForm {
  return {
    id: null,
    code: '',
    name: '',
    holding_tenant_id: '',
    presentation_currency: 'CHF',
    accounting_standard: 'oic_17',
    fiscal_year: year,
    period_start: `${year}-01-01`,
    period_end: `${year}-12-31`,
    fx_tolerance: '1.00',
    in_transit_tolerance: '100.00',
  };
}

/** Dashboard of the consolidation perimeters: list, create, edit and delete; opens the workspace of a perimeter. */
@Component({
  selector: 'app-cons-perimeters',
  imports: [
    FormsModule,
    RouterLink,
    TranslatePipe,
    NzBadgeModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    ConsErrorComponent,
  ],
  template: `
    <div class="cons-head">
      <h2>{{ 'CONS.UI.PERIMETERS_TITLE' | translate }}</h2>
      @if (canWrite) {
        <button nz-button nzType="primary" (click)="create()" data-testid="cons-perimeter-new">
          {{ 'CONS.UI.NEW_PERIMETER' | translate }}
        </button>
      }
    </div>
    <app-cons-error />
    <nz-table
      [nzData]="store.perimeters()"
      [nzLoading]="store.loading()"
      [nzFrontPagination]="false"
      [nzTotal]="store.perimetersTotal()"
      [nzPageIndex]="store.perimetersPage()"
      [nzPageSize]="20"
      (nzPageIndexChange)="store.loadPerimeters($event)"
      nzSize="small"
      data-testid="cons-perimeters-table"
    >
      <thead>
        <tr>
          <th>{{ 'CONS.UI.COL_CODE' | translate }}</th>
          <th>{{ 'CONS.UI.COL_NAME' | translate }}</th>
          <th>{{ 'CONS.UI.COL_FISCAL_YEAR' | translate }}</th>
          <th>{{ 'CONS.UI.COL_STANDARD' | translate }}</th>
          <th>{{ 'CONS.UI.COL_CURRENCY' | translate }}</th>
          <th>{{ 'CONS.UI.COL_ENTITIES' | translate }}</th>
          <th>{{ 'CONS.UI.COL_STATUS' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (perimeter of store.perimeters(); track perimeter.id) {
          <tr data-testid="cons-perimeter-row">
            <td>
              <a [routerLink]="['/group-consolidation/perimeters', perimeter.id]">{{
                perimeter.code
              }}</a>
            </td>
            <td>{{ perimeter.name }}</td>
            <td>{{ perimeter.fiscal_year }}</td>
            <td>{{ standardKey(perimeter) | translate }}</td>
            <td>{{ perimeter.presentation_currency }}</td>
            <td>{{ perimeter.nodes_count }}</td>
            <td>
              <nz-badge [nzStatus]="tone(perimeter)" [nzText]="statusKey(perimeter) | translate" />
            </td>
            <td class="actions">
              <a
                nz-button
                nzSize="small"
                [routerLink]="['/group-consolidation/perimeters', perimeter.id]"
              >
                {{ 'CONS.UI.OPEN' | translate }}
              </a>
              @if (canWrite && perimeter.status !== 'finalized') {
                <button
                  nz-button
                  nzSize="small"
                  (click)="edit(perimeter)"
                  data-testid="cons-perimeter-edit"
                >
                  {{ 'CONS.UI.EDIT' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  (click)="confirmDelete(perimeter)"
                  data-testid="cons-perimeter-delete"
                >
                  {{ 'CONS.UI.DELETE' | translate }}
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      [nzVisible]="form() !== null"
      [nzTitle]="'CONS.UI.PERIMETER_FORM' | translate"
      [nzOkText]="'CONS.UI.SAVE' | translate"
      [nzCancelText]="'CONS.UI.CANCEL' | translate"
      [nzOkDisabled]="!valid()"
      [nzOkLoading]="store.saving()"
      (nzOnOk)="save()"
      (nzOnCancel)="form.set(null)"
    >
      <ng-container *nzModalContent>
        @if (form(); as current) {
          <div class="cons-form">
            <label for="cons-p-code">{{ 'CONS.UI.COL_CODE' | translate }}</label>
            <input
              nz-input
              id="cons-p-code"
              maxlength="40"
              [ngModel]="current.code"
              (ngModelChange)="patch({ code: $event })"
            />
            <label for="cons-p-name">{{ 'CONS.UI.COL_NAME' | translate }}</label>
            <input
              nz-input
              id="cons-p-name"
              [ngModel]="current.name"
              (ngModelChange)="patch({ name: $event })"
            />
            <label for="cons-p-holding">{{ 'CONS.UI.HOLDING' | translate }}</label>
            <nz-select
              nzId="cons-p-holding"
              [ngModel]="current.holding_tenant_id"
              (ngModelChange)="patch({ holding_tenant_id: $event })"
            >
              @for (company of store.internalCompanies(); track company.tenant_id) {
                <nz-option [nzValue]="company.tenant_id" [nzLabel]="company.name" />
              }
            </nz-select>
            <label for="cons-p-currency">{{ 'CONS.UI.COL_CURRENCY' | translate }}</label>
            <nz-select
              nzId="cons-p-currency"
              [ngModel]="current.presentation_currency"
              (ngModelChange)="patch({ presentation_currency: $event })"
            >
              @for (currency of currencies; track currency) {
                <nz-option [nzValue]="currency" [nzLabel]="currency" />
              }
            </nz-select>
            <label for="cons-p-standard">{{ 'CONS.UI.COL_STANDARD' | translate }}</label>
            <nz-select
              nzId="cons-p-standard"
              [ngModel]="current.accounting_standard"
              (ngModelChange)="patch({ accounting_standard: $event })"
            >
              @for (option of standards(); track option.value) {
                <nz-option [nzValue]="option.value" [nzLabel]="option.label_key | translate" />
              }
            </nz-select>
            <label for="cons-p-year">{{ 'CONS.UI.COL_FISCAL_YEAR' | translate }}</label>
            <nz-input-number
              nzId="cons-p-year"
              [ngModel]="current.fiscal_year"
              (ngModelChange)="patch({ fiscal_year: $event ?? current.fiscal_year })"
              [nzMin]="2000"
              [nzMax]="2100"
            />
            <label for="cons-p-start">{{ 'CONS.UI.PERIOD_START' | translate }}</label>
            <input
              nz-input
              id="cons-p-start"
              type="date"
              [ngModel]="current.period_start"
              (ngModelChange)="patch({ period_start: $event })"
            />
            <label for="cons-p-end">{{ 'CONS.UI.PERIOD_END' | translate }}</label>
            <input
              nz-input
              id="cons-p-end"
              type="date"
              [ngModel]="current.period_end"
              (ngModelChange)="patch({ period_end: $event })"
            />
            <label for="cons-p-fx">{{ 'CONS.UI.FX_TOLERANCE' | translate }}</label>
            <input
              nz-input
              id="cons-p-fx"
              inputmode="decimal"
              [ngModel]="current.fx_tolerance"
              (ngModelChange)="patch({ fx_tolerance: $event })"
            />
            <label for="cons-p-transit">{{ 'CONS.UI.IN_TRANSIT_TOLERANCE' | translate }}</label>
            <input
              nz-input
              id="cons-p-transit"
              inputmode="decimal"
              [ngModel]="current.in_transit_tolerance"
              (ngModelChange)="patch({ in_transit_tolerance: $event })"
            />
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: [
    '.cons-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}.actions{display:flex;gap:8px}.cons-form{display:grid;grid-template-columns:200px 1fr;gap:10px 12px;align-items:center}',
  ],
})
export class ConsPerimetersComponent implements OnInit {
  protected readonly store = inject(GroupConsolidationStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);

  protected readonly canWrite = inject(PermissionsService).canWrite(CONS_MODULE);
  protected readonly currencies = CONS_PRESENTATION_CURRENCIES;
  protected readonly form = signal<PerimeterForm | null>(null);
  protected readonly standards = computed(() => this.store.dictionary()?.standards ?? []);
  protected readonly valid = computed(() => {
    const form = this.form();

    return (
      form !== null &&
      form.code.trim() !== '' &&
      form.name.trim() !== '' &&
      form.holding_tenant_id !== '' &&
      form.period_start !== '' &&
      form.period_end >= form.period_start
    );
  });

  ngOnInit(): void {
    void this.store.loadDictionary();
    void this.store.loadPerimeters(1);
  }

  protected standardKey(perimeter: ConsPerimeter): string {
    return enumKey('STANDARD', perimeter.accounting_standard);
  }

  protected statusKey(perimeter: ConsPerimeter): string {
    return enumKey('STATUS', perimeter.status);
  }

  protected tone(perimeter: ConsPerimeter): 'default' | 'processing' | 'warning' | 'success' {
    return statusTone(perimeter.status);
  }

  protected create(): void {
    const first = this.store.internalCompanies()[0];

    this.form.set({
      ...emptyForm(new Date().getFullYear()),
      holding_tenant_id: first?.tenant_id ?? '',
    });
  }

  protected edit(perimeter: ConsPerimeter): void {
    this.form.set({
      id: perimeter.id,
      code: perimeter.code,
      name: perimeter.name,
      holding_tenant_id: perimeter.holding_tenant_id,
      presentation_currency: perimeter.presentation_currency,
      accounting_standard: perimeter.accounting_standard,
      fiscal_year: perimeter.fiscal_year,
      period_start: perimeter.period_start,
      period_end: perimeter.period_end,
      fx_tolerance: perimeter.fx_tolerance,
      in_transit_tolerance: perimeter.in_transit_tolerance,
    });
  }

  protected patch(change: Partial<PerimeterForm>): void {
    this.form.update((current) => (current === null ? current : { ...current, ...change }));
  }

  protected async save(): Promise<void> {
    const form = this.form();

    if (form === null || !this.valid()) {
      return;
    }

    const { id, ...payload } = form;

    if (await this.store.savePerimeter(id, payload)) {
      this.form.set(null);
      this.message.success(this.i18n.translate('CONS.UI.SAVED'));
    }
  }

  protected confirmDelete(perimeter: ConsPerimeter): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('CONS.UI.CONFIRM_DELETE_PERIMETER', { code: perimeter.code }),
      nzOkDanger: true,
      nzOkText: this.i18n.translate('CONS.UI.DELETE'),
      nzCancelText: this.i18n.translate('CONS.UI.CANCEL'),
      nzOnOk: async () => {
        if (await this.store.deletePerimeter(perimeter.id)) {
          this.message.success(this.i18n.translate('CONS.UI.DELETED'));
        }
      },
    });
  }
}
