import { Component, input, output, signal } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { TranslatePipe } from '@shared';
import { BulkUpdatePanelComponent } from './bulk-update-panel.component';

/**
 * Reusable action bar for entity lists: shows how many rows are selected and opens the bulk update panel in a drawer,
 * prefilled with the entity and the selected ids. Embed it next to the selection of any list:
 * `<app-bulk-update-action-bar entityKey="customers" [selectedIds]="selectedIds()" />`.
 */
@Component({
  selector: 'app-bulk-update-action-bar',
  imports: [NzButtonModule, NzDrawerModule, TranslatePipe, BulkUpdatePanelComponent],
  styleUrl: '../bulk-operations.scss',
  template: `
    <div class="toolbar" role="toolbar" [attr.aria-label]="'BULKUI.actionBar.label' | translate">
      <span class="hint">{{
        'BULKUI.actionBar.selected' | translate: { count: selectedIds().length }
      }}</span>
      <button
        nz-button
        nzType="primary"
        type="button"
        [disabled]="selectedIds().length === 0"
        (click)="open()"
      >
        <i class="fa-solid fa-pen-to-square" aria-hidden="true"></i>
        {{ 'BULKUI.actionBar.update' | translate }}
      </button>
    </div>
    <nz-drawer
      [nzVisible]="visible()"
      [nzWidth]="760"
      [nzTitle]="'BULKUI.update.title' | translate"
      (nzOnClose)="close()"
    >
      <ng-container *nzDrawerContent>
        <app-bulk-update-panel
          [entityKey]="entityKey()"
          [selectedIds]="selectedIds()"
        ></app-bulk-update-panel>
      </ng-container>
    </nz-drawer>
  `,
})
export class BulkUpdateActionBarComponent {
  /** Key of the entity of the list (`customers`, `suppliers`, ...). */
  readonly entityKey = input.required<string>();
  readonly selectedIds = input<string[]>([]);
  /** Emitted when the drawer is closed, so the list can reload its rows. */
  readonly closed = output<void>();

  protected readonly visible = signal(false);

  open(): void {
    this.visible.set(true);
  }

  close(): void {
    this.visible.set(false);
    this.closed.emit();
  }
}
