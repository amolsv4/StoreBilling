package com.retailpos.dashboard.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

/**
 * A recent stock increase from a purchase receipt or an incoming transfer.
 */
public record RestockedItem(
        Long productId,
        String sku,
        String name,
        String storeName,
        BigDecimal quantityAdded,
        OffsetDateTime date,
        String source
) {
}
