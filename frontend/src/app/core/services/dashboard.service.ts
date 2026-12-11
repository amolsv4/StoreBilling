import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, PageResponse } from '../models/api-response.model';
import {
  CategorySalesResponse,
  HourlySalesResponse,
  InventoryAlertsResponse,
  KpiResponse,
  PaymentMethodsResponse,
  RevenueProfitResponse,
  SalesTrendResponse,
  TopProductsResponse,
  TransactionQuery,
  TransactionRow,
  TrendGranularity
} from '../models/dashboard.model';
import { DateRange } from './dashboard-filter.service';

/**
 * Typed client for `/api/v1/dashboard/*`. One method per widget so each can load, fail and be
 * authorized independently; the server decides what the caller may see (this layer only transports).
 */
@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/dashboard`;

  kpis(range: DateRange, storeId: number | null): Observable<KpiResponse> {
    return this.get<KpiResponse>('kpis', this.params(range, storeId));
  }

  salesTrend(range: DateRange, storeId: number | null, granularity: TrendGranularity): Observable<SalesTrendResponse> {
    return this.get<SalesTrendResponse>('sales-trend', this.params(range, storeId).set('granularity', granularity));
  }

  hourlySales(range: DateRange, storeId: number | null): Observable<HourlySalesResponse> {
    return this.get<HourlySalesResponse>('hourly-sales', this.params(range, storeId));
  }

  salesByCategory(range: DateRange, storeId: number | null): Observable<CategorySalesResponse> {
    return this.get<CategorySalesResponse>('sales-by-category', this.params(range, storeId));
  }

  paymentMethods(range: DateRange, storeId: number | null): Observable<PaymentMethodsResponse> {
    return this.get<PaymentMethodsResponse>('payment-methods', this.params(range, storeId));
  }

  revenueProfit(range: DateRange, storeId: number | null): Observable<RevenueProfitResponse> {
    return this.get<RevenueProfitResponse>('revenue-profit', this.params(range, storeId));
  }

  topProducts(range: DateRange, storeId: number | null, limit = 5): Observable<TopProductsResponse> {
    return this.get<TopProductsResponse>('top-products', this.params(range, storeId).set('limit', limit));
  }

  inventoryAlerts(storeId: number | null): Observable<InventoryAlertsResponse> {
    let params = new HttpParams();
    if (storeId !== null) {
      params = params.set('storeId', storeId);
    }
    return this.get<InventoryAlertsResponse>('inventory-alerts', params);
  }

  transactions(query: TransactionQuery): Observable<PageResponse<TransactionRow>> {
    let params = this.params({ from: query.from, to: query.to }, query.storeId)
      .set('page', query.page)
      .set('size', query.size)
      .set('sort', `${query.sort},${query.direction}`);
    if (query.search.trim()) {
      params = params.set('q', query.search.trim());
    }
    return this.get<PageResponse<TransactionRow>>('recent-transactions', params);
  }

  private params(range: DateRange, storeId: number | null): HttpParams {
    let params = new HttpParams().set('from', range.from).set('to', range.to);
    if (storeId !== null) {
      params = params.set('storeId', storeId);
    }
    return params;
  }

  private get<T>(path: string, params: HttpParams): Observable<T> {
    return this.http.get<ApiResponse<T>>(`${this.baseUrl}/${path}`, { params }).pipe(map((res) => res.data));
  }
}
