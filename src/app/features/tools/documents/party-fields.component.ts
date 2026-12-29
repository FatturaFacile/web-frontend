import { Component, computed, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { I18nService } from '@core/i18n/i18n.service';
import type { DocumentParty } from '@core/models/tool-documents.model';
import { TranslatePipe } from '@shared';
import { countryOptions } from '../../settings/pages/enterprise-security/countries.util';

interface PartyField {
  field: Exclude<keyof DocumentParty, 'country'>;
  key: string;
  maxLength: number;
  /** The columns of the field out of 24. */
  span: number;
}

const FIELDS: readonly PartyField[] = [
  { field: 'name', key: 'TOOLS.PAYMENT_SLIP.NAME', maxLength: 70, span: 24 },
  { field: 'street', key: 'TOOLS.PAYMENT_SLIP.STREET', maxLength: 70, span: 16 },
  { field: 'house_number', key: 'TOOLS.PAYMENT_SLIP.HOUSE_NUMBER', maxLength: 16, span: 8 },
  { field: 'postal_code', key: 'TOOLS.PAYMENT_SLIP.POSTAL_CODE', maxLength: 16, span: 8 },
  { field: 'town', key: 'TOOLS.PAYMENT_SLIP.TOWN', maxLength: 35, span: 16 },
];

/** The name and address of a sender, customer or recipient. */
@Component({
  selector: 'app-tool-party-fields',
  imports: [FormsModule, NzFormModule, NzGridModule, NzInputModule, NzSelectModule, TranslatePipe],
  template: `
    <div nz-row [nzGutter]="16">
      @for (item of fields; track item.field) {
        <div nz-col nzXs="24" [nzSm]="item.span">
          <nz-form-item>
            <nz-form-label [nzFor]="prefix() + '-' + item.field">{{
              item.key | translate
            }}</nz-form-label>
            <nz-form-control>
              <input
                nz-input
                autocomplete="off"
                [id]="prefix() + '-' + item.field"
                [name]="prefix() + '-' + item.field"
                [attr.maxlength]="item.maxLength"
                [ngModel]="party()[item.field]"
                (ngModelChange)="change(item.field, $event)"
              />
            </nz-form-control>
          </nz-form-item>
        </div>
      }
      <div nz-col nzXs="24">
        <nz-form-item>
          <nz-form-label [nzFor]="prefix() + '-country'">{{
            'TOOLS.PAYMENT_SLIP.COUNTRY' | translate
          }}</nz-form-label>
          <nz-form-control>
            <nz-select
              class="country"
              nzShowSearch
              [nzId]="prefix() + '-country'"
              [name]="prefix() + '-country'"
              [ngModel]="party().country"
              (ngModelChange)="change('country', $event)"
            >
              @for (option of countries(); track option.code) {
                <nz-option [nzValue]="option.code" [nzLabel]="option.label" />
              }
            </nz-select>
          </nz-form-control>
        </nz-form-item>
      </div>
    </div>
  `,
  styles: `
    .country {
      width: 100%;
    }
  `,
})
export class ToolPartyFieldsComponent {
  readonly party = input.required<DocumentParty>();
  /** Makes the ids of the fields unique on the page. */
  readonly prefix = input.required<string>();
  readonly partyChange = output<DocumentParty>();

  private readonly i18n = inject(I18nService);

  protected readonly fields = FIELDS;
  protected readonly countries = computed(() => countryOptions(this.i18n.locale()));

  protected change(field: keyof DocumentParty, value: string): void {
    this.partyChange.emit({ ...this.party(), [field]: value });
  }
}
