import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { PlatformApiService, TranslateService } from '@core';
import { TranslatePipe } from '@shared';

@Component({
  selector: 'app-email-templates-branding',
  imports: [
    FormsModule,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzModalModule,
    NzTableModule,
  ],
  template: `
    <nz-card [nzTitle]="'PLATFORM.EMAIL_TEMPLATES' | translate" style="margin-top: 16px;">
      <nz-table [nzData]="templates()" [nzShowPagination]="false" nzSize="small">
        <thead>
          <tr>
            <th>Event</th>
            <th>Locale</th>
            <th>Subject</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (tpl of templates(); track tpl['id']) {
            <tr>
              <td>{{ tpl['event_key'] }}</td>
              <td>{{ tpl['locale'] }}</td>
              <td>{{ tpl['subject'] }}</td>
              <td>
                <button nz-button nzSize="small" type="button" (click)="openEdit(tpl)">
                  {{ 'PLATFORM.PREVIEW' | translate }}
                </button>
                <button nz-button nzSize="small" type="button" style="margin-left: 8px;" (click)="testSend(tpl)">
                  {{ 'PLATFORM.TEST_SEND' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      <h4 style="margin-top: 24px;">{{ 'PLATFORM.BRANDING_SETTINGS' | translate }}</h4>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-bottom: 12px;">
        <input nz-input [(ngModel)]="branding['logo_url']" placeholder="Logo URL" />
        <input nz-input [(ngModel)]="branding['primary_color']" placeholder="Primary Color (#1890ff)" />
        <input nz-input [(ngModel)]="branding['secondary_color']" placeholder="Secondary Color (#001529)" />
        <input nz-input [(ngModel)]="branding['sender_name']" placeholder="Sender Name" />
        <input nz-input [(ngModel)]="branding['sender_email']" placeholder="Sender Email" />
        <input nz-input [(ngModel)]="branding['footer_text']" placeholder="Footer Text" />
      </div>
      <button nz-button nzType="primary" type="button" [nzLoading]="savingBranding()" (click)="saveBranding()">
        {{ 'PLATFORM.SAVE' | translate }}
      </button>
    </nz-card>

    <nz-modal
      [nzVisible]="previewVisible()"
      [nzTitle]="editingTemplate()?.['event_key'] + ' (' + editingTemplate()?.['locale'] + ')'"
      (nzOnCancel)="previewVisible.set(false)"
      (nzOnOk)="saveTemplate()"
      [nzWidth]="720"
    >
      <ng-container *nzModalContent>
        @if (editingTemplate(); as tpl) {
          <div style="margin-bottom: 12px;">
            <input nz-input [(ngModel)]="editSubject" placeholder="Subject" />
          </div>
          <div style="margin-bottom: 12px;">
            <textarea nz-input [(ngModel)]="editBodyHtml" rows="5" placeholder="HTML Body"></textarea>
          </div>
          @if (previewHtml()) {
            <div style="border: 1px solid #d9d9d9; padding: 12px; border-radius: 4px; max-height: 280px; overflow: auto;" [innerHTML]="previewHtml()"></div>
          }
        }
      </ng-container>
    </nz-modal>
  `,
})
export class EmailTemplatesBrandingComponent implements OnInit {
  private readonly api = inject(PlatformApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly templates = signal<Record<string, unknown>[]>([]);
  readonly savingBranding = signal(false);
  readonly previewVisible = signal(false);
  readonly editingTemplate = signal<Record<string, unknown> | null>(null);
  readonly previewHtml = signal('');

  editSubject = '';
  editBodyHtml = '';

  branding: Record<string, string> = {
    logo_url: '',
    primary_color: '#1890ff',
    secondary_color: '#001529',
    sender_name: '',
    sender_email: '',
    footer_text: '',
  };

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.getEmailTemplates().subscribe({
      next: (res) => this.templates.set(res.data ?? []),
    });
    this.api.getNotificationBranding().subscribe({
      next: (res) => {
        if (res.data) {
          this.branding = {
            logo_url: String(res.data['logo_url'] ?? ''),
            primary_color: String(res.data['primary_color'] ?? '#1890ff'),
            secondary_color: String(res.data['secondary_color'] ?? '#001529'),
            sender_name: String(res.data['sender_name'] ?? ''),
            sender_email: String(res.data['sender_email'] ?? ''),
            footer_text: String(res.data['footer_text'] ?? ''),
          };
        }
      },
    });
  }

  openEdit(tpl: Record<string, unknown>): void {
    this.editingTemplate.set(tpl);
    this.editSubject = String(tpl['subject'] ?? '');
    this.editBodyHtml = String(tpl['body_html'] ?? '');
    this.previewHtml.set('');
    this.previewVisible.set(true);
    this.api.previewEmailTemplate(String(tpl['id'])).subscribe({
      next: (res) => this.previewHtml.set(res.data?.html ?? ''),
    });
  }

  saveTemplate(): void {
    const tpl = this.editingTemplate();
    if (!tpl) return;
    this.api.updateEmailTemplate(String(tpl['id']), {
      subject: this.editSubject,
      body_html: this.editBodyHtml,
    }).subscribe({
      next: () => {
        this.previewVisible.set(false);
        this.message.success(this.translate.instant('PLATFORM.SAVED'));
        this.load();
      },
    });
  }

  testSend(tpl: Record<string, unknown>): void {
    this.api.testSendEmailTemplate(String(tpl['id'])).subscribe({
      next: (res) => this.message.success(`${this.translate.instant('PLATFORM.TEST_SEND')}: ${res.data?.recipient ?? ''}`),
    });
  }

  saveBranding(): void {
    this.savingBranding.set(true);
    this.api.updateNotificationBranding(this.branding).subscribe({
      next: () => {
        this.savingBranding.set(false);
        this.message.success(this.translate.instant('PLATFORM.SAVED'));
      },
      error: () => this.savingBranding.set(false),
    });
  }
}
