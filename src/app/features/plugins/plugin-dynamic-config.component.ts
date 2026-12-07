import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { I18nService, PlgConfigSchema, PlgSettings, PlgSettingValue } from '@core';
import { TranslatePipe } from '@shared';
import {
  PLUGIN_SECRET_MASK,
  PlgField,
  PlgFieldError,
  initialSettings,
  pluginText,
  settingFields,
  settingsErrors,
  settingsPayload,
} from './plugins.util';

/** What the form reports to its host on every change: the payload to send and whether every field is valid. */
export interface PlgConfigState {
  payload: PlgSettings;
  valid: boolean;
}

/**
 * The configuration form of a plugin, generated from the JSON schema of its manifest: text, secret (write-only), number, switch and select controls of
 * NG-ZORRO, validated on the client with the same rules as the server (required, enum, length, pattern, e-mail, HTTPS address, range). Labels and help texts
 * are plugin localization keys under the plugin prefix; a stored secret is shown as a mask and kept when it is not edited.
 */
@Component({
  selector: 'app-plugin-dynamic-config',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzButtonModule,
    NzFormModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    TranslatePipe,
  ],
  template: `
    <form nz-form nzLayout="vertical" data-test="dynamic-config" (ngSubmit)="submit()">
      @for (field of fields(); track field.name) {
        <nz-form-item [attr.data-test]="'field-' + field.name">
          <nz-form-label [nzRequired]="field.required" [nzFor]="'plg-' + field.name">
            {{ text(field.labelKey) }}
          </nz-form-label>
          <nz-form-control
            [nzValidateStatus]="visibleError(field) ? 'error' : ''"
            [nzErrorTip]="errorText(field)"
            [nzExtra]="field.helpKey ? text(field.helpKey) : ''"
          >
            @switch (field.kind) {
              @case ('secret') {
                <input
                  nz-input
                  type="password"
                  autocomplete="new-password"
                  [id]="'plg-' + field.name"
                  [ngModel]="valueOf(field)"
                  (ngModelChange)="set(field, $event)"
                  [ngModelOptions]="{ standalone: true }"
                />
                @if (valueOf(field) === mask) {
                  <small class="hint" data-test="secret-kept">
                    {{ 'PLUGINS.CONFIG.secret_kept' | translate }}
                  </small>
                }
              }
              @case ('number') {
                <nz-input-number
                  [nzId]="'plg-' + field.name"
                  [ngModel]="numberOf(field)"
                  (ngModelChange)="set(field, $event)"
                  [ngModelOptions]="{ standalone: true }"
                  [nzMin]="field.property.minimum ?? minInf"
                  [nzMax]="field.property.maximum ?? maxInf"
                  [nzStep]="field.type === 'integer' ? 1 : 0.01"
                  [nzPrecision]="field.type === 'integer' ? 0 : null"
                />
              }
              @case ('switch') {
                <nz-switch
                  [ngModel]="valueOf(field) === true"
                  (ngModelChange)="set(field, $event)"
                  [ngModelOptions]="{ standalone: true }"
                />
              }
              @case ('select') {
                <nz-select
                  [nzId]="'plg-' + field.name"
                  [ngModel]="valueOf(field)"
                  (ngModelChange)="set(field, $event)"
                  [ngModelOptions]="{ standalone: true }"
                  [nzAllowClear]="!field.required"
                >
                  @for (option of field.options; track option) {
                    <nz-option [nzValue]="option" [nzLabel]="optionLabel(field, option)" />
                  }
                </nz-select>
              }
              @default {
                <input
                  nz-input
                  [type]="field.property.format === 'email' ? 'email' : 'text'"
                  [id]="'plg-' + field.name"
                  [ngModel]="valueOf(field)"
                  (ngModelChange)="set(field, $event)"
                  [ngModelOptions]="{ standalone: true }"
                />
              }
            }
          </nz-form-control>
        </nz-form-item>
      } @empty {
        <p class="empty" data-test="no-settings">{{ 'PLUGINS.CONFIG.no_settings' | translate }}</p>
      }

      @if (showSubmit() && fields().length > 0) {
        <button
          nz-button
          nzType="primary"
          type="submit"
          data-test="save"
          [disabled]="busy()"
          [nzLoading]="busy()"
        >
          {{ submitKey() | translate }}
        </button>
      }
    </form>
  `,
  styles: `
    .hint {
      display: block;
      margin-top: 4px;
      color: var(--ff-color-text-muted, #6b7280);
    }

    .empty {
      color: var(--ff-color-text-muted, #6b7280);
    }
  `,
})
export class PluginDynamicConfigComponent {
  private readonly i18n = inject(I18nService);

  /** The JSON schema of the plugin settings (`config_schema` of its manifest). */
  readonly schema = input.required<PlgConfigSchema | null>();
  /** The plugin localization prefix the API sends (`PLG.<plugin id>.`). */
  readonly i18nPrefix = input.required<string>();
  /** The stored settings (secrets arrive masked). */
  readonly initial = input<PlgSettings>({});
  readonly busy = input(false);
  readonly showSubmit = input(true);
  readonly submitKey = input('PLUGINS.CONFIG.save');

  /** Emitted when the valid form is submitted: the payload to send. */
  readonly submitted = output<PlgSettings>();
  /** Emitted on every change (and once at the start) so a host with its own button can enable it. */
  readonly stateChange = output<PlgConfigState>();

  protected readonly mask = PLUGIN_SECRET_MASK;
  protected readonly minInf = -Infinity;
  protected readonly maxInf = Infinity;
  protected readonly fields = computed(() => settingFields(this.schema()));

  private readonly values = linkedSignal<Record<string, PlgSettingValue | null>>(() =>
    initialSettings(this.schema(), this.initial()),
  );
  private readonly touched = signal<ReadonlySet<string>>(new Set());
  private readonly attempted = signal(false);

  protected readonly errors = computed(() => settingsErrors(this.schema(), this.values()));
  protected readonly valid = computed(() => Object.keys(this.errors()).length === 0);
  private readonly state = computed<PlgConfigState>(() => ({
    payload: settingsPayload(this.schema(), this.values()),
    valid: this.valid(),
  }));

  constructor() {
    effect(() => {
      const state = this.state();
      untracked(() => this.stateChange.emit(state));
    });
  }

  protected valueOf(field: PlgField): PlgSettingValue | null {
    return this.values()[field.name] ?? null;
  }

  protected numberOf(field: PlgField): number | null {
    const value = this.valueOf(field);
    return typeof value === 'number' ? value : null;
  }

  protected set(field: PlgField, value: PlgSettingValue | null): void {
    this.values.update((current) => ({ ...current, [field.name]: value }));
    this.touched.update((names) => new Set([...names, field.name]));
  }

  /** A plugin text: the translation under the plugin prefix, or the local key when the plugin shipped none. */
  protected text(key: string): string {
    const full = pluginText(this.i18nPrefix(), key);
    const translated = this.i18n.translate(full);
    return translated === full ? key : translated;
  }

  /** The label of an option: `<name>_<value>` of the plugin bundle when it has one, the value itself otherwise. */
  protected optionLabel(field: PlgField, option: PlgSettingValue): string {
    const value = String(option);
    const text = this.text(`${field.name}_${value}`);
    return text === `${field.name}_${value}` ? value : text;
  }

  protected visibleError(field: PlgField): PlgFieldError | null {
    return this.attempted() || this.touched().has(field.name)
      ? (this.errors()[field.name] ?? null)
      : null;
  }

  protected errorText(field: PlgField): string {
    const error = this.visibleError(field);
    return error ? this.i18n.translate(error.key, error.params) : '';
  }

  protected submit(): void {
    this.attempted.set(true);

    if (this.valid()) {
      this.submitted.emit(this.state().payload);
    }
  }
}
