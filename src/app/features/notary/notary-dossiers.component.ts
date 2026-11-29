import { CurrencyPipe } from '@angular/common';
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
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  NtCanton,
  NtDeedCategory,
  NtDossier,
  NtDossierPayload,
  NtDossierStatus,
  NtJurisdiction,
  NtPropertyScenario,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NotaryDossiersStore, NotaryLookupStore } from './notary.stores';
import {
  blankToNull,
  dossierColor,
  feedbackOf,
  needsCanton,
  needsScenario,
  NtFeedback,
  repertoryLabel,
  toNumber,
} from './notary.util';

/** Editable copy of a new dossier. */
export interface NewDossierDraft {
  jurisdiction: NtJurisdiction;
  category: NtDeedCategory;
  canton: NtCanton | null;
  property_scenario: NtPropertyScenario | null;
  notary_name: string;
  notary_code: string;
  declared_value: number | null;
}

export function blankNewDossier(): NewDossierDraft {
  return {
    jurisdiction: 'IT',
    category: 'real_estate_conveyance',
    canton: null,
    property_scenario: 'prima_casa',
    notary_name: '',
    notary_code: '',
    declared_value: null,
  };
}

/** Whether the new dossier form is complete: notary data, the canton of a Swiss deed and the scenario of an Italian real estate deed. */
export function isNewDossierValid(draft: NewDossierDraft): boolean {
  return (
    draft.notary_name.trim() !== '' &&
    draft.notary_code.trim() !== '' &&
    (!needsCanton(draft.jurisdiction) || !!draft.canton) &&
    (!needsScenario(draft.jurisdiction, draft.category) || !!draft.property_scenario)
  );
}

export function newDossierPayload(draft: NewDossierDraft): NtDossierPayload {
  return {
    jurisdiction: draft.jurisdiction,
    category: draft.category,
    canton: needsCanton(draft.jurisdiction) ? draft.canton : null,
    property_scenario: needsScenario(draft.jurisdiction, draft.category)
      ? draft.property_scenario
      : null,
    notary_name: draft.notary_name.trim(),
    notary_code: draft.notary_code.trim(),
    declared_value: toNumber(draft.declared_value),
  };
}

/** The deed dossiers: filters by state, kind of deed, jurisdiction and text, and the opening of a new dossier. */
@Component({
  selector: 'app-notary-dossiers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [NotaryDossiersStore],
  styleUrl: './notary.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.NOTARY_DOSSIERS' | translate"
      [subtitle]="'NOTARY.UI.dossiers.subtitle' | translate"
    ></app-page-header>

    @if (feedback(); as message) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        [nzType]="message.type"
        nzShowIcon
        [nzMessage]="message.text ?? (message.key | translate)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('NOTARY.UI.error.unknown' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="nt-filter-status">
        <span>{{ 'NOTARY.UI.column.status' | translate }}</span>
        <nz-select
          nzId="nt-filter-status"
          nzAllowClear
          [nzPlaceHolder]="'NOTARY.UI.filter.all' | translate"
          [ngModel]="status()"
          (ngModelChange)="status.set($event ?? null); search()"
        >
          @for (item of statuses(); track item) {
            <nz-option [nzValue]="item" [nzLabel]="'NOTARY.V.' + item | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="nt-filter-category">
        <span>{{ 'NOTARY.UI.column.category' | translate }}</span>
        <nz-select
          nzId="nt-filter-category"
          nzAllowClear
          [nzPlaceHolder]="'NOTARY.UI.filter.all' | translate"
          [ngModel]="category()"
          (ngModelChange)="category.set($event ?? null); search()"
        >
          @for (item of categories(); track item) {
            <nz-option [nzValue]="item" [nzLabel]="'NOTARY.V.' + item | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="nt-filter-jurisdiction">
        <span>{{ 'NOTARY.UI.field.jurisdiction' | translate }}</span>
        <nz-select
          nzId="nt-filter-jurisdiction"
          nzAllowClear
          [nzPlaceHolder]="'NOTARY.UI.filter.all' | translate"
          [ngModel]="jurisdiction()"
          (ngModelChange)="jurisdiction.set($event ?? null); search()"
        >
          <nz-option nzValue="IT" nzLabel="IT"></nz-option>
          <nz-option nzValue="CH" nzLabel="CH"></nz-option>
        </nz-select>
      </label>
      <label class="field grow" for="nt-filter-q">
        <span>{{ 'NOTARY.UI.action.search' | translate }}</span>
        <input
          nz-input
          id="nt-filter-q"
          [ngModel]="query()"
          (ngModelChange)="query.set($event)"
          (keyup.enter)="search()"
        />
      </label>
      <button nz-button (click)="search()">{{ 'NOTARY.UI.action.search' | translate }}</button>
      <span class="spacer"></span>
      <button nz-button nzType="primary" data-test="new-dossier" (click)="openNew()">
        {{ 'NOTARY.UI.dossiers.new' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        nzFrontPagination="false"
        [nzData]="store.dossiers()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        (nzPageIndexChange)="page($event)"
        [nzNoResult]="'NOTARY.UI.empty.dossiers' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'NOTARY.UI.column.dossier' | translate }}</th>
            <th>{{ 'NOTARY.UI.column.category' | translate }}</th>
            <th>{{ 'NOTARY.UI.field.jurisdiction' | translate }}</th>
            <th>{{ 'NOTARY.UI.column.repertory' | translate }}</th>
            <th>{{ 'NOTARY.UI.column.declaredValue' | translate }}</th>
            <th>{{ 'NOTARY.UI.column.status' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (item of table.data; track item.id) {
            <tr data-test="dossier-row">
              <td>
                <a [routerLink]="['/notary/dossiers', item.id]">{{ item.dossier_code }}</a>
              </td>
              <td>{{ 'NOTARY.V.' + item.category | translate }}</td>
              <td>{{ item.jurisdiction }}{{ item.canton ? ' · ' + item.canton : '' }}</td>
              <td>{{ repertory(item) }}</td>
              <td class="amount">
                {{ amount(item.declared_value) | currency: item.jurisdiction === 'CH' ? 'CHF' : 'EUR' }}
              </td>
              <td>
                <nz-tag [nzColor]="color(item.status)">{{
                  'NOTARY.V.' + item.status | translate
                }}</nz-tag>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="newVisible()"
      [nzTitle]="'NOTARY.UI.dossiers.new' | translate"
      [nzOkText]="'NOTARY.UI.action.create' | translate"
      [nzCancelText]="'NOTARY.UI.action.cancel' | translate"
      [nzOkDisabled]="!valid()"
      (nzOnOk)="create()"
      (nzOnCancel)="newVisible.set(false)"
    >
      <ng-container *nzModalContent>
        @if (modalError(); as error) {
          <nz-alert
            class="feedback"
            data-test="modal-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="error"
          ></nz-alert>
        }
        <div class="form-grid single">
          <label class="field" for="nt-new-jurisdiction">
            <span>{{ 'NOTARY.UI.field.jurisdiction' | translate }}</span>
            <nz-select
              nzId="nt-new-jurisdiction"
              [ngModel]="draft().jurisdiction"
              (ngModelChange)="patch({ jurisdiction: $event })"
            >
              <nz-option nzValue="IT" [nzLabel]="'NOTARY.V.IT' | translate"></nz-option>
              <nz-option nzValue="CH" [nzLabel]="'NOTARY.V.CH' | translate"></nz-option>
            </nz-select>
          </label>
          <label class="field" for="nt-new-category">
            <span>{{ 'NOTARY.UI.field.category' | translate }}</span>
            <nz-select
              nzId="nt-new-category"
              [ngModel]="draft().category"
              (ngModelChange)="patch({ category: $event })"
            >
              @for (item of categories(); track item) {
                <nz-option [nzValue]="item" [nzLabel]="'NOTARY.V.' + item | translate"></nz-option>
              }
            </nz-select>
          </label>
          @if (draft().jurisdiction === 'CH') {
            <label class="field" for="nt-new-canton">
              <span>{{ 'NOTARY.UI.field.canton' | translate }}</span>
              <nz-select
                nzId="nt-new-canton"
                [ngModel]="draft().canton"
                (ngModelChange)="patch({ canton: $event })"
              >
                @for (item of cantons(); track item) {
                  <nz-option [nzValue]="item" [nzLabel]="'NOTARY.V.' + item | translate"></nz-option>
                }
              </nz-select>
            </label>
          }
          @if (showScenario()) {
            <label class="field" for="nt-new-scenario">
              <span>{{ 'NOTARY.UI.field.scenario' | translate }}</span>
              <nz-select
                nzId="nt-new-scenario"
                [ngModel]="draft().property_scenario"
                (ngModelChange)="patch({ property_scenario: $event })"
              >
                @for (item of scenarios(); track item) {
                  <nz-option [nzValue]="item" [nzLabel]="'NOTARY.V.' + item | translate"></nz-option>
                }
              </nz-select>
            </label>
          }
          <label class="field" for="nt-new-notary-name">
            <span>{{ 'NOTARY.UI.field.notaryName' | translate }}</span>
            <input
              nz-input
              id="nt-new-notary-name"
              maxlength="160"
              [ngModel]="draft().notary_name"
              (ngModelChange)="patch({ notary_name: $event })"
            />
          </label>
          <label class="field" for="nt-new-notary-code">
            <span>{{ 'NOTARY.UI.field.notaryCode' | translate }}</span>
            <input
              nz-input
              id="nt-new-notary-code"
              maxlength="40"
              [ngModel]="draft().notary_code"
              (ngModelChange)="patch({ notary_code: $event })"
            />
          </label>
          <label class="field" for="nt-new-value">
            <span>{{ 'NOTARY.UI.field.declaredValue' | translate }}</span>
            <nz-input-number
              nzId="nt-new-value"
              [nzMin]="0"
              [ngModel]="draft().declared_value"
              (ngModelChange)="patch({ declared_value: $event })"
            ></nz-input-number>
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class NotaryDossiersComponent implements OnInit {
  protected readonly store = inject(NotaryDossiersStore);
  private readonly lookup = inject(NotaryLookupStore);
  private readonly router = inject(Router);

  protected readonly status = signal<NtDossierStatus | null>(null);
  protected readonly category = signal<NtDeedCategory | null>(null);
  protected readonly jurisdiction = signal<NtJurisdiction | null>(null);
  protected readonly query = signal('');
  protected readonly feedback = signal<NtFeedback | null>(null);
  protected readonly newVisible = signal(false);
  protected readonly modalError = signal<string | null>(null);
  protected readonly draft = signal<NewDossierDraft>(blankNewDossier());

  protected readonly statuses = computed(() => this.lookup.catalogs()?.dossier_statuses ?? []);
  protected readonly categories = computed(() => this.lookup.catalogs()?.deed_categories ?? []);
  protected readonly cantons = computed(() => this.lookup.catalogs()?.cantons ?? []);
  protected readonly scenarios = computed(() =>
    (this.lookup.catalogs()?.property_scenarios ?? []).filter(
      (scenario) => scenario !== 'fixed_deed' && scenario !== 'fixed_deed_low',
    ),
  );
  protected readonly showScenario = computed(() =>
    needsScenario(this.draft().jurisdiction, this.draft().category),
  );
  protected readonly valid = computed(() => isNewDossierValid(this.draft()));

  async ngOnInit(): Promise<void> {
    await Promise.all([this.lookup.load(), this.store.load({})]);
  }

  protected search(): Promise<void> {
    return this.store.load({
      ...(this.status() ? { status: this.status() as NtDossierStatus } : {}),
      ...(this.category() ? { category: this.category() as NtDeedCategory } : {}),
      ...(this.jurisdiction() ? { jurisdiction: this.jurisdiction() as NtJurisdiction } : {}),
      ...(blankToNull(this.query()) ? { q: blankToNull(this.query()) as string } : {}),
    });
  }

  protected page(page: number): Promise<void> {
    return this.store.load({ ...this.store.filters(), page });
  }

  protected openNew(): void {
    this.draft.set(blankNewDossier());
    this.modalError.set(null);
    this.newVisible.set(true);
  }

  protected patch(change: Partial<NewDossierDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  protected async create(): Promise<void> {
    if (!this.valid()) {
      return;
    }
    const outcome = await this.store.create(newDossierPayload(this.draft()));
    if (!outcome.ok || !outcome.id) {
      this.modalError.set(outcome.message);
      this.feedback.set(feedbackOf(outcome, 'NOTARY.UI.msg.dossierCreated'));
      return;
    }
    this.newVisible.set(false);
    await this.router.navigate(['/notary/dossiers', outcome.id]);
  }

  protected color(status: NtDossierStatus): string {
    return dossierColor(status);
  }

  protected amount(value: string): number {
    return toNumber(value);
  }

  protected repertory(item: NtDossier): string {
    return item.repertory ? repertoryLabel(item.repertory) : '—';
  }
}
