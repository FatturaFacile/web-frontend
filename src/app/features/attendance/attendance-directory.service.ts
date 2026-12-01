import { inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { HrApiService, HrEmployeeApiService } from '@core';

export interface AttendanceEmployeeOption {
  id: string;
  name: string;
  number: string;
  departmentId: string | null;
}

export interface AttendanceDepartmentOption {
  id: string;
  name: string;
}

/** The employees the personnel office can pick on the attendance screens (the HR employee list, loaded once). */
@Service()
export class AttendanceDirectory {
  private readonly hr = inject(HrApiService);
  private readonly organization = inject(HrEmployeeApiService);

  readonly employees = signal<AttendanceEmployeeOption[]>([]);
  readonly departments = signal<AttendanceDepartmentOption[]>([]);
  readonly loading = signal(false);
  private requested = false;

  /** Loads the list the first time it is needed; a failed load can be retried by calling again. */
  async load(): Promise<void> {
    if (this.requested) {
      return;
    }
    this.requested = true;
    this.loading.set(true);
    try {
      const response = await firstValueFrom(this.hr.getEmployees({ per_page: 200 }));
      this.employees.set(
        response.data.map((employee) => ({
          id: employee.id,
          name: employee.full_name,
          number: employee.employee_number,
          departmentId: employee.department_id ?? null,
        })),
      );
      const departments = await firstValueFrom(
        this.organization.getDepartments({ per_page: 200 }),
      ).catch(() => null);
      this.departments.set(
        (departments?.data ?? []).map((department) => ({
          id: department.id,
          name: department.name,
        })),
      );
    } catch {
      this.requested = false;
    } finally {
      this.loading.set(false);
    }
  }

  /** The name of an employee, or the id while the list does not hold the employee. */
  nameOf(id: string): string {
    return this.employees().find((employee) => employee.id === id)?.name ?? id;
  }
}
