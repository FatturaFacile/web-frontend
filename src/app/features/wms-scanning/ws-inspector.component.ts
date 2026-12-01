import { Component, DestroyRef, inject, signal } from '@angular/core';
import { WsResolveResult, WsSignal } from '@core';
import { TranslatePipe } from '@shared';
import { KeyboardWedgeService } from './keyboard-wedge.service';
import { handleScansInOrder } from './ws-mode.util';
import { WsElementsComponent, WsResolutionComponent, WsTagComponent } from './ws-shared.components';
import { WsScanActions } from './ws.actions';
import { signalColor, SIGNAL_ICON } from './ws.util';

interface InspectedScan {
  scan: string;
  signal: WsSignal;
  entity: string;
}

/** Inspector: scan anything and see the GS1 application identifiers and the records the code names, without posting a thing. */
@Component({
  selector: 'app-ws-inspector',
  imports: [TranslatePipe, WsElementsComponent, WsResolutionComponent, WsTagComponent],
  styleUrl: './ws.scss',
  template: `
    <section aria-live="polite">
      @if (result(); as current) {
        <div class="ws-panel">
          <h3 style="margin-top: 0">{{ 'WMSSCAN.UI.insp.decoded' | translate }}</h3>
          <p class="mono">{{ current.decoded.raw }}</p>
          <app-ws-elements [decoded]="current.decoded"></app-ws-elements>
        </div>
        <h3>{{ 'WMSSCAN.UI.insp.resolved' | translate }}</h3>
        <app-ws-resolution [resolution]="current.resolution"></app-ws-resolution>
      } @else {
        <div class="ws-panel">
          <p style="font-size: 18px; margin: 0">
            <i class="fa-solid fa-barcode" aria-hidden="true"></i>
            {{ 'WMSSCAN.UI.insp.prompt' | translate }}
          </p>
        </div>
      }

      @if (history().length > 0) {
        <h3>{{ 'WMSSCAN.UI.insp.recent' | translate }}</h3>
        <ul class="ws-feed">
          @for (entry of history(); track $index) {
            <li>
              <app-ws-tag
                [value]="entry.signal"
                group="signal"
                [color]="color(entry.signal)"
                [icon]="icon(entry.signal)"
              ></app-ws-tag>
              <span class="mono">{{ entry.scan }}</span>
              <span class="hint">{{ entry.entity }}</span>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class WsInspectorComponent {
  private readonly actions = inject(WsScanActions);

  protected readonly result = signal<WsResolveResult | null>(null);
  protected readonly history = signal<InspectedScan[]>([]);

  constructor() {
    handleScansInOrder(inject(KeyboardWedgeService), inject(DestroyRef), (input) =>
      this.inspect(input.value),
    );
  }

  protected color(signal: WsSignal): string {
    return signalColor(signal);
  }

  protected icon(signal: WsSignal): string {
    return SIGNAL_ICON[signal];
  }

  private async inspect(scan: string): Promise<void> {
    const response = await this.actions.resolveScan(scan);
    if (response === null) {
      return;
    }
    this.result.set(response);
    this.history.update((entries) =>
      [
        {
          scan,
          signal: response.feedback.feedback_signal,
          entity:
            response.resolution.item?.sku ?? response.resolution.bin?.code ?? response.decoded.kind,
        },
        ...entries,
      ].slice(0, 12),
    );
  }
}
