package com.retailpos.dashboard.dto;

import java.util.List;

/**
 * Always 24 points; {@code peakHour} is the hour with the highest revenue, or {@code null} when there were no sales.
 */
public record HourlySalesResponse(
        String timezone,
        String currency,
        List<HourlyPoint> points,
        Integer peakHour
) {
}
