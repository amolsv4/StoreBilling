package com.retailpos.dashboard.dto;

import java.util.List;

/**
 * Top-selling products by revenue.
 */
public record TopProductsResponse(
        String currency,
        List<TopProduct> products
) {
}
