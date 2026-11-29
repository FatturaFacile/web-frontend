import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  OnInit,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { map } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { I18nService, NuBillingDocument, NuPackage, NuRecord, NuServiceKind } from '@core';
import { TranslatePipe } from '@shared';
import { NutritionBillingBreakdownComponent } from './nutrition-billing-breakdown.component';
import { NutritionFeedbackComponent } from './nutrition-shared.components';
import { NutritionBillingStore, NutritionLookupStore } from './nutrition.stores';
import {
  billingPayloadOf,
  blankBillingForm,
  canBill,
  errorText,
  feedbackOf,
  NuBillingFormValue,
  NuFeedback,
  PREVIEW_DEBOUNCE_MS,
  swissProfileComplete,
} from './nutrition.util';

type LineGroup = FormGroup<{
  description: FormControl<string>;
  amount: FormControl<number | null>;
}>;
type ServiceGroup = FormGroup<{
  code: FormControl<string>;
  units: FormControl<number | null>;
  quantity: FormControl<number | null>;
}>;

/**
 * Invoice builder of the healthcare billing: Italian fee lines or a care package price (service kind healthcare or wellness, traceable payment) and
 * Swiss tariff 590 services. Every change asks the API for the preview breakdown (debounced, the last request wins); the invoice is created from it.
 * The host provides the {@link NutritionBillingStore}.
 */
@Component({
  selector: 'app-nutrition-invoice-builder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NutritionBillingBreakdownComponent,
    NutritionFeedbackComponent,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './nutrition.scss',
  template: `
    <app-nutrition-feedback [feedback]="feedback()"></app-nutrition-feedback>

    @if (!record().customer_id) {
      <nz-alert
        class="feedback"
        nzType="warning"
        nzShowIcon
        data-test="customer-required"
        [nzMessage]="'NUTRITION.ERR.customer_required' | translate"
      ></nz-alert>
    }
    @if (jurisdiction() === 'CH' && store.profile() && !swissComplete()) {
      <nz-alert
        class="feedback"
        nzType="warning"
        nzShowIcon
        data-test="swiss-incomplete"
        [nzMessage]="'NUTRITION.ERR.swiss_profile_incomplete' | translate"
      ></nz-alert>
    }

    <form [formGroup]="form" data-test="invoice-form" novalidate>
      <div class="form-grid">
        <label class="field" for="nu-bill-package">
          <span>{{ 'NUTRITION.FIELD.carePackage' | translate }}</span>
          <nz-select
            nzId="nu-bill-package"
            nzAllowClear
            formControlName="care_package_id"
            [nzPlaceHolder]="'NUTRITION.HINT.billPackage' | translate"
          >
            @for (item of packages(); track item.id) {
              <nz-option
                [nzValue]="item.id"
                [nzLabel]="item.name + ' · ' + item.total_price + ' ' + item.currency"
              ></nz-option>
            }
          </nz-select>
        </label>
        @if (jurisdiction() === 'IT') {
          <label class="field" for="nu-bill-kind">
            <span>{{ 'NUTRITION.BILL.serviceKind' | translate }}</span>
            <nz-select nzId="nu-bill-kind" formControlName="service_kind">
              @for (kind of kinds; track kind) {
                <nz-option
                  [nzValue]="kind"
                  [nzLabel]="'NUTRITION.V.SERVICE_KIND.' + kind | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field inline" for="nu-bill-traceable">
            <nz-switch
              nzId="nu-bill-traceable"
              formControlName="payment_traceable"
              data-test="traceable"
            ></nz-switch>
            <span>{{ 'NUTRITION.BILL.paymentTraceable' | translate }}</span>
          </label>
        }
      </div>

      @if (jurisdiction() === 'IT') {
        <h4 class="section-title">{{ 'NUTRITION.BILL.lines' | translate }}</h4>
        <p class="hint">{{ 'NUTRITION.HINT.billLines' | translate }}</p>
        <div formArrayName="lines">
          @for (line of lines.controls; track line; let index = $index) {
            <div class="line-row" [formGroupName]="index" [attr.data-test]="'line-' + index">
              <label class="field" [for]="'nu-line-desc-' + index">
                <span>{{ 'NUTRITION.BILL.description' | translate }}</span>
                <input
                  nz-input
                  [id]="'nu-line-desc-' + index"
                  maxlength="255"
                  formControlName="description"
                />
              </label>
              <label class="field" [for]="'nu-line-amount-' + index">
                <span>{{ 'NUTRITION.BILL.amount' | translate }}</span>
                <nz-input-number
                  [nzId]="'nu-line-amount-' + index"
                  [nzMin]="0.01"
                  [nzMax]="1000000"
                  [nzStep]="5"
                  formControlName="amount"
                ></nz-input-number>
              </label>
              <button
                nz-button
                nzDanger
                type="button"
                [attr.data-test]="'remove-line-' + index"
                (click)="removeLine(index)"
              >
                {{ 'NUTRITION.BTN.remove' | translate }}
              </button>
            </div>
          }
        </div>
        <button nz-button type="button" data-test="add-line" (click)="addLine()">
          {{ 'NUTRITION.BILL.addLine' | translate }}
        </button>
      } @else {
        <h4 class="section-title">{{ 'NUTRITION.BILL.services' | translate }}</h4>
        <label class="field" for="nu-bill-service-add">
          <span>{{ 'NUTRITION.BILL.addService' | translate }}</span>
          <nz-select
            nzId="nu-bill-service-add"
            [ngModel]="null"
            [ngModelOptions]="{ standalone: true }"
            (ngModelChange)="addService($event)"
            [nzPlaceHolder]="'NUTRITION.BILL.pickService' | translate"
          >
            @for (service of tariff(); track service.code) {
              <nz-option
                [nzValue]="service.code"
                [nzLabel]="service.code + ' · ' + service.description + ' (' + service.units + ')'"
              ></nz-option>
            }
          </nz-select>
        </label>
        <div formArrayName="services">
          @for (service of services.controls; track service; let index = $index) {
            <div class="line-row" [formGroupName]="index" [attr.data-test]="'service-' + index">
              <div class="field">
                <span>{{ 'NUTRITION.BILL.tariffCode' | translate }}</span>
                <strong>{{ service.controls.code.value }}</strong>
              </div>
              <label class="field" [for]="'nu-service-units-' + index">
                <span>{{ 'NUTRITION.BILL.units' | translate }}</span>
                <nz-input-number
                  [nzId]="'nu-service-units-' + index"
                  [nzMin]="1"
                  [nzMax]="200"
                  formControlName="units"
                ></nz-input-number>
              </label>
              <label class="field" [for]="'nu-service-qty-' + index">
                <span>{{ 'NUTRITION.BILL.quantity' | translate }}</span>
                <nz-input-number
                  [nzId]="'nu-service-qty-' + index"
                  [nzMin]="1"
                  [nzMax]="100"
                  formControlName="quantity"
                ></nz-input-number>
              </label>
              <button
                nz-button
                nzDanger
                type="button"
                [attr.data-test]="'remove-service-' + index"
                (click)="removeService(index)"
              >
                {{ 'NUTRITION.BTN.remove' | translate }}
              </button>
            </div>
          }
        </div>
      }
    </form>

    <h4 class="section-title">{{ 'NUTRITION.BILL.preview' | translate }}</h4>
    <nz-spin [nzSpinning]="store.previewing()">
      @if (previewError(); as message) {
        <nz-alert
          nzType="error"
          nzShowIcon
          data-test="preview-error"
          [nzMessage]="message"
        ></nz-alert>
      }
      @if (store.bill(); as bill) {
        <app-nutrition-billing-breakdown [bill]="bill"></app-nutrition-billing-breakdown>
      } @else if (!store.previewing() && !previewError()) {
        <p class="hint" data-test="preview-empty">
          {{ 'NUTRITION.BILL.previewEmpty' | translate }}
        </p>
      }
    </nz-spin>

    <div class="row-actions">
      <button
        nz-button
        nzType="primary"
        data-test="create-invoice"
        [disabled]="!canCreate()"
        [nzLoading]="store.busy()"
        (click)="create()"
      >
        {{ 'NUTRITION.BILL.createInvoice' | translate }}
      </button>
    </div>
  `,
})
export class NutritionInvoiceBuilderComponent implements OnInit {
  protected readonly store = inject(NutritionBillingStore);
  private readonly lookup = inject(NutritionLookupStore);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly i18n = inject(I18nService);

  readonly record = input.required<NuRecord>();
  /** Packages that can be billed (the one preselected is `packageId`). */
  readonly packages = input<NuPackage[]>([]);
  readonly packageId = input<string | null>(null);

  readonly created = output<NuBillingDocument>();

  protected readonly kinds: readonly NuServiceKind[] = ['healthcare', 'wellness'];
  protected readonly feedback = signal<NuFeedback | null>(null);

  protected readonly lines = this.fb.array<LineGroup>([]);
  protected readonly services = this.fb.array<ServiceGroup>([]);
  protected readonly form = this.fb.group({
    care_package_id: this.fb.control<string | null>(null),
    service_kind: this.fb.control<NuServiceKind>('healthcare'),
    payment_traceable: this.fb.control(true),
    lines: this.lines,
    services: this.services,
  });

  private readonly value = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue() as NuBillingFormValue)),
    { initialValue: this.form.getRawValue() as NuBillingFormValue },
  );

  protected readonly jurisdiction = this.store.jurisdiction;
  protected readonly tariff = computed(() => this.lookup.catalogs()?.tariff_590 ?? []);
  protected readonly swissComplete = computed(() => {
    const profile = this.store.profile();
    return profile ? swissProfileComplete(profile) : false;
  });
  protected readonly previewError = computed(() => {
    const error = this.store.previewError();
    return error ? errorText(error, (key, params) => this.i18n.translate(key, params)) : null;
  });
  protected readonly canCreate = computed(
    () =>
      !!this.record().customer_id &&
      canBill(this.value(), this.jurisdiction()) &&
      !!this.store.bill() &&
      !this.store.previewing() &&
      !this.store.busy(),
  );

  constructor() {
    // The package of the quick action is preselected.
    effect(() => {
      const packageId = this.packageId();
      untracked(() => this.form.patchValue({ care_package_id: packageId }));
    });

    // Preview of the breakdown: wait for the typing to settle, the store cancels the request it replaces.
    effect((onCleanup) => {
      const value = this.value();
      const jurisdiction = this.jurisdiction();
      const id = this.record().id;

      if (!canBill(value, jurisdiction)) {
        untracked(() => this.store.clearPreview());
        return;
      }

      const timer = setTimeout(
        () => this.store.previewBill(id, billingPayloadOf(value, jurisdiction)),
        PREVIEW_DEBOUNCE_MS,
      );
      onCleanup(() => clearTimeout(timer));
    });
  }

  async ngOnInit(): Promise<void> {
    const blank = blankBillingForm(this.packageId());
    this.lines.clear();
    this.services.clear();
    this.form.patchValue({
      care_package_id: blank.care_package_id,
      service_kind: blank.service_kind,
      payment_traceable: blank.payment_traceable,
    });
    await Promise.all([
      this.lookup.load(),
      this.store.profile() ? Promise.resolve() : this.store.loadProfile(),
    ]);
  }

  protected addLine(): void {
    this.lines.push(
      this.fb.group({
        description: this.fb.control('', [Validators.required, Validators.maxLength(255)]),
        amount: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
      }),
    );
  }

  protected removeLine(index: number): void {
    this.lines.removeAt(index);
  }

  protected addService(code: string | null): void {
    if (!code) {
      return;
    }
    const units = this.tariff().find((service) => service.code === code)?.units ?? null;
    this.services.push(
      this.fb.group({
        code: this.fb.control(code),
        units: this.fb.control<number | null>(units, Validators.min(1)),
        quantity: this.fb.control<number | null>(1, Validators.min(1)),
      }),
    );
  }

  protected removeService(index: number): void {
    this.services.removeAt(index);
  }

  protected async create(): Promise<void> {
    if (!this.canCreate()) {
      return;
    }
    const result = await this.store.createInvoice(
      this.record().id,
      billingPayloadOf(this.form.getRawValue() as NuBillingFormValue, this.jurisdiction()),
    );
    this.feedback.set(feedbackOf(result, 'NUTRITION.FEEDBACK.invoiceCreated'));
    if (result.ok && result.document) {
      this.created.emit(result.document);
    }
  }
}
