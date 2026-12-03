import { Component, inject, OnInit } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { SelfBillingStore } from './self-billing.store';
import { SourcesTableComponent } from './sources-table.component';

/** The approved receipts and certified SAL of an active agreement that are not billed yet. */
@Component({
  selector: 'app-sources-page',
  imports: [
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    PageHeaderComponent,
    ProblemAlertComponent,
    ReactiveFormsModule,
    SourcesTableComponent,
    TranslatePipe,
  ],
  providers: [SelfBillingStore],
  template: `
    <app-page-header [title]="'SELF_BILLING.PAGE_TITLE.SOURCES' | translate" [subtitle]="'SELF_BILLING.TITLE' | translate" />

    <app-sp-problem-alert [problem]="store.error()" prefix="SELF_BILLING.ERROR." [upperCase]="true" />

    <form class="filters" [formGroup]="form" (ngSubmit)="load()">
      <div class="agreement">
        <label for="sources-agreement">{{ 'SELF_BILLING.FIELD.AGREEMENT_NUMBER' | translate }}</label>
        <nz-select nzId="sources-agreement" formControlName="agreementId" nzShowSearch>
          @for (agreement of store.agreements(); track agreement.id) {
            <nz-option [nzValue]="agreement.id" [nzLabel]="agreement.agreementNumber + ' - ' + (agreement.supplierName ?? '')" />
          }
        </nz-select>
      </div>
      <div>
        <label for="sources-from">{{ 'SELF_BILLING.FIELD.PERIOD_FROM' | translate }}</label>
        <input nz-input id="sources-from" type="date" formControlName="from" />
      </div>
      <div>
        <label for="sources-to">{{ 'SELF_BILLING.FIELD.PERIOD_TO' | translate }}</label>
        <input nz-input id="sources-to" type="date" formControlName="to" />
      </div>
      <button nz-button nzType="primary" type="submit" [disabled]="form.invalid" data-testid="load-sources">{{ 'COMMON.SEARCH' | translate }}</button>
    </form>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-card>
        <app-sources-table [groups]="store.sources()" />
      </nz-card>
    </nz-spin>
  `,
  styles: `
    .filters {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 12px;
    }
    .agreement {
      min-width: 320px;
    }
    label {
      display: block;
      margin-bottom: 4px;
    }
  `,
})
export class SourcesPageComponent implements OnInit {
  protected readonly store = inject(SelfBillingStore);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly form = this.fb.group({
    agreementId: ['', Validators.required],
    from: [''],
    to: [''],
  });

  ngOnInit(): void {
    this.store.loadAgreements({ status: 'ACTIVE', perPage: 100 });
  }

  load(): void {
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    this.store.loadSources({ agreementId: value.agreementId, from: value.from || null, to: value.to || null });
  }
}
