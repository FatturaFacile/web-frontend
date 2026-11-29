import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { EW_POP_TYPES, EwCatalogColorway, EwCatalogVariant, EwPopRule, EwPopType } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EyewearContactSelectComponent } from './eyewear-contact-select.component';
import { EwLookupStore, EwTradeFairStore } from './eyewear.stores';
import {
  addLine,
  availabilityColor,
  EwFeedback,
  feedbackOf,
  progressPercent,
  toNumber,
} from './eyewear.util';

interface PopForm {
  code: string;
  display_type: EwPopType;
  min_quantity: number;
  min_amount: number | null;
  min_distinct_models: number | null;
  free_units: number;
  is_active: boolean;
}

function emptyPop(): PopForm {
  return {
    code: '',
    display_type: 'COUVETTE',
    min_quantity: 12,
    min_amount: null,
    min_distinct_models: null,
    free_units: 1,
    is_active: true,
  };
}

/**
 * B2B showroom and trade fair (MIDO, SILMO) rapid order grid: colorway thumbnails, caliber pills, hang tag barcode scanner input,
 * ready stock against the next lot ETA of every variant, the live eligibility of the point of sale material (couvette, window display,
 * branded cases) and the submission of the order.
 */
@Component({
  selector: 'app-eyewear-trade-fair',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    EyewearContactSelectComponent,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [EwTradeFairStore],
  styleUrl: './eyewear.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EYEWEAR_TRADE_FAIR' | translate"
      [subtitle]="'eyewear.section.tradeFairSubtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.key | translate: f.params"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="ew-tf-scan">
        <span>{{ 'eyewear.field.scanHangTag' | translate }}</span>
        <input
          nz-input
          id="ew-tf-scan"
          data-test="scan-input"
          [(ngModel)]="scanCode"
          (keyup.enter)="scan()"
        />
      </label>
      <button nz-button data-test="scan" [disabled]="scanCode.trim() === ''" (click)="scan()">
        {{ 'eyewear.action.scan' | translate }}
      </button>
      <label class="field" for="ew-tf-search">
        <span>{{ 'eyewear.filter.search' | translate }}</span>
        <input nz-input id="ew-tf-search" [(ngModel)]="search" (ngModelChange)="reload()" />
      </label>
      <label class="field" for="ew-tf-available">
        <span>{{ 'eyewear.filter.onlyAvailable' | translate }}</span>
        <nz-switch [(ngModel)]="onlyAvailable" (ngModelChange)="reload()"></nz-switch>
      </label>
    </div>

    <div class="layout-two">
      <nz-spin [nzSpinning]="store.loading()">
        @for (model of store.catalog(); track model.model_id) {
          <section data-test="catalog-model">
            <h3>{{ model.brand }} {{ model.name }} ({{ model.code }})</h3>
            @for (colorway of model.colorways; track colorway.id) {
              <div class="colorway-card" data-test="colorway-card">
                <div class="thumbs">
                  @if (colorway.front_image_url) {
                    <img [src]="colorway.front_image_url" [alt]="colorway.name" />
                  }
                  @if (colorway.three_quarter_image_url) {
                    <img [src]="colorway.three_quarter_image_url" [alt]="colorway.name" />
                  }
                </div>
                <div>
                  <strong>{{ colorway.code }} {{ colorway.name }}</strong>
                  <div class="pill-row">
                    @for (caliber of model.calibers; track caliber.id) {
                      <button
                        type="button"
                        class="pill"
                        data-test="caliber-pill"
                        [class.selected]="selectedCaliber(colorway.id) === caliber.id"
                        (click)="pickCaliber(colorway.id, caliber.id)"
                      >
                        {{ caliber.label }}
                      </button>
                    }
                  </div>
                  @for (variant of variantsOf(colorway); track variant.id) {
                    <div class="variant-row" data-test="variant-row">
                      <span class="mono">{{ variant.caliber_label }}</span>
                      <span>
                        <nz-tag [nzColor]="color(variant)" data-test="availability">{{
                          'eyewear.availability.' + variant.availability | translate
                        }}</nz-tag>
                        @if (variant.availability === 'READY_TO_SHIP') {
                          {{ variant.ready_stock }}
                        } @else if (variant.next_lot_eta) {
                          {{ 'eyewear.label.nextLot' | translate }} {{ variant.next_lot_eta }}
                        }
                        · {{ 'eyewear.lens.' + variant.lens_type | translate }}
                      </span>
                      <span>{{ toNumber(variant.unit_price) | number: '1.2-2' }}</span>
                      <button
                        nz-button
                        nzSize="small"
                        data-test="add-variant"
                        (click)="add(variant)"
                      >
                        +
                      </button>
                    </div>
                  }
                </div>
              </div>
            }
          </section>
        }
      </nz-spin>

      <section data-test="order-panel">
        <h3>{{ 'eyewear.section.order' | translate }}</h3>
        <label class="field" for="ew-tf-customer">
          <span>{{ 'eyewear.field.customer' | translate }}</span>
          <app-eyewear-contact-select
            inputId="ew-tf-customer"
            [(value)]="customer"
          ></app-eyewear-contact-select>
        </label>
        <label class="field" for="ew-tf-campaign">
          <span>{{ 'eyewear.field.campaign' | translate }}</span>
          <nz-select nzId="ew-tf-campaign" nzAllowClear [(ngModel)]="campaign">
            @for (name of campaigns(); track name) {
              <nz-option
                [nzValue]="name"
                [nzLabel]="'eyewear.campaign.' + name | translate"
              ></nz-option>
            }
          </nz-select>
        </label>

        @if (store.preview(); as preview) {
          <nz-table #lines [nzData]="preview.lines" [nzShowPagination]="false" nzSize="small">
            <tbody>
              @for (line of lines.data; track line.id) {
                <tr data-test="order-line">
                  <td>
                    {{ line.sku }}
                    <div class="hint">
                      {{ 'eyewear.label.ready' | translate }} {{ line.ready_quantity }}
                      @if (line.production_quantity > 0) {
                        · {{ 'eyewear.label.production' | translate }}
                        {{ line.production_quantity }}
                        @if (line.eta) {
                          ({{ line.eta }})
                        }
                      }
                    </div>
                  </td>
                  <td>
                    <nz-input-number
                      [ngModel]="line.quantity"
                      [nzMin]="1"
                      (ngModelChange)="setQuantity(line.id, $event ?? 1)"
                    ></nz-input-number>
                  </td>
                  <td>
                    <button nz-button nzSize="small" nzDanger (click)="removeLine(line.id)">
                      ×
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          <p data-test="order-total">
            {{ preview.total_quantity }} {{ 'eyewear.label.pieces' | translate }} ·
            {{ preview.total_amount | number: '1.2-2' }}
          </p>
          <h4>{{ 'eyewear.section.popEligibility' | translate }}</h4>
          @for (rule of preview.pop; track rule.rule_id) {
            <div data-test="pop-progress">
              <span>
                {{ 'eyewear.popType.' + rule.display_type | translate }} ({{ rule.code }}) ×
                {{ rule.free_units }}
                @if (rule.earned) {
                  <nz-tag nzColor="green">{{ 'eyewear.label.earned' | translate }}</nz-tag>
                }
              </span>
              <nz-progress [nzPercent]="percent(rule.progress)" nzSize="small"></nz-progress>
              @if (!rule.earned) {
                <span class="hint">
                  {{
                    'eyewear.hint.popMissing'
                      | translate
                        : {
                            quantity: rule.missing_quantity,
                            amount: rule.missing_amount,
                            models: rule.missing_models,
                          }
                  }}
                </span>
              }
            </div>
          }
        } @else {
          <p class="hint">{{ 'eyewear.hint.emptyOrder' | translate }}</p>
        }

        <button
          nz-button
          nzType="primary"
          data-test="submit-order"
          [disabled]="store.lines().length === 0"
          (click)="submit()"
        >
          {{ 'eyewear.action.submitOrder' | translate }}
        </button>
        @if (store.lastOrder(); as order) {
          <p data-test="order-confirmation" class="hint">{{ order.reference }}</p>
        }
      </section>
    </div>

    <h3 class="section-title">{{ 'eyewear.section.popRules' | translate }}</h3>
    <div class="toolbar">
      <span class="spacer"></span>
      <button nz-button data-test="new-pop" (click)="openPop(null)">
        {{ 'eyewear.action.newPopRule' | translate }}
      </button>
    </div>
    <nz-table #rules [nzData]="store.popRules()" [nzShowPagination]="false" nzSize="small">
      <thead>
        <tr>
          <th>{{ 'eyewear.column.code' | translate }}</th>
          <th>{{ 'eyewear.column.popType' | translate }}</th>
          <th>{{ 'eyewear.column.minQuantity' | translate }}</th>
          <th>{{ 'eyewear.column.minAmount' | translate }}</th>
          <th>{{ 'eyewear.column.minModels' | translate }}</th>
          <th>{{ 'eyewear.column.freeUnits' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (rule of rules.data; track rule.id) {
          <tr data-test="pop-row">
            <td>
              {{ rule.code }}
              @if (rule.is_global) {
                <nz-tag>{{ 'eyewear.label.standard' | translate }}</nz-tag>
              }
            </td>
            <td>{{ 'eyewear.popType.' + rule.display_type | translate }}</td>
            <td>{{ rule.min_quantity }}</td>
            <td>{{ rule.min_amount ?? '—' }}</td>
            <td>{{ rule.min_distinct_models ?? '—' }}</td>
            <td>{{ rule.free_units }}</td>
            <td>
              @if (!rule.is_global) {
                <button nz-button nzSize="small" (click)="openPop(rule)">
                  {{ 'eyewear.action.edit' | translate }}
                </button>
                <button nz-button nzSize="small" nzDanger (click)="removePop(rule)">
                  {{ 'eyewear.action.delete' | translate }}
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      [nzVisible]="popOpen()"
      [nzTitle]="'eyewear.section.popForm' | translate"
      [nzOkText]="'eyewear.action.save' | translate"
      [nzCancelText]="'eyewear.action.cancel' | translate"
      [nzOkDisabled]="pop.code.trim() === ''"
      (nzOnOk)="savePop()"
      (nzOnCancel)="popOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (formError(); as f) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.key | translate: f.params"
          ></nz-alert>
        }
        <div class="form-grid">
          <label class="field" for="ew-pop-code">
            <span>{{ 'eyewear.field.code' | translate }}</span>
            <input nz-input id="ew-pop-code" [(ngModel)]="pop.code" />
          </label>
          <label class="field" for="ew-pop-type">
            <span>{{ 'eyewear.field.popType' | translate }}</span>
            <nz-select nzId="ew-pop-type" [(ngModel)]="pop.display_type">
              @for (type of popTypes; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="'eyewear.popType.' + type | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ew-pop-qty">
            <span>{{ 'eyewear.field.minQuantity' | translate }}</span>
            <nz-input-number
              nzId="ew-pop-qty"
              [nzMin]="0"
              [(ngModel)]="pop.min_quantity"
            ></nz-input-number>
          </label>
          <label class="field" for="ew-pop-amount">
            <span>{{ 'eyewear.field.minAmount' | translate }}</span>
            <nz-input-number
              nzId="ew-pop-amount"
              [nzMin]="0"
              [(ngModel)]="pop.min_amount"
            ></nz-input-number>
          </label>
          <label class="field" for="ew-pop-models">
            <span>{{ 'eyewear.field.minModels' | translate }}</span>
            <nz-input-number
              nzId="ew-pop-models"
              [nzMin]="1"
              [(ngModel)]="pop.min_distinct_models"
            ></nz-input-number>
          </label>
          <label class="field" for="ew-pop-free">
            <span>{{ 'eyewear.field.freeUnits' | translate }}</span>
            <nz-input-number
              nzId="ew-pop-free"
              [nzMin]="1"
              [(ngModel)]="pop.free_units"
            ></nz-input-number>
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class EyewearTradeFairComponent implements OnInit {
  protected readonly store = inject(EwTradeFairStore);
  private readonly lookup = inject(EwLookupStore);

  protected readonly popTypes = EW_POP_TYPES;
  protected readonly toNumber = toNumber;

  protected readonly feedback = signal<EwFeedback | null>(null);
  protected readonly formError = signal<EwFeedback | null>(null);
  protected readonly popOpen = signal(false);
  protected readonly picked = signal<Record<string, string>>({});
  protected readonly campaigns = computed(() => this.lookup.reference()?.campaigns ?? []);

  protected scanCode = '';
  protected search = '';
  protected onlyAvailable = false;
  protected customer: string | null = null;
  protected campaign: string | null = null;
  protected pop: PopForm = emptyPop();
  private editingPop: string | undefined;

  async ngOnInit(): Promise<void> {
    await Promise.all([this.lookup.load(), this.store.loadCatalog(), this.store.loadPopRules()]);
  }

  protected reload(): Promise<void> {
    return this.store.loadCatalog({ search: this.search, only_available: this.onlyAvailable });
  }

  protected color(variant: EwCatalogVariant): string {
    return availabilityColor(variant.availability);
  }

  protected percent(progress: number): number {
    return progressPercent(progress);
  }

  protected selectedCaliber(colorwayId: string): string | null {
    return this.picked()[colorwayId] ?? null;
  }

  protected pickCaliber(colorwayId: string, caliberId: string): void {
    this.picked.update((current) => {
      const next = { ...current };
      if (next[colorwayId] === caliberId) {
        delete next[colorwayId];
      } else {
        next[colorwayId] = caliberId;
      }
      return next;
    });
  }

  protected variantsOf(colorway: EwCatalogColorway): EwCatalogVariant[] {
    const caliber = this.selectedCaliber(colorway.id);
    return caliber === null
      ? colorway.variants
      : colorway.variants.filter((variant) => variant.caliber_id === caliber);
  }

  protected add(variant: EwCatalogVariant): Promise<void> {
    return this.store.setLines(
      addLine(this.store.lines(), { variant_id: variant.id, quantity: 1 }),
    );
  }

  /** The hang tag barcode scanner types the code and presses enter: the code is resolved by the API when the line is previewed. */
  protected async scan(): Promise<void> {
    const code = this.scanCode.trim();
    if (code === '') {
      return;
    }
    const outcome = await this.store.scan(code);
    if (outcome.ok) {
      await this.store.setLines(addLine(this.store.lines(), { barcode: code, quantity: 1 }));
      this.feedback.set(null);
    } else {
      this.feedback.set(feedbackOf(outcome, ''));
    }
    this.scanCode = '';
  }

  protected setQuantity(variantId: string, quantity: number): Promise<void> {
    return this.store.setLines(
      this.store
        .lines()
        .map((line) => (this.matches(line, variantId) ? { ...line, quantity } : line)),
    );
  }

  protected removeLine(variantId: string): Promise<void> {
    return this.store.setLines(this.store.lines().filter((line) => !this.matches(line, variantId)));
  }

  /** A line typed by barcode is identified by the id of the variant the preview resolved it to. */
  private matches(line: { variant_id?: string; barcode?: string }, variantId: string): boolean {
    if (line.variant_id !== undefined) {
      return line.variant_id === variantId;
    }
    const variant = this.store.preview()?.lines.find((row) => row.id === variantId);
    return (
      variant !== undefined &&
      (line.barcode === variant.hangtag_barcode ||
        line.barcode === variant.ean13 ||
        line.barcode === variant.sku)
    );
  }

  protected async submit(): Promise<void> {
    const outcome = await this.store.submit({
      customer_contact_id: this.customer,
      campaign: this.campaign,
      lines: this.store.lines(),
    });
    this.feedback.set(feedbackOf(outcome, 'eyewear.message.orderSubmitted'));
    if (outcome.ok) {
      await this.reload();
    }
  }

  protected openPop(rule: EwPopRule | null): void {
    this.editingPop = rule?.id;
    this.formError.set(null);
    this.pop =
      rule === null
        ? emptyPop()
        : {
            code: rule.code,
            display_type: rule.display_type,
            min_quantity: rule.min_quantity,
            min_amount: rule.min_amount === null ? null : toNumber(rule.min_amount),
            min_distinct_models: rule.min_distinct_models,
            free_units: rule.free_units,
            is_active: rule.is_active,
          };
    this.popOpen.set(true);
  }

  protected async savePop(): Promise<void> {
    const outcome = await this.store.savePopRule(
      { ...this.pop, code: this.pop.code.trim() },
      this.editingPop,
    );
    if (outcome.ok) {
      this.popOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'eyewear.message.popRuleSaved'));
    } else {
      this.formError.set(feedbackOf(outcome, ''));
    }
  }

  protected async removePop(rule: EwPopRule): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.removePopRule(rule.id), 'eyewear.message.popRuleDeleted'),
    );
  }
}
