import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  FXP_CURRENCIES,
  FXP_ROUNDING_STRATEGIES,
  FxpRoundingProfile,
  FxpRoundingProfilePayload,
  I18nService,
  PermissionsService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { FxProfileFormComponent } from './fx-pricing-profile-form.component';
import { FxPricingFeedbackComponent } from './fx-pricing-shared.components';
import { FxPricingLookupStore, FxPricingProfilesStore } from './fx-pricing.stores';
import {
  blankProfileForm,
  blankToNull,
  duplicateProfileForm,
  feedbackOf,
  FXP_MODULE,
  FxpFeedback,
  FxpProfileFormValue,
  nameOf,
  profileFormOf,
} from './fx-pricing.util';

type ActiveFilter = 'true' | 'false';

/** The rounding profiles: the shipped ones are read-only (with a duplicate action), the ones of the company are edited here. */
@Component({
  selector: 'app-fx-profiles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    FxPricingFeedbackComponent,
    FxProfileFormComponent,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [FxPricingProfilesStore],
  styleUrl: './fx-pricing.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.FX_PRICING_PROFILES' | translate"
      [subtitle]="'FXP.UI.profiles.subtitle' | translate"
    ></app-page-header>

    <app-fx-pricing-feedback [feedback]="feedback()"></app-fx-pricing-feedback>
    @if (store.error(); as error) {
      <app-fx-pricing-feedback
        [feedback]="{ type: 'error', key: '', outcome: error }"
      ></app-fx-pricing-feedback>
    }

    <div class="toolbar">
      <label class="field" for="fxp-pf-currency">
        <span>{{ 'FXP.UI.field.currency' | translate }}</span>
        <nz-select
          nzId="fxp-pf-currency"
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
      <label class="field" for="fxp-pf-strategy">
        <span>{{ 'FXP.UI.field.strategy' | translate }}</span>
        <nz-select
          nzId="fxp-pf-strategy"
          nzAllowClear
          [nzPlaceHolder]="'FXP.UI.filter.all' | translate"
          [ngModel]="strategy()"
          (ngModelChange)="strategy.set($event ?? null); search()"
        >
          @for (item of strategies; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'FXP.V.ROUNDING_STRATEGY.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="fxp-pf-active">
        <span>{{ 'FXP.UI.field.active' | translate }}</span>
        <nz-select
          nzId="fxp-pf-active"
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
      <label class="field grow" for="fxp-pf-q">
        <span>{{ 'FXP.UI.btn.search' | translate }}</span>
        <input
          nz-input
          id="fxp-pf-q"
          [placeholder]="'FXP.UI.hint.searchProfiles' | translate"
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
        <button nz-button nzType="primary" data-test="new-profile" (click)="openNew()">
          {{ 'FXP.UI.profiles.new' | translate }}
        </button>
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        nzFrontPagination="false"
        [nzData]="store.profiles()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzScroll]="{ x: '860px' }"
        (nzPageIndexChange)="page($event)"
        [nzNoResult]="'FXP.UI.empty.profiles' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'FXP.UI.col.code' | translate }}</th>
            <th>{{ 'FXP.UI.col.name' | translate }}</th>
            <th>{{ 'FXP.UI.field.currency' | translate }}</th>
            <th>{{ 'FXP.UI.field.strategy' | translate }}</th>
            <th>{{ 'FXP.UI.field.direction' | translate }}</th>
            <th class="amount">{{ 'FXP.UI.profiles.tiers' | translate }}</th>
            <th>{{ 'FXP.UI.col.state' | translate }}</th>
            <th>{{ 'FXP.UI.col.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (item of table.data; track item.id) {
            <tr data-test="profile-row">
              <td>{{ item.code }}</td>
              <td>{{ label(item) }}</td>
              <td>
                {{
                  (item.currency_code === '*'
                    ? 'FXP.V.CURRENCY.ANY'
                    : 'FXP.V.CURRENCY.' + item.currency_code
                  ) | translate
                }}
              </td>
              <td>{{ 'FXP.V.ROUNDING_STRATEGY.' + item.strategy | translate }}</td>
              <td>{{ 'FXP.V.ROUNDING_DIRECTION.' + item.direction | translate }}</td>
              <td class="amount">{{ item.price_tiers.length }}</td>
              <td>
                <div class="tag-row">
                  @if (item.is_global) {
                    <nz-tag nzColor="blue" data-test="global-tag">{{
                      'FXP.UI.profiles.shipped' | translate
                    }}</nz-tag>
                  }
                  @if (item.is_default) {
                    <nz-tag nzColor="purple">{{ 'FXP.UI.field.default' | translate }}</nz-tag>
                  }
                  <nz-tag [nzColor]="item.is_active ? 'green' : 'default'">{{
                    (item.is_active ? 'FXP.UI.state.active' : 'FXP.UI.state.inactive') | translate
                  }}</nz-tag>
                </div>
              </td>
              <td>
                <div class="row-actions">
                  @if (item.is_global) {
                    <button nz-button nzSize="small" data-test="view" (click)="openView(item)">
                      {{ 'FXP.UI.btn.view' | translate }}
                    </button>
                    @if (canWrite()) {
                      <button
                        nz-button
                        nzSize="small"
                        data-test="duplicate"
                        (click)="openDuplicate(item)"
                      >
                        {{ 'FXP.UI.btn.duplicate' | translate }}
                      </button>
                    }
                  } @else if (canWrite()) {
                    <button nz-button nzSize="small" data-test="edit" (click)="openEdit(item)">
                      {{ 'FXP.UI.btn.edit' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      data-test="duplicate"
                      (click)="openDuplicate(item)"
                    >
                      {{ 'FXP.UI.btn.duplicate' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      data-test="delete"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'FXP.UI.profiles.deleteConfirm' | translate"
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
      [nzWidth]="880"
      [nzTitle]="drawerTitle() | translate"
      (nzOnClose)="close()"
    >
      <ng-container *nzDrawerContent>
        @if (drawerOpen()) {
          <app-fx-profile-form
            [initial]="initial()"
            [readOnly]="readOnly()"
            [busy]="saving()"
            [error]="drawerError()"
            (submitted)="save($event)"
            (cancelled)="close()"
          ></app-fx-profile-form>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class FxProfilesComponent implements OnInit {
  protected readonly store = inject(FxPricingProfilesStore);
  private readonly lookup = inject(FxPricingLookupStore);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionsService);

  protected readonly currencies = FXP_CURRENCIES;
  protected readonly strategies = FXP_ROUNDING_STRATEGIES;

  protected readonly canWrite = computed(() => this.permissions.canWrite(FXP_MODULE));

  protected readonly currency = signal<string | null>(null);
  protected readonly strategy = signal<string | null>(null);
  protected readonly active = signal<ActiveFilter | null>(null);
  protected readonly query = signal('');

  protected readonly feedback = signal<FxpFeedback | null>(null);
  protected readonly drawerOpen = signal(false);
  /** The profile being changed (null while creating or duplicating). */
  protected readonly editing = signal<FxpRoundingProfile | null>(null);
  protected readonly initial = signal<FxpProfileFormValue | null>(null);
  protected readonly readOnly = signal(false);
  protected readonly drawerError = signal<FxpFeedback | null>(null);
  protected readonly saving = signal(false);

  protected readonly drawerTitle = computed(() =>
    this.readOnly()
      ? 'FXP.UI.profiles.view'
      : this.editing()
        ? 'FXP.UI.profiles.edit'
        : 'FXP.UI.profiles.new',
  );

  async ngOnInit(): Promise<void> {
    await Promise.all([this.lookup.load(), this.store.load({})]);
  }

  protected search(): Promise<void> {
    const active = this.active();
    return this.store.load({
      ...(this.currency() ? { currency: this.currency() as string } : {}),
      ...(this.strategy() ? { strategy: this.strategy() as string } : {}),
      ...(active !== null ? { active: active === 'true' } : {}),
      ...(blankToNull(this.query()) ? { search: blankToNull(this.query()) as string } : {}),
    });
  }

  protected page(page: number): Promise<void> {
    return this.store.load({ ...this.store.filters(), page });
  }

  private open(
    editing: FxpRoundingProfile | null,
    initial: FxpProfileFormValue,
    readOnly: boolean,
  ): void {
    this.editing.set(editing);
    this.initial.set(initial);
    this.readOnly.set(readOnly);
    this.drawerError.set(null);
    this.drawerOpen.set(true);
  }

  protected openNew(): void {
    this.open(null, blankProfileForm(), false);
  }

  protected openEdit(profile: FxpRoundingProfile): void {
    this.open(profile, profileFormOf(profile), false);
  }

  /** Shipped profiles open read-only. */
  protected openView(profile: FxpRoundingProfile): void {
    this.open(profile, profileFormOf(profile), true);
  }

  /** A copy of a profile as a new one of the company. */
  protected openDuplicate(profile: FxpRoundingProfile): void {
    this.open(null, duplicateProfileForm(profile), false);
  }

  protected close(): void {
    this.drawerOpen.set(false);
  }

  protected async save(payload: FxpRoundingProfilePayload): Promise<void> {
    const current = this.editing();
    this.saving.set(true);
    const outcome = await this.store.save(payload, current?.id ?? null);
    this.saving.set(false);

    if (!outcome.ok) {
      this.drawerError.set(feedbackOf(outcome, 'FXP.UI.feedback.profileSaved'));
      return;
    }

    this.drawerOpen.set(false);
    this.feedback.set(feedbackOf(outcome, 'FXP.UI.feedback.profileSaved'));
    void this.lookup.loadProfiles();
  }

  protected async remove(profile: FxpRoundingProfile): Promise<void> {
    const outcome = await this.store.remove(profile.id);
    this.feedback.set(feedbackOf(outcome, 'FXP.UI.feedback.profileDeleted'));
    if (outcome.ok) {
      void this.lookup.loadProfiles();
    }
  }

  protected label(profile: FxpRoundingProfile): string {
    return nameOf(profile, (key) => this.i18n.translate(key));
  }
}
