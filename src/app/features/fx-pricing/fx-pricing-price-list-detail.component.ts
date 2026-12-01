import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  FxPricingApiService,
  FxpPriceList,
  FxpPriceListPayload,
  I18nService,
  PermissionsService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { FxPriceListClauseComponent } from './fx-pricing-clause.component';
import { FxPriceListCorridorComponent } from './fx-pricing-corridor.component';
import { FxPriceListItemsComponent } from './fx-pricing-items.component';
import { FxPriceListFormComponent } from './fx-pricing-price-list-form.component';
import { FxRepricingWizardComponent } from './fx-pricing-repricing-wizard.component';
import {
  FxBreachBannerComponent,
  FxCorridorTagComponent,
  FxPricingFeedbackComponent,
} from './fx-pricing-shared.components';
import { FxPricingDetailStore } from './fx-pricing.stores';
import {
  attempt,
  errorText,
  feedbackOf,
  FXP_MODULE,
  FXP_OK,
  FxpFeedback,
  nameOf,
  percentText,
  rateText,
} from './fx-pricing.util';

/** One currency price list: the header with the breach banner, then the items, the FX corridor and the FX clause preview. */
@Component({
  selector: 'app-fx-price-list-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FxBreachBannerComponent,
    FxCorridorTagComponent,
    FxPriceListClauseComponent,
    FxPriceListCorridorComponent,
    FxPriceListFormComponent,
    FxPriceListItemsComponent,
    FxPricingFeedbackComponent,
    FxRepricingWizardComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzSpinModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [FxPricingDetailStore],
  styleUrl: './fx-pricing.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.FX_PRICING_DETAIL' | translate"
      [subtitle]="'FXP.UI.detail.subtitle' | translate"
    ></app-page-header>

    <app-fx-pricing-feedback [feedback]="feedback()"></app-fx-pricing-feedback>

    @if (store.error(); as error) {
      @if (!store.list()) {
        <nz-alert
          class="feedback"
          data-test="load-error"
          nzType="error"
          nzShowIcon
          [nzMessage]="loadError(error)"
        ></nz-alert>
        <a nz-button routerLink="/fx-pricing/price-lists">{{
          'FXP.UI.btn.backToLists' | translate
        }}</a>
      }
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.list(); as list) {
        @if (list.pending_proposal) {
          <app-fx-breach-banner
            [list]="list"
            [canWrite]="canWrite()"
            (reprice)="openWizard()"
            (dismiss)="dismiss($event)"
          ></app-fx-breach-banner>
        }

        <nz-card class="entry-card" data-test="list-header">
          <div class="toolbar">
            <div class="grow">
              <h2>{{ label(list) }}</h2>
              <div class="hint">{{ list.code }}</div>
              <div class="tag-row">
                <nz-tag>{{ list.base_currency }} → {{ list.target_currency }}</nz-tag>
                <app-fx-corridor-tag [status]="list.corridor_status ?? null"></app-fx-corridor-tag>
                <nz-tag [nzColor]="list.is_active ? 'green' : 'default'">{{
                  (list.is_active ? 'FXP.UI.state.active' : 'FXP.UI.state.inactive') | translate
                }}</nz-tag>
              </div>
            </div>
            <div class="row-actions">
              <a nz-button routerLink="/fx-pricing/price-lists" data-test="back">{{
                'FXP.UI.btn.backToLists' | translate
              }}</a>
              @if (canWrite()) {
                <button nz-button nzType="primary" data-test="edit-list" (click)="openEdit()">
                  {{ 'FXP.UI.btn.edit' | translate }}
                </button>
              }
            </div>
          </div>
          <dl class="facts">
            <div>
              <dt>{{ 'FXP.UI.field.peggedRate' | translate }}</dt>
              <dd data-test="header-rate">{{ rate(list.pegged_fx_rate) }}</dd>
            </div>
            <div>
              <dt>{{ 'FXP.UI.field.fxSource' | translate }}</dt>
              <dd>{{ 'FXP.V.FX_SOURCE.' + list.fx_source | translate }}</dd>
            </div>
            <div>
              <dt>{{ 'FXP.UI.field.pegSource' | translate }}</dt>
              <dd>{{ 'FXP.V.PEG_SOURCE.' + list.peg_source_type | translate }}</dd>
            </div>
            @if (list.base_price_list_name) {
              <div>
                <dt>{{ 'FXP.UI.field.basePriceList' | translate }}</dt>
                <dd>{{ list.base_price_list_name }}</dd>
              </div>
            }
            <div>
              <dt>{{ 'FXP.UI.field.markup' | translate }}</dt>
              <dd>{{ list.markup_percentage ? percent(list.markup_percentage) : '—' }}</dd>
            </div>
            <div>
              <dt>{{ 'FXP.UI.field.roundingProfile' | translate }}</dt>
              <dd>{{ list.rounding_profile ? profileName(list) : '—' }}</dd>
            </div>
            <div>
              <dt>{{ 'FXP.UI.field.minMargin' | translate }}</dt>
              <dd>{{ list.min_margin_percentage ? percent(list.min_margin_percentage) : '—' }}</dd>
            </div>
            <div>
              <dt>{{ 'FXP.UI.field.validFrom' | translate }}</dt>
              <dd>{{ list.valid_from ?? '—' }}</dd>
            </div>
            <div>
              <dt>{{ 'FXP.UI.field.validTo' | translate }}</dt>
              <dd>{{ list.valid_to ?? '—' }}</dd>
            </div>
            <div>
              <dt>{{ 'FXP.UI.detail.lastRepriced' | translate }}</dt>
              <dd>{{ list.last_repriced_at ? list.last_repriced_at.slice(0, 10) : '—' }}</dd>
            </div>
          </dl>
        </nz-card>

        <nz-tabs
          [nzSelectedIndex]="tab()"
          (nzSelectedIndexChange)="tab.set($event)"
          data-test="tabs"
        >
          <nz-tab [nzTitle]="'FXP.UI.tab.items' | translate">
            <ng-template nz-tab>
              <app-fx-price-list-items [canWrite]="canWrite()"></app-fx-price-list-items>
            </ng-template>
          </nz-tab>
          <nz-tab [nzTitle]="'FXP.UI.tab.corridor' | translate">
            <ng-template nz-tab>
              <app-fx-price-list-corridor
                [list]="list"
                [canWrite]="canWrite()"
                (reprice)="openWizard()"
              ></app-fx-price-list-corridor>
            </ng-template>
          </nz-tab>
          <nz-tab [nzTitle]="'FXP.UI.tab.clause' | translate">
            <ng-template nz-tab>
              <app-fx-price-list-clause [list]="list"></app-fx-price-list-clause>
            </ng-template>
          </nz-tab>
        </nz-tabs>

        <nz-drawer
          [nzVisible]="drawerOpen()"
          nzPlacement="right"
          [nzWidth]="720"
          [nzTitle]="'FXP.UI.lists.edit' | translate"
          (nzOnClose)="drawerOpen.set(false)"
        >
          <ng-container *nzDrawerContent>
            @if (drawerOpen()) {
              <app-fx-price-list-form
                [list]="list"
                [busy]="saving()"
                [error]="drawerError()"
                (submitted)="save($event)"
                (cancelled)="drawerOpen.set(false)"
              ></app-fx-price-list-form>
            }
          </ng-container>
        </nz-drawer>

        <app-fx-repricing-wizard
          [list]="list"
          [(visible)]="wizardOpen"
          (applied)="onRepriced()"
        ></app-fx-repricing-wizard>
      }
    </nz-spin>
  `,
})
export class FxPriceListDetailComponent {
  protected readonly store = inject(FxPricingDetailStore);
  private readonly api = inject(FxPricingApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionsService);

  protected readonly canWrite = computed(() => this.permissions.canWrite(FXP_MODULE));
  private readonly id = toSignal(this.route.paramMap.pipe(map((params) => params.get('id'))), {
    initialValue: this.route.snapshot.paramMap.get('id'),
  });

  protected readonly tab = signal(0);
  protected readonly feedback = signal<FxpFeedback | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly drawerError = signal<FxpFeedback | null>(null);
  protected readonly saving = signal(false);
  protected readonly wizardOpen = signal(false);

  constructor() {
    effect(() => {
      const id = this.id();
      if (id) {
        untracked(() => void this.store.load(id));
      }
    });
  }

  protected openEdit(): void {
    this.drawerError.set(null);
    this.drawerOpen.set(true);
  }

  protected openWizard(): void {
    this.wizardOpen.set(true);
  }

  protected async save(payload: FxpPriceListPayload): Promise<void> {
    const current = this.store.list();
    if (!current) {
      return;
    }
    this.saving.set(true);
    const outcome = await attempt(async () => {
      await firstValueFrom(this.api.savePriceList(payload, current.id));
      await this.store.refresh();
    });
    this.saving.set(false);

    if (!outcome.ok) {
      this.drawerError.set(feedbackOf(outcome, 'FXP.UI.feedback.listSaved'));
      return;
    }
    this.drawerOpen.set(false);
    this.feedback.set(feedbackOf(outcome, 'FXP.UI.feedback.listSaved'));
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

  protected loadError(error: Parameters<typeof errorText>[0]): string {
    return errorText(error, (key, params) => this.i18n.translate(key, params));
  }

  protected label(list: FxpPriceList): string {
    return nameOf(list, (key) => this.i18n.translate(key));
  }

  protected profileName(list: FxpPriceList): string {
    return list.rounding_profile
      ? nameOf(list.rounding_profile, (key) => this.i18n.translate(key))
      : '—';
  }

  protected rate(value: string): string {
    return rateText(value);
  }

  protected percent(value: string | null): string {
    return percentText(value);
  }
}
