import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { TranslatePipe } from '@shared';
import {
  WsElementsComponent,
  WsNoticeComponent,
  WsResolutionComponent,
  WsTagComponent,
} from './ws-shared.components';
import { WsConsoleStore } from './ws.stores';
import { SIGNAL_ICON, signalColor } from './ws.util';

/** GS1 parser playground: paste or scan any GS1-128, DataMatrix or EPC string and see every application identifier. */
@Component({
  selector: 'app-ws-console-playground',
  imports: [
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    TranslatePipe,
    WsElementsComponent,
    WsNoticeComponent,
    WsResolutionComponent,
    WsTagComponent,
  ],
  styleUrl: './ws.scss',
  template: `
    <app-ws-notice [notice]="store.feedback()" (closed)="store.clearFeedback()"></app-ws-notice>

    <p class="hint">{{ 'WMSSCAN.UI.play.help' | translate }}</p>
    <div class="form-grid">
      <div class="field wide">
        <label for="ws-play-scan">{{ 'WMSSCAN.UI.play.input' | translate }}</label>
        <textarea
          id="ws-play-scan"
          nz-input
          rows="3"
          class="mono"
          autocomplete="off"
          spellcheck="false"
          [(ngModel)]="scan"
          [placeholder]="'WMSSCAN.UI.play.placeholder' | translate"
        ></textarea>
      </div>
      <div class="field">
        <label for="ws-play-warehouse">{{ 'WMSSCAN.UI.dev.warehouse' | translate }}</label>
        <nz-select nzId="ws-play-warehouse" nzAllowClear [(ngModel)]="warehouseId">
          @for (option of store.warehouses(); track option.id) {
            <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
      </div>
    </div>
    <div class="ws-actions">
      <button
        type="button"
        nz-button
        nzType="primary"
        [nzLoading]="store.loading()"
        [disabled]="scan().trim() === ''"
        (click)="run()"
      >
        <i class="fa-solid fa-microscope" aria-hidden="true"></i>
        {{ 'WMSSCAN.UI.play.decode' | translate }}
      </button>
      <button type="button" nz-button (click)="clear()">
        {{ 'WMSSCAN.UI.common.clear' | translate }}
      </button>
    </div>

    @if (store.playground(); as result) {
      <h3 style="margin-top: 24px">
        {{ 'WMSSCAN.UI.play.decoded' | translate }}
        <app-ws-tag
          [value]="result.feedback.feedback_signal"
          group="signal"
          [color]="color(result.feedback.feedback_signal)"
          [icon]="icon(result.feedback.feedback_signal)"
        ></app-ws-tag>
      </h3>
      <p>{{ result.feedback.message }}</p>
      <app-ws-elements [decoded]="result.decoded"></app-ws-elements>
      <h3>{{ 'WMSSCAN.UI.play.resolved' | translate }}</h3>
      <app-ws-resolution [resolution]="result.resolution"></app-ws-resolution>
    }
  `,
})
export class WsConsolePlaygroundComponent implements OnInit {
  protected readonly store = inject(WsConsoleStore);

  protected readonly scan = signal('');
  protected readonly warehouseId = signal<string | null>(null);

  ngOnInit(): void {
    void this.store.loadWarehouses();
  }

  protected color = signalColor;

  protected icon(signal: 'success' | 'warning' | 'error'): string {
    return SIGNAL_ICON[signal];
  }

  protected async run(): Promise<void> {
    const value = this.scan().trim();
    if (value !== '') {
      await this.store.decodeAndResolve(value, this.warehouseId() ?? undefined);
    }
  }

  protected clear(): void {
    this.scan.set('');
    this.store.clearPlayground();
  }
}
