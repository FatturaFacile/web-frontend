import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { DlFacility, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { DlOutcome } from './debt-leasing.util';
import { emptyFacilityForm, facilityFormOf, facilityPayloadOf } from './guarantee-form';
import { GuaranteesStore } from './guarantees.store';
import { DebtLeasingLookupsStore } from './lookups.store';
import { OutcomeAlertComponent } from './outcome-alert.component';

/** Create / edit modal of a guarantee facility (castelletto): the ceiling a bank grants for the guarantees it issues. */
@Component({
  selector: 'app-dl-facility-form',
  imports: [
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    OutcomeAlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './debt-leasing.scss',
  template: `
    <nz-modal
      [nzVisible]="visible()"
      [nzWidth]="640"
      [nzTitle]="
        (facility() ? 'debtLeasing.facility.editTitle' : 'debtLeasing.facility.createTitle')
          | translate
      "
      [nzFooter]="footer"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <app-dl-outcome-alert [outcome]="outcome()" (dismissed)="outcome.set(null)" />
        <form [formGroup]="form" autocomplete="off" (ngSubmit)="save()">
          <div class="form-grid">
            <label class="field" for="dl-f-code">
              <span>{{ 'debtLeasing.field.code' | translate }}</span>
              <input nz-input id="dl-f-code" formControlName="code" maxlength="40" />
            </label>
            <label class="field" for="dl-f-bank">
              <span>{{ 'debtLeasing.field.bank' | translate }}</span>
              <nz-select nzId="dl-f-bank" nzShowSearch formControlName="issuer_bank_id">
                @for (option of lookups.contacts(); track option.id) {
                  <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="dl-f-currency">
              <span>{{ 'debtLeasing.field.currency' | translate }}</span>
              <input nz-input id="dl-f-currency" formControlName="currency" maxlength="3" />
            </label>
            <label class="field" for="dl-f-ceiling">
              <span>{{ 'debtLeasing.field.ceiling' | translate }}</span>
              <input
                nz-input
                id="dl-f-ceiling"
                inputmode="decimal"
                formControlName="ceiling_amount"
              />
            </label>
            <label class="field" for="dl-f-from">
              <span>{{ 'debtLeasing.field.validFrom' | translate }}</span>
              <input nz-input id="dl-f-from" type="date" formControlName="valid_from" />
            </label>
            <label class="field" for="dl-f-until">
              <span>{{ 'debtLeasing.field.validUntil' | translate }}</span>
              <input nz-input id="dl-f-until" type="date" formControlName="valid_until" />
            </label>
            <label class="field" for="dl-f-description">
              <span>{{ 'debtLeasing.field.description' | translate }}</span>
              <input nz-input id="dl-f-description" formControlName="description" maxlength="255" />
            </label>
            <div class="field field-check">
              <label nz-checkbox for="dl-f-active" nzId="dl-f-active" formControlName="is_active">{{
                'debtLeasing.field.active' | translate
              }}</label>
            </div>
          </div>
        </form>
      </ng-container>
    </nz-modal>

    <ng-template #footer>
      <button nz-button type="button" data-test="cancel" (click)="closed.emit()">
        {{ 'debtLeasing.action.cancel' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="save"
        [disabled]="form.invalid"
        [nzLoading]="store.saving()"
        (click)="save()"
      >
        {{ 'debtLeasing.action.save' | translate }}
      </button>
    </ng-template>
  `,
})
export class FacilityFormComponent {
  readonly visible = input(false);
  readonly facility = input<DlFacility | null>(null);
  readonly closed = output<void>();
  readonly saved = output<void>();

  protected readonly store = inject(GuaranteesStore);
  protected readonly lookups = inject(DebtLeasingLookupsStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly outcome = signal<DlOutcome | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    ...emptyFacilityForm(),
    code: ['', Validators.required],
    issuer_bank_id: ['', Validators.required],
    currency: ['EUR', [Validators.required, Validators.minLength(3)]],
    ceiling_amount: ['', Validators.required],
  });

  constructor() {
    effect(() => {
      if (this.visible()) {
        const facility = this.facility();
        untracked(() => {
          this.form.reset(facility ? facilityFormOf(facility) : emptyFacilityForm());
          this.outcome.set(null);
          void this.lookups.loadAll();
        });
      }
    });
  }

  protected async save(): Promise<void> {
    if (this.form.invalid) {
      return;
    }
    const outcome = await this.store.saveFacility(
      facilityPayloadOf(this.form.getRawValue()),
      this.facility()?.id,
    );
    if (outcome.ok) {
      this.message.success(this.i18n.instant('debtLeasing.message.facilitySaved'));
      this.saved.emit();
    } else {
      this.outcome.set(outcome);
    }
  }
}
