package com.retailpos.dashboard.controller;

import com.retailpos.auth.userdetails.UserPrincipal;
import com.retailpos.common.dto.ApiResponse;
import com.retailpos.common.exception.BusinessException;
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
import com.retailpos.dashboard.service.DashboardService;
import com.retailpos.dashboard.service.TrendGranularity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/**
 * Read-only analytics. One endpoint per widget so each can load, fail and be authorized on its own;
 * the permission on each method is the coarse gate, and {@link DashboardService} then narrows the data
 * to the caller's organization, stores and (without DASHBOARD_SALES) their own sales.
 */
@RestController
@RequestMapping("/api/v1/dashboard")
public class DashboardController {

    static final int MAX_RANGE_DAYS = 366;
    static final int MAX_PAGE_SIZE = 100;
    static final int MAX_TOP_PRODUCTS = 20;

    private final DashboardService dashboardService;

    public DashboardController(DashboardService dashboardService) {
        this.dashboardService = dashboardService;
    }

    @GetMapping("/kpis")
    @PreAuthorize("hasAuthority('DASHBOARD_VIEW')")
    public ApiResponse<KpiResponse> kpis(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                         @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                         @RequestParam(required = false) Long storeId,
                                         @AuthenticationPrincipal UserPrincipal principal) {
        return ApiResponse.success(dashboardService.kpis(principal, query(from, to, storeId)));
    }

    @GetMapping("/sales-trend")
    @PreAuthorize("hasAuthority('DASHBOARD_SALES')")
    public ApiResponse<SalesTrendResponse> salesTrend(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long storeId,
            @RequestParam(defaultValue = "DAY") TrendGranularity granularity,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ApiResponse.success(dashboardService.salesTrend(principal, query(from, to, storeId), granularity));
    }

    @GetMapping("/hourly-sales")
    @PreAuthorize("hasAuthority('DASHBOARD_SALES')")
    public ApiResponse<HourlySalesResponse> hourlySales(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long storeId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ApiResponse.success(dashboardService.hourlySales(principal, query(from, to, storeId)));
    }

    @GetMapping("/sales-by-category")
    @PreAuthorize("hasAuthority('DASHBOARD_SALES')")
    public ApiResponse<CategorySalesResponse> salesByCategory(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long storeId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ApiResponse.success(dashboardService.salesByCategory(principal, query(from, to, storeId)));
    }

    @GetMapping("/payment-methods")
    @PreAuthorize("hasAuthority('DASHBOARD_FINANCIAL')")
    public ApiResponse<PaymentMethodsResponse> paymentMethods(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long storeId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ApiResponse.success(dashboardService.paymentMethods(principal, query(from, to, storeId)));
    }

    @GetMapping("/revenue-profit")
    @PreAuthorize("hasAuthority('DASHBOARD_PROFIT')")
    public ApiResponse<RevenueProfitResponse> revenueProfit(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long storeId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ApiResponse.success(dashboardService.revenueProfit(principal, query(from, to, storeId)));
    }

    @GetMapping("/top-products")
    @PreAuthorize("hasAuthority('DASHBOARD_SALES')")
    public ApiResponse<TopProductsResponse> topProducts(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long storeId,
            @RequestParam(defaultValue = "5") int limit,
            @AuthenticationPrincipal UserPrincipal principal) {
        int bounded = Math.max(1, Math.min(limit, MAX_TOP_PRODUCTS));
        return ApiResponse.success(dashboardService.topProducts(principal, query(from, to, storeId), bounded));
    }

    @GetMapping("/recent-transactions")
    @PreAuthorize("hasAuthority('DASHBOARD_VIEW')")
    public ApiResponse<Page<TransactionRow>> recentTransactions(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long storeId,
            @RequestParam(name = "q", required = false) String search,
            Pageable pageable,
            @AuthenticationPrincipal UserPrincipal principal) {
        Pageable bounded = PageRequest.of(pageable.getPageNumber(), Math.min(pageable.getPageSize(), MAX_PAGE_SIZE),
                pageable.getSort());
        return ApiResponse.success(dashboardService.transactions(principal, query(from, to, storeId), search, bounded));
    }

    @GetMapping("/inventory-alerts")
    @PreAuthorize("hasAuthority('DASHBOARD_INVENTORY')")
    public ApiResponse<InventoryAlertsResponse> inventoryAlerts(@RequestParam(required = false) Long storeId,
                                                                @AuthenticationPrincipal UserPrincipal principal) {
        return ApiResponse.success(dashboardService.inventoryAlerts(principal, storeId));
    }

    static DashboardQuery query(LocalDate from, LocalDate to, Long storeId) {
        if (to.isBefore(from)) {
            throw new BusinessException("'to' must not be before 'from'.", "INVALID_DATE_RANGE");
        }
        if (ChronoUnit.DAYS.between(from, to) >= MAX_RANGE_DAYS) {
            throw new BusinessException("The date range may not exceed " + MAX_RANGE_DAYS + " days.", "INVALID_DATE_RANGE");
        }
        return new DashboardQuery(from, to, storeId);
    }
}
