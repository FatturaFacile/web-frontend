import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  FXP_CORRIDOR_STATUSES,
  FXP_CURRENCIES,
  FXP_PEG_SOURCES,
  FxpPriceList,
  FxpPriceListPayload,
  I18nService,
  PermissionsService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { FxPriceListFormComponent } from './fx-pricing-price-list-form.component';
import { FxRepricingWizardComponent } from './fx-pricing-repricing-wizard.component';
import {
  FxBreachBannerComponent,
  FxCorridorTagComponent,
  FxPricingFeedbackComponent,
} from './fx-pricing-shared.components';
import { FxPricingListsStore, FxPricingLookupStore } from './fx-pricing.stores';
import {
  blankToNull,
  feedbackOf,
  FXP_MODULE,
  FXP_OK,
  FxpFeedback,
  nameOf,
  rateText,
} from './fx-pricing.util';

type ActiveFilter = 'true' | 'false';

/**
 * The currency price lists: filters by currency, peg source, corridor status and activity, the breach banners with the guided
 * repricing, and the drawer that creates or changes a list.
 */
@Component({
  selector: 'app-fx-price-lists',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    FxBreachBannerComponent,
    FxCorridorTagComponent,
    FxPriceListFormComponent,
    FxPricingFeedbackComponent,
    FxRepricingWizardComponent,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [FxPricingListsStore],
  styleUrl: './fx-pricing.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.FX_PRICING_LISTS' | translate"
      [subtitle]="'FXP.UI.lists.subtitle' | translate"
    ></app-page-header>

    <app-fx-pricing-feedback [feedback]="feedback()"></app-fx-pricing-feedback>
    @if (store.error(); as error) {
      <app-fx-pricing-feedback
        [feedback]="{ type: 'error', key: '', outcome: error }"
      ></app-fx-pricing-feedback>
    }

    @for (item of store.withProposal(); track item.id) {
      <app-fx-breach-banner
        [list]="item"
        [canWrite]="canWrite()"
        (reprice)="openWizard($event)"
        (dismiss)="dismiss($event)"
      ></app-fx-breach-banner>
    }

    <div class="toolbar">
      <label class="field" for="fxp-filter-currency">
        <span>{{ 'FXP.UI.field.targetCurrency' | translate }}</span>
        <nz-select
          nzId="fxp-filter-currency"
          nzAllowClear
          [nzPlaceHolder]="'FXP.UI.filter.all' | translate"
          [ngModel]="currency()"
          (ngModelChange)="currency.set($event ?? null); search()"
        >
          @for (item of currencies; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'FXP.V.CURRENCY.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="fxp-filter-peg">
        <span>{{ 'FXP.UI.field.pegSource' | translate }}</span>
        <nz-select
          nzId="fxp-filter-peg"
          nzAllowClear
          [nzPlaceHolder]="'FXP.UI.filter.all' | translate"
          [ngModel]="pegSource()"
          (ngModelChange)="pegSource.set($event ?? null); search()"
        >
          @for (item of pegSources; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'FXP.V.PEG_SOURCE.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="fxp-filter-corridor">
        <span>{{ 'FXP.UI.field.corridorStatus' | translate }}</span>
        <nz-select
          nzId="fxp-filter-corridor"
          nzAllowClear
          [nzPlaceHolder]="'FXP.UI.filter.all' | translate"
          [ngModel]="corridorStatus()"
          (ngModelChange)="corridorStatus.set($event ?? null); search()"
        >
          @for (item of corridorStatuses; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'FXP.V.CORRIDOR_STATUS.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="fxp-filter-active">
        <span>{{ 'FXP.UI.field.active' | translate }}</span>
        <nz-select
          nzId="fxp-filter-active"
          nzAllowClear
          [nzPlaceHolder]="'FXP.UI.filter.all' | translate"
          [ngModel]="active()"
          (ngModelChange)="active.set($event ?? null); search()"
        >
          <nz-option nzValue="true" [nzLabel]="'FXP.UI.filter.activeOnly' | translate"></nz-option>
          <nz-option
            nzValue="false"
            [nzLabel]="'FXP.UI.filter.inactiveOnly' | translate"
          ></nz-option>
        </nz-select>
      </label>
      <label class="field grow" for="fxp-filter-q">
        <span>{{ 'FXP.UI.btn.search' | translate }}</span>
        <input
          nz-input
          id="fxp-filter-q"
          [placeholder]="'FXP.UI.hint.searchLists' | translate"
          [ngModel]="query()"
          (ngModelChange)="query.set($event)"
          (keyup.enter)="search()"
        />
      </label>
      <button nz-button (click)="search()" data-test="search">
        {{ 'FXP.UI.btn.search' | translate }}
      </button>
      <span class="spacer"></span>
      @if (canWrite()) {
        <button nz-button nzType="primary" data-test="new-list" (click)="openNew()">
          {{ 'FXP.UI.lists.new' | translate }}
        </button>
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        nzFrontPagination="false"
        [nzData]="store.lists()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzScroll]="{ x: '960px' }"
        (nzPageIndexChange)="page($event)"
        [nzNoResult]="'FXP.UI.empty.lists' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'FXP.UI.col.code' | translate }}</th>
            <th>{{ 'FXP.UI.col.name' | translate }}</th>
            <th>{{ 'FXP.UI.col.pair' | translate }}</th>
            <th class="amount">{{ 'FXP.UI.col.rate' | translate }}</th>
            <th>{{ 'FXP.UI.field.fxSource' | translate }}</th>
            <th>{{ 'FXP.UI.field.pegSource' | translate }}</th>
            <th>{{ 'FXP.UI.col.corridor' | translate }}</th>
            <th class="amount">{{ 'FXP.UI.col.items' | translate }}</th>
            <th>{{ 'FXP.UI.col.state' | translate }}</th>
            <th>{{ 'FXP.UI.col.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (item of table.data; track item.id) {
            <tr data-test="list-row">
              <td>
                <a [routerLink]="['/fx-pricing/price-lists', item.id]">{{ item.code }}</a>
              </td>
              <td>{{ label(item) }}</td>
              <td>{{ item.base_currency }} → {{ item.target_currency }}</td>
              <td class="amount">{{ rate(item.pegged_fx_rate) }}</td>
              <td>{{ 'FXP.V.FX_SOURCE.' + item.fx_source | translate }}</td>
              <td>{{ 'FXP.V.PEG_SOURCE.' + item.peg_source_type | translate }}</td>
              <td>
                <app-fx-corridor-tag [status]="item.corridor_status ?? null"></app-fx-corridor-tag>
              </td>
              <td class="amount">{{ item.items_count ?? 0 }}</td>
              <td>
                <nz-tag [nzColor]="item.is_active ? 'green' : 'default'">{{
                  (item.is_active ? 'FXP.UI.state.active' : 'FXP.UI.state.inactive') | translate
                }}</nz-tag>
              </td>
              <td>
                <div class="row-actions">
                  <a
                    nz-button
                    nzSize="small"
                    data-test="open"
                    [routerLink]="['/fx-pricing/price-lists', item.id]"
                  >
                    {{ 'FXP.UI.btn.open' | translate }}
                  </a>
                  @if (canWrite()) {
                    <button nz-button nzSize="small" data-test="edit" (click)="openEdit(item)">
                      {{ 'FXP.UI.btn.edit' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      data-test="delete"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'FXP.UI.lists.deleteConfirm' | translate"
                      (nzOnConfirm)="remove(item)"
                    >
                      {{ 'FXP.UI.btn.delete' | translate }}
                    </button>
                  }
                </div>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      nzPlacement="right"
      [nzWidth]="720"
      [nzTitle]="(editing() ? 'FXP.UI.lists.edit' : 'FXP.UI.lists.new') | translate"
      (nzOnClose)="close()"
    >
      <ng-container *nzDrawerContent>
        @if (drawerOpen()) {
          <app-fx-price-list-form
            [list]="editing()"
            [busy]="saving()"
            [error]="drawerError()"
            (submitted)="save($event)"
            (cancelled)="close()"
          ></app-fx-price-list-form>
        }
      </ng-container>
    </nz-drawer>

    <app-fx-repricing-wizard
      [list]="wizardList()"
      [(visible)]="wizardOpen"
      (applied)="onRepriced()"
    ></app-fx-repricing-wizard>
  `,
})
export class FxPriceListsComponent implements OnInit {
  protected readonly store = inject(FxPricingListsStore);
  protected readonly lookup = inject(FxPricingLookupStore);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionsService);

  protected readonly currencies = FXP_CURRENCIES;
  protected readonly pegSources = FXP_PEG_SOURCES;
  protected readonly corridorStatuses = FXP_CORRIDOR_STATUSES;

  protected readonly canWrite = computed(() => this.permissions.canWrite(FXP_MODULE));

  protected readonly currency = signal<string | null>(null);
  protected readonly pegSource = signal<string | null>(null);
  protected readonly corridorStatus = signal<string | null>(null);
  protected readonly active = signal<ActiveFilter | null>(null);
  protected readonly query = signal('');

  protected readonly feedback = signal<FxpFeedback | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly editing = signal<FxpPriceList | null>(null);
  protected readonly drawerError = signal<FxpFeedback | null>(null);
  protected readonly saving = signal(false);

  protected readonly wizardOpen = signal(false);
  protected readonly wizardList = signal<FxpPriceList | null>(null);

  async ngOnInit(): Promise<void> {
    await Promise.all([this.lookup.load(), this.store.load({})]);
  }

  protected search(): Promise<void> {
    const active = this.active();
    return this.store.load({
      ...(this.currency() ? { currency: this.currency() as string } : {}),
      ...(this.pegSource() ? { peg_source: this.pegSource() as string } : {}),
      ...(this.corridorStatus() ? { corridor_status: this.corridorStatus() as string } : {}),
      ...(active !== null ? { active: active === 'true' } : {}),
      ...(blankToNull(this.query()) ? { search: blankToNull(this.query()) as string } : {}),
    });
  }

  protected page(page: number): Promise<void> {
    return this.store.load({ ...this.store.filters(), page });
  }

  protected openNew(): void {
    this.editing.set(null);
    this.drawerError.set(null);
    this.drawerOpen.set(true);
  }

  protected openEdit(list: FxpPriceList): void {
    this.editing.set(list);
    this.drawerError.set(null);
    this.drawerOpen.set(true);
  }

  protected close(): void {
    this.drawerOpen.set(false);
  }

  protected async save(payload: FxpPriceListPayload): Promise<void> {
    const current = this.editing();
    this.saving.set(true);
    const outcome = await this.store.save(payload, current?.id ?? null);
    this.saving.set(false);

    if (!outcome.ok) {
      this.drawerError.set(feedbackOf(outcome, 'FXP.UI.feedback.listSaved'));
      return;
    }

    this.drawerOpen.set(false);
    if (current === null && outcome.id) {
      await this.router.navigate(['/fx-pricing/price-lists', outcome.id]);
      return;
    }
    this.feedback.set(feedbackOf(outcome, 'FXP.UI.feedback.listSaved'));
  }

  protected async remove(list: FxpPriceList): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.remove(list.id), 'FXP.UI.feedback.listDeleted'));
  }

  protected openWizard(list: FxpPriceList): void {
    this.wizardList.set(list);
    this.wizardOpen.set(true);
  }

  protected async dismiss(proposalId: string): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.dismissProposal(proposalId), 'FXP.UI.feedback.proposalDismissed'),
    );
  }

  protected async onRepriced(): Promise<void> {
    await this.store.refresh();
    this.feedback.set(feedbackOf(FXP_OK, 'FXP.UI.feedback.repriced'));
  }

  protected label(list: FxpPriceList): string {
    return nameOf(list, (key) => this.i18n.translate(key));
  }

  protected rate(value: string): string {
    return rateText(value);
  }
}
