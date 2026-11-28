import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { BeApiary, BeMapApiary, PermissionsService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ApiaryDrawerComponent } from './apiary-drawer.component';
import { ApiaryMapComponent } from './apiary-map.component';
import { BEEKEEPING_STYLES } from './beekeeping.styles';
import { BeekeepingStore } from './beekeeping.store';
import { BEEKEEPING_MODULE } from './beekeeping.util';

/**
 * Beekeeping dashboard (Mod 296): the apiaries on a GIS map with their 3 km foraging circles (overlaps in red), the counts of
 * hives and nuclei, the orphaned colonies and the active varroa withdrawal periods. A pin or a row opens the apiary.
 */
@Component({
  selector: 'app-bee-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ApiaryDrawerComponent,
    ApiaryMapComponent,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [BeekeepingStore],
  styles: [BEEKEEPING_STYLES],
  template: `
    <app-page-header [title]="'PAGE_TITLE.BEEKEEPING_DASHBOARD' | translate"></app-page-header>

    @if (store.dashboard(); as dashboard) {
      <div class="summary">
        <nz-card nzSize="small" class="stat">
          <span class="stat-label">{{ 'beekeeping.summary.apiaries' | translate }}</span>
          <strong class="stat-value">{{ dashboard.apiaries }}</strong>
        </nz-card>
        <nz-card nzSize="small" class="stat">
          <span class="stat-label">{{ 'beekeeping.summary.hives' | translate }}</span>
          <strong class="stat-value">{{ dashboard.hives }}</strong>
        </nz-card>
        <nz-card nzSize="small" class="stat">
          <span class="stat-label">{{ 'beekeeping.summary.nuclei' | translate }}</span>
          <strong class="stat-value">{{ dashboard.nuclei }}</strong>
        </nz-card>
        <nz-card nzSize="small" class="stat" [class.warn]="dashboard.orphaned_hives > 0">
          <span class="stat-label">{{ 'beekeeping.summary.orphaned' | translate }}</span>
          <strong class="stat-value">{{ dashboard.orphaned_hives }}</strong>
        </nz-card>
        <nz-card nzSize="small" class="stat" [class.danger]="dashboard.active_withdrawals > 0">
          <span class="stat-label">{{ 'beekeeping.summary.withdrawals' | translate }}</span>
          <strong class="stat-value">{{ dashboard.active_withdrawals }}</strong>
        </nz-card>
        <nz-card nzSize="small" class="stat">
          <span class="stat-label">{{ 'beekeeping.summary.maturation' | translate }}</span>
          <strong class="stat-value">{{ dashboard.batches_in_maturation }}</strong>
        </nz-card>
      </div>
    }

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.map(); as map) {
        <app-bee-apiary-map
          [apiaries]="map.apiaries"
          [overlaps]="map.overlaps"
          (selected)="openById($event)"
        ></app-bee-apiary-map>

        <div class="toolbar section">
          @if (canWrite) {
            <button nz-button nzType="primary" type="button" (click)="openNew()">
              {{ 'beekeeping.apiary.new' | translate }}
            </button>
          }
          <button nz-button type="button" (click)="store.loadOverview()">
            {{ 'beekeeping.action.refresh' | translate }}
          </button>
        </div>

        <nz-table #table nzSize="small" [nzData]="map.apiaries" [nzPageSize]="20">
          <thead>
            <tr>
              <th scope="col">{{ 'beekeeping.field.code' | translate }}</th>
              <th scope="col">{{ 'beekeeping.field.name' | translate }}</th>
              <th scope="col">{{ 'beekeeping.field.country' | translate }}</th>
              <th scope="col">{{ 'beekeeping.field.apiaryType' | translate }}</th>
              <th scope="col">{{ 'beekeeping.column.hives' | translate }}</th>
              <th scope="col">{{ 'beekeeping.column.status' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.id) {
              <tr tabindex="0" (click)="open(row)" (keydown.enter)="open(row)">
                <th scope="row">{{ row.code }}</th>
                <td>{{ row.name }}</td>
                <td>{{ 'beekeeping.country.' + row.country | translate }}</td>
                <td>{{ 'beekeeping.apiaryType.' + row.apiary_type | translate }}</td>
                <td>{{ row.hive_count }}</td>
                <td>
                  @if (row.locked_hives > 0) {
                    <nz-tag nzColor="red">{{
                      'beekeeping.badge.withdrawal' | translate: { count: row.locked_hives }
                    }}</nz-tag>
                  }
                  @if (row.overlap_count > 0) {
                    <nz-tag nzColor="orange">{{
                      'beekeeping.badge.overlap' | translate: { count: row.overlap_count }
                    }}</nz-tag>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        @if (map.apiaries.length === 0) {
          <nz-empty [nzNotFoundContent]="'beekeeping.apiary.empty' | translate"></nz-empty>
        }
      }
    </nz-spin>

    <app-bee-apiary-drawer
      [visible]="drawerOpen()"
      [apiary]="selected()"
      (closed)="drawerOpen.set(false)"
      (saved)="store.loadOverview()"
    ></app-bee-apiary-drawer>
  `,
})
export class DashboardComponent implements OnInit {
  readonly store = inject(BeekeepingStore);
  readonly canWrite = inject(PermissionsService).canWrite(BEEKEEPING_MODULE);
  readonly drawerOpen = signal(false);
  readonly selected = signal<BeApiary | null>(null);

  ngOnInit(): void {
    void this.store.loadOverview();
  }

  openNew(): void {
    this.selected.set(null);
    this.drawerOpen.set(true);
  }

  open(row: BeMapApiary): void {
    this.openById(row.id);
  }

  openById(id: string): void {
    this.selected.set(this.store.apiaries().find((apiary) => apiary.id === id) ?? null);
    this.drawerOpen.set(true);
  }
}
