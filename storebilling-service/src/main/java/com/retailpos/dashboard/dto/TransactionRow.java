package com.retailpos.dashboard.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * One row of the transactions table.
 *
 * @param date   instant with the dashboard time zone's offset, so browsers render the right local time
 * @param status COMPLETED, or PENDING for a bill that is still open (DRAFT/HELD)
 */
public record TransactionRow(
        Long id,
        String invoiceNumber,
        OffsetDateTime date,
        String customerName,
        String cashierName,
        List<String> paymentMethods,
        BigDecimal total,
        String status,
        String currency
) {
}
