import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { Area10Response } from '../models/area10.model';

/** Quality and maintenance (Area 10) dashboard of the quality module. */
@Service()
export class Area10ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/quality`;

  getDashboard(): Observable<Area10Response> {
    return this.http.get<Area10Response>(`${this.base}/area10/dashboard`);
  }
}
