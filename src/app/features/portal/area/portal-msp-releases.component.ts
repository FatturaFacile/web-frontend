import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { firstValueFrom } from 'rxjs';
import { MspPortalApiService, MspReleaseNote } from '@core';
import { TranslatePipe } from '@shared';
import { errorKey, failureOf } from '../../msp/msp.util';
import { filenameOf, saveBlob } from './portal-download';

/** `/portal/msp-releases`: the published release notes of the products of the customer, each one downloadable as markdown. */
@Component({
  selector: 'app-portal-msp-releases',
  imports: [DatePipe, NzAlertModule, NzButtonModule, NzCardModule, NzSpinModule, TranslatePipe],
  template: `
    <h2>{{ 'MSP.PORTAL.releasesTitle' | translate }}</h2>
    @if (error(); as key) {
      <nz-alert nzType="error" nzShowIcon data-test="portal-error" [nzMessage]="key | translate" />
    }
    <nz-spin [nzSpinning]="loading()">
      @for (note of notes(); track note.id) {
        <nz-card
          class="gap"
          data-test="portal-release"
          [nzTitle]="note.product_name + ' ' + note.version"
        >
          <h3>{{ note.title }}</h3>
          @if (note.summary) {
            <p>{{ note.summary }}</p>
          }
          <p class="hint">{{ note.published_at | date: 'mediumDate' }}</p>
          <button
            nz-button
            data-test="download-release"
            [nzLoading]="downloading() === note.id"
            (click)="download(note)"
          >
            <i class="fa-solid fa-download" aria-hidden="true"></i>
            {{ 'MSP.PORTAL.download' | translate }}
          </button>
        </nz-card>
      } @empty {
        @if (!loading() && error() === null) {
          <p data-test="portal-empty">{{ 'MSP.PORTAL.releasesEmpty' | translate }}</p>
        }
      }
    </nz-spin>
  `,
  styles: `
    .gap {
      display: block;
      margin-bottom: 16px;
    }
    .hint {
      color: #666;
    }
  `,
})
export class PortalMspReleasesComponent implements OnInit {
  private readonly api = inject(MspPortalApiService);

  protected readonly notes = signal<MspReleaseNote[]>([]);
  protected readonly loading = signal(false);
  protected readonly downloading = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      this.notes.set((await firstValueFrom(this.api.listReleaseNotes())).data);
    } catch (failure) {
      this.error.set(errorKey(failureOf(failure).code));
    }
    this.loading.set(false);
  }

  protected async download(note: MspReleaseNote): Promise<void> {
    this.downloading.set(note.id);
    this.error.set(null);
    try {
      const response = await firstValueFrom(this.api.downloadReleaseNote(note.id));
      if (response.body !== null) {
        saveBlob(response.body, filenameOf(response, `${note.product_name}-${note.version}.md`));
      }
    } catch (failure) {
      this.error.set(errorKey(failureOf(failure).code));
    }
    this.downloading.set(null);
  }
}
