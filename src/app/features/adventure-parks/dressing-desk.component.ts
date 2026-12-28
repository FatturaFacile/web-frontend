import { AfterViewInit, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { FormsModule } from '@angular/forms';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ApParticipant, AuthStore } from '@core';
import { DeskMode, DeskStore } from './desk.store';
import { ticketTagColor, wristbandHex } from './adventure-parks.util';

/**
 * Dressing desk / barcode kiosk: the operator scans the visitor's ticket (QR or booking code), checks that the waiver is signed,
 * scans one harness per participant and starts the course. A refused PPE (expired, inspection overdue, wrong status) opens a
 * high-visibility blocking dialog. In return mode one scan of the ticket gives all the equipment back.
 */
@Component({
  selector: 'app-ap-dressing-desk',
  imports: [
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzModalModule,
    NzTagModule,
  ],
  providers: [DeskStore],
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.ADVENTURE_PARKS_DRESSING_DESK' | translate"
    ></app-page-header>

    <div class="mode" role="group" [attr.aria-label]="'adventureParks.desk.mode' | translate">
      <button
        nz-button
        type="button"
        data-test="mode-dress"
        [nzType]="store.mode() === 'dress' ? 'primary' : 'default'"
        [attr.aria-pressed]="store.mode() === 'dress'"
        (click)="setMode('dress')"
      >
        {{ 'adventureParks.desk.modeDress' | translate }}
      </button>
      <button
        nz-button
        type="button"
        data-test="mode-return"
        [nzType]="store.mode() === 'return' ? 'primary' : 'default'"
        [attr.aria-pressed]="store.mode() === 'return'"
        (click)="setMode('return')"
      >
        {{ 'adventureParks.desk.modeReturn' | translate }}
      </button>
    </div>

    <form class="scan" (submit)="onScan($event)">
      <label for="ap-scan-input">{{ scanLabelKey() | translate }}</label>
      <input
        #scanInput
        id="ap-scan-input"
        nz-input
        nzSize="large"
        autocomplete="off"
        data-test="scan-input"
        [(ngModel)]="code"
        name="code"
        [placeholder]="scanLabelKey() | translate"
      />
    </form>

    @if (store.errorKey(); as key) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        data-test="error"
        [nzMessage]="key | translate"
      ></nz-alert>
    }
    @if (notice(); as noticeKey) {
      <nz-alert
        class="feedback"
        nzType="success"
        nzShowIcon
        nzCloseable
        data-test="notice"
        [nzMessage]="noticeKey | translate"
        (nzOnClose)="notice.set(null)"
      ></nz-alert>
    }

    @if (store.ticket(); as ticket) {
      <nz-card class="ticket" data-test="ticket" [nzTitle]="ticket.booking_code">
        <div class="head">
          <nz-tag [nzColor]="statusColor(ticket.status)" data-test="ticket-status">{{
            'adventureParks.ticketStatus.' + ticket.status | translate
          }}</nz-tag>
          @if (ticket.waiver_signed) {
            <nz-tag nzColor="green" data-test="waiver-ok">{{
              'adventureParks.desk.waiverSigned' | translate
            }}</nz-tag>
          } @else {
            <nz-tag nzColor="red" data-test="waiver-missing">{{
              'adventureParks.desk.waiverMissing' | translate
            }}</nz-tag>
          }
          @if (ticket.briefing_completed) {
            <nz-tag nzColor="green" data-test="briefing-ok">{{
              'adventureParks.desk.briefingDone' | translate
            }}</nz-tag>
          }
          <span class="band-chip" data-test="wristband">
            <span class="band" [style.background]="hex(ticket.wristband_color)"></span>
            {{ 'adventureParks.wristband.' + ticket.wristband_color | translate }}
          </span>
          <span class="muted">{{ ticket.slot.start_time }} - {{ ticket.slot.end_time }}</span>
          <span class="muted">{{ ticket.contact_name }}</span>
        </div>

        @if (!ticket.waiver_signed) {
          <nz-alert
            class="feedback"
            nzType="warning"
            nzShowIcon
            [nzMessage]="'adventureParks.desk.waiverMissingHint' | translate"
          ></nz-alert>
        }

        <ul class="participants">
          @for (participant of ticket.participants; track participant.id) {
            <li
              class="participant"
              [class.selected]="participant.id === store.selectedParticipantId()"
              [attr.data-test]="'participant-' + participant.id"
            >
              <button
                nz-button
                nzType="text"
                type="button"
                [attr.aria-pressed]="participant.id === store.selectedParticipantId()"
                (click)="store.selectParticipant(participant.id)"
              >
                {{ participant.full_name }}
                @if (participant.is_minor) {
                  <nz-tag>{{ 'adventureParks.desk.minor' | translate }}</nz-tag>
                }
                @if (participant.size) {
                  <nz-tag nzColor="blue">{{
                    'adventureParks.size.' + participant.size | translate
                  }}</nz-tag>
                }
              </button>
              <span class="assignments">
                @for (assignment of open(participant); track assignment.id) {
                  <nz-tag nzColor="green">{{ assignment.serial_code }}</nz-tag>
                } @empty {
                  <span class="muted">{{ 'adventureParks.desk.noEquipment' | translate }}</span>
                }
              </span>
            </li>
          }
        </ul>

        <div class="actions">
          <button
            nz-button
            type="button"
            data-test="record-briefing"
            [disabled]="!ticket.waiver_signed || !!ticket.briefing_completed || store.loading()"
            (click)="recordBriefing()"
          >
            {{ 'adventureParks.desk.recordBriefing' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="start-course"
            [disabled]="ticket.status !== 'EQUIPPED' || store.loading()"
            (click)="startCourse()"
          >
            {{ 'adventureParks.desk.startCourse' | translate }}
          </button>
          <button
            nz-button
            type="button"
            data-test="return-all"
            [disabled]="store.openAssignmentCount() === 0 || store.loading()"
            (click)="returnAll()"
          >
            {{ 'adventureParks.desk.returnAll' | translate }}
          </button>
          <button
            nz-button
            nzDanger
            type="button"
            data-test="no-show"
            [disabled]="ticket.status !== 'BOOKED' && ticket.status !== 'WAIVER_SIGNED'"
            (click)="noShow()"
          >
            {{ 'adventureParks.desk.noShow' | translate }}
          </button>
          <button nz-button nzType="link" type="button" data-test="reset" (click)="store.reset()">
            {{ 'adventureParks.desk.nextVisitor' | translate }}
          </button>
        </div>
      </nz-card>
    }

    <nz-modal
      nzClassName="ap-blocked-modal"
      [nzVisible]="store.block() !== null"
      [nzClosable]="false"
      [nzMaskClosable]="false"
      [nzKeyboard]="false"
      [nzTitle]="'adventureParks.blocked.title' | translate"
      [nzOkText]="'adventureParks.blocked.ok' | translate"
      [nzCancelText]="null"
      nzOkDanger
      (nzOnOk)="store.dismissBlock()"
      (nzOnCancel)="store.dismissBlock()"
    >
      <ng-container *nzModalContent>
        @if (store.block(); as block) {
          <div class="blocked" role="alert" data-test="ppe-blocked">
            <p class="blocked-title">{{ 'adventureParks.blocked.message' | translate }}</p>
            <dl>
              <dt>{{ 'adventureParks.field.serialCode' | translate }}</dt>
              <dd data-test="blocked-serial">{{ block.serialCode }}</dd>
              @if (block.category) {
                <dt>{{ 'adventureParks.field.category' | translate }}</dt>
                <dd data-test="blocked-category">
                  {{ 'adventureParks.category.' + block.category | translate }}
                </dd>
              }
              @if (block.reason) {
                <dt>{{ 'adventureParks.blocked.reason' | translate }}</dt>
                <dd data-test="blocked-reason">
                  {{ 'adventureParks.blockReason.' + block.reason | translate }}
                </dd>
              }
            </dl>
            <p>{{ 'adventureParks.blocked.hint' | translate }}</p>
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .mode {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
    }
    .scan {
      display: flex;
      flex-direction: column;
      gap: 6px;
      max-width: 520px;
      margin-bottom: 16px;
    }
    .feedback {
      margin-bottom: 12px;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-bottom: 12px;
    }
    .band-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-weight: 600;
    }
    .band {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      border: 1px solid rgb(0 0 0 / 25%);
    }
    .muted {
      color: var(--ant-text-color-secondary, #595959);
    }
    .participants {
      list-style: none;
      margin: 0 0 16px;
      padding: 0;
    }
    .participant {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 8px;
      border-radius: 6px;
    }
    .participant.selected {
      background: rgb(22 119 255 / 10%);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .blocked {
      border: 3px solid #cf1322;
      border-radius: 8px;
      padding: 16px;
      background: rgb(255 77 79 / 10%);
    }
    .blocked-title {
      font-size: 20px;
      font-weight: 700;
      color: #cf1322;
    }
    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 4px 12px;
      margin: 0 0 8px;
    }
    dd {
      margin: 0;
      font-weight: 600;
    }
  `,
})
export class DressingDeskComponent implements AfterViewInit {
  protected readonly store = inject(DeskStore);
  private readonly auth = inject(AuthStore);
  private readonly scanInput = viewChild<ElementRef<HTMLInputElement>>('scanInput');

  protected code = '';
  /** Translation key of the last success (equipment assigned, course started, equipment returned). */
  protected readonly notice = signal<string | null>(null);

  /** The barcode input has the focus from the start: the scanner types into it like a keyboard. */
  ngAfterViewInit(): void {
    this.focus();
  }

  protected scanLabelKey(): string {
    if (this.store.mode() === 'return') {
      return 'adventureParks.desk.scanReturn';
    }
    return this.store.ticket() === null
      ? 'adventureParks.desk.scanTicket'
      : 'adventureParks.desk.scanPpe';
  }

  protected statusColor(status: string): string {
    return ticketTagColor(status);
  }

  protected hex(color: string): string {
    return wristbandHex(color);
  }

  protected open(participant: ApParticipant) {
    return participant.assignments.filter((assignment) => assignment.returned_at === null);
  }

  protected setMode(mode: DeskMode): void {
    this.store.setMode(mode);
    this.store.reset();
    this.notice.set(null);
    this.focus();
  }

  protected async onScan(event: Event): Promise<void> {
    event.preventDefault();
    const scanned = this.code.trim();
    this.code = '';
    if (scanned === '') {
      return;
    }
    this.notice.set(null);

    const ticket = this.store.ticket();
    if (this.store.mode() === 'return') {
      await this.scanReturn(scanned);
    } else if (ticket === null) {
      await this.store.lookup(scanned);
    } else {
      const outcome = await this.store.assign(scanned);
      if (outcome.ok) {
        this.notice.set('adventureParks.desk.assigned');
      }
    }
    this.focus();
  }

  /** One scan returns the equipment: a PPE barcode of the open ticket returns that item, any other code is a ticket and returns all of it. */
  private async scanReturn(scanned: string): Promise<void> {
    const current = this.store.ticket();
    const isOwnPpe = current?.participants.some((p) =>
      p.assignments.some((a) => a.returned_at === null && a.serial_code === scanned),
    );
    if (current !== null && isOwnPpe) {
      const outcome = await this.store.returnPpe([scanned]);
      if (outcome.ok) {
        this.notice.set('adventureParks.desk.returned');
      }
      return;
    }
    const found = await this.store.lookup(scanned);
    if (found.ok) {
      const outcome = await this.store.returnPpe();
      if (outcome.ok) {
        this.notice.set('adventureParks.desk.returned');
      }
    }
  }

  /** The user at the desk is the instructor who gave the briefing. */
  protected async recordBriefing(): Promise<void> {
    const instructorId = this.auth.user()?.id;
    if (!instructorId) {
      return;
    }
    const outcome = await this.store.recordBriefing(instructorId);
    if (outcome.ok) {
      this.notice.set('adventureParks.desk.briefingDone');
    }
    this.focus();
  }

  protected async startCourse(): Promise<void> {
    const outcome = await this.store.startCourse();
    if (outcome.ok) {
      this.notice.set('adventureParks.desk.courseStarted');
    }
    this.focus();
  }

  protected async returnAll(): Promise<void> {
    const outcome = await this.store.returnPpe();
    if (outcome.ok) {
      this.notice.set('adventureParks.desk.returned');
    }
    this.focus();
  }

  protected async noShow(): Promise<void> {
    await this.store.markNoShow();
  }

  private focus(): void {
    setTimeout(() => this.scanInput()?.nativeElement.focus());
  }
}
