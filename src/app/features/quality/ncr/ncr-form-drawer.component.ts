import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  OnInit,
  output,
  signal,
  untracked,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import {
  ContactResource,
  CrmApiService,
  InventoryApiService,
  NCR_CONTAINMENT_TYPES,
  NCR_PRIORITIES,
  NCR_SEVERITIES,
  NCR_SOURCES,
  NcrContainmentType,
  NcrFormPayload,
  NcrPriority,
  NcrRecord,
  NcrSeverity,
  NcrSource,
  ProductItem,
  QualityNcrApiService,
  SettingsApiService,
  TranslateService,
  UserResource,
} from '@core';
import { TranslatePipe } from '@shared';
import { apiErrorText, blankToNull, decimalOrNull, todayIso } from '../../fleet/fleet.util';

const UUID_PATTERN = /^[0-9a-fA-F-]{36}$/;

const contactLabel = (contact: ContactResource): string =>
  contact.company_name ||
  [contact.first_name, contact.last_name].filter(Boolean).join(' ') ||
  contact.id;

/** Raise or edit a non-conformity: record, links to partner / product / lot / orders, containment and cost of non-quality. */
@Component({
  selector: 'app-ncr-form-drawer',
  styleUrl: './ncr.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    NzButtonModule,
    NzDrawerModule,
    NzFormModule,
    NzInputModule,
    NzSelectModule,
  ],
  template: `
    <nz-drawer
      [nzVisible]="visible()"
      [nzWidth]="720"
      [nzTitle]="(record() ? 'QUALITY_NCR.EDIT_NCR' : 'QUALITY_NCR.NEW_NCR') | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <form nz-form [formGroup]="form" nzLayout="vertical" (ngSubmit)="save()">
          <nz-form-item>
            <nz-form-label nzRequired nzFor="ncr-title">{{
              'QUALITY_NCR.TITLE' | translate
            }}</nz-form-label>
            <nz-form-control
              ><input nz-input id="ncr-title" formControlName="title" maxlength="190"
            /></nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="ncr-description">{{
              'QUALITY_NCR.DESCRIPTION' | translate
            }}</nz-form-label>
            <nz-form-control>
              <textarea
                nz-input
                id="ncr-description"
                rows="3"
                formControlName="description"
                maxlength="4000"
              ></textarea>
            </nz-form-control>
          </nz-form-item>

          <div class="form-row">
            @if (!record()) {
              <nz-form-item>
                <nz-form-label nzRequired>{{ 'QUALITY_NCR.SOURCE' | translate }}</nz-form-label>
                <nz-form-control>
                  <nz-select formControlName="source">
                    @for (source of sources; track source) {
                      <nz-option
                        [nzValue]="source"
                        [nzLabel]="'QUALITY_NCR.SOURCE_' + source.toUpperCase() | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
            }
            <nz-form-item>
              <nz-form-label>{{ 'QUALITY_NCR.SEVERITY' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="severity">
                  @for (severity of severities; track severity) {
                    <nz-option
                      [nzValue]="severity"
                      [nzLabel]="'QUALITY_NCR.SEVERITY_' + severity.toUpperCase() | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'QUALITY_NCR.PRIORITY' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="priority">
                  @for (priority of priorities; track priority) {
                    <nz-option
                      [nzValue]="priority"
                      [nzLabel]="'QUALITY_NCR.PRIORITY_' + priority.toUpperCase() | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
          </div>

          <div class="form-row">
            @if (!record()) {
              <nz-form-item>
                <nz-form-label nzFor="ncr-detected">{{
                  'QUALITY_NCR.DETECTED_AT' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input nz-input id="ncr-detected" type="date" formControlName="detected_at"
                /></nz-form-control>
              </nz-form-item>
            }
            <nz-form-item>
              <nz-form-label nzFor="ncr-due">{{
                'QUALITY_NCR.DUE_DATE' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="ncr-due" type="date" formControlName="due_date"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="ncr-department">{{
                'QUALITY_NCR.DEPARTMENT' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="ncr-department" formControlName="department" maxlength="120"
              /></nz-form-control>
            </nz-form-item>
          </div>

          <nz-form-item>
            <nz-form-label>{{ 'QUALITY_NCR.OWNER' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-select formControlName="owner_id" nzAllowClear nzShowSearch>
                @for (user of users(); track user.id) {
                  <nz-option [nzValue]="user.id" [nzLabel]="user.name"></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>

          <h4>{{ 'QUALITY_NCR.SECTION_LINKS' | translate }}</h4>
          <div class="form-row">
            <nz-form-item>
              <nz-form-label>{{ 'QUALITY_NCR.PARTNER' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select
                  formControlName="contact_id"
                  nzAllowClear
                  nzShowSearch
                  nzServerSearch
                  (nzOnSearch)="searchContacts($event)"
                >
                  @for (contact of contacts(); track contact.id) {
                    <nz-option [nzValue]="contact.id" [nzLabel]="label(contact)"></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'QUALITY_NCR.PRODUCT' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select
                  formControlName="product_id"
                  nzAllowClear
                  nzShowSearch
                  nzServerSearch
                  (nzOnSearch)="searchProducts($event)"
                >
                  @for (product of products(); track product.id) {
                    <nz-option
                      [nzValue]="product.id"
                      [nzLabel]="product.sku + ' · ' + product.name"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
          </div>
          <div class="form-row">
            <nz-form-item>
              <nz-form-label nzFor="ncr-lot">{{
                'QUALITY_NCR.LOT_NUMBER' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="ncr-lot" formControlName="lot_number" maxlength="80"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="ncr-lot-id">{{
                'QUALITY_NCR.STOCK_LOT_ID' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="ncr-lot-id" formControlName="stock_lot_id" maxlength="36"
              /></nz-form-control>
            </nz-form-item>
          </div>
          <div class="form-row">
            <nz-form-item>
              <nz-form-label nzFor="ncr-po">{{
                'QUALITY_NCR.PURCHASE_ORDER_ID' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="ncr-po" formControlName="purchase_order_id" maxlength="36"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="ncr-so">{{
                'QUALITY_NCR.SALES_ORDER_ID' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="ncr-so" formControlName="sales_order_id" maxlength="36"
              /></nz-form-control>
            </nz-form-item>
          </div>
          <div class="form-row">
            <nz-form-item>
              <nz-form-label nzFor="ncr-mo">{{
                'QUALITY_NCR.PRODUCTION_ORDER_ID' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="ncr-mo" formControlName="production_order_id" maxlength="36"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="ncr-plan">{{
                'QUALITY_NCR.INSPECTION_PLAN_ID' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="ncr-plan" formControlName="inspection_plan_id" maxlength="36"
              /></nz-form-control>
            </nz-form-item>
          </div>

          <h4>{{ 'QUALITY_NCR.SECTION_CONTAINMENT' | translate }}</h4>
          <div class="form-row">
            <nz-form-item>
              <nz-form-label>{{ 'QUALITY_NCR.CONTAINMENT_TYPE' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="containment_type" nzAllowClear>
                  @for (type of containmentTypes; track type) {
                    <nz-option
                      [nzValue]="type"
                      [nzLabel]="'QUALITY_NCR.CONTAINMENT_' + type.toUpperCase() | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="ncr-affected">{{
                'QUALITY_NCR.AFFECTED_QUANTITY' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="ncr-affected"
                  type="number"
                  min="0"
                  formControlName="affected_quantity"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="ncr-blocked">{{
                'QUALITY_NCR.BLOCKED_QUANTITY' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="ncr-blocked"
                  type="number"
                  min="0"
                  formControlName="blocked_quantity"
              /></nz-form-control>
            </nz-form-item>
          </div>
          <nz-form-item>
            <nz-form-label nzFor="ncr-containment">{{
              'QUALITY_NCR.CONTAINMENT_ACTION' | translate
            }}</nz-form-label>
            <nz-form-control>
              <textarea
                nz-input
                id="ncr-containment"
                rows="3"
                formControlName="containment_action"
                maxlength="4000"
              ></textarea>
            </nz-form-control>
          </nz-form-item>
          <div class="form-row">
            <nz-form-item>
              <nz-form-label nzFor="ncr-cost">{{
                'QUALITY_NCR.NON_QUALITY_COST' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="ncr-cost"
                  type="number"
                  min="0"
                  formControlName="non_quality_cost"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="ncr-currency">{{
                'QUALITY_NCR.CURRENCY' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="ncr-currency" formControlName="cost_currency" maxlength="3"
              /></nz-form-control>
            </nz-form-item>
          </div>

          <div class="drawer-actions">
            <button nz-button type="button" (click)="closed.emit()">
              {{ 'QUALITY_NCR.CANCEL' | translate }}
            </button>
            <button nz-button nzType="primary" type="submit" [disabled]="form.invalid || saving()">
              {{ 'QUALITY_NCR.SAVE' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>
  `,
})
export class NcrFormDrawerComponent implements OnInit {
  private readonly api = inject(QualityNcrApiService);
  private readonly crm = inject(CrmApiService);
  private readonly inventory = inject(InventoryApiService);
  private readonly settings = inject(SettingsApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly visible = input(false);
  readonly record = input<NcrRecord | null>(null);
  readonly closed = output<void>();
  readonly saved = output<NcrRecord>();

  readonly sources = NCR_SOURCES;
  readonly severities = NCR_SEVERITIES;
  readonly priorities = NCR_PRIORITIES;
  readonly containmentTypes = NCR_CONTAINMENT_TYPES;
  readonly users = signal<UserResource[]>([]);
  readonly contacts = signal<ContactResource[]>([]);
  readonly products = signal<ProductItem[]>([]);
  readonly saving = signal(false);
  readonly label = contactLabel;

  readonly form = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(190)]],
    description: [''],
    source: ['internal' as NcrSource],
    severity: ['minor' as NcrSeverity],
    priority: ['medium' as NcrPriority],
    detected_at: [todayIso()],
    due_date: [''],
    department: [''],
    owner_id: [null as string | null],
    contact_id: [null as string | null],
    product_id: [null as string | null],
    stock_lot_id: ['', [Validators.pattern(UUID_PATTERN)]],
    lot_number: [''],
    purchase_order_id: ['', [Validators.pattern(UUID_PATTERN)]],
    sales_order_id: ['', [Validators.pattern(UUID_PATTERN)]],
    production_order_id: ['', [Validators.pattern(UUID_PATTERN)]],
    inspection_plan_id: ['', [Validators.pattern(UUID_PATTERN)]],
    containment_type: [null as NcrContainmentType | null],
    containment_action: [''],
    affected_quantity: [''],
    blocked_quantity: [''],
    non_quality_cost: [''],
    cost_currency: ['EUR'],
  });

  constructor() {
    effect(() => {
      const record = this.record();
      const open = this.visible();
      if (open) {
        untracked(() => this.reset(record));
      }
    });
  }

  ngOnInit(): void {
    this.settings.getTenantUsers().subscribe({
      next: (response) => this.users.set(response.data),
      error: () => this.users.set([]),
    });
    this.searchContacts('');
    this.searchProducts('');
  }

  searchContacts(term: string): void {
    this.crm.getContacts({ search: term, per_page: 20 }).subscribe({
      next: (response) => this.contacts.set(response.data),
      error: () => this.contacts.set([]),
    });
  }

  searchProducts(term: string): void {
    this.inventory.getProducts({ search: term, per_page: 20 }).subscribe({
      next: (response) => this.products.set(response.data),
      error: () => this.products.set([]),
    });
  }

  save(): void {
    if (this.form.invalid) {
      return;
    }

    const record = this.record();
    const request$ = record
      ? this.api.update(record.id, this.payload(false))
      : this.api.create(this.payload(true));
    this.saving.set(true);
    request$.subscribe({
      next: (response) => {
        this.saving.set(false);
        this.message.success(this.translate.instant('QUALITY_NCR.SAVED'));
        this.saved.emit(response.data);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.message.error(
          apiErrorText(error) ?? this.translate.instant('QUALITY_NCR.ACTION_ERROR'),
        );
      },
    });
  }

  private payload(creating: boolean): NcrFormPayload {
    const value = this.form.getRawValue();
    const payload: NcrFormPayload = {
      title: value.title.trim(),
      description: blankToNull(value.description),
      severity: value.severity,
      priority: value.priority,
      department: blankToNull(value.department),
      due_date: blankToNull(value.due_date),
      owner_id: value.owner_id,
      contact_id: value.contact_id,
      product_id: value.product_id,
      stock_lot_id: blankToNull(value.stock_lot_id),
      lot_number: blankToNull(value.lot_number),
      purchase_order_id: blankToNull(value.purchase_order_id),
      sales_order_id: blankToNull(value.sales_order_id),
      production_order_id: blankToNull(value.production_order_id),
      inspection_plan_id: blankToNull(value.inspection_plan_id),
      affected_quantity: decimalOrNull(value.affected_quantity),
      blocked_quantity: decimalOrNull(value.blocked_quantity),
      containment_type: value.containment_type,
      containment_action: blankToNull(value.containment_action),
      non_quality_cost: decimalOrNull(value.non_quality_cost),
      cost_currency: blankToNull(value.cost_currency)?.toUpperCase() ?? null,
    };

    return creating
      ? { ...payload, source: value.source, detected_at: blankToNull(value.detected_at) }
      : payload;
  }

  private reset(record: NcrRecord | null): void {
    this.form.reset({
      title: record?.title ?? '',
      description: record?.description ?? '',
      source: record?.source ?? 'internal',
      severity: record?.severity ?? 'minor',
      priority: record?.priority ?? 'medium',
      detected_at: record?.detected_at ?? todayIso(),
      due_date: record?.due_date ?? '',
      department: record?.department ?? '',
      owner_id: record?.owner_id ?? null,
      contact_id: record?.contact_id ?? null,
      product_id: record?.product_id ?? null,
      stock_lot_id: record?.stock_lot_id ?? '',
      lot_number: record?.lot_number ?? '',
      purchase_order_id: record?.purchase_order_id ?? '',
      sales_order_id: record?.sales_order_id ?? '',
      production_order_id: record?.production_order_id ?? '',
      inspection_plan_id: record?.inspection_plan_id ?? '',
      containment_type: record?.containment_type ?? null,
      containment_action: record?.containment_action ?? '',
      affected_quantity: record?.affected_quantity ?? '',
      blocked_quantity: record?.blocked_quantity ?? '',
      non_quality_cost: record?.non_quality_cost ?? '',
      cost_currency: record?.cost_currency ?? 'EUR',
    });
  }
}
