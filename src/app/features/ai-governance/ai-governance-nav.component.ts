import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '@shared';

/** The views of the AI governance area. */
@Component({
  selector: 'app-ai-governance-nav',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, TranslatePipe],
  template: `
    <nav class="ai-gov-nav" [attr.aria-label]="'NAV.AI_GOVERNANCE' | translate">
      <a
        routerLink="/ai-governance"
        routerLinkActive="active"
        [routerLinkActiveOptions]="{ exact: true }"
      >
        {{ 'NAV.AI_GOVERNANCE_OVERVIEW' | translate }}
      </a>
      <a routerLink="/ai-governance/policy" routerLinkActive="active">
        {{ 'NAV.AI_GOVERNANCE_POLICY' | translate }}
      </a>
      <a routerLink="/ai-governance/sandbox" routerLinkActive="active">
        {{ 'NAV.AI_GOVERNANCE_SANDBOX' | translate }}
      </a>
      <a routerLink="/ai-governance/routing" routerLinkActive="active">
        {{ 'NAV.AI_GOVERNANCE_ROUTING' | translate }}
      </a>
      <a routerLink="/ai-governance/budgets" routerLinkActive="active">
        {{ 'NAV.AI_GOVERNANCE_BUDGETS' | translate }}
      </a>
      <a routerLink="/ai-governance/audit" routerLinkActive="active">
        {{ 'NAV.AI_GOVERNANCE_AUDIT' | translate }}
      </a>
      <a routerLink="/ai-governance/opt-outs" routerLinkActive="active">
        {{ 'NAV.AI_GOVERNANCE_OPT_OUTS' | translate }}
      </a>
    </nav>
  `,
  styles: `
    .ai-gov-nav {
      display: flex;
      flex-wrap: wrap;
      gap: 24px;
      margin-bottom: 16px;
      border-bottom: 1px solid var(--ant-color-border-secondary, #f0f0f0);
    }
    a {
      padding: 8px 0;
      color: var(--ant-color-text-secondary, #595959);
      border-bottom: 2px solid transparent;
    }
    a.active {
      color: var(--ant-color-primary, #1677ff);
      border-bottom-color: var(--ant-color-primary, #1677ff);
    }
  `,
})
export class AiGovernanceNavComponent {}
