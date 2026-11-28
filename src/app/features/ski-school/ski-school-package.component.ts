import { DecimalPipe } from '@angular/common';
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
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import {
  SkiSchoolApiService,
  SsInvoiceResult,
  SsItemStatus,
  SsItemType,
  SsPackageItem,
  SsPackageItemPayload,
  SsVatRegime,
} from '@core';
import { TranslatePipe } from '@shared';
import { SkiLookupStore } from './ski-school.stores';
import {
  attempt,
  centsToAmount,
  failureOf,
  feedbackOf,
  itemLineNet,
  packageNet,
  SsFeedback,
  toNumber,
} from './ski-school.util';

type Owner = 'lesson' | 'enrollment';

/**
 * The bundled package of a lesson or an enrolment: equipment rental (skis, boots, helmet), ARTVA avalanche kit and skipass with quantity,
 * days and net price. Saving replaces the whole package; invoicing issues the instruction line exempt from VAT (the legal reference comes from
 * the API: Art. 10 n. 20 DPR 633/72 in Italy, Art. 21 para. 2 no. 11 LIVA in Switzerland) and the taxed add-ons on a second invoice in Italy.
 */
@Component({
  selector: 'app-ski-school-package',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputNumberModule,
    NzSelectModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './ski-school.scss',
  template: `
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.key | translate: f.params"
      ></nz-alert>
    }

    <p class="hint" data-test="exemption-note">
      {{ 'skiSchool.label.exemption' | translate }}:
      <nz-tag [nzColor]="exempt() ? 'green' : 'default'">{{
        'skiSchool.vatRegime.' + vatRegime() | translate
      }}</nz-tag>
      @if (legalReference(); as reference) {
        <span data-test="legal-reference">{{ reference }}</span>
      }
    </p>

    @for (item of rows(); track $index; let index = $index) {
      <div class="addon-row" data-test="package-row">
        <nz-select
          [ngModel]="item.item_type"
          [nzDisabled]="locked()"
          (ngModelChange)="changeType(index, $event)"
        >
          @for (type of itemTypes(); track type.code) {
            <nz-option
              [nzValue]="type.code"
              [nzLabel]="'skiSchool.itemType.' + type.code | translate"
            ></nz-option>
          }
        </nz-select>
        <nz-input-number
          [ngModel]="item.quantity ?? 1"
          [nzMin]="1"
          [nzDisabled]="locked()"
          (ngModelChange)="patch(index, { quantity: $event })"
        ></nz-input-number>
        <nz-input-number
          [ngModel]="item.days ?? 1"
          [nzMin]="1"
          [nzDisabled]="locked()"
          (ngModelChange)="patch(index, { days: $event })"
        ></nz-input-number>
        <nz-input-number
          [ngModel]="item.unit_price_net ?? 0"
          [nzMin]="0"
          [nzDisabled]="locked()"
          (ngModelChange)="patch(index, { unit_price_net: $event })"
        ></nz-input-number>
        <span>{{ lineNet(item) | number: '1.2-2' }}</span>
        <button nz-button nzSize="small" nzDanger [disabled]="locked()" (click)="remove(index)">
          {{ 'skiSchool.action.delete' | translate }}
        </button>
        @if (statusOf(index); as status) {
          <nz-tag>{{ 'skiSchool.itemStatus.' + status | translate }}</nz-tag>
          @if (status === 'RESERVED') {
            <button nz-button nzSize="small" (click)="setStatus(index, 'DELIVERED')">
              {{ 'skiSchool.action.handOver' | translate }}
            </button>
          }
          @if (status === 'DELIVERED') {
            <button nz-button nzSize="small" (click)="setStatus(index, 'RETURNED')">
              {{ 'skiSchool.action.takeBack' | translate }}
            </button>
          }
        }
      </div>
    } @empty {
      <p class="hint">{{ 'skiSchool.label.noPackage' | translate }}</p>
    }

    <p>
      <button nz-button data-test="add-item" [disabled]="locked()" (click)="add()">
        {{ 'skiSchool.action.addItem' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="save-package"
        [disabled]="locked()"
        (click)="save()"
      >
        {{ 'skiSchool.action.savePackage' | translate }}
      </button>
      <strong class="spacer-left" data-test="package-total"
        >{{ 'skiSchool.label.addOnsNet' | translate }}: {{ total() | number: '1.2-2' }}</strong
      >
    </p>

    @if (!invoiced()) {
      <p class="field">
        <span>{{ 'skiSchool.label.customerToInvoice' | translate }}</span>
        <ng-content></ng-content>
      </p>
      <button nz-button nzType="primary" data-test="invoice" (click)="invoice()">
        {{ 'skiSchool.action.invoice' | translate }}
      </button>
    } @else {
      <nz-alert
        nzType="info"
        nzShowIcon
        [nzMessage]="'skiSchool.label.alreadyInvoiced' | translate"
      ></nz-alert>
    }

    @if (result(); as invoice) {
      <nz-alert
        class="feedback"
        data-test="invoice-result"
        nzType="success"
        nzShowIcon
        [nzMessage]="'skiSchool.message.invoiced' | translate"
        [nzDescription]="
          ('skiSchool.label.invoiceTotals' | translate: totals(invoice)) +
          (invoice.addons_invoice_id
            ? ' · ' + ('skiSchool.label.addonsInvoiceSplit' | translate)
            : '')
        "
      ></nz-alert>
    }
  `,
  styles: ['.spacer-left{margin-left:16px}'],
})
export class SkiSchoolPackageComponent {
  private readonly api = inject(SkiSchoolApiService);
  private readonly lookup = inject(SkiLookupStore);

  readonly kind = input.required<Owner>();
  readonly ownerId = input.required<string>();
  readonly items = input<SsPackageItem[]>([]);
  readonly vatRegime = input<SsVatRegime>('IT_EXEMPT_ART10_N20');
  readonly invoiced = input(false);
  /** The contact the invoice is addressed to (picked in the projected select). */
  readonly contactId = input<string | null>(null);
  readonly changed = output<void>();

  protected readonly rows = signal<SsPackageItemPayload[]>([]);
  private readonly statuses = signal<(SsItemStatus | null)[]>([]);
  private readonly ids = signal<(string | null)[]>([]);
  protected readonly feedback = signal<SsFeedback | null>(null);
  protected readonly result = signal<SsInvoiceResult | null>(null);

  protected readonly itemTypes = computed(() => this.lookup.reference()?.package_item_types ?? []);
  protected readonly regimeInfo = computed(() =>
    this.lookup.reference()?.vat_regimes.find((regime) => regime.code === this.vatRegime()),
  );
  protected readonly exempt = computed(() => this.regimeInfo()?.exempt ?? false);
  protected readonly legalReference = computed(() => this.regimeInfo()?.legal_reference ?? null);
  protected readonly locked = computed(() => this.invoiced());
  protected readonly total = computed(() => packageNet(this.rows()));

  constructor() {
    void this.lookup.load();
    effect(() => {
      const items = this.items();
      this.rows.set(
        items.map((item) => ({
          item_type: item.item_type,
          description: item.description,
          quantity: toNumber(item.quantity),
          days: item.days,
          unit_price_net: toNumber(item.unit_price_net),
          vat_rate: toNumber(item.vat_rate),
        })),
      );
      this.statuses.set(items.map((item) => item.status));
      this.ids.set(items.map((item) => item.id));
    });
  }

  protected lineNet(item: SsPackageItemPayload): number {
    return itemLineNet(item);
  }

  protected statusOf(index: number): SsItemStatus | null {
    return this.statuses()[index] ?? null;
  }

  protected totals(invoice: SsInvoiceResult): Record<string, string> {
    return {
      net: centsToAmount(invoice.totals.net_cents).toFixed(2),
      vat: centsToAmount(invoice.totals.vat_cents).toFixed(2),
      gross: centsToAmount(invoice.totals.gross_cents).toFixed(2),
    };
  }

  protected add(): void {
    const first = this.itemTypes()[0];
    this.rows.update((rows) => [
      ...rows,
      {
        item_type: first?.code ?? 'RENTAL_SKI_KIT',
        quantity: 1,
        days: 1,
        unit_price_net: 0,
        vat_rate: first?.default_vat_rate ?? null,
      },
    ]);
    this.statuses.update((list) => [...list, null]);
    this.ids.update((list) => [...list, null]);
  }

  protected remove(index: number): void {
    this.rows.update((rows) => rows.filter((_, position) => position !== index));
    this.statuses.update((list) => list.filter((_, position) => position !== index));
    this.ids.update((list) => list.filter((_, position) => position !== index));
  }

  protected patch(index: number, change: Partial<SsPackageItemPayload>): void {
    this.rows.update((rows) =>
      rows.map((row, position) => (position === index ? { ...row, ...change } : row)),
    );
  }

  /** A new type takes the default VAT rate of the jurisdiction (the API applies it when the rate is empty). */
  protected changeType(index: number, type: SsItemType): void {
    const info = this.itemTypes().find((candidate) => candidate.code === type);
    this.patch(index, { item_type: type, vat_rate: info?.default_vat_rate ?? null });
  }

  protected async save(): Promise<void> {
    const items = this.rows();
    const outcome = await attempt(() =>
      firstValueFrom(
        this.kind() === 'lesson'
          ? this.api.saveLessonPackage(this.ownerId(), items)
          : this.api.saveEnrollmentPackage(this.ownerId(), items),
      ),
    );
    this.feedback.set(feedbackOf(outcome, 'skiSchool.message.packageSaved'));
    if (outcome.ok) {
      this.changed.emit();
    }
  }

  protected async setStatus(index: number, status: SsItemStatus): Promise<void> {
    const id = this.ids()[index];
    if (!id) {
      return;
    }
    const outcome = await attempt(() => firstValueFrom(this.api.setPackageItemStatus(id, status)));
    this.feedback.set(feedbackOf(outcome, 'skiSchool.message.packageItemSaved'));
    if (outcome.ok) {
      this.changed.emit();
    }
  }

  protected async invoice(): Promise<void> {
    try {
      const response = await firstValueFrom(
        this.kind() === 'lesson'
          ? this.api.invoiceLesson(this.ownerId(), this.contactId())
          : this.api.invoiceEnrollment(this.ownerId(), this.contactId()),
      );
      this.result.set(response.data);
      this.feedback.set(null);
      this.changed.emit();
    } catch (error) {
      this.feedback.set(feedbackOf(failureOf(error), ''));
    }
  }
}
