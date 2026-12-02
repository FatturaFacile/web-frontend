import { DatePipe } from '@angular/common';
import { Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CertifiedMailMessage, PermissionsService, TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CertifiedMailStore } from './certified-mail.store';
import {
  CERTIFIED_MAIL_MODULE,
  CM_ACT_CATEGORIES,
  CM_PROVIDER_TYPES,
  CM_SEARCH_DEBOUNCE_MS,
  CM_TRIAGE_STATUSES,
  CM_URGENCIES,
  countdownKey,
  daysUntil,
  initials,
  receiptTone,
  shieldIcon,
  shieldTone,
  urgencyColor,
} from './certified-mail.util';
import { CmEnvelopeDrawerComponent } from './cm-envelope-drawer.component';

/** Certified mail command center (Mod 306): KPI traffic light, mailbox scope and the certified inbox. */
@Component({
  selector: 'app-cm-inbox',
  imports: [
    DatePipe,
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    CmEnvelopeDrawerComponent,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzPaginationModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
  ],
  styleUrl: './certified-mail.scss',
  template: `
    <app-page-header
      [title]="'certifiedMail.inbox.title' | translate"
      [subtitle]="'certifiedMail.inbox.subtitle' | translate"
    />

    <div
      class="cmx-toolbar"
      role="group"
      [attr.aria-label]="'certifiedMail.inbox.scope' | translate"
    >
      <label for="cmx-scope" class="cmx-visually-hidden">{{
        'certifiedMail.inbox.scope' | translate
      }}</label>
      <nz-select
        nzId="cmx-scope"
        class="cmx-scope"
        style="min-width: 260px"
        [ngModel]="store.scope()"
        (ngModelChange)="store.setScope($event)"
        data-testid="cmx-scope"
      >
        <nz-option nzValue="all" [nzLabel]="'certifiedMail.scope.all' | translate" />
        @for (provider of providers; track provider) {
          <nz-option
            [nzValue]="'provider:' + provider"
            [nzLabel]="
              'certifiedMail.scope.provider' | translate: { name: providerLabel(provider) }
            "
          />
        }
        @for (account of store.accounts(); track account.id) {
          <nz-option [nzValue]="'account:' + account.id" [nzLabel]="account.name" />
        }
      </nz-select>
      <span class="cmx-sync-badge" role="status" data-testid="cmx-last-sync">
        @if (store.lastSyncAt(); as at) {
          {{
            'certifiedMail.inbox.lastSync'
              | translate: { date: (at | date: 'dd/MM/yyyy HH:mm') ?? '' }
          }}
        } @else {
          {{ 'certifiedMail.inbox.neverSynced' | translate }}
        }
      </span>
      <span class="cmx-spacer"></span>
      <button
        nz-button
        [nzLoading]="store.loading()"
        data-testid="cmx-refresh"
        (click)="store.refresh()"
      >
        {{ 'certifiedMail.inbox.refresh' | translate }}
      </button>
      @if (canWrite) {
        <button
          nz-button
          nzType="primary"
          [nzLoading]="store.syncing()"
          data-testid="cmx-sync"
          (click)="syncNow()"
        >
          {{ 'certifiedMail.inbox.syncNow' | translate }}
        </button>
      }
    </div>

    <div class="cmx-kpis" role="group" [attr.aria-label]="'certifiedMail.kpi.title' | translate">
      @for (level of kpiLevels; track level) {
        <button
          type="button"
          class="cmx-kpi cmx-kpi-{{ level }}"
          [attr.aria-pressed]="store.quick() === level"
          [attr.data-testid]="'cmx-kpi-' + level"
          (click)="store.setQuick(level)"
        >
          <span class="cmx-kpi-count">{{ store.urgencyCounts()[level] }}</span>
          <span class="cmx-kpi-label">{{ 'certifiedMail.kpi.' + level | translate }}</span>
        </button>
      }
      <button
        type="button"
        class="cmx-kpi cmx-kpi-escalated"
        [attr.aria-pressed]="store.quick() === 'escalated'"
        data-testid="cmx-kpi-escalated"
        (click)="store.setQuick('escalated')"
      >
        <span class="cmx-kpi-count">{{ store.escalatedCount() }}</span>
        <span class="cmx-kpi-label">{{ 'certifiedMail.kpi.escalated' | translate }}</span>
      </button>
    </div>

    <div class="cmx-filters" role="search">
      <input
        nz-input
        class="cmx-search"
        type="search"
        [attr.aria-label]="'certifiedMail.filter.search' | translate"
        [placeholder]="'certifiedMail.filter.search' | translate"
        [ngModel]="search()"
        (ngModelChange)="onSearch($event)"
        data-testid="cmx-search"
      />
      <nz-select
        style="min-width: 220px"
        nzAllowClear
        [nzPlaceHolder]="'certifiedMail.filter.actCategory' | translate"
        [ngModel]="store.filters().act_category ?? null"
        (ngModelChange)="store.setFilters({ act_category: $event })"
        data-testid="cmx-filter-category"
      >
        @for (category of categories; track category) {
          <nz-option
            [nzValue]="category"
            [nzLabel]="'certifiedMail.actCategory.' + category | translate"
          />
        }
      </nz-select>
      <nz-select
        style="min-width: 180px"
        nzAllowClear
        [nzPlaceHolder]="'certifiedMail.filter.triageStatus' | translate"
        [ngModel]="store.filters().triage_status ?? null"
        (ngModelChange)="store.setFilters({ triage_status: $event })"
        data-testid="cmx-filter-triage"
      >
        @for (status of triageStatuses; track status) {
          <nz-option
            [nzValue]="status"
            [nzLabel]="'certifiedMail.triageStatus.' + status | translate"
          />
        }
      </nz-select>
      <nz-select
        style="min-width: 160px"
        nzAllowClear
        [nzPlaceHolder]="'certifiedMail.filter.direction' | translate"
        [ngModel]="store.filters().direction ?? null"
        (ngModelChange)="store.setFilters({ direction: $event })"
        data-testid="cmx-filter-direction"
      >
        <nz-option nzValue="inbound" [nzLabel]="'certifiedMail.direction.inbound' | translate" />
        <nz-option nzValue="outbound" [nzLabel]="'certifiedMail.direction.outbound' | translate" />
      </nz-select>
      <nz-select
        style="min-width: 180px"
        [ngModel]="store.filters().sort ?? '-received_at'"
        (ngModelChange)="store.setFilters({ sort: $event })"
        [attr.aria-label]="'certifiedMail.filter.sort' | translate"
        data-testid="cmx-filter-sort"
      >
        <nz-option
          nzValue="-received_at"
          [nzLabel]="'certifiedMail.sort.receivedDesc' | translate"
        />
        <nz-option nzValue="received_at" [nzLabel]="'certifiedMail.sort.receivedAsc' | translate" />
        <nz-option nzValue="next_due_at" [nzLabel]="'certifiedMail.sort.nextDue' | translate" />
      </nz-select>
      <button nz-button data-testid="cmx-reset" (click)="reset()">
        {{ 'certifiedMail.filter.reset' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.error(); as error) {
        <nz-alert
          class="cmx-banner"
          nzType="error"
          nzShowIcon
          [nzMessage]="error | translate"
          data-testid="cmx-error"
        />
      }

      @if (store.visibleMessages().length === 0 && !store.loading()) {
        <p role="status" data-testid="cmx-empty">{{ 'certifiedMail.inbox.empty' | translate }}</p>
      }

      <ul class="cmx-list" data-testid="cmx-list">
        @for (message of store.visibleMessages(); track message.id) {
          <li>
            <button
              type="button"
              class="cmx-row cmx-row-{{ message.urgency_level ?? 'none' }}"
              [attr.aria-current]="store.selectedId() === message.id"
              [attr.data-testid]="'cmx-row-' + message.id"
              (click)="open(message)"
            >
              <span
                class="cmx-shield cmx-shield-{{ tone(message) }}"
                [attr.title]="
                  'certifiedMail.signatureStatus.' + message.signature_status | translate
                "
              >
                <i [class]="icon(message)" aria-hidden="true"></i>
                <span class="cmx-visually-hidden">{{
                  'certifiedMail.signatureStatus.' + message.signature_status | translate
                }}</span>
              </span>
              <span class="cmx-row-main">
                <span class="cmx-row-subject" style="display: block">{{ message.subject }}</span>
                <span class="cmx-row-meta">
                  <nz-tag>{{
                    'certifiedMail.actCategory.' + message.act_category | translate
                  }}</nz-tag>
                  @if (message.issuing_authority) {
                    <span>{{ message.issuing_authority }}</span>
                  }
                  <span>{{ message.from_address }}</span>
                  <span>{{ message.received_at | date: 'dd/MM/yyyy HH:mm' }}</span>
                  @if (message.receipt_status) {
                    <nz-tag [nzColor]="receiptColor(message)">{{
                      'certifiedMail.receiptType.' + message.receipt_status | translate
                    }}</nz-tag>
                  }
                  @if (message.linked_entity; as entity) {
                    <nz-tag nzColor="blue">
                      {{ 'certifiedMail.entityType.' + entity.type | translate }}:
                      {{ entity.label }}
                    </nz-tag>
                  }
                  @if (message.is_escalated) {
                    <nz-tag nzColor="purple">{{
                      'certifiedMail.kpi.escalated' | translate
                    }}</nz-tag>
                  }
                </span>
              </span>
              <span class="cmx-row-side">
                @if (message.amount) {
                  <span class="cmx-amount">{{ message.currency }} {{ message.amount }}</span>
                }
                @if (message.urgency_level) {
                  <span class="cmx-countdown cmx-countdown-{{ message.urgency_level }}">
                    <nz-tag [nzColor]="color(message)">{{
                      'certifiedMail.urgency.' + message.urgency_level | translate
                    }}</nz-tag>
                    {{ countdown(message) }}
                  </span>
                }
                <span>
                  @if (message.assigned_user; as user) {
                    <span
                      class="cmx-avatar"
                      [attr.title]="user.name"
                      [attr.aria-label]="user.name"
                      >{{ initialsOf(user.name) }}</span
                    >
                  } @else {
                    <nz-tag>{{
                      'certifiedMail.triageStatus.' + message.triage_status | translate
                    }}</nz-tag>
                  }
                </span>
              </span>
            </button>
          </li>
        }
      </ul>

      @if (store.meta(); as meta) {
        <nz-pagination
          class="cmx-pager"
          [nzPageIndex]="meta.current_page"
          [nzPageSize]="meta.per_page"
          [nzTotal]="meta.total"
          (nzPageIndexChange)="store.setPage($event)"
          data-testid="cmx-pager"
        />
      }
    </nz-spin>

    <app-cmx-envelope-drawer />
  `,
})
export class CmInboxComponent implements OnInit, OnDestroy {
  protected readonly store = inject(CertifiedMailStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  protected readonly canWrite = inject(PermissionsService).canWrite(CERTIFIED_MAIL_MODULE);

  protected readonly providers = CM_PROVIDER_TYPES;
  protected readonly categories = CM_ACT_CATEGORIES;
  protected readonly triageStatuses = CM_TRIAGE_STATUSES;
  protected readonly kpiLevels = CM_URGENCIES.filter((level) => level !== 'expired_black');
  protected readonly search = signal('');

  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    void this.store.init();
  }

  ngOnDestroy(): void {
    if (this.searchTimer !== null) {
      clearTimeout(this.searchTimer);
    }
  }

  protected providerLabel(provider: string): string {
    return this.i18n.translate('certifiedMail.providerType.' + provider);
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    if (this.searchTimer !== null) {
      clearTimeout(this.searchTimer);
    }
    this.searchTimer = setTimeout(() => {
      this.searchTimer = null;
      void this.store.setFilters({ q: value === '' ? null : value });
    }, CM_SEARCH_DEBOUNCE_MS);
  }

  protected reset(): void {
    this.search.set('');
    void this.store.resetFilters();
  }

  protected open(message: CertifiedMailMessage): void {
    void this.store.select(message.id);
  }

  protected tone(message: CertifiedMailMessage): string {
    return shieldTone(message.signature_status);
  }

  protected icon(message: CertifiedMailMessage): string {
    return shieldIcon(shieldTone(message.signature_status));
  }

  protected color(message: CertifiedMailMessage): string {
    return urgencyColor(message.urgency_level);
  }

  protected receiptColor(message: CertifiedMailMessage): string {
    return receiptTone(message.receipt_status);
  }

  protected initialsOf(name: string): string {
    return initials(name);
  }

  protected countdown(message: CertifiedMailMessage): string {
    const { key, params } = countdownKey(daysUntil(message.next_due_at));

    return this.i18n.translate(key, params);
  }

  protected async syncNow(): Promise<void> {
    const outcome = await this.store.syncAll();
    const result = this.store.lastSync();

    if (outcome.ok) {
      this.message.success(
        this.i18n.translate('certifiedMail.inbox.synced', { count: result?.new_messages ?? 0 }),
      );
    } else {
      this.message.error(this.i18n.translate(outcome.error ?? 'certifiedMail.error.sync'));
    }
  }
}
