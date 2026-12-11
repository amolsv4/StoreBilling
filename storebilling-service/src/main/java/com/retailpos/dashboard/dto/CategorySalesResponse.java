package com.retailpos.dashboard.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * Category-wise sales distribution (largest first).
 */
public record CategorySalesResponse(
        String currency,
        BigDecimal total,
        List<CategorySales> categories
) {
}
