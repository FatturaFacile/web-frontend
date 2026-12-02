import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PermissionsService,
  QI_DISCIPLINES,
  QI_EIGHT_D_STATUSES,
  QiEightD,
  QiEightDStatus,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EightDStore } from './eight-d.store';
import { QiErrorComponent } from './qi-error.component';
import {
  isActionOverdue,
  QiOutcome,
  QUALITY_INSPECTION_MODULE,
  severityColor,
} from './quality-inspection.util';
import { ReferenceStore } from './reference.store';

/**
 * The 8D board: the investigations in the columns D1 to D8 (the discipline each one is working on) with the linked
 * NCRs, the lead owner and the number of overdue tasks. A card opens the workspace; "New 8D" starts an investigation from NCRs.
 */
@Component({
  selector: 'app-qi-eight-d-board',
  imports: [
    FormsModule,
    NzButtonModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    PageHeaderComponent,
    QiErrorComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [EightDStore],
  styleUrl: './quality-inspection.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.QI_EIGHT_D' | translate"
      [subtitle]="'QI.HINT.eight_d_board' | translate"
    ></app-page-header>

    <div class="toolbar">
      <label class="field" for="qi-8d-status">
        <span>{{ 'QI.F.status' | translate }}</span>
        <nz-select
          nzId="qi-8d-status"
          nzAllowClear
          [ngModel]="statusFilter()"
          (ngModelChange)="statusFilter.set($event); reload()"
        >
          @for (status of statuses; track status) {
            <nz-option [nzValue]="status" [nzLabel]="'QI.V.' + status | translate"></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      @if (canWrite) {
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="new-eight-d"
          (click)="openCreate()"
        >
          {{ 'QI.A.new_eight_d' | translate }}
        </button>
      }
    </div>

    <app-qi-error [errorKey]="store.error()"></app-qi-error>

    <nz-spin [nzSpinning]="store.loading()">
      <div class="board" data-test="eight-d-board">
        @for (discipline of disciplines; track discipline) {
          <section
            class="column"
            [attr.data-test]="'column-' + discipline"
            [attr.aria-label]="'QI.DISCIPLINE.' + discipline | translate"
          >
            <div class="column-title">
              <span>{{ 'QI.DISCIPLINE.' + discipline | translate }}</span>
              <nz-tag>{{ store.columns()[discipline].length }}</nz-tag>
            </div>
            @for (item of store.columns()[discipline]; track item.id) {
              <a
                class="card"
                [routerLink]="['/quality/eight-d', item.id]"
                [attr.data-test]="'eight-d-' + item.id"
              >
                <div class="card-title">{{ item.number }} · {{ item.title }}</div>
                <div class="card-meta">
                  <nz-tag>{{ 'QI.V.' + item.status | translate }}</nz-tag>
                  @for (ncr of item.ncrs ?? []; track ncr.id) {
                    <nz-tag [nzColor]="severityColor(ncr.severity)">{{ ncr.number }}</nz-tag>
                  }
                  @if (overdueCount(item) > 0) {
                    <nz-tag nzColor="red" data-test="overdue"
                      >{{ 'QI.F.overdue' | translate }} {{ overdueCount(item) }}</nz-tag
                    >
                  }
                </div>
                <div class="muted">{{ reference.memberLabel(item.lead_owner_id) }}</div>
              </a>
            }
            @if (store.columns()[discipline].length === 0 && !store.loading()) {
              <p class="muted">{{ 'QI.M.no_investigations' | translate }}</p>
            }
          </section>
        }
      </div>
    </nz-spin>

    <nz-drawer
      [nzVisible]="createOpen()"
      [nzWidth]="520"
      [nzTitle]="'QI.S.new_eight_d' | translate"
      (nzOnClose)="createOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <app-qi-error
          [outcome]="createFeedback()"
          (dismiss)="createFeedback.set(null)"
        ></app-qi-error>
        <div class="form-grid">
          <label class="field full" for="qi-8d-title">
            <span>{{ 'QI.F.title' | translate }}</span>
            <input
              nz-input
              id="qi-8d-title"
              maxlength="190"
              [ngModel]="title()"
              (ngModelChange)="title.set($event)"
            />
          </label>
          <label class="field full" for="qi-8d-ncrs">
            <span>{{ 'QI.F.linked_ncrs' | translate }}</span>
            <nz-select
              nzId="qi-8d-ncrs"
              nzMode="multiple"
              nzShowSearch
              [ngModel]="ncrIds()"
              (ngModelChange)="ncrIds.set($event)"
            >
              @for (ncr of store.linkableNcrs(); track ncr.id) {
                <nz-option
                  [nzValue]="ncr.id"
                  [nzLabel]="ncr.number + ' · ' + ncr.title"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field full" for="qi-8d-lead">
            <span>{{ 'QI.F.lead_owner' | translate }}</span>
            <nz-select
              nzId="qi-8d-lead"
              nzShowSearch
              nzAllowClear
              [ngModel]="lead()"
              (ngModelChange)="lead.set($event)"
            >
              @for (member of reference.members(); track member.id) {
                <nz-option [nzValue]="member.id" [nzLabel]="member.label"></nz-option>
              }
            </nz-select>
          </label>
        </div>
        <p>
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="create-eight-d"
            [nzLoading]="store.saving()"
            [disabled]="!canCreate() || store.saving()"
            (click)="create()"
          >
            {{ 'QI.A.create_eight_d' | translate }}
          </button>
        </p>
      </ng-container>
    </nz-drawer>
  `,
})
export class EightDBoardComponent implements OnInit {
  protected readonly store = inject(EightDStore);
  protected readonly reference = inject(ReferenceStore);
  private readonly router = inject(Router);

  protected readonly canWrite = inject(PermissionsService).canWrite(QUALITY_INSPECTION_MODULE);
  protected readonly disciplines = QI_DISCIPLINES;
  protected readonly statuses = QI_EIGHT_D_STATUSES;
  protected readonly severityColor = severityColor;

  protected readonly statusFilter = signal<QiEightDStatus | null>(null);
  protected readonly createOpen = signal(false);
  protected readonly createFeedback = signal<QiOutcome | null>(null);
  protected readonly title = signal('');
  protected readonly ncrIds = signal<string[]>([]);
  protected readonly lead = signal<string | null>(null);
  protected readonly canCreate = computed(
    () => this.title().trim() !== '' && this.ncrIds().length > 0,
  );

  private readonly now = new Date();

  ngOnInit(): void {
    void this.reference.loadMembers();
    void this.reload();
  }

  protected reload(): Promise<void> {
    const status = this.statusFilter();

    return this.store.load({ per_page: 100, ...(status ? { status } : {}) });
  }

  protected overdueCount(item: QiEightD): number {
    return (item.actions ?? []).filter(
      (action) => action.is_overdue || isActionOverdue(action, this.now),
    ).length;
  }

  protected openCreate(): void {
    this.createFeedback.set(null);
    this.title.set('');
    this.ncrIds.set([]);
    this.lead.set(null);
    void this.store.loadLinkableNcrs();
    this.createOpen.set(true);
  }

  protected async create(): Promise<void> {
    if (!this.canCreate()) {
      return;
    }
    const outcome = await this.store.create({
      title: this.title().trim(),
      ncr_ids: this.ncrIds(),
      lead_owner_id: this.lead(),
    });
    if (outcome.ok && outcome.id !== null) {
      this.createOpen.set(false);
      await this.router.navigate(['/quality/eight-d', outcome.id]);
    } else {
      this.createFeedback.set(outcome);
    }
  }
}
