package com.retailpos.dashboard.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * Payment-method mix (largest first).
 */
public record PaymentMethodsResponse(
        String currency,
        BigDecimal total,
        List<PaymentMethodStat> methods
) {
}
