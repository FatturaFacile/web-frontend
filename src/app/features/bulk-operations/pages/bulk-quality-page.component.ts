import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { BulkDuplicateCompareComponent } from '../components/bulk-duplicate-compare.component';
import { BulkFeedbackComponent } from '../components/bulk-common.components';
import { scoreColor, severityColor } from '../components/bulk-quality.util';
import { BulkRulesDrawerComponent } from '../components/bulk-rules-drawer.component';
import { BulkCatalogStore } from '../store/bulk-catalog.store';
import { BulkQualityStore } from '../store/bulk-quality.store';

/** `/bulk-operations/data-quality`: quality audit of an entity, duplicate groups with merge, and the rule configuration. */
@Component({
  selector: 'app-bulk-quality-page',
  imports: [
    FormsModule,
    RouterLink,
    NzButtonModule,
    NzCardModule,
    NzProgressModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    BulkDuplicateCompareComponent,
    BulkFeedbackComponent,
    BulkRulesDrawerComponent,
  ],
  providers: [BulkQualityStore],
  styleUrl: '../bulk-operations.scss',
  template: `
    <app-page-header
      [title]="'BULKUI.quality.title' | translate"
      [subtitle]="'BULKUI.quality.subtitle' | translate"
    ></app-page-header>

    <app-bulk-feedback
      [feedback]="store.feedback()"
      (closed)="store.clearFeedback()"
    ></app-bulk-feedback>

    <div class="toolbar">
      <div class="field">
        <label for="bulk-quality-entity">{{ 'BULKUI.common.entity' | translate }}</label>
        <nz-select
          id="bulk-quality-entity"
          style="min-width: 260px"
          [ngModel]="store.entityKey()"
          (ngModelChange)="store.selectEntity($event)"
          [nzPlaceHolder]="'BULKUI.common.selectEntity' | translate"
        >
          @for (entity of catalog.entities(); track entity.key) {
            <nz-option [nzValue]="entity.key" [nzLabel]="entity.label_key | translate"></nz-option>
          }
        </nz-select>
      </div>
      <button
        nz-button
        nzType="primary"
        type="button"
        [disabled]="store.entityKey() === null || store.auditing()"
        [nzLoading]="store.auditing()"
        (click)="store.runAudit()"
      >
        <i class="fa-solid fa-stethoscope" aria-hidden="true"></i>
        {{ 'BULKUI.quality.runAudit' | translate }}
      </button>
      <button
        nz-button
        type="button"
        [disabled]="store.entityKey() === null"
        (click)="rulesVisible.set(true)"
      >
        <i class="fa-solid fa-sliders" aria-hidden="true"></i>
        {{ 'BULKUI.quality.configureRules' | translate }}
      </button>
      <div class="spacer"></div>
      <a nz-button routerLink="/bulk-operations">{{ 'BULKUI.wizard.history' | translate }}</a>
    </div>

    @if (store.audit(); as audit) {
      <div class="form-grid" style="align-items: center">
        <nz-card>
          <div style="text-align: center">
            <nz-progress
              nzType="circle"
              [nzPercent]="audit.score"
              [nzStrokeColor]="scoreColor(audit.score)"
              [attr.aria-label]="'BULKUI.quality.score' | translate"
            ></nz-progress>
            <p>{{ 'BULKUI.quality.score' | translate }}</p>
          </div>
        </nz-card>
        <nz-card>
          <nz-statistic
            [nzTitle]="'BULKUI.quality.totalRecords' | translate"
            [nzValue]="audit.total_records"
          ></nz-statistic>
        </nz-card>
        <nz-card>
          <nz-statistic
            [nzTitle]="'BULKUI.quality.scannedRecords' | translate"
            [nzValue]="audit.scanned_records"
          ></nz-statistic>
        </nz-card>
      </div>

      <h4 class="section-title">{{ 'BULKUI.quality.issues' | translate }}</h4>
      <nz-table
        #issuesTable
        nzSize="small"
        [nzData]="audit.issues"
        [nzShowPagination]="false"
        [nzNoResult]="'BULKUI.quality.noIssues' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'BULKUI.rules.rule' | translate }}</th>
            <th>{{ 'BULKUI.rules.severity' | translate }}</th>
            <th>{{ 'BULKUI.quality.affected' | translate }}</th>
            <th>{{ 'BULKUI.quality.samples' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (issue of issuesTable.data; track issue.rule_code) {
            <tr>
              <td>{{ 'BULK.RULE.' + issue.rule_code | translate }}</td>
              <td>
                <nz-tag [nzColor]="severityColor(issue.severity)">{{
                  'BULKUI.severity.' + issue.severity | translate
                }}</nz-tag>
              </td>
              <td>{{ issue.affected_count }}</td>
              <td class="mono">{{ issue.sample_ids.slice(0, 5).join(', ') }}</td>
            </tr>
          }
        </tbody>
      </nz-table>

      <h4 class="section-title">{{ 'BULKUI.quality.duplicates' | translate }}</h4>
      @if (audit.duplicate_groups.length === 0) {
        <p class="hint">{{ 'BULKUI.quality.noDuplicateKeys' | translate }}</p>
      } @else {
        <div class="row-actions">
          @for (summary of audit.duplicate_groups; track summary.key_code) {
            <button
              nz-button
              type="button"
              [nzType]="store.duplicateKey() === summary.key_code ? 'primary' : 'default'"
              (click)="store.loadGroups(summary.key_code)"
            >
              {{ 'BULK.DEDUPE.' + summary.key_code | translate }}
              ({{
                'BULKUI.quality.groupsCount'
                  | translate: { groups: summary.groups, records: summary.records }
              }})
            </button>
          }
        </div>
      }

      @if (store.duplicateKey() !== null) {
        <nz-table
          #groupsTable
          class="section-title"
          nzSize="small"
          [nzData]="store.groups()"
          [nzLoading]="store.groupsLoading()"
          [nzFrontPagination]="false"
          [nzTotal]="store.groupsMeta().total"
          [nzPageIndex]="store.groupsMeta().current_page"
          [nzPageSize]="store.groupsMeta().per_page"
          [nzNoResult]="'BULKUI.quality.noGroups' | translate"
          (nzPageIndexChange)="store.loadGroups(store.duplicateKey(), $event)"
        >
          <thead>
            <tr>
              <th>{{ 'BULKUI.quality.keyValue' | translate }}</th>
              <th>{{ 'BULKUI.quality.recordsCount' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (group of groupsTable.data; track group.key_value) {
              <tr>
                <td class="mono">{{ group.key_value }}</td>
                <td>{{ group.records.length }}</td>
                <td>
                  <button nz-button nzSize="small" type="button" (click)="store.openGroup(group)">
                    <i class="fa-solid fa-code-compare" aria-hidden="true"></i>
                    {{ 'BULKUI.quality.compare' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }

      @if (store.selectedGroup() !== null) {
        <nz-card class="section-title" [nzTitle]="'BULKUI.quality.compareTitle' | translate">
          <app-bulk-duplicate-compare></app-bulk-duplicate-compare>
        </nz-card>
      }
    }

    <app-bulk-rules-drawer [(visible)]="rulesVisible"></app-bulk-rules-drawer>
  `,
})
export class BulkQualityPageComponent implements OnInit {
  protected readonly store = inject(BulkQualityStore);
  protected readonly catalog = inject(BulkCatalogStore);
  protected readonly rulesVisible = signal(false);
  protected readonly scoreColor = scoreColor;
  protected readonly severityColor = severityColor;

  ngOnInit(): void {
    void this.catalog.load();
  }
}
