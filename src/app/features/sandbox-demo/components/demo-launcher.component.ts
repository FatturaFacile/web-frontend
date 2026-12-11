import { Component, computed, effect, inject, OnDestroy, signal, untracked } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSkeletonModule } from 'ng-zorro-antd/skeleton';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService } from '@core/i18n/i18n.service';
import { DemoBlueprint } from '../models/sandbox-demo.models';
import { badgeColor } from '../sandbox-demo.util';
import { SandboxDemoStore } from '../store/sandbox-demo.store';

/**
 * "Live demo" entry of the login screen: a button that opens a drawer with the demos of the catalog (CH, IT, holding).
 * One click provisions the environment, shows its progress and signs the visitor in. Every text comes from the API.
 */
@Component({
  selector: 'app-demo-launcher',
  imports: [NzAlertModule, NzButtonModule, NzCardModule, NzDrawerModule, NzProgressModule, NzSkeletonModule, NzTagModule],
  template: `
    @if (demo.catalogLoading() && !demo.catalog()) {
      <nz-skeleton [nzActive]="true" [nzTitle]="false" [nzParagraph]="{ rows: 1 }" data-testid="demo-launcher-skeleton" />
    } @else if (demo.catalog() && demo.t('launcher.open_button') !== '') {
      <button
        nz-button
        nzBlock
        nzSize="large"
        nzType="dashed"
        type="button"
        (click)="open()"
        data-testid="demo-launcher-open"
      >
        <i class="fa-solid fa-rocket" aria-hidden="true"></i>
        {{ demo.t('launcher.open_button') }}
      </button>

      <nz-drawer
        [nzVisible]="opened()"
        [nzWidth]="drawerWidth"
        [nzTitle]="demo.t('launcher.title')"
        [nzMaskClosable]="!demo.launching()"
        [nzKeyboard]="!demo.launching()"
        (nzOnClose)="close()"
      >
        <ng-container *nzDrawerContent>
          @switch (view()) {
            @case ('progress') {
              <section class="launcher-progress" aria-live="polite" data-testid="demo-launcher-progress">
                <h3>{{ demo.t('launcher.loading_title') }}</h3>
                <nz-progress [nzPercent]="demo.progressPercent()" nzStatus="active" />
                <p class="launcher-step" data-testid="demo-launcher-step">{{ stepLabel() }}</p>
              </section>
            }
            @case ('failed') {
              <section data-testid="demo-launcher-failed">
                <nz-alert
                  nzType="error"
                  nzShowIcon
                  [nzMessage]="demo.t('launcher.error_title')"
                  [nzDescription]="failureText() || null"
                />
                <div class="launcher-actions">
                  <button nz-button nzType="primary" type="button" (click)="retry()" data-testid="demo-launcher-retry">
                    {{ demo.t('launcher.error_retry') }}
                  </button>
                  <button nz-button type="button" (click)="close()">{{ demo.t('launcher.close') }}</button>
                </div>
              </section>
            }
            @default {
              <p class="launcher-subtitle">{{ demo.t('launcher.subtitle') }}</p>
              <div class="launcher-cards">
                @for (blueprint of demo.blueprints(); track blueprint.code) {
                  <nz-card [nzTitle]="titleTpl" class="launcher-card" [attr.data-testid]="'demo-card-' + blueprint.code">
                    <ng-template #titleTpl>
                      <nz-tag [nzColor]="color(blueprint)">{{ demo.t('banner.badge.' + blueprint.badge_code) }}</nz-tag>
                      {{ blueprint.title }}
                    </ng-template>
                    <p>{{ blueprint.description }}</p>
                    <p class="launcher-company">
                      <strong>{{ blueprint.company.name }}</strong>
                      @if (blueprint.company.city) {
                        <span>· {{ blueprint.company.city }}</span>
                      }
                    </p>
                    @if (blueprint.personas.length > 0) {
                      <p class="launcher-personas">
                        @for (persona of blueprint.personas; track persona.code) {
                          <nz-tag [attr.title]="persona.description">{{ persona.label }}</nz-tag>
                        }
                      </p>
                      <p class="launcher-hint">
                        {{ demo.t('launcher.persona_hint', { persona: blueprint.personas[0].label }) }}
                      </p>
                    }
                    <p class="launcher-hint">{{ demo.t('launcher.duration_hint', { hours: demo.ttlHours() }) }}</p>
                    <button
                      nz-button
                      nzType="primary"
                      nzBlock
                      type="button"
                      (click)="launch(blueprint)"
                      [attr.data-testid]="'demo-launch-' + blueprint.code"
                    >
                      {{ demo.t('launcher.card_cta') }}
                    </button>
                  </nz-card>
                }
              </div>
              <p class="launcher-disclaimer">{{ demo.t('launcher.disclaimer') }}</p>
            }
          }
        </ng-container>
      </nz-drawer>
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .launcher-cards {
        display: grid;
        gap: 16px;
      }
      .launcher-hint,
      .launcher-disclaimer {
        opacity: 0.75;
        font-size: 13px;
      }
      .launcher-actions {
        display: flex;
        gap: 8px;
        margin-top: 16px;
      }
      .launcher-progress {
        padding-top: 24px;
      }
    `,
  ],
})
export class DemoLauncherComponent implements OnDestroy {
  protected readonly demo = inject(SandboxDemoStore);
  private readonly i18n = inject(I18nService);

  protected readonly drawerWidth = 520;
  protected readonly opened = signal(false);

  protected readonly view = computed<'catalog' | 'progress' | 'failed'>(() => {
    const phase = this.demo.launch().phase;
    if (phase === 'failed') {
      return 'failed';
    }
    return phase === 'idle' ? 'catalog' : 'progress';
  });

  /** Step text of the progress: the localized `progress.<step>` text, the API label as a fallback. */
  protected readonly stepLabel = computed(() => {
    if (this.demo.launch().phase === 'signing_in') {
      return this.demo.t('launcher.ready_redirecting');
    }
    const step = this.demo.progressStep();
    return (step ? this.demo.t('progress.' + step) : '') || this.demo.launch().environment?.progress_label || '';
  });

  protected readonly failureText = computed(() => this.demo.launch().error ?? this.demo.t('progress.failed'));

  /** The catalog is public: it loads when the login page shows (the button text lives in it) and again per language. */
  private readonly loadCatalog = effect(() => {
    this.i18n.currentLanguage();
    untracked(() => {
      this.demo.invalidateCatalog();
      void this.demo.loadCatalog();
    });
  });

  protected color(blueprint: DemoBlueprint): string {
    return badgeColor(blueprint.badge_code);
  }

  protected open(): void {
    this.opened.set(true);
    if (!this.demo.catalog()) {
      void this.demo.loadCatalog();
    }
  }

  protected close(): void {
    this.opened.set(false);
    this.demo.cancelLaunch();
  }

  protected launch(blueprint: DemoBlueprint): void {
    void this.demo.startLaunch(blueprint.code, blueprint.personas[0]?.code);
  }

  protected retry(): void {
    void this.demo.retryLaunch(this.demo.blueprints().find((b) => b.code === this.demo.launch().blueprintCode)?.personas[0]?.code);
  }

  ngOnDestroy(): void {
    this.demo.cancelLaunch();
  }
}
