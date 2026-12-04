import { Component, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { TranslatePipe } from '@shared';

export interface PosParkDetails {
  note: string;
  tableLabel: string;
}

/** Optional table / note when a cart is parked ("Park" is one tap: confirm with the empty form). */
@Component({
  selector: 'app-pos-park-dialog',
  imports: [FormsModule, NzButtonModule, NzInputModule, NzModalModule, TranslatePipe],
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'POSTERMINAL.UI.park.title' | translate"
      [nzFooter]="null"
      nzWidth="420px"
      (nzOnCancel)="cancelled.emit()"
    >
      <ng-container *nzModalContent>
        <div class="field">
          <label for="pos-park-table">{{ 'POSTERMINAL.UI.park.table' | translate }}</label>
          <input
            nz-input
            nzSize="large"
            id="pos-park-table"
            data-testid="park-table"
            [ngModel]="tableLabel()"
            (ngModelChange)="tableLabel.set($event)"
          />
        </div>
        <div class="field">
          <label for="pos-park-note">{{ 'POSTERMINAL.UI.park.note' | translate }}</label>
          <input
            nz-input
            nzSize="large"
            id="pos-park-note"
            data-testid="park-note"
            [ngModel]="note()"
            (ngModelChange)="note.set($event)"
            (keydown.enter)="confirm()"
          />
        </div>
        <div class="actions">
          <button nz-button type="button" (click)="cancelled.emit()">
            {{ 'POSTERMINAL.UI.park.cancel' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            type="button"
            data-testid="park-confirm"
            (click)="confirm()"
          >
            {{ 'POSTERMINAL.UI.park.confirm' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 12px;
    }
    .actions {
      display: flex;
      justify-content: space-between;
    }
  `,
})
export class PosParkDialogComponent {
  readonly open = input(false);
  /** Values to start from (the note and table of the cart, when it already has them). */
  readonly initial = input<PosParkDetails>({ note: '', tableLabel: '' });
  readonly confirmed = output<PosParkDetails>();
  readonly cancelled = output<void>();

  protected readonly note = signal('');
  protected readonly tableLabel = signal('');

  private readonly reset = effect(() => {
    if (this.open()) {
      this.note.set(this.initial().note);
      this.tableLabel.set(this.initial().tableLabel);
    }
  });

  protected confirm(): void {
    this.confirmed.emit({ note: this.note().trim(), tableLabel: this.tableLabel().trim() });
  }
}
