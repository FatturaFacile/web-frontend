import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { handleErrorsLocally } from '../http/error-handling.context';
import { ApiResponse } from '../models';
import { CamtView } from '../models/tool-camt.model';

/** The account statement viewer: the files are read in memory by the API and never stored. */
@Service()
export class ToolCamtApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/tools/camt-statement`;

  read(files: readonly File[]): Observable<ApiResponse<CamtView>> {
    return this.http.post<ApiResponse<CamtView>>(`${this.base}/read`, this.form(files), {
      context: handleErrorsLocally(413, 422),
    });
  }

  /** The CSV of the given rows of the same files, in the same order. */
  csv(files: readonly File[], rows: readonly number[]): Observable<Blob> {
    const form = this.form(files);
    form.append('rows', rows.join(','));
    return this.http.post(`${this.base}/csv`, form, {
      responseType: 'blob',
      context: handleErrorsLocally(413, 422),
    });
  }

  private form(files: readonly File[]): FormData {
    const form = new FormData();
    for (const file of files) {
      form.append('files', file, file.name);
    }
    return form;
  }
}
