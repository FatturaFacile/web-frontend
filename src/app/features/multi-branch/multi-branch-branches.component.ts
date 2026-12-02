import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ActiveBranchStore,
  AuthStore,
  BranchLetterhead,
  CompanyBranch,
  CompanyBranchPayload,
  MultiBranchApiService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { firstValueFrom } from 'rxjs';
import { MultiBranchBranchFormComponent } from './multi-branch-branch-form.component';
import { BranchesStore } from './multi-branch.stores';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
}

/** Branches and local units: list, create / change in a drawer (registry fields by jurisdiction), delete and the letterhead preview. */
@Component({
  selector: 'app-multi-branch-branches',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MultiBranchBranchFormComponent,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [BranchesStore],
  styleUrl: './multi-branch.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.MULTI_BRANCH_BRANCHES' | translate"
      [subtitle]="'BRANCH.UI.branches_hint' | translate"
    >
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-branch"
        (click)="openNew()"
      >
        {{ 'BRANCH.UI.new_branch' | translate }}
      </button>
    </app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('BRANCH.UI.load_error' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field">
        <span>{{ 'BRANCH.UI.f_search' | translate }}</span>
        <input nz-input data-test="filter-search" [(ngModel)]="search" (keyup.enter)="reload()" />
      </label>
      <button nz-button type="button" data-test="apply-filter" (click)="reload()">
        {{ 'BRANCH.UI.apply' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        [nzData]="store.items()"
        [nzShowPagination]="false"
        nzSize="small"
        data-test="branches-table"
      >
        <thead>
          <tr>
            <th>{{ 'BRANCH.UI.c_code' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_name' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_type' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_registry' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_city' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_status' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (branch of table.data; track branch.id) {
            <tr [attr.data-test]="'branch-row-' + branch.branch_code">
              <td>
                <strong>{{ branch.branch_code }}</strong>
                @if (branch.is_headquarters) {
                  <nz-tag nzColor="blue">{{ 'BRANCH.UI.headquarters' | translate }}</nz-tag>
                }
              </td>
              <td>{{ branch.name }}</td>
              <td>{{ 'BRANCH.V.BRANCH_TYPE.' + branch.branch_type | translate }}</td>
              <td>{{ registryOf(branch) }}</td>
              <td>{{ branch.address_city }}</td>
              <td>
                <nz-tag [nzColor]="branch.is_active ? 'green' : 'default'">{{
                  (branch.is_active ? 'BRANCH.UI.active' : 'BRANCH.UI.inactive') | translate
                }}</nz-tag>
              </td>
              <td class="row-actions">
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  [attr.data-test]="'edit-' + branch.branch_code"
                  (click)="openEdit(branch)"
                >
                  {{ 'BRANCH.UI.edit' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  [attr.data-test]="'letterhead-' + branch.branch_code"
                  (click)="showLetterhead(branch)"
                >
                  {{ 'BRANCH.UI.letterhead' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'BRANCH.UI.confirm_delete_branch' | translate"
                  (nzOnConfirm)="remove(branch)"
                  [attr.data-test]="'delete-' + branch.branch_code"
                >
                  {{ 'BRANCH.UI.delete' | translate }}
                </button>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="7" data-test="empty">{{ 'BRANCH.UI.no_branches' | translate }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      nzPlacement="right"
      [nzWidth]="640"
      [nzTitle]="(editing() ? 'BRANCH.UI.edit_branch' : 'BRANCH.UI.new_branch') | translate"
      (nzOnClose)="closeDrawer()"
    >
      <ng-container *nzDrawerContent>
        <app-multi-branch-branch-form
          [branch]="editing()"
          [jurisdiction]="jurisdiction()"
          [activities]="store.activities()"
          [saving]="saving()"
          [serverError]="serverError()"
          (saved)="save($event)"
          (cancelled)="closeDrawer()"
        />
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="letterhead() !== null"
      [nzTitle]="'BRANCH.UI.letterhead' | translate"
      [nzFooter]="null"
      (nzOnCancel)="letterhead.set(null)"
    >
      <ng-container *nzModalContent>
        @if (letterhead(); as head) {
          <div class="letterhead" data-test="letterhead-preview">
            <div [innerHTML]="head.header_html"></div>
            <hr />
            <div [innerHTML]="head.footer_html"></div>
            <p class="hint">
              {{ 'BRANCH.V.LANGUAGE.' + head.language | translate }}
              @if (head.qr_iban) {
                · QR-IBAN {{ head.qr_iban }}
              }
            </p>
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class MultiBranchBranchesComponent implements OnInit {
  protected readonly store = inject(BranchesStore);
  private readonly api = inject(MultiBranchApiService);
  private readonly auth = inject(AuthStore);
  private readonly active = inject(ActiveBranchStore);

  protected search = '';
  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly editing = signal<CompanyBranch | null>(null);
  protected readonly saving = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly letterhead = signal<BranchLetterhead | null>(null);
  protected readonly jurisdiction = computed<'IT' | 'CH'>(() =>
    this.auth.activeJurisdiction() === 'CH' ? 'CH' : 'IT',
  );

  constructor() {
    // The list follows the active branch of the header: it reloads when the user switches.
    effect(() => {
      this.active.revision();
      untracked(() => void this.reload());
    });
  }

  ngOnInit(): void {
    void this.store.loadActivities();
  }

  protected reload(): Promise<void> {
    return this.store.load(this.search.trim() === '' ? {} : { search: this.search.trim() });
  }

  protected registryOf(branch: CompanyBranch): string {
    return this.jurisdiction() === 'CH'
      ? [branch.canton_code, branch.bur_ree_establishment_id, branch.zefix_branch_uid]
          .filter(Boolean)
          .join(' · ')
      : [
          branch.rea_office_province && branch.rea_local_unit_number
            ? `${branch.rea_office_province}-${branch.rea_local_unit_number}`
            : null,
          branch.separate_vat_activity_code,
        ]
          .filter(Boolean)
          .join(' · ');
  }

  protected openNew(): void {
    this.editing.set(null);
    this.serverError.set(null);
    this.drawerOpen.set(true);
  }

  protected openEdit(branch: CompanyBranch): void {
    this.editing.set(branch);
    this.serverError.set(null);
    this.drawerOpen.set(true);
  }

  protected closeDrawer(): void {
    this.drawerOpen.set(false);
  }

  protected async save(payload: CompanyBranchPayload): Promise<void> {
    this.saving.set(true);
    this.serverError.set(null);
    const outcome = await this.store.save(payload, this.editing()?.id);
    this.saving.set(false);

    if (outcome.ok) {
      this.drawerOpen.set(false);
      this.feedback.set({ type: 'success', key: 'BRANCH.UI.saved', text: null });
      void this.active.load();
    } else {
      this.serverError.set(outcome.problem?.detail ?? null);
    }
  }

  protected async remove(branch: CompanyBranch): Promise<void> {
    const outcome = await this.store.remove(branch.id);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'BRANCH.UI.deleted', text: null }
        : { type: 'error', key: 'BRANCH.UI.delete_failed', text: outcome.problem?.detail ?? null },
    );
    if (outcome.ok) {
      void this.active.load();
    }
  }

  protected async showLetterhead(branch: CompanyBranch): Promise<void> {
    try {
      this.letterhead.set((await firstValueFrom(this.api.getLetterhead(branch.id))).data);
    } catch {
      this.feedback.set({ type: 'error', key: 'BRANCH.UI.load_error', text: null });
    }
  }
}
