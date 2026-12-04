import { Component, computed, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { WTS_DAMAGE_TYPES, WTS_DAMAGE_ZONES, WtsDamageMark } from '@core';
import { TranslatePipe } from '@shared';
import {
  damageZoneKey,
  marksPerZone,
  markerFromPointer,
  markerToSvg,
  SILHOUETTE_VIEWBOX,
  T,
  zoneAt,
} from './workshop-tire-shop.util';

/**
 * Walk-around check of the intake: a 2D top view of the car (front at the top). A click on the outline drops a damage marker with its body zone;
 * every marker has a type and the photos of the damage (links to the pictures taken at the counter). The marks go to the work order as
 * `walkaround_damage` (x and y in percent of the silhouette).
 */
@Component({
  selector: 'app-wts-damage-map',
  imports: [FormsModule, NzButtonModule, NzInputModule, NzSelectModule, NzTagModule, TranslatePipe],
  styleUrl: './workshop-tire-shop.scss',
  template: `
    <section class="damage" data-test="damage-map">
      <h4>{{ T + '.damage.title' | translate }}</h4>
      <p class="hint">{{ T + '.damage.hint' | translate }}</p>
      <div class="damage-layout">
        <svg
          class="silhouette"
          role="button"
          tabindex="0"
          [attr.aria-label]="T + '.damage.add' | translate"
          [attr.viewBox]="'0 0 ' + box.width + ' ' + box.height"
          data-test="silhouette"
          (click)="drop($event)"
          (keydown.enter)="dropAt(50, 50)"
          (keydown.space)="dropAt(50, 50); $event.preventDefault()"
        >
          <rect class="car-body" x="14" y="8" width="72" height="184" rx="26" />
          <rect class="car-glass" x="24" y="48" width="52" height="30" rx="8" />
          <rect class="car-glass" x="24" y="124" width="52" height="26" rx="8" />
          <rect class="car-roof" x="28" y="80" width="44" height="42" rx="6" />
          <rect class="car-wheel" x="6" y="36" width="9" height="26" rx="3" />
          <rect class="car-wheel" x="85" y="36" width="9" height="26" rx="3" />
          <rect class="car-wheel" x="6" y="140" width="9" height="26" rx="3" />
          <rect class="car-wheel" x="85" y="140" width="9" height="26" rx="3" />
          @for (mark of marks(); track $index) {
            <circle
              class="damage-marker"
              r="4.5"
              [class.selected]="$index === selected()"
              [attr.cx]="svg(mark).cx"
              [attr.cy]="svg(mark).cy"
              [attr.data-test]="'marker-' + $index"
              (click)="select($index, $event)"
            />
          }
        </svg>

        <div class="damage-panel">
          @if (!readonly()) {
            <button nz-button type="button" data-test="damage-add" (click)="dropAt(50, 50)">
              {{ T + '.damage.add' | translate }}
            </button>
          }
          @if (selectedMark(); as mark) {
            <div class="form-grid" data-test="damage-editor">
              <label class="field">
                <span>{{ T + '.damage.zone' | translate }}</span>
                <nz-select
                  [ngModel]="mark.zone"
                  (ngModelChange)="patch({ zone: $event })"
                  data-test="damage-zone"
                >
                  @for (zone of zones; track zone) {
                    <nz-option [nzValue]="zone" [nzLabel]="zoneKey(zone) | translate"></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field">
                <span>{{ T + '.damage.type' | translate }}</span>
                <nz-select
                  [ngModel]="mark.type"
                  (ngModelChange)="patch({ type: $event })"
                  data-test="damage-type"
                >
                  @for (type of types; track type) {
                    <nz-option
                      [nzValue]="type"
                      [nzLabel]="T + '.damage.' + type | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <div class="field wide">
                <span>{{ T + '.damage.photos' | translate }}</span>
                @for (url of mark.photo_urls; track $index) {
                  <div class="photo-row">
                    <a [href]="url" target="_blank" rel="noopener noreferrer">{{ url }}</a>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      (click)="removePhoto($index)"
                    >
                      {{ T + '.btn.delete' | translate }}
                    </button>
                  </div>
                }
                <div class="photo-row">
                  <input
                    nz-input
                    type="url"
                    data-test="photo-url"
                    [ngModel]="photo()"
                    (ngModelChange)="photo.set($event)"
                    (keyup.enter)="addPhoto()"
                  />
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="photo-add"
                    [disabled]="!photoValid()"
                    (click)="addPhoto()"
                  >
                    {{ T + '.btn.add' | translate }}
                  </button>
                </div>
              </div>
              <div class="wide">
                <button
                  nz-button
                  nzDanger
                  type="button"
                  data-test="damage-remove"
                  (click)="remove()"
                >
                  {{ T + '.btn.delete' | translate }}
                </button>
              </div>
            </div>
          }
          <div class="damage-summary" data-test="damage-summary">
            @for (row of summary(); track row.zone) {
              <nz-tag>{{ zoneKey(row.zone) | translate }}: {{ row.count }}</nz-tag>
            }
          </div>
        </div>
      </div>
    </section>
  `,
})
export class WtsDamageMapComponent {
  readonly marks = model<WtsDamageMark[]>([]);
  readonly readonly = input<boolean>(false);

  protected readonly T = T;
  protected readonly box = SILHOUETTE_VIEWBOX;
  protected readonly zones = WTS_DAMAGE_ZONES;
  protected readonly types = WTS_DAMAGE_TYPES;
  protected readonly selected = signal<number | null>(null);
  protected readonly photo = signal('');

  protected readonly selectedMark = computed(() => {
    const index = this.selected();
    return index === null ? null : (this.marks()[index] ?? null);
  });
  protected readonly summary = computed(() => marksPerZone(this.marks()));
  protected readonly photoValid = computed(
    () => /^https?:\/\/\S+$/i.test(this.photo().trim()) && this.photo().trim().length <= 500,
  );

  protected svg(mark: WtsDamageMark): { cx: number; cy: number } {
    return markerToSvg(mark);
  }

  protected zoneKey(zone: string): string {
    return damageZoneKey(zone);
  }

  /** A click on the outline drops a marker where the pointer is. */
  protected drop(event: MouseEvent): void {
    if (this.readonly()) {
      return;
    }
    const target = event.currentTarget as SVGElement;
    const point = markerFromPointer(event.clientX, event.clientY, target.getBoundingClientRect());
    this.dropAt(point.x, point.y);
  }

  /** Adds a marker at a position in percent of the silhouette and selects it. */
  dropAt(x: number, y: number): void {
    const mark: WtsDamageMark = { zone: zoneAt(x, y), x, y, type: 'scratch', photo_urls: [] };
    this.marks.update((list) => [...list, mark]);
    this.selected.set(this.marks().length - 1);
  }

  protected select(index: number, event: MouseEvent): void {
    event.stopPropagation();
    this.selected.set(index);
  }

  protected patch(change: Partial<WtsDamageMark>): void {
    const index = this.selected();
    if (index === null || this.readonly()) {
      return;
    }
    this.marks.update((list) =>
      list.map((mark, at) => (at === index ? { ...mark, ...change } : mark)),
    );
  }

  protected addPhoto(): void {
    const mark = this.selectedMark();
    if (!mark || !this.photoValid() || mark.photo_urls.length >= 10) {
      return;
    }
    this.patch({ photo_urls: [...mark.photo_urls, this.photo().trim()] });
    this.photo.set('');
  }

  protected removePhoto(index: number): void {
    const mark = this.selectedMark();
    if (mark) {
      this.patch({ photo_urls: mark.photo_urls.filter((_, at) => at !== index) });
    }
  }

  protected remove(): void {
    const index = this.selected();
    if (index === null || this.readonly()) {
      return;
    }
    this.marks.update((list) => list.filter((_, at) => at !== index));
    this.selected.set(null);
  }
}
