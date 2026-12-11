package com.retailpos.dashboard.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Daily revenue and, when cost data exists, profit ({@code null} otherwise).
 */
public record RevenueProfitPoint(
        LocalDate date,
        BigDecimal revenue,
        BigDecimal profit
) {
}
