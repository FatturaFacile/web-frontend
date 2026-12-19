import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { FiscalEngineStore } from './fiscal-engine.store';

/** Preventive XML schema validation tool without signing or transmitting documents. */
@Component({
  selector: 'app-fiscal-xml-check',
  styleUrl: './fiscal-engine.scss',
  providers: [FiscalEngineStore],
  imports: [
    FormsModule,
    RouterLink,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzInputModule,
    NzSelectModule,
    NzTagModule,
  ],
  template: `
    <app-page-header
      [title]="'FISCAL_ENGINE.XML.TITLE' | translate"
      [subtitle]="'FISCAL_ENGINE.XML.SUBTITLE' | translate"
    >
      <ng-container ngProjectAs="[header-actions]">
        <a nz-button routerLink="/fiscal-engine">
          {{ 'NAV.FISCAL_ENGINE' | translate }}
        </a>
        <a nz-button routerLink="/fiscal-engine/rules">
          {{ 'NAV.FISCAL_ENGINE_RULES' | translate }}
        </a>
      </ng-container>
    </app-page-header>

    @if (store.error(); as errorKey) {
      <nz-alert
        class="fiscal-alert"
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="errorKey | translate"
        (nzOnClose)="store.clearError()"
      />
    }

    <nz-card>
      <div class="fiscal-modal-form">
        <div class="fiscal-field">
          <label for="xml-schema">{{ 'FISCAL_ENGINE.XML.SCHEMA' | translate }}</label>
          <nz-select
            nzId="xml-schema"
            nzAllowClear
            [ngModel]="selectedSchema()"
            (ngModelChange)="selectedSchema.set($event ?? '')"
            [nzPlaceHolder]="'FISCAL_ENGINE.XML.AUTO_DETECT' | translate"
          >
            @for (item of store.xmlSchemas(); track item.schema + ':' + item.version) {
              <nz-option
                [nzValue]="item.schema"
                [nzLabel]="item.schema + ' (' + item.version + ')'"
              />
            }
          </nz-select>
        </div>

        <div class="fiscal-field">
          <label for="xml-payload">{{ 'FISCAL_ENGINE.XML.CONTENT' | translate }}</label>
          <textarea
            id="xml-payload"
            nz-input
            class="fiscal-xml-input"
            rows="12"
            [ngModel]="xmlContent()"
            (ngModelChange)="xmlContent.set($event)"
            [placeholder]="'FISCAL_ENGINE.XML.PLACEHOLDER' | translate"
          ></textarea>
        </div>

        <div class="fiscal-actions">
          <button
            nz-button
            nzType="primary"
            [disabled]="!xmlContent().trim()"
            [nzLoading]="store.saving()"
            (click)="validateXml()"
          >
            {{ 'FISCAL_ENGINE.XML.ACTIONS.VALIDATE' | translate }}
          </button>
          <button nz-button (click)="clear()">
            {{ 'FISCAL_ENGINE.ACTIONS.RESET' | translate }}
          </button>
        </div>
      </div>

      @if (store.preflightReport(); as report) {
        <div class="fiscal-result">
          <nz-alert
            [nzType]="report.valid ? 'success' : 'error'"
            nzShowIcon
            [nzMessage]="
              (report.valid ? 'FISCAL_ENGINE.XML.RESULT_VALID' : 'FISCAL_ENGINE.XML.RESULT_INVALID')
                | translate
            "
          />

          <nz-descriptions class="fiscal-result" nzBordered nzSize="small" [nzColumn]="2">
            <nz-descriptions-item [nzTitle]="'FISCAL_ENGINE.XML.SCHEMA' | translate">
              <nz-tag>{{ report.schema }}</nz-tag>
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FISCAL_ENGINE.XML.VERSION' | translate">
              {{ report.version }}
            </nz-descriptions-item>
          </nz-descriptions>

          @if (report.errors.length > 0) {
            <ul class="fiscal-error-list">
              @for (err of report.errors; track err) {
                <li>{{ err }}</li>
              }
            </ul>
          }
        </div>
      }
    </nz-card>
  `,
})
export class FiscalXmlCheckComponent implements OnInit {
  protected readonly store = inject(FiscalEngineStore);
  protected readonly selectedSchema = signal('');
  protected readonly xmlContent = signal('');

  ngOnInit(): void {
    void this.store.loadXmlSchemas();
  }

  validateXml(): void {
    const xml = this.xmlContent().trim();
    if (!xml) {
      return;
    }
    const schema = this.selectedSchema().trim();
    void this.store.runXmlPreflight(schema ? { xml, schema } : { xml });
  }

  clear(): void {
    this.xmlContent.set('');
    this.selectedSchema.set('');
    this.store.clearError();
  }
}
