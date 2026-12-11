package com.retailpos.dashboard.dto;

import java.math.BigDecimal;

/**
 * A product at or below its store's low-stock threshold (or out of stock).
 */
public record StockAlert(
        Long productId,
        String sku,
        String name,
        Long storeId,
        String storeName,
        BigDecimal quantityOnHand,
        BigDecimal threshold
) {
}
