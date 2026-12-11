package com.retailpos.dashboard.service;

import com.retailpos.auth.userdetails.UserPrincipal;
import com.retailpos.dashboard.dto.CategorySalesResponse;
import com.retailpos.dashboard.dto.DashboardQuery;
import com.retailpos.dashboard.dto.HourlySalesResponse;
import com.retailpos.dashboard.dto.InventoryAlertsResponse;
import com.retailpos.dashboard.dto.KpiResponse;
import com.retailpos.dashboard.dto.PaymentMethodsResponse;
import com.retailpos.dashboard.dto.RevenueProfitResponse;
import com.retailpos.dashboard.dto.SalesTrendResponse;
import com.retailpos.dashboard.dto.TopProductsResponse;
import com.retailpos.dashboard.dto.TransactionRow;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

/**
 * Dashboard analytics. Every method takes the authenticated caller and derives what they may see from
 * it (organization, accessible stores, own-sales-only, per-widget permissions), so the same service
 * can never return a wider slice than the caller is entitled to.
 */
public interface DashboardService {

    KpiResponse kpis(UserPrincipal caller, DashboardQuery query);

    SalesTrendResponse salesTrend(UserPrincipal caller, DashboardQuery query, TrendGranularity granularity);

    HourlySalesResponse hourlySales(UserPrincipal caller, DashboardQuery query);

    CategorySalesResponse salesByCategory(UserPrincipal caller, DashboardQuery query);

    PaymentMethodsResponse paymentMethods(UserPrincipal caller, DashboardQuery query);

    RevenueProfitResponse revenueProfit(UserPrincipal caller, DashboardQuery query);

    TopProductsResponse topProducts(UserPrincipal caller, DashboardQuery query, int limit);

    /** @param search matches invoice number, customer name or cashier; sort/direction come from {@code pageable}. */
    Page<TransactionRow> transactions(UserPrincipal caller, DashboardQuery query, String search, Pageable pageable);

    InventoryAlertsResponse inventoryAlerts(UserPrincipal caller, Long storeId);
}
