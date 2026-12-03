import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Art165Statement, FrontierCrossBorderApiService, I18nService } from '@core';
import { downloadBlob, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { CrudOption } from '../shared/crud/crud.types';
import { reportHttpError } from '../shared/hr-http.util';
import { Art165StatementViewComponent } from './art165-statement-view.component';

/** Annual Art. 165 TUIR statement of a new frontier worker, plus a free simulator of the foreign tax credit. */
@Component({
  selector: 'app-art165-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzInputNumberModule,
    NzSelectModule,
    TranslatePipe,
    Art165StatementViewComponent,
  ],
  template: `
    <nz-card [nzTitle]="'xborder.art165.statementTitle' | translate">
      <div class="flex gap-2 flex-wrap items-end mb-3">
        <div>
          <label for="a165-employee">{{ 'xborder.field.employee' | translate }}</label><br />
          <nz-select id="a165-employee" class="w-field-lg" nzShowSearch [ngModel]="employeeId()" (ngModelChange)="employeeId.set($event)">
            @for (option of employees(); track option.value) {
              <nz-option [nzValue]="option.value" [nzLabel]="option.label ?? option.value" />
            }
          </nz-select>
        </div>
        <div>
          <label for="a165-rate">{{ 'xborder.field.exchangeRate' | translate }}</label><br />
          <nz-input-number id="a165-rate" [nzStep]="0.0001" [nzMin]="0" [ngModel]="rate()" (ngModelChange)="rate.set($event)" />
        </div>
        <div>
          <label for="a165-other">{{ 'xborder.field.otherIncomeEur' | translate }}</label><br />
          <nz-input-number id="a165-other" [nzMin]="0" [ngModel]="otherIncome()" (ngModelChange)="otherIncome.set($event)" />
        </div>
        <button nz-button nzType="primary" [disabled]="!employeeId()" (click)="load()">{{ 'xborder.art165.calculate' | translate }}</button>
        @if (canWrite()) {
          <button nz-button [disabled]="!statement()?.applicable" (click)="freeze()">{{ 'xborder.art165.save' | translate }}</button>
        }
        <button nz-button [disabled]="!statement()" (click)="pdf()">{{ 'xborder.art165.pdf' | translate }}</button>
      </div>
      <app-art165-statement-view [statement]="statement()" />
    </nz-card>

    <nz-card class="mt-3" [nzTitle]="'xborder.art165.simulatorTitle' | translate">
      <p>{{ 'xborder.art165.simulatorHint' | translate }}</p>
      <div class="flex gap-2 flex-wrap items-end mb-3">
        <div>
          <label for="sim-gross">{{ 'xborder.field.grossIncomeChf' | translate }}</label><br />
          <nz-input-number id="sim-gross" [nzMin]="0" [ngModel]="simGross()" (ngModelChange)="simGross.set($event ?? 0)" />
        </div>
        <div>
          <label for="sim-social">{{ 'xborder.field.socialChf' | translate }}</label><br />
          <nz-input-number id="sim-social" [nzMin]="0" [ngModel]="simSocial()" (ngModelChange)="simSocial.set($event ?? 0)" />
        </div>
        <div>
          <label for="sim-tax">{{ 'xborder.field.swissTaxPaidChf' | translate }}</label><br />
          <nz-input-number id="sim-tax" [nzMin]="0" [ngModel]="simTax()" (ngModelChange)="simTax.set($event ?? 0)" />
        </div>
        <div>
          <label for="sim-rate">{{ 'xborder.field.exchangeRate' | translate }}</label><br />
          <nz-input-number id="sim-rate" [nzStep]="0.0001" [nzMin]="0" [ngModel]="simRate()" (ngModelChange)="simRate.set($event ?? 0)" />
        </div>
        <div>
          <label for="sim-other">{{ 'xborder.field.otherIncomeEur' | translate }}</label><br />
          <nz-input-number id="sim-other" [nzMin]="0" [ngModel]="simOther()" (ngModelChange)="simOther.set($event)" />
        </div>
        <button nz-button nzType="primary" [disabled]="simRate() <= 0" (click)="simulate()">{{ 'xborder.art165.simulate' | translate }}</button>
      </div>
      <app-art165-statement-view [statement]="simulation()" />
    </nz-card>
  `,
})
export class Art165PanelComponent {
  readonly employees = input<CrudOption[]>([]);
  readonly year = input.required<number>();
  readonly canWrite = input(false);

  private readonly api = inject(FrontierCrossBorderApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly employeeId = signal<string | null>(null);
  protected readonly rate = signal<number | null>(null);
  protected readonly otherIncome = signal<number | null>(null);
  protected readonly statement = signal<Art165Statement | null>(null);

  protected readonly simGross = signal(0);
  protected readonly simSocial = signal(0);
  protected readonly simTax = signal(0);
  protected readonly simRate = signal(1);
  protected readonly simOther = signal<number | null>(null);
  protected readonly simulation = signal<Art165Statement | null>(null);

  protected load(): void {
    const id = this.employeeId();
    if (!id) {
      return;
    }
    this.api.getStatement(id, this.query()).subscribe({
      next: (res) => this.statement.set(res.data),
      error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
    });
  }

  protected freeze(): void {
    const id = this.employeeId();
    if (!id) {
      return;
    }
    this.api.saveStatement(id, this.query()).subscribe({
      next: (res) => {
        this.statement.set(res.data);
        this.message.success(this.i18n.translate('xborder.art165.saved'));
      },
      error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
    });
  }

  protected pdf(): void {
    const id = this.employeeId();
    if (!id) {
      return;
    }
    this.api.statementPdf(id, this.query()).subscribe({
      next: (blob) => downloadBlob(blob, `art165-${this.year()}-${id}.pdf`),
      error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
    });
  }

  protected simulate(): void {
    this.api
      .simulateArt165({
        year: this.year(),
        gross_income_chf: this.simGross(),
        social_contributions_chf: this.simSocial(),
        swiss_tax_paid_chf: this.simTax(),
        exchange_rate: this.simRate(),
        other_income_eur: this.simOther(),
      })
      .subscribe({
        next: (res) => this.simulation.set(res.data),
        error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
      });
  }

  private query(): { year: number; exchange_rate?: number | null; other_income_eur?: number | null } {
    return { year: this.year(), exchange_rate: this.rate(), other_income_eur: this.otherIncome() };
  }
}
