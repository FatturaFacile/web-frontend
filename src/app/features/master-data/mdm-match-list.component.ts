import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { MdmDuplicateMatch } from '@core';
import { TranslatePipe } from '@shared';
import { isProbableDuplicate, scoreLabel, scorePercent } from './master-data.util';

/**
 * The stored partners a partner about to be saved would duplicate: score, explicit match reasons and the quick actions (open the side-by-side
 * merge wizard, view the existing partner). Shared by the inline alert and the pre-save warning.
 */
@Component({
  selector: 'app-mdm-match-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzButtonModule, NzProgressModule, NzTagModule, TranslatePipe],
  styles: `
    .match {
      display: grid;
      gap: 8px;
      padding: 12px 0;
      border-top: 1px solid var(--ant-color-split, #f0f0f0);
    }
    .match:first-child {
      border-top: 0;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: baseline;
      justify-content: space-between;
    }
    .name {
      font-weight: 600;
    }
    .meta {
      color: var(--ant-color-text-secondary, #666);
    }
    .reasons,
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
  `,
  template: `
    @for (match of matches(); track match.partner.id) {
      <div class="match" data-test="match">
        <div class="head">
          <span class="name">{{ match.partner.display_name }}</span>
          <span class="meta">
            {{ identifierOf(match) }}
          </span>
        </div>
        <nz-progress
          [nzPercent]="percent(match)"
          nzSize="small"
          [nzShowInfo]="false"
          [nzStrokeColor]="probable(match) ? '#cf1322' : '#d48806'"
        ></nz-progress>
        <div class="reasons">
          <nz-tag [nzColor]="probable(match) ? 'error' : 'warning'" data-test="score">{{
            'MDM.UI.duplicates.score' | translate: { score: score(match) }
          }}</nz-tag>
          @for (reason of match.match_reasons; track reason) {
            <nz-tag data-test="reason">{{ 'MDM.UI.duplicates.reason.' + reason | translate }}</nz-tag>
          }
        </div>
        @if (showActions()) {
          <div class="actions">
            <button nz-button nzType="primary" nzSize="small" data-test="open-merge" (click)="openMerge.emit(match)">
              {{ 'MDM.UI.duplicates.action.openMerge' | translate }}
            </button>
            <button nz-button nzSize="small" data-test="view-partner" (click)="viewPartner.emit(match)">
              {{ 'MDM.UI.duplicates.action.view' | translate }}
            </button>
          </div>
        }
      </div>
    }
  `,
})
export class MdmMatchListComponent {
  readonly matches = input.required<readonly MdmDuplicateMatch[]>();
  readonly showActions = input(true);
  readonly openMerge = output<MdmDuplicateMatch>();
  readonly viewPartner = output<MdmDuplicateMatch>();

  protected score(match: MdmDuplicateMatch): number {
    return scoreLabel(match);
  }

  protected percent(match: MdmDuplicateMatch): number {
    return scorePercent(match.similarity_score_percentage);
  }

  protected probable(match: MdmDuplicateMatch): boolean {
    return isProbableDuplicate(match);
  }

  /** The strongest identifier the partner has, so the user recognises the company at a glance. */
  protected identifierOf(match: MdmDuplicateMatch): string {
    const p = match.partner;

    return [p.vat_number ?? p.uid_number ?? p.fiscal_code, p.email, p.phone]
      .filter((part): part is string => !!part)
      .join(' · ');
  }
}
