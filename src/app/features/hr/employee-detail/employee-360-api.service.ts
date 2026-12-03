import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import {
  ApiResponse,
  EmployeeDocumentResource,
  EmployeeEmergencyContact,
  EmployeeResidencePermit,
  EmployeeResource,
  toHttpParams,
} from '@core';
import {
  EmergencyContactPayload,
  MedicalVisit,
  ResidencePermitPayload,
  SafetyAppointment,
  SafetyCertificate,
  StatusAction,
  StatusPeriodPayload,
  TimeBankAdjustmentPayload,
  TimeBankBalance,
  TimeBankConversionResult,
  TimeBankLedgerLine,
} from './employee-360.models';

const STATUS_PATHS: Readonly<Record<StatusAction, string>> = {
  suspend: 'suspend',
  reinstate: 'reinstate',
  parental_start: 'parental-leave/start',
  parental_end: 'parental-leave/end',
};

/**
 * HTTP access to the parts of the HCM master data contract the Employee 360 file uses: emergency contacts, residence
 * permits, status periods, document versions, the time bank and the safety data of an employee.
 */
@Service()
export class Employee360ApiService {
  private readonly http = inject(HttpClient);
  private readonly hr = `${environment.apiBaseUrl}/hr`;
  private readonly hse = `${environment.apiBaseUrl}/hse`;

  // --- Emergency contacts ---

  listContacts(employeeId: string): Observable<ApiResponse<EmployeeEmergencyContact[]>> {
    return this.http.get<ApiResponse<EmployeeEmergencyContact[]>>(`${this.hr}/employees/${employeeId}/emergency-contacts`);
  }

  createContact(employeeId: string, payload: EmergencyContactPayload): Observable<ApiResponse<EmployeeEmergencyContact>> {
    return this.http.post<ApiResponse<EmployeeEmergencyContact>>(`${this.hr}/employees/${employeeId}/emergency-contacts`, payload);
  }

  updateContact(
    employeeId: string,
    contactId: string,
    payload: EmergencyContactPayload,
  ): Observable<ApiResponse<EmployeeEmergencyContact>> {
    return this.http.put<ApiResponse<EmployeeEmergencyContact>>(
      `${this.hr}/employees/${employeeId}/emergency-contacts/${contactId}`,
      payload,
    );
  }

  deleteContact(employeeId: string, contactId: string): Observable<void> {
    return this.http.delete<void>(`${this.hr}/employees/${employeeId}/emergency-contacts/${contactId}`);
  }

  // --- Residence permits ---

  listPermits(employeeId: string): Observable<ApiResponse<EmployeeResidencePermit[]>> {
    return this.http.get<ApiResponse<EmployeeResidencePermit[]>>(`${this.hr}/employees/${employeeId}/residence-permits`);
  }

  createPermit(employeeId: string, payload: ResidencePermitPayload): Observable<ApiResponse<EmployeeResidencePermit>> {
    return this.http.post<ApiResponse<EmployeeResidencePermit>>(`${this.hr}/employees/${employeeId}/residence-permits`, payload);
  }

  updatePermit(
    employeeId: string,
    permitId: string,
    payload: ResidencePermitPayload,
  ): Observable<ApiResponse<EmployeeResidencePermit>> {
    return this.http.put<ApiResponse<EmployeeResidencePermit>>(
      `${this.hr}/employees/${employeeId}/residence-permits/${permitId}`,
      payload,
    );
  }

  deletePermit(employeeId: string, permitId: string): Observable<void> {
    return this.http.delete<void>(`${this.hr}/employees/${employeeId}/residence-permits/${permitId}`);
  }

  // --- Status periods ---

  /** Suspension, reinstatement and the two parental leave steps; the response is the updated employee. */
  changeStatus(employeeId: string, action: StatusAction, payload: StatusPeriodPayload): Observable<ApiResponse<EmployeeResource>> {
    return this.http.post<ApiResponse<EmployeeResource>>(`${this.hr}/employees/${employeeId}/${STATUS_PATHS[action]}`, payload);
  }

  // --- Document versions ---

  /** Versions of a document, oldest first. */
  listDocumentVersions(documentId: string): Observable<ApiResponse<EmployeeDocumentResource[]>> {
    return this.http.get<ApiResponse<EmployeeDocumentResource[]>>(`${this.hr}/employee-documents/${documentId}/versions`);
  }

  /** `documentId` must be the latest version; the file goes up as multipart. */
  uploadDocumentVersion(
    documentId: string,
    payload: { file: File; title?: string | null; issue_date?: string | null; expiry_date?: string | null },
  ): Observable<ApiResponse<EmployeeDocumentResource>> {
    const body = new FormData();
    body.append('file', payload.file);
    for (const key of ['title', 'issue_date', 'expiry_date'] as const) {
      const value = payload[key];
      if (value) {
        body.append(key, value);
      }
    }

    return this.http.post<ApiResponse<EmployeeDocumentResource>>(`${this.hr}/employee-documents/${documentId}/versions`, body);
  }

  // --- Time bank (keyed on the user id of the time tracking identity) ---

  timeBankBalance(userId: string): Observable<ApiResponse<TimeBankBalance>> {
    return this.http.get<ApiResponse<TimeBankBalance>>(`${this.hr}/time-bank/balance`, {
      params: toHttpParams({ employee_id: userId }),
    });
  }

  /** The whole ledger, newest first (the endpoint is not paginated). */
  timeBankLedger(userId: string, range?: { from?: string; to?: string }): Observable<ApiResponse<TimeBankLedgerLine[]>> {
    return this.http.get<ApiResponse<TimeBankLedgerLine[]>>(`${this.hr}/time-bank/ledger`, {
      params: toHttpParams({ employee_id: userId, from: range?.from, to: range?.to }),
    });
  }

  adjustTimeBank(payload: TimeBankAdjustmentPayload): Observable<ApiResponse<TimeBankLedgerLine>> {
    return this.http.post<ApiResponse<TimeBankLedgerLine>>(`${this.hr}/time-bank/adjustments`, payload);
  }

  /** Converts the overtime of a `YYYY-MM` month of the rules that are time bank eligible. */
  convertOvertime(userId: string, month: string): Observable<ApiResponse<TimeBankConversionResult>> {
    return this.http.post<ApiResponse<TimeBankConversionResult>>(`${this.hr}/time-bank/conversions`, {
      employee_id: userId,
      month,
    });
  }

  // --- Safety (module HSE) ---

  appointments(employeeId: string): Observable<ApiResponse<SafetyAppointment[]>> {
    return this.http.get<ApiResponse<SafetyAppointment[]>>(`${this.hse}/appointments`, {
      params: toHttpParams({ employee_id: employeeId }),
    });
  }

  certificates(employeeId: string): Observable<ApiResponse<SafetyCertificate[]>> {
    return this.http.get<ApiResponse<SafetyCertificate[]>>(`${this.hse}/certificates`, {
      params: toHttpParams({ employee_id: employeeId }),
    });
  }

  medicalVisits(employeeId: string): Observable<ApiResponse<MedicalVisit[]>> {
    return this.http.get<ApiResponse<MedicalVisit[]>>(`${this.hse}/medical-visits`, {
      params: toHttpParams({ employee_id: employeeId }),
    });
  }
}
