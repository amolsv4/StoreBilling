package com.retailpos.dashboard.dto;

import java.math.BigDecimal;

/**
 * Sales of one product category.
 */
public record CategorySales(
        Long categoryId,
        String name,
        BigDecimal amount,
        BigDecimal quantity,
        BigDecimal percent
) {
}
