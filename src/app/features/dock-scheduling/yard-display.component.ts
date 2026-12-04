import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { TranslatePipe } from '@shared';
import { YardDisplayStore } from './dock-scheduling.stores';
import { timeOf } from './dock-scheduling.util';

/** Refresh period of the display in milliseconds. */
export const YARD_DISPLAY_POLL_MS = 10_000;

/**
 * Full-screen LED / TV display of the gatehouse: the plate of every truck called to a dock and the number of the dock, refreshed on its own.
 * The route is rendered without the application shell (`data.publicPage`) but behind the login of the gatehouse terminal.
 */
@Component({
  selector: 'app-yard-display',
  imports: [NzButtonModule, TranslatePipe],
  providers: [YardDisplayStore],
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      background: #05070a;
      color: #f5f7fa;
      padding: 24px 32px;
      font-family: inherit;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      border-bottom: 2px solid #1f2933;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    h1 {
      margin: 0;
      font-size: clamp(28px, 4vw, 56px);
      letter-spacing: 1px;
      color: #f5f7fa;
    }
    .clock {
      font-size: clamp(28px, 4vw, 56px);
      font-variant-numeric: tabular-nums;
      color: #ffd666;
    }
    .calls {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 12px;
    }
    .call {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 24px;
      padding: 16px 24px;
      border-radius: 10px;
      background: #0f1720;
      border-left: 12px solid #52c41a;
      font-size: clamp(32px, 5vw, 84px);
      font-weight: 700;
    }
    .call.fresh {
      border-left-color: #ffd666;
      animation: pulse 1.5s ease-in-out infinite;
    }
    .plate {
      letter-spacing: 4px;
      font-variant-numeric: tabular-nums;
    }
    .arrow {
      color: #8c9aa8;
    }
    .dock {
      text-align: right;
      color: #95de64;
    }
    .empty,
    .stale {
      font-size: clamp(20px, 2.5vw, 36px);
      color: #8c9aa8;
    }
    .stale {
      color: #ff7875;
    }
    .controls {
      margin-top: 24px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
    @keyframes pulse {
      50% {
        background: #1a2735;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .call.fresh {
        animation: none;
      }
    }
  `,
  template: `
    <header>
      <h1>{{ 'DOCK_SCHEDULING.UI.display_title' | translate }}</h1>
      <div class="clock" data-test="clock" aria-live="off">{{ clock() }}</div>
    </header>

    @if (store.failed()) {
      <p class="stale" data-test="stale" role="alert">
        {{ 'DOCK_SCHEDULING.UI.display_stale' | translate }}
      </p>
    }

    <ul class="calls" data-test="calls" aria-live="polite">
      @for (call of store.calls(); track call.appointment_id; let first = $first) {
        <li class="call" data-test="call" [class.fresh]="first">
          <span class="plate">{{ call.tractor_plate ?? call.trailer_plate ?? '' }}</span>
          <span class="arrow" aria-hidden="true">&rarr;</span>
          <span class="dock">
            <span class="sr-only">{{ 'DOCK_SCHEDULING.UI.dock' | translate }}</span>
            {{ call.dock_code ?? call.dock_name ?? '' }}
          </span>
        </li>
      } @empty {
        <li class="empty" data-test="empty">
          {{ 'DOCK_SCHEDULING.UI.display_empty' | translate }}
        </li>
      }
    </ul>

    <div class="controls">
      <button nz-button type="button" data-test="fullscreen" (click)="toggleFullscreen()">
        {{ 'DOCK_SCHEDULING.UI.fullscreen' | translate }}
      </button>
    </div>
  `,
})
export class YardDisplayComponent implements OnInit {
  protected readonly store = inject(YardDisplayStore);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly clock = signal(this.now());

  ngOnInit(): void {
    void this.store.load();
    const poll = setInterval(() => void this.store.load(), YARD_DISPLAY_POLL_MS);
    const tick = setInterval(() => this.clock.set(this.now()), 1000);
    this.destroyRef.onDestroy(() => {
      clearInterval(poll);
      clearInterval(tick);
    });
  }

  protected async toggleFullscreen(): Promise<void> {
    if (typeof document === 'undefined') {
      return;
    }
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // The browser refused full screen: the page stays as it is.
    }
  }

  private now(): string {
    const date = new Date();
    return (
      timeOf(
        `T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`,
      ) + `:${String(date.getSeconds()).padStart(2, '0')}`
    );
  }
}
