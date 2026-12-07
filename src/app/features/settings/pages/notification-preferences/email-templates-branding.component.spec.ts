import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { PlatformApiService, TranslateService } from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { EmailTemplatesBrandingComponent } from './email-templates-branding.component';

describe('EmailTemplatesBrandingComponent', () => {
  let component: EmailTemplatesBrandingComponent;
  let fixture: ComponentFixture<EmailTemplatesBrandingComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EmailTemplatesBrandingComponent],
      providers: [
        {
          provide: PlatformApiService,
          useValue: {
            getEmailTemplates: () => of({ data: [] }),
            getNotificationBranding: () => of({ data: null }),
            updateNotificationBranding: () => of({ data: {} }),
          },
        },
        {
          provide: NzMessageService,
          useValue: { success: () => undefined },
        },
        {
          provide: TranslateService,
          useValue: { instant: (k: string) => k, translate: (k: string) => k },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EmailTemplatesBrandingComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
