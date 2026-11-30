import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { I18nService, SC_BLOCK_KINDS, ScBlock, ScProcedure, SurgeryClinicApiService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SurgeryScheduleDrawerComponent } from './surgery-schedule-drawer.component';
import { SurgeryBoardStore, SurgeryLookupStore } from './surgery-clinic.stores';
import { blockBox, errorText, hourMarks, hourOffset, ScOutcome } from './surgery-clinic.util';
import { SurgeryFeedbackComponent, ScFeedback } from './surgery-shared.components';
import { firstValueFrom } from 'rxjs';

/**
 * Synoptic board of the operating block: one lane per operating room and recovery bed over the hours of the day, with the blocks of preparation, surgery,
 * turnover, sanitisation and recovery. A block opens the actions of its procedure (registry, move, cancel); the drawer books a new procedure.
 */
@Component({
  selector: 'app-surgery-board',
  imports: [
    DatePipe,
    NzAlertModule,
    NzButtonModule,
    NzModalModule,
    NzSpinModule,
    PageHeaderComponent,
    SurgeryFeedbackComponent,
    SurgeryScheduleDrawerComponent,
    TranslatePipe,
  ],
  providers: [SurgeryBoardStore],
  styleUrl: './surgery-clinic.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.SURGERY_BOARD' | translate"
      [subtitle]="'SURGERY.UI.board.subtitle' | translate"
    ></app-page-header>

    <app-surgery-feedback [feedback]="feedback()" />
    @if (loadError(); as message) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="message"
      ></nz-alert>
    }

    <div class="toolbar">
      <button nz-button class="touch" data-test="prev-day" (click)="shift(-1)">
        {{ 'SURGERY.UI.board.prevDay' | translate }}
      </button>
      <label class="field" for="sc-board-date">
        <span>{{ 'SURGERY.UI.board.date' | translate }}</span>
        <input
          id="sc-board-date"
          type="date"
          data-test="date"
          [value]="store.date()"
          (change)="pick($event)"
        />
      </label>
      <button nz-button class="touch" data-test="next-day" (click)="shift(1)">
        {{ 'SURGERY.UI.board.nextDay' | translate }}
      </button>
      <button nz-button class="touch" data-test="today" (click)="today()">
        {{ 'SURGERY.UI.board.today' | translate }}
      </button>
      <span class="spacer"></span>
      <button
        nz-button
        nzType="primary"
        class="touch"
        data-test="new-procedure"
        (click)="openNew()"
      >
        {{ 'SURGERY.UI.board.newProcedure' | translate }}
      </button>
    </div>

    <div class="legend" data-test="legend">
      @for (kind of kinds; track kind) {
        <span
          ><span class="swatch" [class]="'swatch ' + kind"></span
          >{{ 'SURGERY.BLOCK.' + kind | translate }}</span
        >
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <div class="board" data-test="board">
        <div class="axis">
          @for (hour of hours; track hour) {
            <span class="mark" [style.left.%]="offset(hour)">{{ hour }}</span>
          }
        </div>
        @for (room of store.board()?.rooms ?? []; track room.id) {
          <div class="lane" [attr.data-test]="'lane-' + room.code">
            <div class="lane-label">
              {{ room.code }}
              <small>{{ 'SURGERY.V.ROOM_TYPE.' + room.room_type | translate }}</small>
            </div>
            @for (hour of hours; track hour) {
              <span class="grid-line" [style.left.%]="offset(hour)"></span>
            }
            @for (block of room.blocks; track block.kind + block.procedure_id) {
              @if (box(block); as position) {
                <button
                  type="button"
                  class="block"
                  [class]="'block ' + block.kind"
                  [style.left.%]="position.left"
                  [style.width.%]="position.width"
                  [attr.data-test]="'block-' + block.kind"
                  [attr.aria-label]="
                    ('SURGERY.BLOCK.' + block.kind | translate) + ' ' + block.procedure_code
                  "
                  (click)="select(block)"
                >
                  <strong>{{ block.procedure_code }}</strong>
                  <br />{{ block.lead_surgeon }}
                </button>
              }
            }
          </div>
        } @empty {
          <p class="hint">{{ 'SURGERY.UI.board.noRooms' | translate }}</p>
        }
      </div>
    </nz-spin>

    <nz-modal
      [nzVisible]="selected() !== null"
      [nzTitle]="selected()?.procedure_code ?? ''"
      [nzFooter]="footer"
      (nzOnCancel)="selected.set(null)"
    >
      <ng-container *nzModalContent>
        @if (selected(); as block) {
          <p data-test="selected-info">
            <strong>{{ block.procedure_name }}</strong> — {{ block.patient_reference }}<br />
            {{ 'SURGERY.BLOCK.' + block.kind | translate }}: {{ block.start | date: 'shortTime' }} –
            {{ block.end | date: 'shortTime' }}<br />
            {{ 'SURGERY.UI.field.leadSurgeon' | translate }}: {{ block.lead_surgeon }}<br />
            {{ 'SURGERY.UI.field.anesthesiologist' | translate }}: {{ block.anesthesiologist
            }}<br />
            {{ 'SURGERY.UI.field.scrubNurse' | translate }}: {{ block.scrub_nurse }}
            @if (block.kit) {
              <br />{{ 'SURGERY.UI.field.kit' | translate }}: {{ block.kit }}
            }
          </p>
        }
      </ng-container>
      <ng-template #footer>
        <button nz-button class="touch" data-test="open-registry" (click)="openRegistry()">
          {{ 'SURGERY.UI.btn.registry' | translate }}
        </button>
        <button
          nz-button
          class="touch"
          data-test="move"
          [disabled]="!movable()"
          (click)="openMove()"
        >
          {{ 'SURGERY.UI.btn.move' | translate }}
        </button>
        <button
          nz-button
          nzDanger
          class="touch"
          data-test="cancel-procedure"
          [disabled]="!cancellable()"
          (click)="cancelSelected()"
        >
          {{ 'SURGERY.UI.btn.cancelProcedure' | translate }}
        </button>
        <button nz-button class="touch" (click)="selected.set(null)">
          {{ 'SURGERY.UI.btn.close' | translate }}
        </button>
      </ng-template>
    </nz-modal>

    <app-surgery-schedule-drawer
      [(visible)]="drawerOpen"
      [procedure]="editing()"
      (saved)="saved()"
    />
  `,
})
export class SurgeryBoardComponent implements OnInit {
  protected readonly store = inject(SurgeryBoardStore);
  private readonly lookups = inject(SurgeryLookupStore);
  private readonly api = inject(SurgeryClinicApiService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);

  protected readonly kinds = SC_BLOCK_KINDS;
  protected readonly hours = hourMarks();
  protected readonly selected = signal<ScBlock | null>(null);
  protected readonly editing = signal<ScProcedure | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly feedback = signal<ScFeedback | null>(null);

  protected readonly loadError = computed(() => {
    const error = this.store.error();

    return error ? errorText(error, (key, params) => this.i18n.translate(key, params)) : null;
  });
  protected readonly movable = computed(() =>
    ['scheduled', 'checked_in'].includes(this.selected()?.status ?? ''),
  );
  protected readonly cancellable = computed(() =>
    ['scheduled', 'checked_in', 'signed_in'].includes(this.selected()?.status ?? ''),
  );

  ngOnInit(): void {
    void this.lookups.load();
    void this.store.load();
  }

  protected offset(hour: number): number {
    return hourOffset(hour);
  }

  protected box(block: ScBlock) {
    return blockBox(block);
  }

  protected shift(days: number): void {
    const moment = new Date(`${this.store.date()}T12:00:00`);
    moment.setDate(moment.getDate() + days);
    void this.store.load(moment.toISOString().slice(0, 10));
  }

  protected today(): void {
    void this.store.load(new Date().toISOString().slice(0, 10));
  }

  protected pick(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (value) {
      void this.store.load(value);
    }
  }

  protected select(block: ScBlock): void {
    this.selected.set(block);
  }

  protected openNew(): void {
    this.editing.set(null);
    this.drawerOpen.set(true);
  }

  protected async openMove(): Promise<void> {
    const block = this.selected();
    if (!block) {
      return;
    }
    const procedure = await firstValueFrom(this.api.getProcedure(block.procedure_id));
    this.selected.set(null);
    this.editing.set(procedure.data);
    this.drawerOpen.set(true);
  }

  protected openRegistry(): void {
    const block = this.selected();
    if (block) {
      void this.router.navigate(['/surgery-clinic/procedures', block.procedure_id]);
    }
  }

  protected async cancelSelected(): Promise<void> {
    const block = this.selected();
    if (!block) {
      return;
    }
    const outcome: ScOutcome = await this.store.cancel(block.procedure_id, null);
    this.selected.set(null);
    this.feedback.set({ outcome, successKey: 'SURGERY.MSG.procedure_cancelled' });
  }

  protected saved(): void {
    this.feedback.set({
      outcome: { ok: true, code: null, message: null, context: {} },
      successKey: this.editing()
        ? 'SURGERY.MSG.procedure_rescheduled'
        : 'SURGERY.MSG.procedure_scheduled',
    });
  }
}
