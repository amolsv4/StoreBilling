package com.retailpos.dashboard.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * One KPI value with its comparison and sparkline.
 *
 * @param previous      same metric for the preceding period of equal length
 * @param changePercent percent change vs {@code previous}; {@code null} when there is nothing to compare against
 * @param trend         one value per day of the period (zero-filled), oldest first
 */
public record Metric(
        BigDecimal value,
        BigDecimal previous,
        BigDecimal changePercent,
        List<BigDecimal> trend
) {
}
