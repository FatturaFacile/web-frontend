import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, model, signal } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { TranslatePipe } from '@shared';
import { PdDesignerStore } from './pd.stores';

/** Version history of the template: the immutable snapshots as a timeline with the 1-click rollback (after a confirmation). */
@Component({
  selector: 'app-pd-version-history',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    NzButtonModule,
    NzDrawerModule,
    NzEmptyModule,
    NzModalModule,
    NzTimelineModule,
    TranslatePipe,
  ],
  styleUrl: './print-designer.scss',
  template: `
    <nz-drawer
      [nzVisible]="open()"
      [nzTitle]="'PRINTD.UI.versions.title' | translate"
      [nzWidth]="420"
      (nzOnClose)="open.set(false)"
    >
      <ng-container *nzDrawerContent>
        @if (store.versions().length === 0) {
          <nz-empty [nzNotFoundContent]="'PRINTD.UI.versions.empty' | translate"></nz-empty>
        } @else {
          <nz-timeline>
            @for (version of store.versions(); track version.id) {
              <nz-timeline-item
                [nzColor]="version.version_number === store.versionNumber() ? 'green' : 'blue'"
              >
                <strong
                  >{{ 'PRINTD.UI.versions.version' | translate }}
                  {{ version.version_number }}</strong
                >
                @if (version.version_number === store.versionNumber()) {
                  <span class="pd-current">{{ 'PRINTD.UI.versions.current' | translate }}</span>
                }
                <div class="pd-version-date">{{ version.created_at | date: 'medium' }}</div>
                @if (version.change_summary) {
                  <div>{{ version.change_summary }}</div>
                }
                @if (version.diff; as diff) {
                  <div class="pd-diff">
                    <span>+{{ diff.added }} {{ 'PRINTD.UI.versions.added' | translate }}</span>
                    <span>−{{ diff.removed }} {{ 'PRINTD.UI.versions.removed' | translate }}</span>
                    <span>~{{ diff.changed }} {{ 'PRINTD.UI.versions.changed' | translate }}</span>
                  </div>
                }
                @if (version.version_number !== store.versionNumber()) {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    (click)="ask(version.version_number)"
                  >
                    {{ 'PRINTD.UI.versions.rollback' | translate }}
                  </button>
                }
              </nz-timeline-item>
            }
          </nz-timeline>
        }
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="pending() !== null"
      [nzTitle]="'PRINTD.UI.versions.confirmTitle' | translate"
      [nzOkText]="'PRINTD.UI.versions.rollback' | translate"
      [nzCancelText]="'PRINTD.UI.common.cancel' | translate"
      (nzOnOk)="confirm()"
      (nzOnCancel)="pending.set(null)"
    >
      <ng-container *nzModalContent>
        <p>{{ 'PRINTD.UI.versions.confirmBody' | translate }}</p>
      </ng-container>
    </nz-modal>
  `,
})
export class VersionHistoryComponent {
  protected readonly store = inject(PdDesignerStore);
  readonly open = model(false);
  protected readonly pending = signal<number | null>(null);

  protected ask(versionNumber: number): void {
    this.pending.set(versionNumber);
  }

  /** Rolls back to the confirmed version; the API restores it as a new version. */
  async confirm(): Promise<void> {
    const versionNumber = this.pending();
    this.pending.set(null);
    if (versionNumber === null) {
      return;
    }
    if (await this.store.rollback(versionNumber)) {
      this.open.set(false);
    }
  }
}
