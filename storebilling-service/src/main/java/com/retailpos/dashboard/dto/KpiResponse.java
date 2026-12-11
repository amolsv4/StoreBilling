package com.retailpos.dashboard.dto;

import java.time.LocalDate;

/**
 * Headline KPIs. Fields the caller is not permitted to see are {@code null} (omitted), not zero:
 * {@code openBills} needs DASHBOARD_FINANCIAL, the stock counts need DASHBOARD_INVENTORY and
 * {@code profitAvailable} is only present for DASHBOARD_PROFIT holders.
 *
 * @param ownDataOnly true when the figures cover only the caller's own sales (no DASHBOARD_SALES)
 * @param currency    the single currency of the sales in scope, or {@code null} if mixed/none
 */
public record KpiResponse(
        String timezone,
        String currency,
        LocalDate from,
        LocalDate to,
        LocalDate previousFrom,
        LocalDate previousTo,
        boolean ownDataOnly,
        Metric todaySales,
        Metric orders,
        Metric revenue,
        Metric averageOrderValue,
        Metric productsSold,
        OpenBills openBills,
        Long lowStockCount,
        Long outOfStockCount,
        Boolean profitAvailable
) {
}
