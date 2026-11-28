import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { EQ_FOOD_CHAIN_STATUSES, EqDossierPayload, EqFoodChainStatus } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EquineIdentityFormComponent } from './equine-identity-form.component';
import { EquineDossiersStore, EquineLookupStore } from './equine.stores';
import { EqFeedback, feedbackOf, foodChainColor } from './equine.util';

/** Patient dossiers: search by UELN, microchip or name, filter by food chain status, and create a dossier. */
@Component({
  selector: 'app-equine-dossiers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EquineIdentityFormComponent,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [EquineDossiersStore],
  styleUrl: './equine.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EQUINE_DOSSIERS' | translate"
      [subtitle]="'EQUINE.UI.dossiers.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('EQUINE.UI.error.unknown' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field grow" for="eq-search">
        <span>{{ 'EQUINE.UI.dossiers.search' | translate }}</span>
        <input
          nz-input
          id="eq-search"
          data-test="search"
          [placeholder]="'EQUINE.UI.dossiers.searchPlaceholder' | translate"
          [ngModel]="query()"
          (ngModelChange)="query.set($event)"
          (keyup.enter)="search()"
        />
      </label>
      <label class="field" for="eq-food-chain-filter">
        <span>{{ 'EQUINE.UI.field.foodChainStatus' | translate }}</span>
        <nz-select
          nzId="eq-food-chain-filter"
          nzAllowClear
          [nzPlaceHolder]="'EQUINE.UI.filter.all' | translate"
          [ngModel]="foodChain()"
          (ngModelChange)="foodChain.set($event ?? null); search()"
        >
          @for (status of foodChainStatuses; track status) {
            <nz-option [nzValue]="status" [nzLabel]="'EQUINE.V.' + status | translate"></nz-option>
          }
        </nz-select>
      </label>
      <button nz-button data-test="search-button" (click)="search()">
        {{ 'EQUINE.UI.action.search' | translate }}
      </button>
      <span class="spacer"></span>
      <button nz-button nzType="primary" data-test="new-dossier" (click)="formOpen.set(true)">
        {{ 'EQUINE.UI.dossiers.new' | translate }}
      </button>
    </div>

    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.text ?? (f.key | translate)"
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
        [nzNoResult]="'EQUINE.UI.empty.dossiers' | translate"
        (nzPageIndexChange)="goTo($event)"
      >
        <thead>
          <tr>
            <th>{{ 'EQUINE.UI.field.name' | translate }}</th>
            <th>{{ 'EQUINE.UI.field.sex' | translate }}</th>
            <th>UELN</th>
            <th>{{ 'EQUINE.UI.field.microchip' | translate }}</th>
            <th>{{ 'EQUINE.UI.field.passportAuthority' | translate }}</th>
            <th>{{ 'EQUINE.UI.field.foodChainStatus' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (dossier of table.data; track dossier.id) {
            <tr data-test="dossier-row">
              <td>
                <a [routerLink]="['/equine/dossiers', dossier.id]">{{ dossier.name }}</a>
              </td>
              <td>{{ dossier.sex ? ('EQUINE.V.' + dossier.sex | translate) : '—' }}</td>
              <td>{{ dossier.ueln_code ?? '—' }}</td>
              <td>{{ dossier.microchip_code ?? '—' }}</td>
              <td>
                {{
                  dossier.passport_authority
                    ? ('EQUINE.V.' + dossier.passport_authority | translate)
                    : '—'
                }}
              </td>
              <td>
                <nz-tag [nzColor]="color(dossier.food_chain_status)">{{
                  'EQUINE.V.' + dossier.food_chain_status | translate
                }}</nz-tag>
              </td>
              <td>
                <a nz-button nzSize="small" [routerLink]="['/equine/dossiers', dossier.id]">{{
                  'EQUINE.UI.action.open' | translate
                }}</a>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="formOpen()"
      [nzTitle]="'EQUINE.UI.dossiers.new' | translate"
      [nzFooter]="null"
      nzWidth="960px"
      (nzOnCancel)="formOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as f) {
          <nz-alert
            class="feedback"
            data-test="create-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate)"
          ></nz-alert>
        }
        <app-equine-identity-form
          [saving]="saving()"
          (save)="create($event)"
        ></app-equine-identity-form>
      </ng-container>
    </nz-modal>
  `,
})
export class EquineDossiersComponent implements OnInit {
  protected readonly store = inject(EquineDossiersStore);
  private readonly lookup = inject(EquineLookupStore);
  private readonly router = inject(Router);

  protected readonly foodChainStatuses = EQ_FOOD_CHAIN_STATUSES;
  protected readonly query = signal('');
  protected readonly foodChain = signal<EqFoodChainStatus | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly dialogError = signal<EqFeedback | null>(null);
  protected readonly feedback = signal<EqFeedback | null>(null);

  ngOnInit(): Promise<void> {
    return this.store.load();
  }

  protected search(): Promise<void> {
    return this.goTo(1);
  }

  protected goTo(page: number): Promise<void> {
    return this.store.load({
      q: this.query().trim(),
      food_chain_status: this.foodChain() ?? '',
      page,
    });
  }

  protected color(status: EqFoodChainStatus): string {
    return foodChainColor(status);
  }

  protected async create(payload: EqDossierPayload): Promise<void> {
    this.saving.set(true);
    this.dialogError.set(null);
    const outcome = await this.store.create(payload);
    this.saving.set(false);

    if (outcome.ok && outcome.id !== null) {
      this.formOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'EQUINE.UI.msg.dossierCreated'));
      void this.lookup.refreshDossiers();
      await this.router.navigate(['/equine/dossiers', outcome.id]);
      return;
    }
    this.dialogError.set(feedbackOf(outcome, 'EQUINE.UI.msg.dossierCreated'));
  }
}
