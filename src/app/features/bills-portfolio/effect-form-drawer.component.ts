import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzUploadFile, NzUploadModule } from 'ng-zorro-antd/upload';
import {
  BP_EFFECT_TYPES,
  BpEffectPayload,
  BpEffectType,
  BpEligibleInstallment,
  BpStampAssessment,
  BpSupplierOpenItem,
  TranslateService,
} from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';
import { reportOutcome } from './bills-portfolio.notify';
import {
  addDays,
  blankToNull,
  directionOf,
  exceeds,
  isBill,
  stampColor,
  sumAmounts,
  todayParam,
  toNumber,
} from './bills-portfolio.util';
import { contactName, PortfolioStore } from './portfolio.store';

/**
 * Registration of an instrument in the vault: cheque, pagherò, accepted draft or payable bill, tied to one or more open customer installments (or supplier
 * open items). The stamp duty of a bill is calculated live and compared with the duty declared on the instrument; the front and back scans can be attached
 * at once.
 */
@Component({
  selector: 'app-bp-effect-form-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    NzUploadModule,
  ],
  template: `
    <nz-drawer
      [nzVisible]="visible()"
      nzPlacement="right"
      [nzWidth]="760"
      [nzTitle]="'portfolio.register.title' | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (store.error(); as key) {
          <nz-alert
            nzType="error"
            nzShowIcon
            nzCloseable
            [nzMessage]="key | translate"
            (nzOnClose)="store.clearError()"
          ></nz-alert>
        }
        <form
          [formGroup]="form"
          class="grid"
          data-test="effect-form"
          (submit)="$event.preventDefault()"
        >
          <label class="field" for="bp-type">
            <span>{{ 'portfolio.field.type' | translate }}</span>
            <nz-select nzId="bp-type" formControlName="effect_type">
              @for (value of types; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'portfolio.effectType.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bp-number">
            <span>{{ 'portfolio.field.number' | translate }}</span>
            <input id="bp-number" nz-input formControlName="effect_number" maxlength="40" />
          </label>
          <label class="field" for="bp-party">
            <span>{{
              (direction() === 'ATTIVO' ? 'portfolio.field.customer' : 'portfolio.field.supplier')
                | translate
            }}</span>
            <nz-select nzId="bp-party" nzShowSearch formControlName="party_id">
              @for (contact of parties(); track contact.id) {
                <nz-option [nzValue]="contact.id" [nzLabel]="name(contact)"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bp-amount">
            <span>{{ 'portfolio.field.amount' | translate }}</span>
            <nz-input-number
              nzId="bp-amount"
              formControlName="amount"
              [nzMin]="0.01"
              [nzStep]="0.01"
              [nzPrecision]="2"
            ></nz-input-number>
          </label>
          <label class="field" for="bp-currency">
            <span>{{ 'portfolio.field.currency' | translate }}</span>
            <nz-select nzId="bp-currency" formControlName="currency">
              <nz-option nzValue="EUR" nzLabel="EUR"></nz-option>
              <nz-option nzValue="CHF" nzLabel="CHF"></nz-option>
            </nz-select>
          </label>
          <label class="field" for="bp-issue">
            <span>{{ 'portfolio.field.issueDate' | translate }}</span>
            <input id="bp-issue" nz-input type="date" formControlName="issue_date" />
          </label>
          <label class="field" for="bp-due">
            <span>{{ 'portfolio.field.dueDate' | translate }}</span>
            <input id="bp-due" nz-input type="date" formControlName="due_date" />
          </label>
          <label class="field" for="bp-received">
            <span>{{ 'portfolio.field.receivedOn' | translate }}</span>
            <input id="bp-received" nz-input type="date" formControlName="received_on" />
          </label>
          <label class="field" for="bp-place">
            <span>{{ 'portfolio.field.paymentPlace' | translate }}</span>
            <input id="bp-place" nz-input formControlName="payment_place" maxlength="120" />
          </label>

          <h4 class="wide">{{ 'portfolio.register.domicile' | translate }}</h4>
          <label class="field" for="bp-bank-name">
            <span>{{ 'portfolio.field.domicileBank' | translate }}</span>
            <input
              id="bp-bank-name"
              nz-input
              formControlName="domicile_bank_name"
              maxlength="120"
            />
          </label>
          <label class="field" for="bp-iban">
            <span>IBAN</span>
            <input id="bp-iban" nz-input formControlName="iban" maxlength="34" />
          </label>
          <label class="field" for="bp-abi">
            <span>ABI</span>
            <input id="bp-abi" nz-input formControlName="abi" maxlength="5" />
          </label>
          <label class="field" for="bp-cab">
            <span>CAB</span>
            <input id="bp-cab" nz-input formControlName="cab" maxlength="5" />
          </label>
          <label class="field" for="bp-iid">
            <span>IID</span>
            <input id="bp-iid" nz-input formControlName="swiss_iid" maxlength="5" />
          </label>
          <label class="field" for="bp-bic">
            <span>BIC</span>
            <input id="bp-bic" nz-input formControlName="bic" maxlength="11" />
          </label>

          <h4 class="wide">{{ 'portfolio.register.parties' | translate }}</h4>
          <label class="field" for="bp-drawer">
            <span>{{ 'portfolio.field.drawer' | translate }}</span>
            <input id="bp-drawer" nz-input formControlName="drawer_name" maxlength="140" />
          </label>
          <label class="field" for="bp-drawee">
            <span>{{ 'portfolio.field.drawee' | translate }}</span>
            <input id="bp-drawee" nz-input formControlName="drawee_name" maxlength="140" />
          </label>
          <label class="field" for="bp-payee">
            <span>{{ 'portfolio.field.payee' | translate }}</span>
            <input id="bp-payee" nz-input formControlName="payee_name" maxlength="140" />
          </label>
          <label class="field" for="bp-valuedays">
            <span>{{ 'portfolio.field.valueDays' | translate }}</span>
            <nz-input-number
              nzId="bp-valuedays"
              formControlName="value_days"
              [nzMin]="0"
              [nzMax]="30"
              [nzStep]="1"
            ></nz-input-number>
          </label>

          @if (bill()) {
            <div class="wide stamp" data-test="stamp-box">
              <label class="field" for="bp-stamp">
                <span>{{ 'portfolio.field.stampDeclared' | translate }}</span>
                <nz-input-number
                  nzId="bp-stamp"
                  formControlName="stamp_duty_declared"
                  [nzMin]="0"
                  [nzStep]="0.01"
                  [nzPrecision]="2"
                ></nz-input-number>
              </label>
              @if (stamp(); as s) {
                <div class="figures">
                  <div>
                    {{ 'portfolio.field.stampRate' | translate }}: {{ s.rate_per_mille }} ‰ ({{
                      s.country
                    }})
                  </div>
                  <div>
                    {{ 'portfolio.field.stampExpected' | translate }}:
                    <strong>{{ s.expected | money: form.controls.currency.value }}</strong>
                  </div>
                  <nz-tag [nzColor]="stampColor(s.status)">{{
                    'portfolio.stamp.' + s.status | translate
                  }}</nz-tag>
                  @if (toNumber(s.shortfall) > 0) {
                    <nz-alert
                      nzType="warning"
                      nzShowIcon
                      [nzMessage]="
                        'portfolio.register.stampShortfall' | translate: { amount: s.shortfall }
                      "
                    ></nz-alert>
                  }
                </div>
              }
            </div>
          }

          <label class="field wide" for="bp-notes">
            <span>{{ 'portfolio.field.notes' | translate }}</span>
            <textarea id="bp-notes" nz-input rows="2" formControlName="notes"></textarea>
          </label>
        </form>

        <h4>
          {{
            (direction() === 'ATTIVO'
              ? 'portfolio.register.installments'
              : 'portfolio.register.supplierItems'
            ) | translate
          }}
        </h4>
        @if (direction() === 'ATTIVO') {
          <nz-table
            #rt
            [nzData]="store.receivables()"
            nzSize="small"
            [nzShowPagination]="false"
            [nzFrontPagination]="false"
          >
            <thead>
              <tr>
                <th scope="col" nzWidth="40px"></th>
                <th scope="col">{{ 'portfolio.field.invoice' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.dueDate' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.openAmount' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.covered' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of rt.data; track row.installment_id) {
                <tr>
                  <td>
                    <input
                      type="checkbox"
                      nz-checkbox
                      [checked]="isPicked(row.installment_id)"
                      (change)="toggleReceivable(row, !isPicked(row.installment_id))"
                      [attr.aria-label]="row.invoice_number"
                    />
                  </td>
                  <td>{{ row.invoice_number }} · {{ row.sequence }}</td>
                  <td>{{ row.due_date }}</td>
                  <td>{{ row.open_amount | money: row.currency }}</td>
                  <td>
                    @if (isPicked(row.installment_id)) {
                      <nz-input-number
                        [nzMin]="0.01"
                        [nzMax]="toNumber(row.open_amount)"
                        [nzStep]="0.01"
                        [nzPrecision]="2"
                        [ngModel]="picked()[row.installment_id]"
                        (ngModelChange)="setPicked(row.installment_id, $event)"
                        [ngModelOptions]="{ standalone: true }"
                      ></nz-input-number>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5">{{ 'portfolio.register.noInstallments' | translate }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        } @else {
          <nz-table
            #pt
            [nzData]="store.supplierItems()"
            nzSize="small"
            [nzShowPagination]="false"
            [nzFrontPagination]="false"
          >
            <thead>
              <tr>
                <th scope="col" nzWidth="40px"></th>
                <th scope="col">{{ 'portfolio.field.document' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.dueDate' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.openAmount' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.covered' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of pt.data; track row.ap_open_item_id) {
                <tr>
                  <td>
                    <input
                      type="checkbox"
                      nz-checkbox
                      [checked]="isPicked(row.ap_open_item_id)"
                      (change)="togglePayable(row, !isPicked(row.ap_open_item_id))"
                      [attr.aria-label]="row.document_number"
                    />
                  </td>
                  <td>{{ row.document_number }}</td>
                  <td>{{ row.due_date }}</td>
                  <td>{{ row.open_amount | money: row.currency }}</td>
                  <td>
                    @if (isPicked(row.ap_open_item_id)) {
                      <nz-input-number
                        [nzMin]="0.01"
                        [nzMax]="toNumber(row.open_amount)"
                        [nzStep]="0.01"
                        [nzPrecision]="2"
                        [ngModel]="picked()[row.ap_open_item_id]"
                        (ngModelChange)="setPicked(row.ap_open_item_id, $event)"
                        [ngModelOptions]="{ standalone: true }"
                      ></nz-input-number>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5">{{ 'portfolio.register.noSupplierItems' | translate }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
        <p class="totals" [class.bad]="overAllocated()">
          {{ 'portfolio.register.coveredTotal' | translate }}:
          {{ allocated() | money: form.controls.currency.value }} /
          {{ form.controls.amount.value ?? 0 | money: form.controls.currency.value }}
        </p>

        <h4>{{ 'portfolio.register.scans' | translate }}</h4>
        <div class="scans">
          <nz-upload
            [nzBeforeUpload]="beforeFront"
            [nzShowUploadList]="false"
            nzAccept=".pdf,.png,.jpg,.jpeg"
          >
            <button nz-button type="button">
              {{ 'portfolio.action.uploadFront' | translate }}
            </button>
          </nz-upload>
          <span>{{ front()?.name ?? '' }}</span>
          <nz-upload
            [nzBeforeUpload]="beforeBack"
            [nzShowUploadList]="false"
            nzAccept=".pdf,.png,.jpg,.jpeg"
          >
            <button nz-button type="button">{{ 'portfolio.action.uploadBack' | translate }}</button>
          </nz-upload>
          <span>{{ back()?.name ?? '' }}</span>
        </div>

        <div class="actions">
          <button nz-button type="button" (click)="closed.emit()">
            {{ 'portfolio.action.cancel' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            type="button"
            [disabled]="form.invalid || overAllocated() || store.saving()"
            [nzLoading]="store.saving()"
            (click)="submit()"
          >
            {{ 'portfolio.action.register' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .wide {
      grid-column: 1 / -1;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .stamp {
      display: grid;
      grid-template-columns: 1fr 2fr;
      gap: 12px;
      align-items: start;
    }
    .figures {
      display: grid;
      gap: 4px;
    }
    .totals {
      margin: 8px 0;
      font-weight: 600;
    }
    .totals.bad {
      color: #f5222d;
    }
    .scans {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 16px;
    }
  `,
})
export class EffectFormDrawerComponent {
  protected readonly store = inject(PortfolioStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly visible = input(false);
  readonly closed = output<void>();

  protected readonly types = BP_EFFECT_TYPES;
  protected readonly name = contactName;
  protected readonly stampColor = stampColor;
  protected readonly toNumber = toNumber;

  protected readonly type = signal<BpEffectType>('PAGHERO');
  protected readonly direction = computed(() => directionOf(this.type()));
  protected readonly bill = computed(() => isBill(this.type()));
  protected readonly parties = computed(() =>
    this.direction() === 'ATTIVO' ? this.store.customers() : this.store.suppliers(),
  );
  protected readonly stamp = signal<BpStampAssessment | null>(null);
  protected readonly picked = signal<Record<string, number>>({});
  protected readonly front = signal<NzUploadFile | null>(null);
  protected readonly back = signal<NzUploadFile | null>(null);
  protected readonly allocated = computed(() => sumAmounts(Object.values(this.picked())));
  protected readonly overAllocated = signal(false);
  private stampTicket = 0;

  protected readonly form = this.fb.group({
    effect_type: ['PAGHERO' as BpEffectType, Validators.required],
    effect_number: ['', Validators.required],
    party_id: ['', Validators.required],
    amount: [null as number | null, [Validators.required, Validators.min(0.01)]],
    currency: ['EUR'],
    issue_date: [todayParam(), Validators.required],
    due_date: [addDays(todayParam(), 30), Validators.required],
    received_on: [todayParam()],
    payment_place: [''],
    domicile_bank_name: [''],
    iban: [''],
    abi: ['', Validators.pattern(/^\d{5}$|^$/)],
    cab: ['', Validators.pattern(/^\d{5}$|^$/)],
    swiss_iid: ['', Validators.pattern(/^\d{3,5}$|^$/)],
    bic: [''],
    drawer_name: [''],
    drawee_name: [''],
    payee_name: [''],
    value_days: [0],
    stamp_duty_declared: [null as number | null],
    notes: [''],
  });

  protected readonly beforeFront = (file: NzUploadFile): boolean => {
    this.front.set(file);
    return false;
  };

  protected readonly beforeBack = (file: NzUploadFile): boolean => {
    this.back.set(file);
    return false;
  };

  constructor() {
    effect(() => {
      if (this.visible()) {
        this.reset();
      }
    });

    this.form.controls.effect_type.valueChanges.subscribe((value) => {
      this.type.set(value);
      this.form.controls.party_id.reset('');
      this.picked.set({});
      void this.loadSchedule('');
      void this.recalculateStamp();
    });
    this.form.controls.party_id.valueChanges.subscribe((value) => {
      this.picked.set({});
      void this.loadSchedule(value);
    });
    this.form.valueChanges.subscribe(() => {
      this.overAllocated.set(exceeds(this.allocated(), this.form.controls.amount.value ?? 0));
      void this.recalculateStamp();
    });
  }

  protected isPicked(id: string): boolean {
    return id in this.picked();
  }

  protected toggleReceivable(row: BpEligibleInstallment, checked: boolean): void {
    this.toggle(row.installment_id, row.open_amount, checked);
  }

  protected togglePayable(row: BpSupplierOpenItem, checked: boolean): void {
    this.toggle(row.ap_open_item_id, row.open_amount, checked);
  }

  /** A picked item takes what is left of the amount of the instrument, up to its open balance. */
  private toggle(id: string, open: string, checked: boolean): void {
    const next = { ...this.picked() };
    if (checked) {
      const left = Math.max(
        0,
        Number(this.form.controls.amount.value ?? 0) - Number(this.allocated()),
      );
      next[id] = Math.min(Number(open), left > 0 ? left : Number(open));
    } else {
      delete next[id];
    }
    this.picked.set(next);
    this.overAllocated.set(
      exceeds(sumAmounts(Object.values(next)), this.form.controls.amount.value ?? 0),
    );
  }

  protected setPicked(id: string, value: number | null): void {
    const next = { ...this.picked(), [id]: Math.max(0, value ?? 0) };
    this.picked.set(next);
    this.overAllocated.set(
      exceeds(sumAmounts(Object.values(next)), this.form.controls.amount.value ?? 0),
    );
  }

  private async loadSchedule(partyId: string): Promise<void> {
    if (this.direction() === 'ATTIVO') {
      await this.store.loadReceivables(partyId || null);
    } else {
      await this.store.loadSupplierItems(partyId || null);
    }
  }

  private async recalculateStamp(): Promise<void> {
    const value = this.form.getRawValue();
    if (!isBill(value.effect_type) || !value.amount) {
      this.stamp.set(null);
      return;
    }
    const ticket = ++this.stampTicket;
    const assessment = await this.store.calculateStamp({
      effect_type: value.effect_type,
      amount: value.amount,
      stamp_duty_declared: value.stamp_duty_declared,
      issue_date: value.issue_date,
    });
    if (ticket === this.stampTicket) {
      this.stamp.set(assessment);
    }
  }

  private reset(): void {
    this.type.set('PAGHERO');
    this.picked.set({});
    this.front.set(null);
    this.back.set(null);
    this.stamp.set(null);
    this.overAllocated.set(false);
    this.form.reset({
      effect_type: 'PAGHERO',
      effect_number: '',
      party_id: '',
      amount: null,
      currency: 'EUR',
      issue_date: todayParam(),
      due_date: addDays(todayParam(), 30),
      received_on: todayParam(),
      payment_place: '',
      domicile_bank_name: '',
      iban: '',
      abi: '',
      cab: '',
      swiss_iid: '',
      bic: '',
      drawer_name: '',
      drawee_name: '',
      payee_name: '',
      value_days: 0,
      stamp_duty_declared: null,
      notes: '',
    });
  }

  protected async submit(): Promise<void> {
    const value = this.form.getRawValue();
    const payable = this.direction() === 'PASSIVO';
    const allocations = Object.entries(this.picked())
      .filter(([, amount]) => amount > 0)
      .map(([id, amount]) =>
        payable ? { ap_open_item_id: id, amount } : { invoice_installment_id: id, amount },
      );

    const payload: BpEffectPayload = {
      effect_type: value.effect_type,
      effect_number: value.effect_number.trim(),
      issue_date: value.issue_date,
      due_date: value.due_date,
      received_on: blankToNull(value.received_on),
      amount: value.amount ?? 0,
      currency: value.currency,
      payment_place: blankToNull(value.payment_place),
      domicile_bank_name: blankToNull(value.domicile_bank_name),
      iban: blankToNull(value.iban),
      abi: blankToNull(value.abi),
      cab: blankToNull(value.cab),
      swiss_iid: blankToNull(value.swiss_iid),
      bic: blankToNull(value.bic),
      customer_id: payable ? null : value.party_id,
      supplier_id: payable ? value.party_id : null,
      drawer_name: blankToNull(value.drawer_name),
      drawee_name: blankToNull(value.drawee_name),
      payee_name: blankToNull(value.payee_name),
      stamp_duty_declared: isBill(value.effect_type) ? value.stamp_duty_declared : null,
      value_days: value.value_days,
      notes: blankToNull(value.notes),
      allocations,
    };

    // The API refuses what is not valid for the direction: the keys of the other direction are not sent.
    if (payable) {
      delete payload.customer_id;
    } else {
      delete payload.supplier_id;
    }

    const { outcome, effect } = await this.store.register(payload);
    if (
      !reportOutcome(this.message, this.translate, outcome, 'portfolio.message.registered') ||
      effect === null
    ) {
      return;
    }

    for (const [side, file] of [
      ['FRONT', this.front()],
      ['BACK', this.back()],
    ] as const) {
      const raw = file?.originFileObj ?? (file as unknown as File | null);
      if (raw instanceof File) {
        reportOutcome(
          this.message,
          this.translate,
          await this.store.uploadScan(effect.id, side, raw),
          'portfolio.message.scanSaved',
        );
      }
    }

    this.closed.emit();
  }
}
