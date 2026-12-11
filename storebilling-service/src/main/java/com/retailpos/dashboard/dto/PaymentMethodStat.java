package com.retailpos.dashboard.dto;

import java.math.BigDecimal;

/**
 * Count and value of completed payments made with one method.
 */
public record PaymentMethodStat(
        String method,
        long count,
        BigDecimal amount,
        BigDecimal percent
) {
}
