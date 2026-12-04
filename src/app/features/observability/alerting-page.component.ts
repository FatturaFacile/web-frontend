import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import {
  OPS_ALERT_METRICS,
  OPS_COMPONENTS,
  OpsAlertRule,
  OpsAlertRuleInput,
  OpsChannelType,
  OpsComponentKey,
  OpsIncident,
  OpsMaintenanceWindow,
  OpsRunbook,
} from '../../core/models/observability-ops.model';
import { AlertingStore } from './alerting.store';
import {
  draftToRunbook,
  emptyRuleInput,
  emptyRunbookDraft,
  isTenantScopable,
  metricUnit,
  normalizeRule,
  RunbookDraft,
  ruleToInput,
  runbookToDraft,
  severityColor,
  toIso,
  toLocalInput,
} from './alerting.util';

type Dialog = 'rule' | 'runbook' | 'maintenance' | 'publish' | 'runbook-view' | null;

/** Alert rules, active incidents, runbooks (with escalation and on-call) and the maintenance windows of the status page. */
@Component({
  selector: 'app-observability-alerting-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [AlertingStore],
  styleUrl: './observability.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.OBSERVABILITY_ALERTING' | translate" [subtitle]="'OBSERVABILITY.OPS.ALERTING.SUBTITLE' | translate" />

    <div class="admin-bar">
      <button nz-button type="button" data-test="reload" [nzLoading]="store.loading()" (click)="store.loadAll()">{{ 'OBSERVABILITY.ACTION.RELOAD' | translate }}</button>
    </div>

    @if (store.error(); as error) {
      <nz-alert class="feedback" nzType="error" nzShowIcon [nzMessage]="error | translate"></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-tabs>
        <nz-tab [nzTitle]="('OBSERVABILITY.OPS.ALERTING.TAB_INCIDENTS' | translate) + ' (' + store.activeIncidents().length + ')'">
          <nz-table nzSize="small" #incidents [nzData]="store.incidents()" [nzShowPagination]="false" [nzScroll]="{ x: '960px' }">
            <thead>
              <tr>
                <th scope="col">{{ 'OBSERVABILITY.OPS.COL.INCIDENT' | translate }}</th>
                <th scope="col">{{ 'OBSERVABILITY.OPS.COL.SEVERITY' | translate }}</th>
                <th scope="col">{{ 'OBSERVABILITY.OPS.COL.STATUS' | translate }}</th>
                <th scope="col">{{ 'OBSERVABILITY.OPS.COL.COMPONENT' | translate }}</th>
                <th scope="col" class="num">{{ 'OBSERVABILITY.OPS.COL.VALUE' | translate }}</th>
                <th scope="col">{{ 'OBSERVABILITY.OPS.COL.OPENED' | translate }}</th>
                <th scope="col">{{ 'OBSERVABILITY.COL.ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (incident of incidents.data; track incident.id) {
                <tr [attr.data-test]="'incident-' + incident.id">
                  <td>{{ incident.title }} @if (incident.is_public) { <nz-tag nzColor="cyan">{{ 'OBSERVABILITY.OPS.TAG.PUBLIC' | translate }}</nz-tag> }</td>
                  <td><nz-tag [nzColor]="color(incident.severity)">{{ 'OBSERVABILITY.OPS.SEVERITY.' + incident.severity.toUpperCase() | translate }}</nz-tag></td>
                  <td>{{ 'OBSERVABILITY.OPS.INCIDENT_STATUS.' + incident.status.toUpperCase() | translate }}</td>
                  <td>@if (incident.component) { {{ 'OBSERVABILITY.OPS.COMPONENT.' + incident.component.toUpperCase() | translate }} } @else { — }</td>
                  <td class="num">{{ incident.observed_value ?? '—' }} / {{ incident.threshold ?? '—' }}</td>
                  <td>{{ incident.opened_at | date: 'medium' }}</td>
                  <td class="row-actions">
                    @if (incident.status === 'open') {
                      <button nz-button nzSize="small" type="button" data-test="ack" (click)="store.acknowledge(incident.id)">{{ 'OBSERVABILITY.OPS.ACTION.ACKNOWLEDGE' | translate }}</button>
                    }
                    @if (incident.status !== 'resolved') {
                      <button nz-button nzSize="small" type="button" data-test="resolve" (click)="store.resolve(incident.id)">{{ 'OBSERVABILITY.OPS.ACTION.RESOLVE' | translate }}</button>
                    }
                    @if (!incident.tenant_id) {
                      <button nz-button nzSize="small" type="button" data-test="publish" (click)="openPublish(incident)">{{ 'OBSERVABILITY.OPS.ACTION.PUBLISH' | translate }}</button>
                    }
                    @if (incident.runbook_id && store.runbooksById().get(incident.runbook_id); as runbook) {
                      <button nz-button nzSize="small" type="button" data-test="open-runbook" (click)="viewRunbook(runbook)">{{ 'OBSERVABILITY.OPS.ACTION.RUNBOOK' | translate }}</button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'OBSERVABILITY.OPS.ALERTING.TAB_RULES' | translate">
          <div class="admin-bar">
            <button nz-button nzType="primary" type="button" data-test="new-rule" (click)="openRule(null)">{{ 'OBSERVABILITY.OPS.ACTION.NEW_RULE' | translate }}</button>
          </div>
          <nz-table nzSize="small" #rules [nzData]="store.rules()" [nzShowPagination]="false" [nzScroll]="{ x: '960px' }">
            <thead>
              <tr>
                <th scope="col">{{ 'OBSERVABILITY.OPS.COL.RULE' | translate }}</th>
                <th scope="col">{{ 'OBSERVABILITY.OPS.COL.CONDITION' | translate }}</th>
                <th scope="col">{{ 'OBSERVABILITY.OPS.COL.SEVERITY' | translate }}</th>
                <th scope="col" class="num">{{ 'OBSERVABILITY.OPS.COL.OPEN_INCIDENTS' | translate }}</th>
                <th scope="col">{{ 'OBSERVABILITY.OPS.COL.ENABLED' | translate }}</th>
                <th scope="col">{{ 'OBSERVABILITY.COL.ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (rule of rules.data; track rule.id) {
                <tr [attr.data-test]="'rule-' + rule.id">
                  <td>{{ rule.name }}</td>
                  <td><code>{{ 'OBSERVABILITY.OPS.METRIC.' + rule.metric.toUpperCase() | translate }} {{ rule.operator }} {{ rule.threshold }}{{ unit(rule.metric) }} / {{ rule.window_minutes }}′</code></td>
                  <td><nz-tag [nzColor]="color(rule.severity)">{{ 'OBSERVABILITY.OPS.SEVERITY.' + rule.severity.toUpperCase() | translate }}</nz-tag></td>
                  <td class="num">{{ rule.open_incidents }}</td>
                  <td><nz-switch nzSize="small" [ngModel]="rule.enabled" (ngModelChange)="store.toggleRule(rule, $event)"></nz-switch></td>
                  <td class="row-actions">
                    <button nz-button nzSize="small" type="button" data-test="edit-rule" (click)="openRule(rule)">{{ 'OBSERVABILITY.OPS.ACTION.EDIT' | translate }}</button>
                    <button nz-button nzSize="small" nzDanger type="button" data-test="delete-rule" (click)="store.deleteRule(rule.id)">{{ 'OBSERVABILITY.OPS.ACTION.DELETE' | translate }}</button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'OBSERVABILITY.OPS.ALERTING.TAB_RUNBOOKS' | translate">
          <div class="admin-bar">
            <button nz-button nzType="primary" type="button" data-test="new-runbook" (click)="openRunbook(null)">{{ 'OBSERVABILITY.OPS.ACTION.NEW_RUNBOOK' | translate }}</button>
          </div>
          <nz-table nzSize="small" #runbooks [nzData]="store.runbooks()" [nzShowPagination]="false">
            <thead>
              <tr>
                <th scope="col">{{ 'OBSERVABILITY.OPS.COL.RUNBOOK' | translate }}</th>
                <th scope="col" class="num">{{ 'OBSERVABILITY.OPS.COL.STEPS' | translate }}</th>
                <th scope="col" class="num">{{ 'OBSERVABILITY.OPS.COL.RULES' | translate }}</th>
                <th scope="col">{{ 'OBSERVABILITY.COL.ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (runbook of runbooks.data; track runbook.id) {
                <tr [attr.data-test]="'runbook-' + runbook.id">
                  <td>{{ runbook.title }}</td>
                  <td class="num">{{ runbook.steps.length }}</td>
                  <td class="num">{{ runbook.rule_count }}</td>
                  <td class="row-actions">
                    <button nz-button nzSize="small" type="button" (click)="viewRunbook(runbook)">{{ 'OBSERVABILITY.OPS.ACTION.VIEW' | translate }}</button>
                    <button nz-button nzSize="small" type="button" (click)="openRunbook(runbook)">{{ 'OBSERVABILITY.OPS.ACTION.EDIT' | translate }}</button>
                    <button nz-button nzSize="small" nzDanger type="button" (click)="store.deleteRunbook(runbook.id)">{{ 'OBSERVABILITY.OPS.ACTION.DELETE' | translate }}</button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'OBSERVABILITY.OPS.ALERTING.TAB_MAINTENANCE' | translate">
          <div class="admin-bar">
            <button nz-button nzType="primary" type="button" data-test="new-maintenance" (click)="openMaintenance(null)">{{ 'OBSERVABILITY.OPS.ACTION.NEW_MAINTENANCE' | translate }}</button>
          </div>
          <nz-table nzSize="small" #windows [nzData]="store.maintenance()" [nzShowPagination]="false">
            <thead>
              <tr>
                <th scope="col">{{ 'OBSERVABILITY.OPS.COL.TITLE' | translate }}</th>
                <th scope="col">{{ 'OBSERVABILITY.OPS.COL.STARTS' | translate }}</th>
                <th scope="col">{{ 'OBSERVABILITY.OPS.COL.ENDS' | translate }}</th>
                <th scope="col">{{ 'OBSERVABILITY.COL.ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (window of windows.data; track window.id) {
                <tr [attr.data-test]="'maintenance-' + window.id">
                  <td>{{ window.title }}</td>
                  <td>{{ window.starts_at | date: 'medium' }}</td>
                  <td>{{ window.ends_at | date: 'medium' }}</td>
                  <td class="row-actions">
                    <button nz-button nzSize="small" type="button" (click)="openMaintenance(window)">{{ 'OBSERVABILITY.OPS.ACTION.EDIT' | translate }}</button>
                    <button nz-button nzSize="small" nzDanger type="button" (click)="store.deleteMaintenance(window.id)">{{ 'OBSERVABILITY.OPS.ACTION.DELETE' | translate }}</button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>
      </nz-tabs>
    </nz-spin>

    <nz-modal [nzVisible]="dialog() === 'rule'" [nzTitle]="'OBSERVABILITY.OPS.ALERTING.RULE_FORM' | translate" [nzOkLoading]="store.saving()" [nzOkText]="'OBSERVABILITY.OPS.ACTION.SAVE' | translate" [nzCancelText]="'OBSERVABILITY.OPS.ACTION.CANCEL' | translate" (nzOnOk)="saveRule()" (nzOnCancel)="close()">
      <ng-container *nzModalContent>
        <div class="form-grid">
          <label>{{ 'OBSERVABILITY.OPS.COL.RULE' | translate }}<input nz-input name="rule-name" data-test="rule-name" [(ngModel)]="rule.name" /></label>
          <label>{{ 'OBSERVABILITY.OPS.FIELD.METRIC' | translate }}
            <nz-select name="metric" [(ngModel)]="rule.metric" (ngModelChange)="metricChanged()">
              @for (metric of metrics; track metric) { <nz-option [nzValue]="metric" [nzLabel]="'OBSERVABILITY.OPS.METRIC.' + metric.toUpperCase() | translate"></nz-option> }
            </nz-select>
          </label>
          <label>{{ 'OBSERVABILITY.OPS.FIELD.OPERATOR' | translate }}
            <nz-select name="operator" [(ngModel)]="rule.operator">
              @for (operator of operators; track operator) { <nz-option [nzValue]="operator" [nzLabel]="operator"></nz-option> }
            </nz-select>
          </label>
          <label>{{ 'OBSERVABILITY.OPS.FIELD.THRESHOLD' | translate }} {{ unit(rule.metric) }}<nz-input-number name="threshold" [(ngModel)]="rule.threshold" [nzMin]="0"></nz-input-number></label>
          <label>{{ 'OBSERVABILITY.OPS.FIELD.WINDOW' | translate }}<nz-input-number name="window" [(ngModel)]="rule.window_minutes" [nzMin]="1" [nzMax]="1440"></nz-input-number></label>
          <label>{{ 'OBSERVABILITY.OPS.FIELD.COOLDOWN' | translate }}<nz-input-number name="cooldown" [(ngModel)]="rule.cooldown_minutes" [nzMin]="0"></nz-input-number></label>
          <label>{{ 'OBSERVABILITY.OPS.FIELD.CONSECUTIVE' | translate }}<nz-input-number name="consecutive" [(ngModel)]="rule.consecutive_breaches" [nzMin]="1" [nzMax]="60"></nz-input-number></label>
          <label>{{ 'OBSERVABILITY.OPS.COL.SEVERITY' | translate }}
            <nz-select name="severity" [(ngModel)]="rule.severity">
              @for (severity of severities; track severity) { <nz-option [nzValue]="severity" [nzLabel]="'OBSERVABILITY.OPS.SEVERITY.' + severity.toUpperCase() | translate"></nz-option> }
            </nz-select>
          </label>
          <label>{{ 'OBSERVABILITY.OPS.COL.COMPONENT' | translate }}
            <nz-select name="component" [(ngModel)]="rule.component" nzAllowClear>
              @for (component of components; track component) { <nz-option [nzValue]="component" [nzLabel]="'OBSERVABILITY.OPS.COMPONENT.' + component.toUpperCase() | translate"></nz-option> }
            </nz-select>
          </label>
          <label>{{ 'OBSERVABILITY.OPS.COL.RUNBOOK' | translate }}
            <nz-select name="runbook" [(ngModel)]="rule.runbook_id" nzAllowClear>
              @for (runbook of store.runbooks(); track runbook.id) { <nz-option [nzValue]="runbook.id" [nzLabel]="runbook.title"></nz-option> }
            </nz-select>
          </label>
          @if (scopable()) {
            <label>{{ 'OBSERVABILITY.OPS.FIELD.TENANT' | translate }}<input nz-input name="tenant" data-test="rule-tenant" [(ngModel)]="rule.tenant_id" /></label>
          }
        </div>
        <h4>{{ 'OBSERVABILITY.OPS.FIELD.CHANNELS' | translate }}</h4>
        @for (channel of rule.channels; track $index) {
          <div class="channel-row">
            <nz-select [name]="'ch-type-' + $index" [(ngModel)]="channel.type">
              @for (type of channelTypes; track type) { <nz-option [nzValue]="type" [nzLabel]="'OBSERVABILITY.OPS.CHANNEL.' + type.toUpperCase() | translate"></nz-option> }
            </nz-select>
            <input nz-input [name]="'ch-target-' + $index" [(ngModel)]="channel.target" />
            <button nz-button nzDanger nzSize="small" type="button" (click)="removeChannel($index)">×</button>
          </div>
        }
        <button nz-button nzSize="small" type="button" data-test="add-channel" (click)="addChannel()">{{ 'OBSERVABILITY.OPS.ACTION.ADD_CHANNEL' | translate }}</button>
      </ng-container>
    </nz-modal>

    <nz-modal [nzVisible]="dialog() === 'runbook'" [nzTitle]="'OBSERVABILITY.OPS.ALERTING.RUNBOOK_FORM' | translate" [nzOkLoading]="store.saving()" [nzOkText]="'OBSERVABILITY.OPS.ACTION.SAVE' | translate" [nzCancelText]="'OBSERVABILITY.OPS.ACTION.CANCEL' | translate" (nzOnOk)="saveRunbook()" (nzOnCancel)="close()">
      <ng-container *nzModalContent>
        <div class="form-grid single">
          <label>{{ 'OBSERVABILITY.OPS.COL.TITLE' | translate }}<input nz-input name="rb-title" data-test="runbook-title" [(ngModel)]="runbookDraft.title" /></label>
          <label>{{ 'OBSERVABILITY.OPS.FIELD.SUMMARY' | translate }}<textarea nz-input rows="2" name="rb-summary" [(ngModel)]="runbookDraft.summary"></textarea></label>
          <label>{{ 'OBSERVABILITY.OPS.FIELD.STEPS' | translate }}<textarea nz-input rows="4" name="rb-steps" data-test="runbook-steps" [(ngModel)]="runbookDraft.steps"></textarea></label>
          <label>{{ 'OBSERVABILITY.OPS.FIELD.DIAGNOSTICS' | translate }}<textarea nz-input rows="3" name="rb-diag" [(ngModel)]="runbookDraft.diagnostics"></textarea></label>
          <label>{{ 'OBSERVABILITY.OPS.FIELD.ESCALATION' | translate }}<textarea nz-input rows="3" name="rb-esc" [(ngModel)]="runbookDraft.escalation"></textarea></label>
          <label>{{ 'OBSERVABILITY.OPS.FIELD.ROTATION' | translate }}<input nz-input name="rb-rot" [(ngModel)]="runbookDraft.rotation" /></label>
          <label>{{ 'OBSERVABILITY.OPS.FIELD.TIMEZONE' | translate }}<input nz-input name="rb-tz" [(ngModel)]="runbookDraft.timezone" /></label>
          <label>{{ 'OBSERVABILITY.OPS.FIELD.HANDOFF' | translate }}<input nz-input name="rb-handoff" [(ngModel)]="runbookDraft.handoff" /></label>
          <label>{{ 'OBSERVABILITY.OPS.FIELD.MEMBERS' | translate }}<textarea nz-input rows="3" name="rb-members" [(ngModel)]="runbookDraft.members"></textarea></label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal [nzVisible]="dialog() === 'runbook-view'" [nzTitle]="viewed()?.title ?? ''" [nzFooter]="null" (nzOnCancel)="close()">
      <ng-container *nzModalContent>
        @if (viewed(); as runbook) {
          @if (runbook.summary) { <p>{{ runbook.summary }}</p> }
          <h4>{{ 'OBSERVABILITY.OPS.FIELD.STEPS' | translate }}</h4>
          <ol data-test="runbook-view-steps">
            @for (step of runbook.steps; track $index) { <li><strong>{{ step.title }}</strong> @if (step.detail) { — {{ step.detail }} }</li> }
          </ol>
          @if (runbook.diagnostics.length > 0) {
            <h4>{{ 'OBSERVABILITY.OPS.FIELD.DIAGNOSTICS' | translate }}</h4>
            <ul>@for (item of runbook.diagnostics; track $index) { <li>{{ item.label }} @if (item.command) { <code>{{ item.command }}</code> }</li> }</ul>
          }
          @if (runbook.escalation.length > 0) {
            <h4>{{ 'OBSERVABILITY.OPS.FIELD.ESCALATION' | translate }}</h4>
            <ul>@for (level of runbook.escalation; track $index) { <li>L{{ level.level }} · {{ level.contact }} · +{{ level.after_minutes }}′</li> }</ul>
          }
        }
      </ng-container>
    </nz-modal>

    <nz-modal [nzVisible]="dialog() === 'maintenance'" [nzTitle]="'OBSERVABILITY.OPS.ALERTING.MAINTENANCE_FORM' | translate" [nzOkLoading]="store.saving()" [nzOkText]="'OBSERVABILITY.OPS.ACTION.SAVE' | translate" [nzCancelText]="'OBSERVABILITY.OPS.ACTION.CANCEL' | translate" (nzOnOk)="saveMaintenance()" (nzOnCancel)="close()">
      <ng-container *nzModalContent>
        <div class="form-grid single">
          <label>{{ 'OBSERVABILITY.OPS.COL.TITLE' | translate }}<input nz-input name="m-title" data-test="maintenance-title" [(ngModel)]="maintenanceDraft.title" /></label>
          <label>{{ 'OBSERVABILITY.OPS.FIELD.MESSAGE' | translate }}<textarea nz-input rows="3" name="m-message" [(ngModel)]="maintenanceDraft.message"></textarea></label>
          <label>{{ 'OBSERVABILITY.OPS.FIELD.COMPONENTS' | translate }}
            <nz-select name="m-components" nzMode="multiple" [(ngModel)]="maintenanceDraft.components">
              @for (component of components; track component) { <nz-option [nzValue]="component" [nzLabel]="'OBSERVABILITY.OPS.COMPONENT.' + component.toUpperCase() | translate"></nz-option> }
            </nz-select>
          </label>
          <label>{{ 'OBSERVABILITY.OPS.COL.STARTS' | translate }}<input nz-input type="datetime-local" name="m-start" [(ngModel)]="maintenanceDraft.starts_at" /></label>
          <label>{{ 'OBSERVABILITY.OPS.COL.ENDS' | translate }}<input nz-input type="datetime-local" name="m-end" [(ngModel)]="maintenanceDraft.ends_at" /></label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal [nzVisible]="dialog() === 'publish'" [nzTitle]="'OBSERVABILITY.OPS.ALERTING.PUBLISH_FORM' | translate" [nzOkLoading]="store.saving()" [nzOkText]="'OBSERVABILITY.OPS.ACTION.SAVE' | translate" [nzCancelText]="'OBSERVABILITY.OPS.ACTION.CANCEL' | translate" (nzOnOk)="savePublication()" (nzOnCancel)="close()">
      <ng-container *nzModalContent>
        <div class="form-grid single">
          <label><nz-switch name="p-public" [(ngModel)]="publication.public"></nz-switch> {{ 'OBSERVABILITY.OPS.FIELD.SHOW_PUBLIC' | translate }}</label>
          <label>{{ 'OBSERVABILITY.OPS.COL.TITLE' | translate }}<input nz-input name="p-title" data-test="publication-title" [(ngModel)]="publication.title" /></label>
          <label>{{ 'OBSERVABILITY.OPS.FIELD.MESSAGE' | translate }}<textarea nz-input rows="3" name="p-message" [(ngModel)]="publication.message"></textarea></label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class AlertingPageComponent implements OnInit {
  protected readonly store = inject(AlertingStore);

  protected readonly metrics = OPS_ALERT_METRICS;
  protected readonly components: readonly OpsComponentKey[] = OPS_COMPONENTS;
  protected readonly operators = ['>', '>=', '<', '<=', '='] as const;
  protected readonly severities = ['info', 'warning', 'critical'] as const;
  protected readonly channelTypes: OpsChannelType[] = ['email', 'webhook', 'slack', 'teams'];

  protected readonly dialog = signal<Dialog>(null);
  protected readonly viewed = signal<OpsRunbook | null>(null);
  protected readonly scopable = computed(() => isTenantScopable(this.ruleMetric()));
  private readonly ruleMetric = signal<OpsAlertRuleInput['metric']>('http_p95_ms');

  protected rule: OpsAlertRuleInput = emptyRuleInput();
  protected runbookDraft: RunbookDraft = emptyRunbookDraft();
  protected maintenanceDraft = { title: '', message: '', components: [] as OpsComponentKey[], starts_at: '', ends_at: '' };
  protected publication: { id: string; public: boolean; title: string; message: string } = { id: '', public: true, title: '', message: '' };

  private editingRule: string | null = null;
  private editingRunbook: string | null = null;
  private editingMaintenance: string | null = null;

  ngOnInit(): void {
    void this.store.loadAll();
  }

  protected color = severityColor;
  protected unit = metricUnit;

  protected openRule(rule: OpsAlertRule | null): void {
    this.editingRule = rule?.id ?? null;
    this.rule = rule ? ruleToInput(rule) : emptyRuleInput();
    this.ruleMetric.set(this.rule.metric);
    this.dialog.set('rule');
  }

  protected metricChanged(): void {
    this.ruleMetric.set(this.rule.metric);
  }

  protected addChannel(): void {
    this.rule = { ...this.rule, channels: [...this.rule.channels, { type: 'email', target: '' }] };
  }

  protected removeChannel(index: number): void {
    this.rule = { ...this.rule, channels: this.rule.channels.filter((_, position) => position !== index) };
  }

  protected async saveRule(): Promise<void> {
    if (await this.store.saveRule(this.editingRule, normalizeRule(this.rule))) {
      this.close();
    }
  }

  protected openRunbook(runbook: OpsRunbook | null): void {
    this.editingRunbook = runbook?.id ?? null;
    this.runbookDraft = runbook ? runbookToDraft(runbook) : emptyRunbookDraft();
    this.dialog.set('runbook');
  }

  protected viewRunbook(runbook: OpsRunbook): void {
    this.viewed.set(runbook);
    this.dialog.set('runbook-view');
  }

  protected async saveRunbook(): Promise<void> {
    if (await this.store.saveRunbook(this.editingRunbook, draftToRunbook(this.runbookDraft))) {
      this.close();
    }
  }

  protected openMaintenance(window: OpsMaintenanceWindow | null): void {
    this.editingMaintenance = window?.id ?? null;
    this.maintenanceDraft = window
      ? { title: window.title, message: window.message ?? '', components: [...window.components], starts_at: toLocalInput(window.starts_at), ends_at: toLocalInput(window.ends_at) }
      : { title: '', message: '', components: [], starts_at: '', ends_at: '' };
    this.dialog.set('maintenance');
  }

  protected async saveMaintenance(): Promise<void> {
    const draft = this.maintenanceDraft;
    if (!draft.starts_at || !draft.ends_at) {
      return;
    }
    const saved = await this.store.saveMaintenance(this.editingMaintenance, {
      title: draft.title.trim(),
      message: draft.message.trim() || null,
      components: draft.components,
      starts_at: toIso(draft.starts_at),
      ends_at: toIso(draft.ends_at),
    });
    if (saved) {
      this.close();
    }
  }

  protected openPublish(incident: OpsIncident): void {
    this.publication = { id: incident.id, public: true, title: incident.public_title ?? incident.title, message: incident.public_message ?? '' };
    this.dialog.set('publish');
  }

  protected async savePublication(): Promise<void> {
    const { id, ...publication } = this.publication;
    const payload = publication.public
      ? { public: true, title: publication.title.trim(), message: publication.message.trim() }
      : { public: false };
    if (await this.store.publish(id, payload)) {
      this.close();
    }
  }

  protected close(): void {
    this.dialog.set(null);
  }
}
