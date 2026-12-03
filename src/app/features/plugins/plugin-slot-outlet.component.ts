import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { I18nService, PlgSlotPlugin, PlgWidget } from '@core';
import { TranslatePipe } from '@shared';
import { PluginSlotStore } from './plugins.stores';
import { pluginText } from './plugins.util';

/**
 * A place of the web client where the installed and enabled plugins of the company show their widgets. The plugins send data (`kpi`, `table`, `text` with
 * plugin localization keys), never markup or script, and this outlet renders it with its own templates: a plugin cannot inject anything into the page. It is an
 * error boundary: a plugin that failed shows a warning in its own card, a slot that cannot be read shows nothing, and the page around it keeps working.
 *
 * Usage: `<app-plugin-slot-outlet slot="dashboard.widgets" />`.
 */
@Component({
  selector: 'app-plugin-slot-outlet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, NzCardModule, NzStatisticModule, NzTableModule, TranslatePipe],
  providers: [PluginSlotStore],
  template: `
    @for (entry of store.plugins(); track entry.plugin_id) {
      <section class="entry" [attr.data-test]="'slot-plugin-' + entry.plugin_id">
        @if (entry.available) {
          @for (widget of entry.widgets; track widget.id) {
            <nz-card
              class="widget"
              [attr.data-test]="'widget-' + widget.id"
              [nzTitle]="label(entry, widget.title_key)"
            >
              @switch (widget.type) {
                @case ('kpi') {
                  <nz-statistic [nzValue]="widget.value ?? ''" [nzSuffix]="widget.unit ?? ''" />
                }
                @case ('table') {
                  <nz-table
                    nzSize="small"
                    [nzData]="widget.rows ?? []"
                    [nzShowPagination]="false"
                    [nzFrontPagination]="false"
                  >
                    <thead>
                      <tr>
                        @for (column of widget.columns ?? []; track column.key) {
                          <th>{{ label(entry, column.label_key) }}</th>
                        }
                      </tr>
                    </thead>
                    <tbody>
                      @for (row of widget.rows ?? []; track $index) {
                        <tr>
                          @for (column of widget.columns ?? []; track column.key) {
                            <td>{{ row[column.key] }}</td>
                          }
                        </tr>
                      }
                    </tbody>
                  </nz-table>
                }
                @case ('text') {
                  <p>{{ body(entry, widget) }}</p>
                }
              }
            </nz-card>
          }
        } @else {
          <nz-alert
            data-test="plugin-unavailable"
            nzType="warning"
            nzShowIcon
            [nzMessage]="'PLUGINS.SLOT.unavailable' | translate: { name: entry.name }"
          />
        }
      </section>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 16px;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    }

    .entry {
      display: contents;
    }
  `,
})
export class PluginSlotOutletComponent {
  protected readonly store = inject(PluginSlotStore);
  private readonly i18n = inject(I18nService);

  /** The UI slot to fill, for example `dashboard.widgets`. */
  readonly slot = input.required<string>();

  constructor() {
    effect(() => {
      const slot = this.slot();
      untracked(() => void this.store.load(slot));
    });
  }

  /** A text of the plugin bundle; a key the plugin did not translate shows as its local key. */
  protected label(entry: PlgSlotPlugin, key: string): string {
    const full = pluginText(entry.i18n_prefix, key);
    const text = this.i18n.translate(full);

    return text === full ? key : text;
  }

  protected body(entry: PlgSlotPlugin, widget: PlgWidget): string {
    return widget.text_key ? this.label(entry, widget.text_key) : '';
  }
}
