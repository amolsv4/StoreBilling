package com.retailpos.dashboard.dto;

import java.util.List;

/**
 * Stock alerts. The counts cover everything in scope; the lists are the most urgent entries only.
 */
public record InventoryAlertsResponse(
        long lowStockCount,
        long outOfStockCount,
        List<StockAlert> lowStock,
        List<StockAlert> outOfStock,
        List<RestockedItem> recentlyRestocked
) {
}
