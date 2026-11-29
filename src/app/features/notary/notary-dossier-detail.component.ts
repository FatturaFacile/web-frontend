import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NtDossierStatus } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NotaryAmlComponent } from './notary-aml.component';
import { NotaryAssetsComponent } from './notary-assets.component';
import { NotaryBillingComponent } from './notary-billing.component';
import { NotaryChecklistComponent } from './notary-checklist.component';
import { NotaryDataFormComponent } from './notary-data-form.component';
import { NotaryMuiComponent } from './notary-mui.component';
import { NotaryPartiesComponent } from './notary-parties.component';
import { NotaryDossierStore, NotaryLookupStore } from './notary.stores';
import {
  dossierColor,
  feedbackOf,
  NtFeedback,
  nextStatuses,
  repertoryLabel,
  riskColor,
} from './notary.util';

/**
 * Deed dossier workspace (Fascicolo Atto Notarile): general data and parties, assets, instructional checklist, anti money laundering due diligence,
 * tax liquidation with the MUI fulfilment and the quote / invoice (art. 15 parcella). The workflow buttons move the dossier; the stipulation signs the
 * deed, issues the repertory number and freezes the dossier.
 */
@Component({
  selector: 'app-notary-dossier-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NotaryAmlComponent,
    NotaryAssetsComponent,
    NotaryBillingComponent,
    NotaryChecklistComponent,
    NotaryDataFormComponent,
    NotaryMuiComponent,
    NotaryPartiesComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzSpinModule,
    NzSwitchModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [NotaryDossierStore],
  styleUrl: './notary.scss',
  template: `
    <app-page-header
      [title]="store.dossier()?.dossier_code ?? ('PAGE_TITLE.NOTARY_DOSSIER' | translate)"
      [subtitle]="'NOTARY.UI.detail.subtitle' | translate"
    ></app-page-header>

    <div class="toolbar">
      <a nz-button routerLink="/notary/dossiers">{{ 'NOTARY.UI.action.backToList' | translate }}</a>
    </div>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('NOTARY.UI.error.unknown' | translate)"
      ></nz-alert>
    }
    @if (feedback(); as message) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        [nzType]="message.type"
        nzShowIcon
        [nzMessage]="message.text ?? (message.key | translate)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.dossier(); as dossier) {
        <nz-card class="summary">
          <nz-descriptions nzSize="small" [nzColumn]="{ xs: 1, md: 4 }">
            <nz-descriptions-item [nzTitle]="'NOTARY.UI.column.status' | translate">
              <nz-tag data-test="status" [nzColor]="color(dossier.status)">{{
                'NOTARY.V.' + dossier.status | translate
              }}</nz-tag>
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'NOTARY.UI.column.category' | translate">
              {{ 'NOTARY.V.' + dossier.category | translate }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'NOTARY.UI.field.jurisdiction' | translate">
              {{ dossier.jurisdiction }}{{ dossier.canton ? ' · ' + dossier.canton : '' }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'NOTARY.UI.column.risk' | translate">
              <nz-tag [nzColor]="risk(dossier.aml.risk_level)">{{
                'NOTARY.V.' + dossier.aml.risk_level | translate
              }}</nz-tag>
            </nz-descriptions-item>
            @if (dossier.repertory) {
              <nz-descriptions-item [nzTitle]="'NOTARY.UI.column.repertory' | translate">
                <span data-test="repertory-number">{{ repertory() }}</span>
                · {{ 'NOTARY.V.' + dossier.repertory.series | translate }}
                @if (dossier.repertory.collection_number) {
                  · {{ 'NOTARY.UI.column.collection' | translate }}
                  {{ dossier.repertory.collection_number }}
                }
              </nz-descriptions-item>
            }
            @if (dossier.stipulation_at) {
              <nz-descriptions-item [nzTitle]="'NOTARY.UI.column.stipulation' | translate">
                {{ dossier.stipulation_at | date: 'medium' }}
              </nz-descriptions-item>
            }
          </nz-descriptions>

          <div class="row-actions">
            @for (target of targets(); track target) {
              <button
                nz-button
                [attr.data-test]="'move-' + target"
                [nzLoading]="store.busy()"
                (click)="move(target)"
              >
                {{ 'NOTARY.UI.detail.moveTo' | translate }}: {{ 'NOTARY.V.' + target | translate }}
              </button>
            }
            @if (dossier.status === 'ready_for_deed') {
              <label class="field" for="nt-collected">
                <span>{{ 'NOTARY.UI.detail.collected' | translate }}</span>
                <nz-switch
                  nzId="nt-collected"
                  [ngModel]="collected()"
                  (ngModelChange)="collected.set($event)"
                ></nz-switch>
              </label>
              <button
                nz-button
                nzType="primary"
                data-test="stipulate"
                [nzLoading]="store.busy()"
                (click)="stipulate()"
              >
                {{ 'NOTARY.UI.detail.stipulate' | translate }}
              </button>
            }
          </div>
        </nz-card>

        <nz-tabs nzType="card">
          <nz-tab [nzTitle]="'NOTARY.UI.tab.general' | translate">
            <app-notary-data-form></app-notary-data-form>
            <app-notary-parties></app-notary-parties>
          </nz-tab>
          <nz-tab [nzTitle]="'NOTARY.UI.tab.assets' | translate">
            <app-notary-assets></app-notary-assets>
          </nz-tab>
          <nz-tab [nzTitle]="'NOTARY.UI.tab.checklist' | translate">
            <app-notary-checklist></app-notary-checklist>
          </nz-tab>
          <nz-tab [nzTitle]="'NOTARY.UI.tab.aml' | translate">
            <app-notary-aml></app-notary-aml>
          </nz-tab>
          <nz-tab [nzTitle]="'NOTARY.UI.tab.mui' | translate">
            <app-notary-mui></app-notary-mui>
          </nz-tab>
          <nz-tab [nzTitle]="'NOTARY.UI.tab.billing' | translate">
            <app-notary-billing></app-notary-billing>
          </nz-tab>
        </nz-tabs>
      }
    </nz-spin>
  `,
})
export class NotaryDossierDetailComponent implements OnInit {
  protected readonly store = inject(NotaryDossierStore);
  private readonly lookup = inject(NotaryLookupStore);
  private readonly route = inject(ActivatedRoute);

  protected readonly feedback = signal<NtFeedback | null>(null);
  protected readonly collected = signal(true);

  protected readonly targets = computed(() => {
    const dossier = this.store.dossier();
    return dossier ? nextStatuses(this.lookup.catalogs(), dossier.status) : [];
  });
  protected readonly repertory = computed(() => {
    const reference = this.store.dossier()?.repertory;
    return reference ? repertoryLabel(reference) : '—';
  });

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    await Promise.all([this.lookup.load(), id ? this.store.load(id) : Promise.resolve()]);
  }

  protected color(status: NtDossierStatus): string {
    return dossierColor(status);
  }

  protected risk(level: 'low' | 'medium' | 'high'): string {
    return riskColor(level);
  }

  protected async move(target: NtDossierStatus): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.transition(target), 'NOTARY.UI.msg.moved'));
  }

  protected async stipulate(): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.stipulate(this.collected()), 'NOTARY.UI.msg.stipulated'),
    );
  }
}
