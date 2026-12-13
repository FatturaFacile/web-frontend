import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslationInspectorService } from '@core/i18n/customizer/translation-inspector.service';
import { TranslatePipe } from '@shared/pipes/translate.pipe';

/**
 * The visual-editor chrome: a floating pill that turns the inspection mode on and off (Alt + Shift + I does the same) and, in
 * inspection mode, the outline of the hovered element with its translation key and its status. Everything here carries
 * `data-translation-editor`, so the inspector never treats the chrome itself as an editable text.
 */
@Component({
  selector: 'app-translation-inspector-overlay',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe],
  styles: `
    .pill {
      position: fixed;
      right: 16px;
      bottom: 16px;
      z-index: 1050;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid var(--border-color, #d9d9d9);
      background: var(--bg-card, #fff);
      color: var(--text-primary, inherit);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
      font-size: 12px;
    }
    .pill button {
      border: 0;
      background: transparent;
      cursor: pointer;
      color: inherit;
      font: inherit;
    }
    .pill.on {
      border-color: var(--ant-color-primary, #1677ff);
    }
    .outline {
      position: fixed;
      z-index: 1049;
      pointer-events: none;
      border: 2px solid var(--ant-color-primary, #1677ff);
      background: rgba(22, 119, 255, 0.08);
      border-radius: 2px;
    }
    .outline.overridden {
      border-color: var(--ant-color-warning, #faad14);
      background: rgba(250, 173, 20, 0.1);
    }
    .outline.protected {
      border-color: var(--ant-color-error, #ff4d4f);
      background: rgba(255, 77, 79, 0.08);
    }
    .badge {
      position: absolute;
      left: -2px;
      bottom: 100%;
      max-width: 420px;
      padding: 2px 6px;
      font-size: 11px;
      line-height: 16px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      color: #fff;
      background: var(--ant-color-primary, #1677ff);
    }
    .overridden .badge {
      background: var(--ant-color-warning, #faad14);
    }
    .protected .badge {
      background: var(--ant-color-error, #ff4d4f);
    }
  `,
  template: `
    @if (inspector.canEdit()) {
      <div class="pill" data-translation-editor [class.on]="inspector.active()">
        <button
          type="button"
          [attr.aria-pressed]="inspector.active()"
          [title]="'I18N_CUSTOMIZER.INSPECTOR.TOGGLE' | translate"
          (click)="inspector.toggle()"
        >
          {{
            (inspector.active()
              ? 'I18N_CUSTOMIZER.INSPECTOR.DISABLE'
              : 'I18N_CUSTOMIZER.INSPECTOR.ENABLE'
            ) | translate
          }}
        </button>
        @if (inspector.active()) {
          <span>{{ 'I18N_CUSTOMIZER.INSPECTOR.ACTIVE_HINT' | translate }}</span>
          <a routerLink="/settings/terminology" (click)="inspector.deactivate()">{{
            'I18N_CUSTOMIZER.INSPECTOR.OPEN_ADMIN' | translate
          }}</a>
        }
      </div>
    }
    @if (inspector.active()) {
      @if (box(); as target) {
        <div
          class="outline"
          data-translation-editor
          [class.overridden]="target.status === 'overridden'"
          [class.protected]="target.status === 'protected'"
          [style.top.px]="target.rect.top"
          [style.left.px]="target.rect.left"
          [style.width.px]="target.rect.width"
          [style.height.px]="target.rect.height"
        >
          <span class="badge"
            >{{ target.key }} · {{ statusLabelKey(target.status) | translate }}</span
          >
        </div>
      }
    }
  `,
})
export class TranslationInspectorOverlayComponent {
  readonly inspector = inject(TranslationInspectorService);

  readonly box = computed(() => this.inspector.hovered());

  statusLabelKey(status: 'default' | 'overridden' | 'protected'): string {
    switch (status) {
      case 'overridden':
        return 'I18N_CUSTOMIZER.INSPECTOR.STATUS_OVERRIDDEN';
      case 'protected':
        return 'I18N_CUSTOMIZER.INSPECTOR.STATUS_PROTECTED';
      default:
        return 'I18N_CUSTOMIZER.INSPECTOR.STATUS_DEFAULT';
    }
  }
}
