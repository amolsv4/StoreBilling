package com.retailpos.dashboard.dto;

import java.math.BigDecimal;

/**
 * One best-selling product (name and SKU as captured on the sale line).
 *
 * @param sharePercent revenue as a percentage of the best seller's (the first product is 100)
 */
public record TopProduct(
        Long productId,
        String name,
        String sku,
        BigDecimal quantity,
        BigDecimal revenue,
        BigDecimal sharePercent
) {
}
