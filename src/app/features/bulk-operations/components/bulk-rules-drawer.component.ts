import { Component, effect, inject, model, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslatePipe } from '@shared';
import { BulkQualityStore } from '../store/bulk-quality.store';
import { severityColor } from './bulk-quality.util';

/** Rule configuration of an entity: every normalization, integrity and deduplication rule can be switched on or off. */
@Component({
  selector: 'app-bulk-rules-drawer',
  imports: [
    FormsModule,
    NzButtonModule,
    NzDrawerModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: '../bulk-operations.scss',
  template: `
    <nz-drawer
      [nzVisible]="visible()"
      [nzWidth]="640"
      [nzTitle]="'BULKUI.rules.title' | translate"
      (nzOnClose)="visible.set(false)"
    >
      <ng-container *nzDrawerContent>
        <p class="hint">{{ 'BULKUI.rules.hint' | translate }}</p>
        <nz-table
          #rulesTable
          nzSize="small"
          [nzData]="store.rules()"
          [nzLoading]="store.rulesLoading()"
          [nzShowPagination]="false"
          [nzNoResult]="'BULKUI.rules.empty' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'BULKUI.rules.rule' | translate }}</th>
              <th>{{ 'BULKUI.rules.type' | translate }}</th>
              <th>{{ 'BULKUI.rules.severity' | translate }}</th>
              <th>{{ 'BULKUI.rules.enabled' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (rule of rulesTable.data; track rule.rule_code) {
              <tr>
                <td>{{ 'BULK.RULE.' + rule.rule_code | translate }}</td>
                <td>{{ 'BULKUI.ruleType.' + rule.rule_type | translate }}</td>
                <td>
                  <nz-tag [nzColor]="color(rule.severity)">{{
                    'BULKUI.severity.' + rule.severity | translate
                  }}</nz-tag>
                </td>
                <td>
                  <nz-switch
                    [attr.aria-label]="'BULK.RULE.' + rule.rule_code | translate"
                    [ngModel]="rule.is_enabled"
                    (ngModelChange)="store.toggleRule(rule.rule_code, $event)"
                  ></nz-switch>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        <div class="row-actions section-title">
          <button
            nz-button
            nzType="primary"
            type="button"
            [nzLoading]="store.rulesSaving()"
            [disabled]="store.rules().length === 0"
            (click)="save()"
          >
            {{ 'BULKUI.common.save' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
})
export class BulkRulesDrawerComponent {
  protected readonly store = inject(BulkQualityStore);
  readonly visible = model<boolean>(false);
  protected readonly color = severityColor;

  constructor() {
    effect(() => {
      if (this.visible()) {
        untracked(() => void this.store.loadRules());
      }
    });
  }

  protected async save(): Promise<void> {
    if (await this.store.saveRules()) {
      this.visible.set(false);
    }
  }
}
