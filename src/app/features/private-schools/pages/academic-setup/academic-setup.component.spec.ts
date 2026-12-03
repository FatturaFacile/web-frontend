import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AcademicSetupComponent } from './academic-setup.component';

describe('AcademicSetupComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AcademicSetupComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('computes net annual tuition reactively', () => {
    const fixture = TestBed.createComponent(AcademicSetupComponent);
    const component = fixture.componentInstance;
    component.calcTuition.set(10000);
    component.calcSibling.set(1000);
    component.calcScholarship.set(500);
    component.calcOptional.set(500);
    expect(component.netTuitionTotal()).toBe(9000);
  });
});
