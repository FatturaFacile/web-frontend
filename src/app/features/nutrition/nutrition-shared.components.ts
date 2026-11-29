import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  model,
  Pipe,
  PipeTransform,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { firstValueFrom } from 'rxjs';
import type { ECharts, EChartsCoreOption } from 'echarts/core';
import {
  ContactResource,
  contactDisplayName,
  CrmApiService,
  I18nService,
  NutritionApiService,
} from '@core';
import { TranslatePipe } from '@shared';
import { errorText, foodSlug, NuFeedback } from './nutrition.util';

/** Label of a reference food: the dictionary text `NUTRITION.FOOD.<slug>`, the stored (English) name when the dictionary has none. */
@Pipe({ name: 'foodName', pure: false })
export class NutritionFoodNamePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(name: string | null | undefined): string {
    if (!name) {
      return '';
    }
    const key = `NUTRITION.FOOD.${foodSlug(name)}`;
    const text = this.i18n.translate(key);
    return text === key ? name : text;
  }
}

/** Success or refusal of a write: the refusal is the dictionary text of the API code (`NUTRITION.ERR.<code>`). */
@Component({
  selector: 'app-nutrition-feedback',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule],
  template: `
    @if (feedback(); as item) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        [nzType]="item.type"
        [nzMessage]="text(item)"
      ></nz-alert>
    }
  `,
  styles: [':host{display:block}.feedback{margin-bottom:16px}'],
})
export class NutritionFeedbackComponent {
  private readonly i18n = inject(I18nService);

  readonly feedback = input<NuFeedback | null>(null);

  protected text(item: NuFeedback): string {
    return item.type === 'success'
      ? this.i18n.translate(item.key)
      : errorText(item.outcome, (key, params) => this.i18n.translate(key, params));
  }
}

/** Contact picker (server side search over the CRM contacts): the billed party of a patient is a contact. */
@Component({
  selector: 'app-nutrition-contact-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzSelectModule],
  template: `
    <nz-select
      nzShowSearch
      nzServerSearch
      nzAllowClear
      class="contact-select"
      [nzId]="inputId()"
      [ngModel]="value()"
      (ngModelChange)="value.set($event ?? null)"
      (nzOnSearch)="search($event)"
    >
      @for (contact of contacts(); track contact.id) {
        <nz-option [nzValue]="contact.id" [nzLabel]="label(contact)"></nz-option>
      }
    </nz-select>
  `,
  styles: ['.contact-select{width:100%;min-width:220px}'],
})
export class NutritionContactSelectComponent {
  private readonly api = inject(CrmApiService);

  readonly value = model<string | null>(null);
  readonly inputId = input<string>('nu-contact');

  protected readonly contacts = signal<ContactResource[]>([]);

  constructor() {
    void this.search('');
  }

  protected label(contact: ContactResource): string {
    return contactDisplayName(contact);
  }

  protected async search(term: string): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.getContacts({ search: term, per_page: 20 }));
      this.contacts.set(page.data);
    } catch {
      this.contacts.set([]);
    }
  }
}

/**
 * A photo of a diary entry. The endpoint needs the credentials of the session, so the image is fetched as a blob and shown through an object URL, which
 * is revoked when the photo goes away.
 */
@Component({
  selector: 'app-nutrition-photo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzSpinModule, TranslatePipe],
  template: `
    @if (failed()) {
      <span class="hint" data-test="photo-failed">{{
        'NUTRITION.DIARY.photoFailed' | translate
      }}</span>
    } @else if (url(); as source) {
      <img [src]="source" [alt]="alt()" class="photo" data-test="photo" />
    } @else {
      <nz-spin nzSimple></nz-spin>
    }
  `,
  styles: [
    ':host{display:inline-block}.photo{display:block;max-width:100%;max-height:100%;object-fit:cover;border-radius:4px}.hint{font-size:12px;opacity:.75}',
  ],
})
export class NutritionPhotoComponent {
  private readonly api = inject(NutritionApiService);

  readonly entryId = input.required<string>();
  readonly index = input<number>(0);
  /** Patient app endpoint instead of the practitioner one. */
  readonly patient = input<boolean>(false);
  readonly alt = input<string>('');

  protected readonly url = signal<string | null>(null);
  protected readonly failed = signal(false);

  private objectUrl: string | null = null;
  private destroyed = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.revoke();
    });

    effect(() => {
      void this.load(this.entryId(), this.index(), this.patient());
    });
  }

  private async load(id: string, index: number, patient: boolean): Promise<void> {
    this.revoke();
    this.url.set(null);
    this.failed.set(false);
    try {
      const blob = await firstValueFrom(
        patient ? this.api.getPatientPhoto(id, index) : this.api.getDiaryPhoto(id, index),
      );
      if (this.destroyed) {
        return;
      }
      this.objectUrl = URL.createObjectURL(blob);
      this.url.set(this.objectUrl);
    } catch {
      this.failed.set(true);
    }
  }

  private revoke(): void {
    if (this.objectUrl !== null) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }
}

let echartsLoaded: Promise<typeof import('echarts/core')> | null = null;

/** Registers only the chart types the trends use; ECharts is loaded when the first chart is shown. */
function loadEcharts(): Promise<typeof import('echarts/core')> {
  echartsLoaded ??= (async () => {
    const [core, charts, components, renderers] = await Promise.all([
      import('echarts/core'),
      import('echarts/charts'),
      import('echarts/components'),
      import('echarts/renderers'),
    ]);
    core.use([
      charts.LineChart,
      components.GridComponent,
      components.TooltipComponent,
      components.LegendComponent,
      renderers.CanvasRenderer,
    ]);

    return core;
  })();

  return echartsLoaded;
}

/** Draws an ECharts option, following the text colour of the theme (light or dark) and the size of the container. */
@Component({
  selector: 'app-nutrition-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div
    #host
    class="chart"
    role="img"
    [attr.aria-label]="label()"
    [attr.data-test]="testId()"
  ></div>`,
  styles: [':host{display:block}.chart{width:100%;height:var(--nutrition-chart-height,300px)}'],
})
export class NutritionChartComponent {
  readonly option = input.required<EChartsCoreOption | null>();
  /** Accessible description of the chart. */
  readonly label = input<string>('');
  readonly testId = input<string>('nutrition-chart');

  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  private instance: ECharts | null = null;
  private observer: ResizeObserver | null = null;
  private disposed = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.disposed = true;
      this.observer?.disconnect();
      this.instance?.dispose();
    });

    effect(() => {
      const option = this.option();
      const element = this.host().nativeElement;

      if (option === null) {
        this.instance?.clear();
        return;
      }

      void this.draw(element, option);
    });
  }

  private async draw(element: HTMLElement, option: EChartsCoreOption): Promise<void> {
    const echarts = await loadEcharts();
    if (this.disposed) {
      return;
    }

    if (this.instance === null) {
      this.instance = echarts.init(element);
      if (typeof ResizeObserver !== 'undefined') {
        this.observer = new ResizeObserver(() => this.instance?.resize());
        this.observer.observe(element);
      }
    }

    const color = getComputedStyle(element).color || '#595959';
    this.instance.setOption(
      {
        ...option,
        textStyle: { color },
        legend: { ...(option as { legend?: object }).legend, textStyle: { color } },
      },
      true,
    );
    this.instance.resize();
  }
}
