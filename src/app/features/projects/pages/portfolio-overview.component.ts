import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { BillingModel, ProjectStatus, ProjectType } from '@domain/models/project-portfolio.model';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ProjectPortfolioStore } from '../state/project-portfolio.store';

@Component({
  selector: 'app-portfolio-overview',
  imports: [
    CurrencyPipe,
    DecimalPipe,
    FormsModule,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzGridModule,
    NzInputModule,
    NzModalModule,
    NzProgressModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <div class="portfolio-page">
      <div class="portfolio-header">
        <h1>{{ 'projects.title' | translate }}</h1>
        <div class="header-actions">
          <button nz-button nzType="default" (click)="openTemplateModal()">
            {{ 'projects.actions.createFromTemplate' | translate }}
          </button>
          <button nz-button nzType="primary" (click)="openCreateModal()">
            {{ 'projects.actions.create' | translate }}
          </button>
        </div>
      </div>

      <div nz-row [nzGutter]="16" class="kpi-row">
        <div nz-col [nzSpan]="6">
          <nz-card>
            <nz-statistic
              [nzTitle]="'projects.kpi.total' | translate"
              [nzValue]="store.kpis().total_projects"
            ></nz-statistic>
          </nz-card>
        </div>
        <div nz-col [nzSpan]="6">
          <nz-card>
            <nz-statistic
              [nzTitle]="'projects.kpi.active' | translate"
              [nzValue]="store.kpis().active_projects"
            ></nz-statistic>
          </nz-card>
        </div>
        <div nz-col [nzSpan]="6">
          <nz-card>
            <nz-statistic
              [nzTitle]="'projects.kpi.plannedRevenue' | translate"
              [nzValue]="(store.kpis().total_planned_revenue | currency: 'EUR') ?? '0'"
            ></nz-statistic>
          </nz-card>
        </div>
        <div nz-col [nzSpan]="6">
          <nz-card>
            <nz-statistic
              [nzTitle]="'projects.kpi.avgProgress' | translate"
              [nzValue]="(store.kpis().average_percent_complete | number: '1.0-1') + '%'"
            ></nz-statistic>
          </nz-card>
        </div>
      </div>

      <nz-card class="filter-card">
        <div class="filters-bar">
          <input
            nz-input
            id="portfolio-search"
            [ngModel]="searchFilter()"
            (ngModelChange)="onSearchChange($event)"
            [placeholder]="'projects.fields.name' | translate"
          />
          <nz-select
            nzId="portfolio-status-filter"
            nzAllowClear
            [ngModel]="statusFilter()"
            (ngModelChange)="onStatusChange($event)"
            [nzPlaceHolder]="'projects.fields.status' | translate"
          >
            <nz-option nzValue="Planning" [nzLabel]="'projects.status.Planning' | translate"></nz-option>
            <nz-option nzValue="Active" [nzLabel]="'projects.status.Active' | translate"></nz-option>
            <nz-option nzValue="OnHold" [nzLabel]="'projects.status.OnHold' | translate"></nz-option>
            <nz-option nzValue="Completed" [nzLabel]="'projects.status.Completed' | translate"></nz-option>
            <nz-option nzValue="Cancelled" [nzLabel]="'projects.status.Cancelled' | translate"></nz-option>
          </nz-select>
        </div>

        <nz-table [nzData]="store.projects()" [nzLoading]="store.loading()" nzSize="middle">
          <thead>
            <tr>
              <th>{{ 'projects.fields.code' | translate }}</th>
              <th>{{ 'projects.fields.name' | translate }}</th>
              <th>{{ 'projects.fields.status' | translate }}</th>
              <th>{{ 'projects.fields.billingModel' | translate }}</th>
              <th>{{ 'projects.fields.cup' | translate }} / {{ 'projects.fields.cig' | translate }}</th>
              <th>{{ 'projects.fields.progress' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (project of store.projects(); track project.id) {
              <tr class="clickable-row" (click)="openProject(project.id)">
                <td><strong>{{ project.project_code }}</strong></td>
                <td>{{ project.name }}</td>
                <td>
                  <nz-tag [nzColor]="statusColor(project.status)">
                    {{ ('projects.status.' + project.status) | translate }}
                  </nz-tag>
                </td>
                <td>
                  <nz-tag>{{ project.billing_model }}</nz-tag>
                </td>
                <td>
                  @if (project.cup_code) {
                    <nz-tag nzColor="blue">CUP: {{ project.cup_code }}</nz-tag>
                  }
                  @if (project.cig_code) {
                    <nz-tag nzColor="purple">CIG: {{ project.cig_code }}</nz-tag>
                  }
                </td>
                <td>
                  <nz-progress [nzPercent]="project.percent_complete" nzSize="small"></nz-progress>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>

      <nz-modal
        [nzVisible]="createModalOpen()"
        [nzTitle]="'projects.actions.create' | translate"
        (nzOnCancel)="createModalOpen.set(false)"
        (nzOnOk)="submitCreateProject()"
      >
        <ng-container *nzModalContent>
          <div class="modal-form">
            <label for="new-project-code">{{ 'projects.fields.code' | translate }}</label>
            <input nz-input id="new-project-code" [(ngModel)]="newProjectCode" />

            <label for="new-project-name">{{ 'projects.fields.name' | translate }}</label>
            <input nz-input id="new-project-name" [(ngModel)]="newProjectName" />

            <label for="new-project-type">{{ 'projects.fields.type' | translate }}</label>
            <nz-select nzId="new-project-type" [(ngModel)]="newProjectType">
              <nz-option nzValue="ClientBillable" nzLabel="ClientBillable"></nz-option>
              <nz-option nzValue="InternalRAndD" nzLabel="InternalRAndD"></nz-option>
              <nz-option nzValue="CapexInvestment" nzLabel="CapexInvestment"></nz-option>
            </nz-select>

            <label for="new-billing-model">{{ 'projects.fields.billingModel' | translate }}</label>
            <nz-select nzId="new-billing-model" [(ngModel)]="newBillingModel">
              <nz-option nzValue="TimeAndMaterials" nzLabel="TimeAndMaterials"></nz-option>
              <nz-option nzValue="FixedPrice" nzLabel="FixedPrice"></nz-option>
              <nz-option nzValue="SalProgress" nzLabel="SalProgress"></nz-option>
              <nz-option nzValue="Retainer" nzLabel="Retainer"></nz-option>
            </nz-select>

            <label for="new-cup-code">{{ 'projects.fields.cup' | translate }}</label>
            <input nz-input id="new-cup-code" [(ngModel)]="newCupCode" />

            <label for="new-cig-code">{{ 'projects.fields.cig' | translate }}</label>
            <input nz-input id="new-cig-code" [(ngModel)]="newCigCode" />
          </div>
        </ng-container>
      </nz-modal>

      <nz-modal
        [nzVisible]="templateModalOpen()"
        [nzTitle]="'projects.actions.createFromTemplate' | translate"
        (nzOnCancel)="templateModalOpen.set(false)"
        (nzOnOk)="submitFromTemplate()"
      >
        <ng-container *nzModalContent>
          <div class="modal-form">
            <label for="tpl-select">{{ 'projects.actions.createFromTemplate' | translate }}</label>
            <nz-select nzId="tpl-select" [(ngModel)]="selectedTemplateId">
              @for (tpl of store.templates(); track tpl.id) {
                <nz-option [nzValue]="tpl.id" [nzLabel]="tpl.template_name || tpl.name"></nz-option>
              }
            </nz-select>

            <label for="tpl-project-code">{{ 'projects.fields.code' | translate }}</label>
            <input nz-input id="tpl-project-code" [(ngModel)]="newProjectCode" />

            <label for="tpl-project-name">{{ 'projects.fields.name' | translate }}</label>
            <input nz-input id="tpl-project-name" [(ngModel)]="newProjectName" />
          </div>
        </ng-container>
      </nz-modal>
    </div>
  `,
  styles: [
    `
      .portfolio-page {
        padding: 24px;
      }
      .portfolio-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 16px;
      }
      .header-actions {
        display: flex;
        gap: 8px;
      }
      .kpi-row {
        margin-bottom: 16px;
      }
      .filters-bar {
        display: flex;
        gap: 12px;
        margin-bottom: 16px;
      }
      .filters-bar input {
        max-width: 280px;
      }
      .filters-bar nz-select {
        min-width: 180px;
      }
      .clickable-row {
        cursor: pointer;
      }
      .modal-form {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
    `,
  ],
})
export class PortfolioOverviewComponent implements OnInit {
  readonly store = inject(ProjectPortfolioStore);
  private readonly router = inject(Router);

  readonly searchFilter = signal('');
  readonly statusFilter = signal<string | null>(null);
  readonly createModalOpen = signal(false);
  readonly templateModalOpen = signal(false);

  newProjectCode = '';
  newProjectName = '';
  newProjectType: ProjectType = 'ClientBillable';
  newBillingModel: BillingModel = 'TimeAndMaterials';
  newCupCode = '';
  newCigCode = '';
  selectedTemplateId = '';

  ngOnInit(): void {
    void this.store.loadPortfolio();
  }

  onSearchChange(value: string): void {
    this.searchFilter.set(value);
    void this.store.loadPortfolio({
      search: value,
      status: this.statusFilter() ?? undefined,
    });
  }

  onStatusChange(value: string | null): void {
    this.statusFilter.set(value);
    void this.store.loadPortfolio({
      search: this.searchFilter(),
      status: value ?? undefined,
    });
  }

  openProject(projectId: string): void {
    void this.router.navigate(['/projects', projectId]);
  }

  openCreateModal(): void {
    this.newProjectCode = '';
    this.newProjectName = '';
    this.newCupCode = '';
    this.newCigCode = '';
    this.createModalOpen.set(true);
  }

  openTemplateModal(): void {
    void this.store.loadTemplates();
    this.newProjectCode = '';
    this.newProjectName = '';
    this.templateModalOpen.set(true);
  }

  async submitCreateProject(): Promise<void> {
    if (!this.newProjectCode || !this.newProjectName) return;
    const created = await this.store.createProject({
      project_code: this.newProjectCode,
      name: this.newProjectName,
      project_type: this.newProjectType,
      billing_model: this.newBillingModel,
      cup_code: this.newCupCode || null,
      cig_code: this.newCigCode || null,
    });
    this.createModalOpen.set(false);
    this.openProject(created.id);
  }

  async submitFromTemplate(): Promise<void> {
    if (!this.selectedTemplateId || !this.newProjectCode) return;
    const created = await this.store.instantiateFromTemplate(this.selectedTemplateId, {
      project_code: this.newProjectCode,
      name: this.newProjectName || undefined,
    });
    this.templateModalOpen.set(false);
    this.openProject(created.id);
  }

  statusColor(status: ProjectStatus): string {
    switch (status) {
      case 'Active':
        return 'green';
      case 'Planning':
        return 'blue';
      case 'OnHold':
        return 'orange';
      case 'Completed':
        return 'cyan';
      case 'Cancelled':
        return 'red';
    }
  }
}
