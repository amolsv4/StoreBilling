package com.retailpos.dashboard.dto;

import java.math.BigDecimal;

/**
 * Sales for one hour of the day (0-23) summed over the requested range.
 */
public record HourlyPoint(
        int hour,
        BigDecimal revenue,
        long orders
) {
}
