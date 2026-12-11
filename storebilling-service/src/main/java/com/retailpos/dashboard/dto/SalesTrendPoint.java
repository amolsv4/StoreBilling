package com.retailpos.dashboard.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Revenue and order count for one bucket; {@code date} is the first day of the day/week/month bucket.
 */
public record SalesTrendPoint(
        LocalDate date,
        BigDecimal revenue,
        long orders
) {
}
