import { Component, input, output, signal } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { FileDropzoneComponent, TranslatePipe } from '@shared';
import { LOGO_MAX_FILE_BYTES, LOGO_TYPES, readLogo } from '../read-logo';

/** The letterhead logo of a document, redrawn small so that the draft can hold it. */
@Component({
  selector: 'app-tool-logo-field',
  imports: [NzButtonModule, FileDropzoneComponent, TranslatePipe],
  template: `
    <p>{{ 'TOOLS.DOCUMENT.LOGO' | translate }}</p>
    @if (logo()) {
      <img class="preview" [src]="logo()" [alt]="'TOOLS.DOCUMENT.LOGO' | translate" />
      <button nz-button type="button" data-testid="logo-remove" (click)="logoChange.emit('')">
        {{ 'TOOLS.DOCUMENT.LOGO_REMOVE' | translate }}
      </button>
    } @else {
      <app-file-dropzone [accept]="types" [maxSize]="maxBytes" (filesSelected)="choose($event)" />
    }
    @if (failed()) {
      <p class="error" role="alert">{{ 'TOOLS.DOCUMENT.LOGO_ERROR' | translate }}</p>
    }
  `,
  styles: `
    .preview {
      display: block;
      max-width: 200px;
      max-height: 100px;
      margin-bottom: var(--ff-space-2);
    }

    .error {
      color: var(--ff-color-danger);
    }
  `,
})
export class ToolLogoFieldComponent {
  readonly logo = input.required<string>();
  readonly logoChange = output<string>();

  protected readonly types = LOGO_TYPES;
  protected readonly maxBytes = LOGO_MAX_FILE_BYTES;
  protected readonly failed = signal(false);

  protected async choose(files: File[]): Promise<void> {
    const logo = await readLogo(files[0], 600, 300, 'image/jpeg');
    this.failed.set(logo === null);
    if (logo !== null) {
      this.logoChange.emit(logo);
    }
  }
}
