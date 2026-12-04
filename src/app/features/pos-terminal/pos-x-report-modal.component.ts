import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, output, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { TranslatePipe } from '@shared';
import { PosReportViewComponent } from './pos-report-view.component';
import { PosTerminalFacade } from './pos-terminal.facade';
import { PosXReport } from './pos-terminal.models';

/** Live X report of the open shift; computed locally and labelled as such when the API cannot be reached. */
@Component({
  selector: 'app-pos-x-report-modal',
  imports: [
    DatePipe,
    NzAlertModule,
    NzButtonModule,
    NzModalModule,
    NzSpinModule,
    PosReportViewComponent,
    TranslatePipe,
  ],
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'POSTERMINAL.UI.xreport.title' | translate"
      [nzFooter]="null"
      nzWidth="560px"
      nzWrapClassName="pos-print-wrap"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <nz-spin [nzSpinning]="loading()">
          @if (report(); as r) {
            @if (r.local) {
              <nz-alert
                nzType="warning"
                nzShowIcon
                [nzMessage]="'POSTERMINAL.UI.xreport.localNotice' | translate"
                data-testid="xreport-local"
              />
            }
            <p class="muted">
              {{ 'POSTERMINAL.UI.xreport.generatedAt' | translate }}
              {{ r.generated_at | date: 'medium' }}
            </p>
            <app-pos-report-view [report]="r" [currency]="facade.currency()" />
          }
          <div class="actions">
            <button nz-button type="button" (click)="load()">
              {{ 'POSTERMINAL.UI.xreport.refresh' | translate }}
            </button>
            <button nz-button type="button" (click)="print()">
              {{ 'POSTERMINAL.UI.report.print' | translate }}
            </button>
          </div>
        </nz-spin>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .actions {
      display: flex;
      justify-content: space-between;
      margin-top: 16px;
    }
    .muted {
      color: var(--text-muted, rgba(0, 0, 0, 0.55));
    }
  `,
})
export class PosXReportModalComponent {
  protected readonly facade = inject(PosTerminalFacade);

  readonly open = input(false);
  readonly closed = output<void>();

  protected readonly report = signal<PosXReport | null>(null);
  protected readonly loading = signal(false);

  private readonly loadOnOpen = effect(() => {
    if (this.open()) {
      void this.load();
    }
  });

  protected async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.report.set(await this.facade.xReport());
    } finally {
      this.loading.set(false);
    }
  }

  protected print(): void {
    window.print();
  }
}
