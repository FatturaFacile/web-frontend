import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { CollaborationIntegrationService } from '../data-access/collaboration-integration.service';
import { apiErrorText, platformIcon, providerPlatform, syncFlagKey } from '../collaboration-workspace.util';
import {
  CALENDAR_PROVIDERS,
  CALENDAR_SYNC_DIRECTIONS,
  CALENDAR_SYNC_FLAGS,
  CalendarBinding,
  CalendarBindingChanges,
  CalendarBindingPayload,
  CalendarProvider,
  CalendarSyncDirection,
  CalendarSyncFlag,
  CollaborationIdentity,
  ProviderCalendar,
} from '../models/collaboration-workspace.models';

/**
 * The Outlook 365 and Google calendars of the user: which calendar receives which ERP records (CRM meetings, field service visits, approved leaves, tax
 * deadlines), the direction of the sync, the last synchronisation and its errors, "Sync now", and the privacy notice about absences.
 */
@Component({
  selector: 'app-calendar-bindings-panel',
  imports: [
    DatePipe,
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSwitchModule,
    NzTagModule,
  ],
  template: `
    <nz-alert
      nzType="info"
      nzShowIcon
      [nzMessage]="'COLLAB_WS_UI.PRIVACY.TITLE' | translate"
      [nzDescription]="'COLLAB_WS_UI.PRIVACY.BODY' | translate"
      data-testid="privacy-notice"
    />

    <div class="toolbar">
      <button nz-button nzType="primary" type="button" [disabled]="availableProviders().length === 0" (click)="openAdd()" data-testid="binding-add">
        {{ 'COLLAB_WS_UI.CALENDAR.ADD' | translate }}
      </button>
      @if (availableProviders().length === 0) {
        <span class="hint" data-testid="binding-link-first">{{ 'COLLAB_WS_UI.CALENDAR.LINK_FIRST' | translate }}</span>
      }
    </div>

    @if (bindings().length === 0) {
      <nz-empty [nzNotFoundContent]="'COLLAB_WS_UI.CALENDAR.EMPTY' | translate" />
    }

    @for (binding of bindings(); track binding.id) {
      <nz-card class="binding" data-testid="binding-card" [nzTitle]="titleTpl" [nzExtra]="extraTpl">
        <ng-template #titleTpl>
          <i [class]="iconOf(binding.provider)" aria-hidden="true"></i>
          {{ 'COLLAB_WS_UI.PROVIDER.' + binding.provider.toUpperCase() | translate }} — {{ binding.external_calendar_name || binding.external_calendar_id }}
        </ng-template>
        <ng-template #extraTpl>
          @if (binding.last_sync_error) {
            <nz-tag nzColor="red" data-testid="binding-error">{{ 'COLLAB_WS_UI.CALENDAR.ERROR' | translate }}</nz-tag>
          } @else if (binding.last_synced_at) {
            <nz-tag nzColor="green">{{ 'COLLAB_WS_UI.CALENDAR.SYNCED' | translate }}</nz-tag>
          } @else {
            <nz-tag>{{ 'COLLAB_WS_UI.CALENDAR.NEVER_SYNCED' | translate }}</nz-tag>
          }
        </ng-template>

        <div class="row">
          <label [htmlFor]="'binding-direction-' + binding.id">{{ 'COLLAB_WS_UI.CALENDAR.DIRECTION' | translate }}</label>
          <nz-select [nzId]="'binding-direction-' + binding.id" [ngModel]="binding.sync_direction" (ngModelChange)="changeDirection(binding, $event)" data-testid="binding-direction">
            @for (direction of directions; track direction) {
              <nz-option [nzValue]="direction" [nzLabel]="'COLLAB_WS_UI.DIRECTION.' + direction.toUpperCase() | translate"></nz-option>
            }
          </nz-select>
        </div>

        <div class="flags">
          @for (flag of flags; track flag) {
            <label class="flag">
              <nz-switch [ngModel]="binding[flag]" (ngModelChange)="toggle(binding, flag, $event)" [attr.data-testid]="'binding-flag-' + flag"></nz-switch>
              {{ 'COLLAB_WS_UI.SYNC.' + keyOf(flag) | translate }}
            </label>
          }
        </div>

        <p class="meta">
          {{ 'COLLAB_WS_UI.CALENDAR.LAST_SYNCED' | translate }}:
          {{ binding.last_synced_at ? (binding.last_synced_at | date: 'short') : ('COLLAB_WS_UI.CALENDAR.NEVER_SYNCED' | translate) }}
        </p>
        @if (binding.last_sync_error) {
          <nz-alert nzType="error" nzShowIcon [nzMessage]="binding.last_sync_error" data-testid="binding-error-text" />
        }

        <div class="actions">
          <button nz-button type="button" [nzLoading]="syncing() === binding.id" (click)="syncNow(binding)" data-testid="binding-sync">
            {{ 'COLLAB_WS_UI.CALENDAR.SYNC_NOW' | translate }}
          </button>
          <button
            nz-button
            nzDanger
            type="button"
            nz-popconfirm
            [nzPopconfirmTitle]="'COLLAB_WS_UI.CALENDAR.CONFIRM_REMOVE' | translate"
            (nzOnConfirm)="remove(binding)"
            data-testid="binding-remove"
          >
            {{ 'COLLAB_WS_UI.CALENDAR.REMOVE' | translate }}
          </button>
        </div>
      </nz-card>
    }

    <nz-modal
      [nzVisible]="addOpen()"
      [nzTitle]="'COLLAB_WS_UI.CALENDAR.ADD' | translate"
      [nzOkText]="'COLLAB_WS_UI.COMMON.SAVE' | translate"
      [nzCancelText]="'COLLAB_WS_UI.COMMON.CANCEL' | translate"
      [nzOkDisabled]="!draft().calendarId"
      [nzOkLoading]="saving()"
      (nzOnOk)="create()"
      (nzOnCancel)="addOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <div class="row">
          <label for="draft-provider">{{ 'COLLAB_WS_UI.CALENDAR.PROVIDER' | translate }}</label>
          <nz-select nzId="draft-provider" [ngModel]="draft().provider" (ngModelChange)="pickProvider($event)" data-testid="draft-provider">
            @for (provider of availableProviders(); track provider) {
              <nz-option [nzValue]="provider" [nzLabel]="'COLLAB_WS_UI.PROVIDER.' + provider.toUpperCase() | translate"></nz-option>
            }
          </nz-select>
        </div>
        <div class="row">
          <label for="draft-calendar">{{ 'COLLAB_WS_UI.CALENDAR.TARGET' | translate }}</label>
          <nz-select nzId="draft-calendar" [ngModel]="draft().calendarId" (ngModelChange)="patchDraft({ calendarId: $event })" [nzLoading]="loadingCalendars()" data-testid="draft-calendar">
            @for (calendar of calendars(); track calendar.id) {
              <nz-option [nzValue]="calendar.id" [nzLabel]="calendar.name"></nz-option>
            }
          </nz-select>
        </div>
        <div class="row">
          <label for="draft-direction">{{ 'COLLAB_WS_UI.CALENDAR.DIRECTION' | translate }}</label>
          <nz-select nzId="draft-direction" [ngModel]="draft().direction" (ngModelChange)="patchDraft({ direction: $event })" data-testid="draft-direction">
            @for (direction of directions; track direction) {
              <nz-option [nzValue]="direction" [nzLabel]="'COLLAB_WS_UI.DIRECTION.' + direction.toUpperCase() | translate"></nz-option>
            }
          </nz-select>
        </div>
        <div class="flags">
          @for (flag of flags; track flag) {
            <label class="flag">
              <nz-switch [ngModel]="draft().flags[flag]" (ngModelChange)="patchFlag(flag, $event)"></nz-switch>
              {{ 'COLLAB_WS_UI.SYNC.' + keyOf(flag) | translate }}
            </label>
          }
        </div>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .toolbar {
      margin: 16px 0;
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .hint {
      color: var(--ant-color-text-secondary, #666);
    }
    .binding {
      margin-bottom: 16px;
    }
    .row {
      display: grid;
      grid-template-columns: 160px 1fr;
      align-items: center;
      gap: 8px;
      margin-bottom: 12px;
    }
    .flags {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 8px;
      margin-bottom: 12px;
    }
    .flag {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .actions {
      display: flex;
      gap: 8px;
    }
    .meta {
      margin: 8px 0;
    }
  `,
})
export class CalendarBindingsPanelComponent {
  private readonly api = inject(CollaborationIntegrationService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly bindings = input<readonly CalendarBinding[]>([]);
  readonly identities = input<readonly CollaborationIdentity[]>([]);
  readonly changed = output<void>();

  protected readonly directions = CALENDAR_SYNC_DIRECTIONS;
  protected readonly flags = CALENDAR_SYNC_FLAGS;
  protected readonly syncing = signal<string | null>(null);
  protected readonly addOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly loadingCalendars = signal(false);
  protected readonly calendars = signal<readonly ProviderCalendar[]>([]);
  protected readonly draft = signal<CalendarDraft>(emptyDraft('microsoft_graph_outlook'));

  /** A provider can be bound once the user linked the account it is reached with. */
  protected readonly availableProviders = computed<readonly CalendarProvider[]>(() =>
    CALENDAR_PROVIDERS.filter((provider) => this.identities().some((identity) => identity.platform_type === providerPlatform(provider) && identity.has_calendar_access)),
  );

  protected iconOf(provider: CalendarProvider): string {
    return platformIcon(providerPlatform(provider));
  }

  protected keyOf(flag: CalendarSyncFlag): string {
    return syncFlagKey(flag);
  }

  protected openAdd(): void {
    const provider = this.availableProviders()[0] ?? 'microsoft_graph_outlook';
    this.draft.set(emptyDraft(provider));
    this.addOpen.set(true);
    this.loadCalendars(provider);
  }

  protected pickProvider(provider: CalendarProvider): void {
    this.draft.set(emptyDraft(provider));
    this.loadCalendars(provider);
  }

  protected patchDraft(changes: Partial<CalendarDraft>): void {
    this.draft.update((current) => ({ ...current, ...changes }));
  }

  protected patchFlag(flag: CalendarSyncFlag, value: boolean): void {
    this.draft.update((current) => ({ ...current, flags: { ...current.flags, [flag]: value } }));
  }

  protected create(): void {
    const draft = this.draft();
    const calendar = this.calendars().find((candidate) => candidate.id === draft.calendarId);

    if (!calendar) {
      return;
    }

    const payload: CalendarBindingPayload = {
      provider: draft.provider,
      external_calendar_id: calendar.id,
      external_calendar_name: calendar.name,
      sync_direction: draft.direction,
      ...draft.flags,
    };

    this.saving.set(true);
    this.api.createBinding(payload).subscribe({
      next: () => {
        this.saving.set(false);
        this.addOpen.set(false);
        this.message.success(this.translate.instant('COLLAB_WS_UI.CALENDAR.CREATED'));
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.message.error(apiErrorText(error, this.translate.instant('COLLAB_WS_UI.COMMON.ERROR')));
      },
    });
  }

  protected toggle(binding: CalendarBinding, flag: CalendarSyncFlag, value: boolean): void {
    this.update(binding, { [flag]: value } as CalendarBindingChanges);
  }

  protected changeDirection(binding: CalendarBinding, direction: CalendarSyncDirection): void {
    this.update(binding, { sync_direction: direction });
  }

  protected syncNow(binding: CalendarBinding): void {
    this.syncing.set(binding.id);
    this.api.syncNow(binding.id).subscribe({
      next: (response) => {
        this.syncing.set(null);
        const error = response.data.report?.error ?? response.data.binding.last_sync_error;
        if (error) {
          this.message.warning(error);
        } else {
          this.message.success(this.translate.instant('COLLAB_WS_UI.CALENDAR.SYNC_DONE'));
        }
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.syncing.set(null);
        this.message.error(apiErrorText(error, this.translate.instant('COLLAB_WS_UI.COMMON.ERROR')));
      },
    });
  }

  protected remove(binding: CalendarBinding): void {
    this.api.deleteBinding(binding.id).subscribe({
      next: () => {
        this.message.success(this.translate.instant('COLLAB_WS_UI.CALENDAR.REMOVED'));
        this.changed.emit();
      },
      error: (error: unknown) => this.message.error(apiErrorText(error, this.translate.instant('COLLAB_WS_UI.COMMON.ERROR'))),
    });
  }

  private update(binding: CalendarBinding, changes: Parameters<CollaborationIntegrationService['updateBinding']>[1]): void {
    this.api.updateBinding(binding.id, changes).subscribe({
      next: () => {
        this.message.success(this.translate.instant('COLLAB_WS_UI.CALENDAR.UPDATED'));
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.message.error(apiErrorText(error, this.translate.instant('COLLAB_WS_UI.COMMON.ERROR')));
        this.changed.emit();
      },
    });
  }

  private loadCalendars(provider: CalendarProvider): void {
    this.calendars.set([]);
    this.loadingCalendars.set(true);
    this.api.getProviderCalendars(provider).subscribe({
      next: (response) => {
        this.loadingCalendars.set(false);
        this.calendars.set(response.data);
        this.patchDraft({ calendarId: response.data[0]?.id ?? null });
      },
      error: (error: unknown) => {
        this.loadingCalendars.set(false);
        this.message.error(apiErrorText(error, this.translate.instant('COLLAB_WS_UI.CALENDAR.LOAD_FAILED')));
      },
    });
  }
}

export interface CalendarDraft {
  provider: CalendarProvider;
  calendarId: string | null;
  direction: CalendarSyncDirection;
  flags: Record<CalendarSyncFlag, boolean>;
}

/** The defaults of a new binding: both ways, meetings and visits on, absences and tax deadlines off until the user opts in. */
export function emptyDraft(provider: CalendarProvider): CalendarDraft {
  return {
    provider,
    calendarId: null,
    direction: 'bi_directional',
    flags: { sync_crm_meetings: true, sync_field_service_visits: true, sync_approved_leaves: false, sync_tax_deadlines: false },
  };
}
