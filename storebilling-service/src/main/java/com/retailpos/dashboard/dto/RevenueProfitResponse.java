package com.retailpos.dashboard.dto;

import java.util.List;

/**
 * Revenue-vs-profit series. {@code profitAvailable} stays false until product cost data is captured
 * (nothing in the schema records cost price today), in which case every {@code profit} is {@code null}.
 */
public record RevenueProfitResponse(
        String timezone,
        String currency,
        boolean profitAvailable,
        List<RevenueProfitPoint> points
) {
}
