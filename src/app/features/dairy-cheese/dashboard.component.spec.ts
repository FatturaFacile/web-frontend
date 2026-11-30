import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DairyCheeseApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { dashboard, translateSpy, wrap } from './dairy-cheese.testing';
import { DashboardComponent } from './dashboard.component';

describe('DashboardComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = { getDashboard: vi.fn(() => of(wrap(dashboard))) };
    TestBed.configureTestingModule({
      providers: [
        { provide: DairyCheeseApiService, useValue: api },
        { provide: TranslateService, useValue: translateSpy() },
        provideRouter([]),
        provideNzIcons(icons),
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    // The store settles through promises the zoneless scheduler does not track: let them run.
    await new Promise<void>((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    return fixture;
  }

  it('reads the dashboard when it opens', async () => {
    await render();

    expect(api['getDashboard']).toHaveBeenCalledTimes(1);
  });

  it('shows the KPI cards of the intake, the quality and the cellar', async () => {
    const fixture = await render();
    const text = (fixture.nativeElement as HTMLElement).textContent as string;

    expect(text).toContain('DAIRY.KPI.MILK_TODAY_LITERS');
    expect(text).toContain('DAIRY.KPI.AVG_FAT');
    expect(text).toContain('DAIRY.KPI.AVG_SCC');
    expect(text).toContain('DAIRY.KPI.CELLAR_WHEELS');
    expect(text).toContain('320');
    expect(text).toContain('DAIRY.KPI.OCCUPANCY');
  });

  it('warns about the positive inhibitors', async () => {
    const fixture = await render();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'DAIRY.DASHBOARD.INHIBITOR_ALERT',
    );
  });

  it('lists the upcoming care with its overdue tag and the filing deadlines', async () => {
    const fixture = await render();
    const text = (fixture.nativeElement as HTMLElement).textContent as string;

    expect(text).toContain('DAIRY.ENUM.CARE_TYPE.TURNING');
    expect(text).toContain('DAIRY.FIELD.OVERDUE');
    expect(text).toContain('DAIRY.ENUM.AUTHORITY.DBMILCH');
    expect(text).toContain('2026-12-05');
    expect(text).toContain('DAIRY.ENUM.DEADLINE_STATUS.PENDING');
  });

  it('draws a trend chart per series', async () => {
    const fixture = await render();

    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll('app-dairy-trend-chart'),
    ).toHaveLength(4);
  });

  it('shows the translated error when the dashboard cannot be read', async () => {
    api['getDashboard'].mockReturnValueOnce(
      throwError(() => ({ status: 500, error: { code: 'generic' } })),
    );
    const fixture = await render();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('DAIRY.ERROR.GENERIC');
  });
});
