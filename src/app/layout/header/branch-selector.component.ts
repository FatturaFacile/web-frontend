import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { AuthStore } from '@core/auth/auth.store';
import { isFeatureFlagEnabled } from '@core/auth/feature-flag.guard';
import { PermissionsService } from '@core/auth/permissions.service';
import { ActiveBranchStore, ALL_BRANCHES } from '@core/state/active-branch.store';
import { TranslatePipe } from '@shared/pipes/translate.pipe';

/**
 * Active branch selector of the header (Mod 185): the branches the user may work in and, when allowed, the consolidated view. The choice is stored and sent to the
 * API as `X-Active-Branch-Id` by the active-branch interceptor; the open views reload when it changes. Hidden while the company has a single branch.
 */
@Component({
  selector: 'app-branch-selector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzSelectModule, TranslatePipe],
  template: `
    @if (store.available()) {
      <div class="branch-selector" data-test="branch-selector">
        <nz-select
          nzSize="small"
          class="branch-select"
          [ngModel]="store.activeBranchId()"
          (ngModelChange)="onChange($event)"
          [attr.aria-label]="'BRANCH.UI.active_branch' | translate"
          [nzPlaceHolder]="'BRANCH.UI.active_branch' | translate"
        >
          @if (store.canViewAll()) {
            <nz-option
              [nzValue]="allBranches"
              [nzLabel]="'BRANCH.UI.all_branches' | translate"
            ></nz-option>
          }
          @for (branch of store.branches(); track branch.id) {
            <nz-option
              [nzValue]="branch.id"
              [nzLabel]="branch.branch_code + ' · ' + branch.name"
            ></nz-option>
          }
        </nz-select>
      </div>
    }
  `,
  styles: [
    `
      .branch-selector {
        display: inline-flex;
        align-items: center;
        margin-inline-start: 8px;
      }
      .branch-select {
        min-width: 180px;
      }
    `,
  ],
})
export class BranchSelectorComponent {
  protected readonly store = inject(ActiveBranchStore);
  private readonly authStore = inject(AuthStore);
  private readonly permissions = inject(PermissionsService);
  protected readonly allBranches = ALL_BRANCHES;

  constructor() {
    // Loads the context at start and again whenever the user switches company: the branches belong to the active tenant.
    effect(() => {
      const authenticated = this.authStore.isAuthenticated();
      this.authStore.activeTenantId();

      if (
        !authenticated ||
        !isFeatureFlagEnabled('multi_branch') ||
        !this.permissions.canRead('multi_branch')
      ) {
        return;
      }

      untracked(() => {
        this.store.reset();
        void this.store.load();
      });
    });
  }

  protected onChange(branchId: string | null): void {
    if (branchId) {
      this.store.select(branchId);
    }
  }
}
