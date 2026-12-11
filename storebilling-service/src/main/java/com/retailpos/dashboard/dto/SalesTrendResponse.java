package com.retailpos.dashboard.dto;

import java.util.List;

/**
 * Current and previous-period series (same bucketing) for the sales overview chart.
 */
public record SalesTrendResponse(
        String timezone,
        String currency,
        String granularity,
        List<SalesTrendPoint> current,
        List<SalesTrendPoint> previous
) {
}
