import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopoverModule } from 'ng-zorro-antd/popover';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
// Deep imports keep the `@core` and `@shared` barrels out of the initial bundle (the header is part of it).
import { PermissionsService } from '@core/auth/permissions.service';
import { I18nService } from '@core/i18n/i18n.service';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { ActiveTimerStore } from './active-timer.store';
import { ProjectOption } from './timesheets.models';

const TICK_MS = 1000;
const SYNC_MS = 60_000;

/**
 * The project timer in the top bar (Mod 080): the running clock, the project and WBS node, the billable flag, one-click
 * pause or resume and stop, and a popover to start a timer on any project from any page. Starting a timer stops the
 * running one on the server, so no time is lost. Hidden when the user cannot read the projects.
 */
@Component({
  selector: 'app-active-timer-widget',
  imports: [
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzPopoverModule,
    NzSelectModule,
    NzSwitchModule,
    TranslatePipe,
  ],
  template: `
    @if (visible()) {
      <div
        class="timer-widget"
        role="group"
        [attr.aria-label]="'PROJECT_TIMESHEETS.TIMER_REGION' | translate"
      >
        @if (store.timer(); as timer) {
          <span class="timer-badge" data-testid="timer-badge">
            {{ timer.project_number }}
            @if (timer.wbs_name) {
              · {{ timer.wbs_name }}
            }
          </span>
          @if (timer.is_billable) {
            <span
              class="timer-billable"
              data-testid="timer-billable"
              [title]="'PROJECT_TIMESHEETS.BILLABLE' | translate"
              >$</span
            >
          }
          <span
            class="timer-clock"
            data-testid="timer-clock"
            role="timer"
            [class.is-paused]="timer.is_paused"
            [attr.aria-label]="
              'PROJECT_TIMESHEETS.TIMER_ELAPSED' | translate: { time: store.clock() }
            "
            >{{ store.clock() }}</span
          >
          @if (timer.is_paused) {
            <button
              type="button"
              class="timer-btn"
              data-testid="timer-resume"
              [disabled]="store.busy()"
              [title]="'PROJECT_TIMESHEETS.TIMER_RESUME' | translate"
              [attr.aria-label]="'PROJECT_TIMESHEETS.TIMER_RESUME' | translate"
              (click)="resume()"
            >
              <i class="fa-solid fa-play" aria-hidden="true"></i>
            </button>
          } @else {
            <button
              type="button"
              class="timer-btn"
              data-testid="timer-pause"
              [disabled]="store.busy()"
              [title]="'PROJECT_TIMESHEETS.TIMER_PAUSE' | translate"
              [attr.aria-label]="'PROJECT_TIMESHEETS.TIMER_PAUSE' | translate"
              (click)="pause()"
            >
              <i class="fa-solid fa-pause" aria-hidden="true"></i>
            </button>
          }
          <button
            type="button"
            class="timer-btn"
            data-testid="timer-stop"
            [disabled]="store.busy()"
            [title]="'PROJECT_TIMESHEETS.TIMER_STOP' | translate"
            [attr.aria-label]="'PROJECT_TIMESHEETS.TIMER_STOP' | translate"
            (click)="stop()"
          >
            <i class="fa-solid fa-stop" aria-hidden="true"></i>
          </button>
        }
        <button
          type="button"
          class="timer-btn"
          data-testid="timer-switch"
          nz-popover
          nzPopoverTrigger="click"
          [nzPopoverContent]="switchContent"
          nzPopoverPlacement="bottomRight"
          [nzPopoverVisible]="switchOpen()"
          (nzPopoverVisibleChange)="onSwitchVisible($event)"
          [title]="
            (store.timer() ? 'PROJECT_TIMESHEETS.TIMER_SWITCH' : 'PROJECT_TIMESHEETS.TIMER_START')
              | translate
          "
          [attr.aria-label]="
            (store.timer() ? 'PROJECT_TIMESHEETS.TIMER_SWITCH' : 'PROJECT_TIMESHEETS.TIMER_START')
              | translate
          "
        >
          <i
            [class]="store.timer() ? 'fa-solid fa-right-left' : 'fa-regular fa-clock'"
            aria-hidden="true"
          ></i>
        </button>
      </div>

      <ng-template #switchContent>
        <form class="timer-form" (ngSubmit)="startSelected()">
          <label for="timer-project">{{ 'PROJECT_TIMESHEETS.PROJECT' | translate }}</label>
          <nz-select
            nzId="timer-project"
            nzShowSearch
            name="project"
            [ngModel]="project()"
            (ngModelChange)="onProject($event)"
          >
            @for (option of store.options()?.projects ?? []; track option.id) {
              <nz-option
                [nzValue]="option.id"
                [nzLabel]="option.project_number + ' · ' + option.name"
              />
            }
          </nz-select>
          <label for="timer-wbs">{{ 'PROJECT_TIMESHEETS.WBS' | translate }}</label>
          <nz-select
            nzId="timer-wbs"
            nzAllowClear
            name="wbs"
            [ngModel]="wbs()"
            (ngModelChange)="wbs.set($event)"
          >
            @for (node of selected()?.wbs_nodes ?? []; track node.id) {
              <nz-option [nzValue]="node.id" [nzLabel]="node.code + ' ' + node.name" />
            }
          </nz-select>
          <label for="timer-ticket">{{ 'PROJECT_TIMESHEETS.TICKET' | translate }}</label>
          <nz-select
            nzId="timer-ticket"
            nzAllowClear
            name="ticket"
            [ngModel]="ticket()"
            (ngModelChange)="ticket.set($event)"
          >
            @for (item of selected()?.tickets ?? []; track item.id) {
              <nz-option [nzValue]="item.id" [nzLabel]="item.number + ' ' + item.title" />
            }
          </nz-select>
          <label for="timer-activity">{{ 'PROJECT_TIMESHEETS.ACTIVITY' | translate }}</label>
          <nz-select
            nzId="timer-activity"
            name="activity"
            [ngModel]="activity()"
            (ngModelChange)="activity.set($event)"
          >
            @for (type of store.options()?.activity_types ?? []; track type.code) {
              <nz-option [nzValue]="type.code" [nzLabel]="type.label_key | translate" />
            }
          </nz-select>
          <label for="timer-description">{{ 'PROJECT_TIMESHEETS.DESCRIPTION' | translate }}</label>
          <input
            nz-input
            id="timer-description"
            name="description"
            maxlength="500"
            [ngModel]="description()"
            (ngModelChange)="description.set($event)"
          />
          <div class="timer-form-row">
            <label for="timer-billable">{{ 'PROJECT_TIMESHEETS.BILLABLE' | translate }}</label>
            <nz-switch
              nzId="timer-billable"
              name="billable"
              [ngModel]="billable()"
              (ngModelChange)="billable.set($event)"
            />
          </div>
          @if (store.timer()) {
            <p class="timer-hint">{{ 'PROJECT_TIMESHEETS.TIMER_SWITCH_HINT' | translate }}</p>
          }
          <button
            nz-button
            nzType="primary"
            type="submit"
            data-testid="timer-start"
            [disabled]="!canStart() || store.busy()"
          >
            {{ 'PROJECT_TIMESHEETS.TIMER_START' | translate }}
          </button>
        </form>
      </ng-template>
    }
  `,
  styles: `
    :host {
      display: contents;
    }

    .timer-widget {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 8px;
      border: 1px solid var(--border-color, #d9d9d9);
      border-radius: 16px;
      color: var(--text-primary, inherit);
    }

    .timer-badge {
      max-width: 180px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 12px;
    }

    .timer-billable {
      font-weight: 700;
      color: var(--ant-color-success-text, #389e0d);
    }

    .timer-clock {
      min-width: 66px;
      font-variant-numeric: tabular-nums;
      font-weight: 600;

      &.is-paused {
        opacity: 0.6;
      }
    }

    .timer-btn {
      width: 28px;
      height: 28px;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: inherit;
      cursor: pointer;

      &:hover:not(:disabled),
      &:focus-visible {
        background: var(--ant-color-fill-secondary, rgba(0, 0, 0, 0.06));
      }
    }

    .timer-form {
      display: flex;
      flex-direction: column;
      gap: 6px;
      width: 280px;
    }

    .timer-form-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .timer-hint {
      margin: 0;
      font-size: 12px;
    }
  `,
})
export class ActiveTimerWidgetComponent implements OnInit {
  readonly store = inject(ActiveTimerStore);
  private readonly permissions = inject(PermissionsService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  readonly switchOpen = signal(false);
  readonly project = signal<string | null>(null);
  readonly wbs = signal<string | null>(null);
  readonly ticket = signal<string | null>(null);
  readonly activity = signal<string | null>(null);
  readonly billable = signal(true);
  readonly description = signal('');

  readonly visible = computed(() => this.store.available() && this.permissions.canRead('projects'));
  readonly selected = computed<ProjectOption | null>(
    () => this.store.options()?.projects.find((option) => option.id === this.project()) ?? null,
  );
  readonly canStart = computed(() => this.project() !== null && this.activity() !== null);

  ngOnInit(): void {
    if (!this.visible()) {
      return;
    }

    void this.store.refresh();
    const tick = setInterval(() => this.store.tick(), TICK_MS);
    const sync = setInterval(() => void this.store.refresh(), SYNC_MS);

    this.destroyRef.onDestroy(() => {
      clearInterval(tick);
      clearInterval(sync);
    });
  }

  async onSwitchVisible(open: boolean): Promise<void> {
    this.switchOpen.set(open);

    if (open) {
      await this.store.loadOptions();
      this.activity.update(
        (current) => current ?? this.store.options()?.activity_types[0]?.code ?? null,
      );
    }
  }

  onProject(projectId: string | null): void {
    this.project.set(projectId);
    this.wbs.set(null);
    this.ticket.set(null);
    this.billable.set(this.selected()?.is_billable_default ?? true);
  }

  async startSelected(): Promise<void> {
    const project = this.project();
    const activity = this.activity();

    if (project === null || activity === null) {
      return;
    }

    const ok = await this.store.start({
      project_id: project,
      wbs_node_id: this.wbs(),
      ticket_id: this.ticket(),
      activity_type_code: activity,
      is_billable: this.billable(),
      description: this.description().trim() || null,
    });

    if (ok) {
      this.switchOpen.set(false);
      this.description.set('');
      this.message.success(this.i18n.translate('PROJECT_TIMESHEETS.TIMER_STARTED'));
    } else {
      this.message.error(this.i18n.translate('PROJECT_TIMESHEETS.ERROR_GENERIC'));
    }
  }

  async pause(): Promise<void> {
    await this.store.pause();
  }

  async resume(): Promise<void> {
    await this.store.resume();
  }

  async stop(): Promise<void> {
    if (await this.store.stop()) {
      this.message.success(this.i18n.translate('PROJECT_TIMESHEETS.TIMER_STOPPED'));
    } else {
      this.message.error(this.i18n.translate('PROJECT_TIMESHEETS.ERROR_GENERIC'));
    }
  }
}
