package com.retailpos.dashboard.dto;

import java.math.BigDecimal;

/**
 * Value and count of bills that have items but are not paid/completed yet (DRAFT or HELD).
 */
public record OpenBills(
        BigDecimal amount,
        long count
) {
}
