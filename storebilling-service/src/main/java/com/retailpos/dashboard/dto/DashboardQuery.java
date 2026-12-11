package com.retailpos.dashboard.dto;

import java.time.LocalDate;

/**
 * Validated request window shared by every dashboard endpoint: an inclusive calendar-date range in the
 * dashboard time zone, optionally narrowed to one store.
 */
public record DashboardQuery(
        LocalDate from,
        LocalDate to,
        Long storeId
) {
}
