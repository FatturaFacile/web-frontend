/** DTOs of the `INDUSTRIAL_DRIVERS_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface AllocationDriver {
  id?: string;
  code?: string;
  name?: string;
  unit_of_measure?: string;
  source_module?: string;
  driver_type?: string;
  is_global?: boolean;
}

export interface CreateDriverRequest {
  code: string;
  name: string;
  unit_of_measure: string;
  source_module?: 'MANUAL' | 'MES_MOD061' | 'WMS_MOD051' | 'PAYROLL_MOD075' | 'GL_ACCOUNTS';
  driver_type?: 'FIXED' | 'VARIABLE' | 'STATISTICAL';
}
