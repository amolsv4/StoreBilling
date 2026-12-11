import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { Permission } from '../models/permission.model';

/** The server's permission catalog (`GET /permissions`) - the single source of truth for role editors. */
@Injectable({ providedIn: 'root' })
export class PermissionService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/permissions`;

  list(): Observable<Permission[]> {
    return this.http.get<ApiResponse<Permission[]>>(this.baseUrl).pipe(map((res) => res.data));
  }
}
