import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import {
  PW_INSTALLATION_TYPES,
  PW_STANDARD_PROFILES,
  PwInstallationFilters,
  PwInstallationPayload,
  PwInstallationType,
  PwStandardProfile,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PoolInstallationFormComponent } from './pool-installation-form.component';
import { PoolTagComponent } from './pool-status-tag.component';
import { PoolWellnessInstallationsStore, PoolWellnessLookupStore } from './pool-wellness.stores';
import { complianceColor, complianceIcon, feedbackOf, PwFeedback } from './pool-wellness.util';

/** Active filter of the list: all, only the active installations or only the inactive ones. */
export type PwActiveFilter = 'all' | 'active' | 'inactive';

export function activeFilterValue(filter: PwActiveFilter): 0 | 1 | '' {
  return filter === 'active' ? 1 : filter === 'inactive' ? 0 : '';
}

/** Installations of the customers: search by name, code or municipality, filter by type, zone, standard and state, and create one. */
@Component({
  selector: 'app-pool-wellness-installations',
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    PageHeaderComponent,
    PoolInstallationFormComponent,
    PoolTagComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [PoolWellnessInstallationsStore],
  styleUrl: './pool-wellness.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.POOL_WELLNESS_INSTALLATIONS' | translate"
      [subtitle]="'POOL.UI.installations.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('POOL.UI.error.unknown' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field grow" for="pw-search">
        <span>{{ 'POOL.UI.installations.search' | translate }}</span>
        <input
          nz-input
          id="pw-search"
          data-test="search"
          [placeholder]="'POOL.UI.installations.searchPlaceholder' | translate"
          [ngModel]="query()"
          (ngModelChange)="query.set($event)"
          (keyup.enter)="search()"
        />
      </label>
      <label class="field" for="pw-type-filter">
        <span>{{ 'POOL.UI.field.installationType' | translate }}</span>
        <nz-select
          nzId="pw-type-filter"
          nzAllowClear
          [nzPlaceHolder]="'POOL.UI.filter.all' | translate"
          [ngModel]="type()"
          (ngModelChange)="type.set($event ?? null); search()"
        >
          @for (option of types; track option) {
            <nz-option [nzValue]="option" [nzLabel]="'POOL.V.' + option | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="pw-zone-filter">
        <span>{{ 'POOL.UI.field.zone' | translate }}</span>
        <input
          nz-input
          id="pw-zone-filter"
          [ngModel]="zone()"
          (ngModelChange)="zone.set($event)"
          (keyup.enter)="search()"
        />
      </label>
      <label class="field" for="pw-standard-filter">
        <span>{{ 'POOL.UI.field.standardProfile' | translate }}</span>
        <nz-select
          nzId="pw-standard-filter"
          nzAllowClear
          [nzPlaceHolder]="'POOL.UI.filter.all' | translate"
          [ngModel]="standard()"
          (ngModelChange)="standard.set($event ?? null); search()"
        >
          @for (option of profiles; track option) {
            <nz-option [nzValue]="option" [nzLabel]="'POOL.V.' + option | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="pw-active-filter">
        <span>{{ 'POOL.UI.column.state' | translate }}</span>
        <nz-select
          nzId="pw-active-filter"
          [ngModel]="active()"
          (ngModelChange)="active.set($event); search()"
        >
          <nz-option nzValue="all" [nzLabel]="'POOL.UI.filter.all' | translate"></nz-option>
          <nz-option nzValue="active" [nzLabel]="'POOL.UI.filter.active' | translate"></nz-option>
          <nz-option
            nzValue="inactive"
            [nzLabel]="'POOL.UI.filter.inactive' | translate"
          ></nz-option>
        </nz-select>
      </label>
      <button nz-button data-test="search-button" (click)="search()">
        {{ 'POOL.UI.action.search' | translate }}
      </button>
      <span class="spacer"></span>
      <button nz-button nzType="primary" data-test="new-installation" (click)="openForm()">
        {{ 'POOL.UI.installation.new' | translate }}
      </button>
    </div>

    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.text ?? (f.key | translate: f.params)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        [nzFrontPagination]="false"
        [nzData]="store.items()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzShowPagination]="(store.meta()?.last_page ?? 1) > 1"
        [nzNoResult]="'POOL.UI.empty.installations' | translate"
        (nzPageIndexChange)="goTo($event)"
      >
        <thead>
          <tr>
            <th>{{ 'POOL.UI.field.name' | translate }}</th>
            <th>{{ 'POOL.UI.field.installationType' | translate }}</th>
            <th>{{ 'POOL.UI.field.customer' | translate }}</th>
            <th>{{ 'POOL.UI.field.municipality' | translate }}</th>
            <th>{{ 'POOL.UI.field.zone' | translate }}</th>
            <th>{{ 'POOL.UI.field.volumeShort' | translate }}</th>
            <th>{{ 'POOL.UI.field.standardProfile' | translate }}</th>
            <th>{{ 'POOL.UI.column.lastLog' | translate }}</th>
            <th>
              <span class="visually-hidden">{{ 'POOL.UI.column.actions' | translate }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          @for (installation of table.data; track installation.id) {
            <tr data-test="installation-row">
              <td>
                <a [routerLink]="['/pool-wellness/installations', installation.id]">{{
                  installation.name
                }}</a>
                @if (!installation.is_active) {
                  <app-pool-tag
                    labelKey="POOL.UI.filter.inactive"
                    icon="fa-solid fa-ban"
                  ></app-pool-tag>
                }
              </td>
              <td>{{ 'POOL.V.' + installation.installation_type | translate }}</td>
              <td>{{ installation.customer_name ?? '—' }}</td>
              <td>{{ installation.municipality ?? '—' }}</td>
              <td>{{ installation.zone ?? '—' }}</td>
              <td>{{ installation.volume_cubic_meters }}</td>
              <td>{{ 'POOL.V.' + installation.standard_profile | translate }}</td>
              <td>
                @if (installation.last_log; as log) {
                  <app-pool-tag
                    [value]="log.compliance_status"
                    [color]="color(log.compliance_status)"
                    [icon]="icon(log.compliance_status)"
                  ></app-pool-tag>
                  <small class="hint">{{ log.logged_at | date: 'shortDate' }}</small>
                } @else {
                  <span class="hint">{{ 'POOL.UI.empty.noLog' | translate }}</span>
                }
              </td>
              <td>
                <a
                  nz-button
                  nzSize="small"
                  [routerLink]="['/pool-wellness/installations', installation.id]"
                  >{{ 'POOL.UI.action.open' | translate }}</a
                >
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <app-pool-installation-form
      [open]="formOpen()"
      [saving]="saving()"
      [feedback]="dialogError()"
      (save)="create($event)"
      (closed)="formOpen.set(false)"
    ></app-pool-installation-form>
  `,
})
export class PoolWellnessInstallationsComponent implements OnInit {
  protected readonly store = inject(PoolWellnessInstallationsStore);
  private readonly lookup = inject(PoolWellnessLookupStore);
  private readonly router = inject(Router);

  protected readonly types = PW_INSTALLATION_TYPES;
  protected readonly profiles = PW_STANDARD_PROFILES;
  protected readonly query = signal('');
  protected readonly type = signal<PwInstallationType | null>(null);
  protected readonly zone = signal('');
  protected readonly standard = signal<PwStandardProfile | null>(null);
  protected readonly active = signal<PwActiveFilter>('all');
  protected readonly formOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly dialogError = signal<PwFeedback | null>(null);
  protected readonly feedback = signal<PwFeedback | null>(null);

  async ngOnInit(): Promise<void> {
    await Promise.all([this.store.load(), this.lookup.load()]);
  }

  protected search(): Promise<void> {
    return this.goTo(1);
  }

  protected goTo(page: number): Promise<void> {
    const filters: PwInstallationFilters = {
      search: this.query().trim(),
      installation_type: this.type() ?? '',
      zone: this.zone().trim(),
      standard_profile: this.standard() ?? '',
      is_active: activeFilterValue(this.active()),
      page,
    };
    return this.store.load(filters);
  }

  protected color = complianceColor;
  protected icon = complianceIcon;

  protected openForm(): void {
    this.dialogError.set(null);
    this.formOpen.set(true);
  }

  protected async create(payload: PwInstallationPayload): Promise<void> {
    this.saving.set(true);
    this.dialogError.set(null);
    const outcome = await this.store.create(payload);
    this.saving.set(false);

    if (outcome.ok && outcome.id !== null) {
      this.formOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'POOL.UI.msg.installationCreated'));
      void this.lookup.refreshInstallations();
      await this.router.navigate(['/pool-wellness/installations', outcome.id]);
      return;
    }
    this.dialogError.set(feedbackOf(outcome, 'POOL.UI.msg.installationCreated'));
  }
}
