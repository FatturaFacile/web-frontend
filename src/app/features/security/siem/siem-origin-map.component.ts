import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { SiemOrigin } from '../../../core/models/siem.model';
import { countryFlag, projectPoint } from './siem.util';

const WIDTH = 720;
const HEIGHT = 360;

interface PlottedOrigin {
  origin: SiemOrigin;
  x: number;
  y: number;
  radius: number;
  label: string;
}

/**
 * Geographic breakdown of the sign-ins of the last 24 hours: an equirectangular plot with a dot per origin (red for the origins of an
 * impossible travel) and the list of the same origins, so the information never depends on the picture alone.
 */
@Component({
  selector: 'app-siem-origin-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzEmptyModule, NzTagModule, TranslatePipe],
  styleUrl: './siem.scss',
  template: `
    @if (plotted().length === 0 && origins().length === 0) {
      <nz-empty [nzNotFoundContent]="'SIEM.MAP.EMPTY' | translate"></nz-empty>
    } @else {
      <svg
        class="origin-map"
        [attr.viewBox]="'0 0 ' + width + ' ' + height"
        role="img"
        [attr.aria-label]="'SIEM.MAP.TITLE' | translate"
        data-test="origin-map"
      >
        <rect x="0" y="0" [attr.width]="width" [attr.height]="height" class="map-sea" />
        @for (lon of meridians; track lon) {
          <line [attr.x1]="lon" y1="0" [attr.x2]="lon" [attr.y2]="height" class="map-grid" />
        }
        @for (lat of parallels; track lat) {
          <line x1="0" [attr.y1]="lat" [attr.x2]="width" [attr.y2]="lat" class="map-grid" />
        }
        @for (point of plotted(); track point.label) {
          <circle
            [attr.cx]="point.x"
            [attr.cy]="point.y"
            [attr.r]="point.radius"
            [class.map-dot-anomalous]="point.origin.anomalous"
            class="map-dot"
            [attr.data-test]="'origin-dot-' + point.label"
          >
            <title>{{ point.label }} · {{ point.origin.logins }}</title>
          </circle>
        }
      </svg>

      <ul class="origin-list">
        @for (origin of origins(); track $index) {
          <li [attr.data-test]="'origin-row-' + $index">
            <span class="origin-name">
              {{ flag(origin.country_code) }} {{ origin.city ?? '—' }}, {{ origin.country_code }}
            </span>
            <span class="origin-count">{{ origin.logins }}</span>
            @if (origin.anomalous) {
              <nz-tag nzColor="red">{{ 'SIEM.MAP.ANOMALOUS' | translate }}</nz-tag>
            }
          </li>
        }
      </ul>
    }
  `,
})
export class SiemOriginMapComponent {
  readonly origins = input<readonly SiemOrigin[]>([]);

  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;
  protected readonly meridians = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(
    (step) => (step * WIDTH) / 12,
  );
  protected readonly parallels = [0, 1, 2, 3, 4, 5, 6].map((step) => (step * HEIGHT) / 6);

  /** Only the origins that have coordinates can be placed on the plot. */
  protected readonly plotted = computed<PlottedOrigin[]>(() =>
    this.origins()
      .filter((origin) => origin.latitude !== null && origin.longitude !== null)
      .map((origin) => {
        const { x, y } = projectPoint(
          origin.latitude as number,
          origin.longitude as number,
          WIDTH,
          HEIGHT,
        );
        return {
          origin,
          x,
          y,
          radius: 4 + Math.min(10, Math.sqrt(origin.logins)),
          label: `${origin.city ?? origin.country_code ?? '?'}`,
        };
      }),
  );

  protected flag(code: string | null): string {
    return countryFlag(code);
  }
}
