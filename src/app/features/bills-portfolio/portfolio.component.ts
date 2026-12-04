import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDropdownModule } from 'ng-zorro-antd/dropdown';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { BP_EFFECT_TYPES, BP_STAMP_STATUSES, BP_STATUSES, BpEffect, TranslateService } from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { reportOutcome } from './bills-portfolio.notify';
import {
  actionsFor,
  EffectAction,
  progressColor,
  stampColor,
  statusColor,
  toNumber,
} from './bills-portfolio.util';
import { EffectDetailDrawerComponent } from './effect-detail-drawer.component';
import { EffectFormDrawerComponent } from './effect-form-drawer.component';
import { EndorseModalComponent } from './endorse-modal.component';
import { PortfolioStore } from './portfolio.store';
import { RenewModalComponent } from './renew-modal.component';
import { SettleModalComponent } from './settle-modal.component';

interface Modal {
  kind: 'endorse' | 'renew' | 'settle';
  effect: BpEffect;
}

/**
 * Portfolio and vault (Mod 229): the KPI cards (in the vault, endorsed, with the bank, maturing in 30 days, unpaid and protested, castelletto available),
 * the filterable list of effects with the status and stamp duty badges and the contextual menu of each effect, the registration of a new instrument, and
 * the lifecycle operations: endorsement to a supplier, renewal, collection or payment, print of the form, scans.
 */
@Component({
  selector: 'app-bp-portfolio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EffectDetailDrawerComponent,
    EffectFormDrawerComponent,
    EndorseModalComponent,
    FormsModule,
    MoneyPipe,
    PageHeaderComponent,
    RenewModalComponent,
    RouterLink,
    SettleModalComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDropdownModule,
    NzEmptyModule,
    NzIconModule,
    NzInputModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [PortfolioStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.BILLS_PORTFOLIO_VAULT' | translate"></app-page-header>

    @if (store.error(); as key) {
      <nz-alert
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="key | translate"
        (nzOnClose)="store.clearError()"
      ></nz-alert>
    }

    @if (store.dashboard(); as d) {
      <div class="kpis" data-test="kpis">
        @for (card of cards(); track card.key) {
          <nz-card nzSize="small" [attr.data-kpi]="card.key">
            <nz-statistic
              [nzTitle]="'portfolio.kpi.' + card.key | translate"
              [nzValue]="card.amount | money: 'EUR'"
            ></nz-statistic>
            <small>{{ card.count }} {{ 'portfolio.kpi.effects' | translate }}</small>
          </nz-card>
        }
        <nz-card nzSize="small" data-kpi="castelletto">
          <nz-statistic
            [nzTitle]="'portfolio.kpi.castelletto' | translate"
            [nzValue]="d.castelletto.available_amount | money: 'EUR'"
          ></nz-statistic>
          <nz-progress
            [nzPercent]="d.castelletto.utilization_percentage"
            [nzStrokeColor]="stroke(d.castelletto.traffic_light)"
            nzSize="small"
          ></nz-progress>
          <small
            >{{ 'portfolio.kpi.ceiling' | translate }}:
            {{ d.castelletto.ceiling_amount | money: 'EUR' }}</small
          >
        </nz-card>
        @if (d.stamp_irregular.count > 0) {
          <nz-card nzSize="small" data-kpi="stampIrregular">
            <nz-statistic
              [nzTitle]="'portfolio.kpi.stampIrregular' | translate"
              [nzValue]="d.stamp_irregular.count"
            ></nz-statistic>
          </nz-card>
        }
      </div>
    }

    <div class="toolbar">
      <label class="field" for="bp-q">
        <span>{{ 'portfolio.field.search' | translate }}</span>
        <input
          id="bp-q"
          nz-input
          [ngModel]="store.filters().q ?? ''"
          (ngModelChange)="store.setFilters({ q: $event || null })"
        />
      </label>
      <label class="field" for="bp-status">
        <span>{{ 'portfolio.field.status' | translate }}</span>
        <nz-select
          nzId="bp-status"
          nzAllowClear
          [ngModel]="store.filters().status ?? null"
          (ngModelChange)="store.setFilters({ status: $event })"
        >
          @for (value of statuses; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'portfolio.status.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="bp-ftype">
        <span>{{ 'portfolio.field.type' | translate }}</span>
        <nz-select
          nzId="bp-ftype"
          nzAllowClear
          [ngModel]="store.filters().effect_type ?? null"
          (ngModelChange)="store.setFilters({ effect_type: $event })"
        >
          @for (value of types; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'portfolio.effectType.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="bp-fstamp">
        <span>{{ 'portfolio.field.stampStatus' | translate }}</span>
        <nz-select
          nzId="bp-fstamp"
          nzAllowClear
          [ngModel]="store.filters().stamp_status ?? null"
          (ngModelChange)="store.setFilters({ stamp_status: $event })"
        >
          @for (value of stampStatuses; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'portfolio.stamp.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="bp-from">
        <span>{{ 'portfolio.field.dueFrom' | translate }}</span>
        <input
          id="bp-from"
          nz-input
          type="date"
          [ngModel]="store.filters().due_from ?? ''"
          (ngModelChange)="store.setFilters({ due_from: $event || null })"
        />
      </label>
      <label class="field" for="bp-to">
        <span>{{ 'portfolio.field.dueTo' | translate }}</span>
        <input
          id="bp-to"
          nz-input
          type="date"
          [ngModel]="store.filters().due_to ?? ''"
          (ngModelChange)="store.setFilters({ due_to: $event || null })"
        />
      </label>
      <div class="buttons">
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="register"
          (click)="registerOpen.set(true)"
        >
          {{ 'portfolio.action.register' | translate }}
        </button>
        <a
          nz-button
          [routerLink]="['/bills-portfolio/lists']"
          [queryParams]="{ mode: 'deposit' }"
          >{{ 'portfolio.action.depositChecks' | translate }}</a
        >
      </div>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.effects().length === 0 && !store.loading()) {
        <nz-empty [nzNotFoundContent]="'portfolio.vault.empty' | translate"></nz-empty>
      } @else {
        <nz-table
          #table
          [nzData]="store.effects()"
          nzSize="small"
          [nzFrontPagination]="false"
          [nzTotal]="store.total()"
          [nzPageIndex]="store.page()"
          [nzPageSize]="store.pageSize()"
          (nzPageIndexChange)="store.setPage($event, store.pageSize())"
          (nzPageSizeChange)="store.setPage(1, $event)"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'portfolio.field.protocol' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.type' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.party' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.dueDate' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.amount' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.status' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.stampStatus' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.scans' | translate }}</th>
              <th scope="col"></th>
            </tr>
          </thead>
          <tbody>
            @for (effect of table.data; track effect.id) {
              <tr [attr.data-effect]="effect.id">
                <td>
                  <a
                    (click)="store.openDetail(effect.id)"
                    role="button"
                    tabindex="0"
                    (keydown.enter)="store.openDetail(effect.id)"
                    >{{ effect.protocol_number }}</a
                  >
                  <div class="sub">{{ effect.effect_number }}</div>
                </td>
                <td>{{ 'portfolio.effectType.' + effect.effect_type | translate }}</td>
                <td>
                  {{ (effect.customer ?? effect.supplier)?.name ?? effect.drawee_name ?? '' }}
                </td>
                <td>{{ effect.due_date }}</td>
                <td>{{ effect.amount | money: effect.currency }}</td>
                <td>
                  <nz-tag [nzColor]="statusColor(effect.status)">{{
                    'portfolio.status.' + effect.status | translate
                  }}</nz-tag>
                </td>
                <td>
                  @if (effect.stamp_duty_status !== 'NON_DOVUTO') {
                    <nz-tag [nzColor]="stampColor(effect.stamp_duty_status)">{{
                      'portfolio.stamp.' + effect.stamp_duty_status | translate
                    }}</nz-tag>
                  }
                </td>
                <td>{{ effect.attachments_count ?? 0 }}</td>
                <td>
                  <a
                    nz-dropdown
                    [nzDropdownMenu]="menu"
                    nzTrigger="click"
                    role="button"
                    tabindex="0"
                    [attr.aria-label]="'portfolio.action.menu' | translate"
                  >
                    {{ 'portfolio.action.menu' | translate }}
                  </a>
                  <nz-dropdown-menu #menu="nzDropdownMenu">
                    <ul nz-menu>
                      @for (action of actionsOf(effect); track action) {
                        <li
                          nz-menu-item
                          tabindex="0"
                          (click)="run(effect, action)"
                          (keydown.enter)="run(effect, action)"
                        >
                          {{ 'portfolio.action.' + action | translate }}
                        </li>
                      }
                    </ul>
                  </nz-dropdown-menu>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>

    <app-bp-effect-form-drawer
      [visible]="registerOpen()"
      (closed)="registerOpen.set(false)"
    ></app-bp-effect-form-drawer>

    <app-bp-effect-detail-drawer
      [effect]="store.detail()"
      (closed)="store.closeDetail()"
      (act)="runDetail($event)"
    ></app-bp-effect-detail-drawer>

    @if (modal(); as current) {
      @switch (current.kind) {
        @case ('endorse') {
          <app-bp-endorse-modal
            [effect]="current.effect"
            [visible]="true"
            (closed)="closeModal()"
          ></app-bp-endorse-modal>
        }
        @case ('renew') {
          <app-bp-renew-modal
            [effect]="current.effect"
            [visible]="true"
            (closed)="closeModal()"
          ></app-bp-renew-modal>
        }
        @case ('settle') {
          <app-bp-settle-modal
            [effect]="current.effect"
            [visible]="true"
            (closed)="closeModal()"
          ></app-bp-settle-modal>
        }
      }
    }
  `,
  styles: `
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 16px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 160px;
    }
    .buttons {
      display: flex;
      gap: 8px;
      margin-left: auto;
    }
    .sub {
      color: #8c8c8c;
      font-size: 0.85em;
    }
  `,
})
export class PortfolioComponent implements OnInit {
  protected readonly store = inject(PortfolioStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly statuses = BP_STATUSES;
  protected readonly types = BP_EFFECT_TYPES;
  protected readonly stampStatuses = BP_STAMP_STATUSES;
  protected readonly statusColor = statusColor;
  protected readonly stampColor = stampColor;
  protected readonly stroke = progressColor;
  protected readonly toNumber = toNumber;
  protected readonly registerOpen = signal(false);
  protected readonly modal = signal<Modal | null>(null);

  protected readonly cards = computed(() => {
    const d = this.store.dashboard();
    if (d === null) {
      return [];
    }
    return [
      { key: 'inVault', ...d.in_vault },
      { key: 'endorsed', ...d.endorsed },
      { key: 'presented', ...d.presented_discount_sbf },
      { key: 'deposited', ...d.deposited_checks },
      { key: 'maturing', ...d.maturing_30_days },
      { key: 'dishonored', ...d.dishonored_protested },
      { key: 'payable', ...d.payable_bills },
    ];
  });

  async ngOnInit(): Promise<void> {
    await this.store.init();
    const params = this.route.snapshot.queryParamMap;
    const open = params.get('effect');
    if (open) {
      await this.store.openDetail(open);
    }
    if (params.get('register') === '1') {
      this.registerOpen.set(true);
    }
  }

  /** The operations of the contextual menu: the details and the scans live in the drawer. */
  protected actionsOf(effect: BpEffect): EffectAction[] {
    return actionsFor(effect).filter((action) => action !== 'scans');
  }

  protected async run(effect: BpEffect, action: EffectAction): Promise<void> {
    switch (action) {
      case 'details':
        await this.store.openDetail(effect.id);
        break;
      case 'print': {
        const outcome = await this.store.printForm(effect, null);
        if (!outcome.ok) {
          reportOutcome(this.message, this.translate, outcome, 'portfolio.message.printed');
        }
        break;
      }
      case 'return':
        await this.router.navigate(['/bills-portfolio/protests'], {
          queryParams: { effect: effect.id },
        });
        break;
      case 'endorse':
      case 'renew':
      case 'settle':
        this.modal.set({ kind: action, effect });
        break;
      default:
        break;
    }
  }

  protected runDetail(action: EffectAction): void {
    const effect = this.store.detail();
    if (effect !== null) {
      void this.run(effect, action);
    }
  }

  protected closeModal(): void {
    this.modal.set(null);
  }
}
