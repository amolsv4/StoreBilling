package com.retailpos.dashboard.controller;

import com.retailpos.common.exception.BusinessException;
import com.retailpos.dashboard.DashboardPermissions;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;

import java.lang.reflect.Method;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

class DashboardControllerTest {

    @Test
    void aReversedDateRangeIsRejected() {
        assertThatExceptionOfType(BusinessException.class)
                .isThrownBy(() -> DashboardController.query(LocalDate.parse("2026-10-14"), LocalDate.parse("2026-10-13"), null));
    }

    @Test
    void aRangeOverAYearIsRejectedButExactlyAYearIsAllowed() {
        LocalDate from = LocalDate.parse("2026-01-01");

        assertThatExceptionOfType(BusinessException.class)
                .isThrownBy(() -> DashboardController.query(from, from.plusDays(DashboardController.MAX_RANGE_DAYS), null));
        assertThatCode(() -> DashboardController.query(from, from.plusDays(DashboardController.MAX_RANGE_DAYS - 1), null))
                .doesNotThrowAnyException();
    }

    @Test
    void aSingleDayAndAStoreFilterAreAccepted() {
        var query = DashboardController.query(LocalDate.parse("2026-10-14"), LocalDate.parse("2026-10-14"), 5L);

        assertThat(query.storeId()).isEqualTo(5L);
        assertThat(query.from()).isEqualTo(query.to());
    }

    /**
     * Safety net: the permission annotation is the first line of defence for every dashboard endpoint, so a
     * new endpoint added without one (which would be open to any authenticated user) fails this test.
     */
    @Test
    void everyEndpointIsGuardedByTheExpectedDashboardPermission() {
        Map<String, String> expected = Map.of(
                "kpis", DashboardPermissions.VIEW,
                "recentTransactions", DashboardPermissions.VIEW,
                "salesTrend", DashboardPermissions.SALES,
                "hourlySales", DashboardPermissions.SALES,
                "salesByCategory", DashboardPermissions.SALES,
                "topProducts", DashboardPermissions.SALES,
                "paymentMethods", DashboardPermissions.FINANCIAL,
                "revenueProfit", DashboardPermissions.PROFIT,
                "inventoryAlerts", DashboardPermissions.INVENTORY);

        List<Method> endpoints = Arrays.stream(DashboardController.class.getDeclaredMethods())
                .filter(method -> method.isAnnotationPresent(GetMapping.class))
                .toList();

        assertThat(endpoints).extracting(Method::getName).containsExactlyInAnyOrderElementsOf(expected.keySet());
        for (Method endpoint : endpoints) {
            PreAuthorize guard = endpoint.getAnnotation(PreAuthorize.class);
            assertThat(guard).as("@PreAuthorize on %s", endpoint.getName()).isNotNull();
            assertThat(guard.value()).as(endpoint.getName())
                    .isEqualTo("hasAuthority('" + expected.get(endpoint.getName()) + "')");
        }
    }
}
