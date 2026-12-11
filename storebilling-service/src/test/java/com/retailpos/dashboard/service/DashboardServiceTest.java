package com.retailpos.dashboard.service;

import com.retailpos.auth.AccessValidator;
import com.retailpos.auth.userdetails.UserPrincipal;
import com.retailpos.configuration.service.ConfigContext;
import com.retailpos.configuration.service.ConfigurationService;
import com.retailpos.configuration.service.ResolvedConfig;
import com.retailpos.dashboard.dto.CategorySalesResponse;
import com.retailpos.dashboard.dto.DashboardQuery;
import com.retailpos.dashboard.dto.HourlySalesResponse;
import com.retailpos.dashboard.dto.InventoryAlertsResponse;
import com.retailpos.dashboard.dto.KpiResponse;
import com.retailpos.dashboard.dto.TransactionRow;
import com.retailpos.dashboard.repository.DashboardQueryRepository;
import com.retailpos.dashboard.repository.DashboardQueryRepository.CategoryRow;
import com.retailpos.dashboard.repository.DashboardQueryRepository.OpenBillsRow;
import com.retailpos.dashboard.repository.DashboardQueryRepository.SaleScope;
import com.retailpos.dashboard.repository.DashboardQueryRepository.StockRow;
import com.retailpos.dashboard.repository.DashboardQueryRepository.StoreInfo;
import com.retailpos.dashboard.repository.DashboardQueryRepository.TimedAmount;
import com.retailpos.dashboard.repository.DashboardQueryRepository.TransactionRecord;
import com.retailpos.payment.entity.PaymentMethod;
import com.retailpos.sale.entity.SaleStatus;
import com.retailpos.terminal.repository.TerminalRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.GrantedAuthority;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class DashboardServiceTest {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private static final long ORG = 100L;
    private static final long STORE_A = 5L;
    private static final long STORE_B = 7L;

    @Mock
    private DashboardQueryRepository repository;
    @Mock
    private TerminalRepository terminalRepository;
    @Mock
    private ConfigurationService configurationService;

    private DashboardServiceImpl service;

    @BeforeEach
    void setUp() {
        // 2026-10-14 10:00 UTC = 15:30 in Kolkata, so "today" is the 14th in both zones.
        Clock clock = Clock.fixed(Instant.parse("2026-10-14T10:00:00Z"), ZoneOffset.UTC);
        service = new DashboardServiceImpl(repository, new AccessValidator(terminalRepository), configurationService, clock);

        when(repository.storesInScope(any())).thenReturn(List.of(new StoreInfo(STORE_A, "Store A", "Asia/Kolkata")));
        when(repository.currencies(any())).thenReturn(List.of("INR"));
        when(repository.completedSales(any(), any(), any())).thenReturn(List.of());
        when(repository.completedSaleLines(any(), any(), any())).thenReturn(List.of());
        when(configurationService.resolve(anyString(), any(ConfigContext.class))).thenReturn(ResolvedConfig.notFound("x"));
    }

    // ---------------------------------------------------------------- helpers

    private UserPrincipal caller(long id, Long orgId, boolean allStores, Set<Long> stores, List<String> roles, String... permissions) {
        List<GrantedAuthority> authorities = new ArrayList<>();
        roles.forEach(role -> authorities.add(UserPrincipal.roleAuthority(role)));
        for (String permission : permissions) {
            authorities.add(UserPrincipal.permissionAuthority(permission));
        }
        return new UserPrincipal(id, "user" + id, "hash", true, false, orgId, allStores, stores, authorities, roles);
    }

    /** Wall-clock instant -> the JVM-zone LocalDateTime that entities carry. */
    private static LocalDateTime jvm(String instant) {
        return LocalDateTime.ofInstant(Instant.parse(instant), ZoneId.systemDefault());
    }

    private static LocalDateTime istMidnight(String date) {
        return jvm(LocalDate.parse(date).atStartOfDay(IST).toInstant().toString());
    }

    private static DashboardQuery range(String from, String to) {
        return new DashboardQuery(LocalDate.parse(from), LocalDate.parse(to), null);
    }

    private UserPrincipal allSalesManager() {
        return caller(1L, ORG, false, Set.of(STORE_A, STORE_B), List.of("STORE_MANAGER"),
                "DASHBOARD_VIEW", "DASHBOARD_SALES");
    }

    // -------------------------------------------------------------------- KPIs

    @Test
    void kpisBucketByDayInTheStoreTimeZoneAndZeroFillTheTrend() {
        // Window 12th..14th IST. The first sale is 20:00Z on the 12th = 01:30 IST on the 13th.
        when(repository.completedSales(any(), eq(istMidnight("2026-10-12")), eq(istMidnight("2026-10-15")))).thenReturn(List.of(
                new TimedAmount(jvm("2026-10-12T20:00:00Z"), new BigDecimal("100.00")),
                new TimedAmount(jvm("2026-10-13T05:00:00Z"), new BigDecimal("50.00"))));
        // Previous period of equal length: 9th..11th.
        when(repository.completedSales(any(), eq(istMidnight("2026-10-09")), eq(istMidnight("2026-10-12")))).thenReturn(List.of(
                new TimedAmount(jvm("2026-10-10T06:00:00Z"), new BigDecimal("60.00"))));
        when(repository.completedSaleLines(any(), eq(istMidnight("2026-10-12")), eq(istMidnight("2026-10-15")))).thenReturn(List.of(
                new TimedAmount(jvm("2026-10-13T05:00:00Z"), new BigDecimal("4.000"))));

        KpiResponse kpis = service.kpis(allSalesManager(), range("2026-10-12", "2026-10-14"));

        assertThat(kpis.timezone()).isEqualTo("Asia/Kolkata");
        assertThat(kpis.currency()).isEqualTo("INR");
        assertThat(kpis.revenue().value()).isEqualByComparingTo("150.00");
        assertThat(kpis.revenue().previous()).isEqualByComparingTo("60.00");
        assertThat(kpis.revenue().changePercent()).isEqualByComparingTo("150.0");
        assertThat(kpis.revenue().trend()).hasSize(3);
        assertThat(kpis.revenue().trend().get(0)).isEqualByComparingTo("0");
        assertThat(kpis.revenue().trend().get(1)).isEqualByComparingTo("150.00");
        assertThat(kpis.revenue().trend().get(2)).isEqualByComparingTo("0");
        assertThat(kpis.orders().value()).isEqualByComparingTo("2");
        assertThat(kpis.orders().previous()).isEqualByComparingTo("1");
        assertThat(kpis.averageOrderValue().value()).isEqualByComparingTo("75.00");
        assertThat(kpis.productsSold().value()).isEqualByComparingTo("4");
        assertThat(kpis.previousFrom()).isEqualTo(LocalDate.parse("2026-10-09"));
        assertThat(kpis.previousTo()).isEqualTo(LocalDate.parse("2026-10-11"));
    }

    @Test
    void changePercentIsNullWhenThereIsNothingToCompareAgainst() {
        KpiResponse kpis = service.kpis(allSalesManager(), range("2026-10-12", "2026-10-14"));

        assertThat(kpis.revenue().value()).isEqualByComparingTo("0");
        assertThat(kpis.revenue().changePercent()).isNull();
        assertThat(kpis.averageOrderValue().value()).isEqualByComparingTo("0");
    }

    @Test
    void todaysSalesComparesTodayWithYesterdayAndCarriesASevenDayTrend() {
        when(repository.completedSales(any(), eq(istMidnight("2026-10-08")), eq(istMidnight("2026-10-15")))).thenReturn(List.of(
                new TimedAmount(jvm("2026-10-13T06:00:00Z"), new BigDecimal("40.00")),
                new TimedAmount(jvm("2026-10-14T06:00:00Z"), new BigDecimal("100.00"))));

        KpiResponse kpis = service.kpis(allSalesManager(), range("2026-10-14", "2026-10-14"));

        assertThat(kpis.todaySales().value()).isEqualByComparingTo("100.00");
        assertThat(kpis.todaySales().previous()).isEqualByComparingTo("40.00");
        assertThat(kpis.todaySales().changePercent()).isEqualByComparingTo("150.0");
        assertThat(kpis.todaySales().trend()).hasSize(7);
    }

    @Test
    void aCallerWithoutDashboardSalesIsRestrictedToTheirOwnSales() {
        UserPrincipal cashier = caller(9L, ORG, false, Set.of(STORE_A), List.of("CASHIER"), "DASHBOARD_VIEW");

        KpiResponse kpis = service.kpis(cashier, range("2026-10-12", "2026-10-14"));

        ArgumentCaptor<SaleScope> scope = ArgumentCaptor.forClass(SaleScope.class);
        verify(repository, org.mockito.Mockito.atLeastOnce()).completedSales(scope.capture(), any(), any());
        assertThat(scope.getAllValues()).allSatisfy(s -> {
            assertThat(s.soldByUserId()).isEqualTo(9L);
            assertThat(s.organizationId()).isEqualTo(ORG);
            assertThat(s.storeIds()).containsExactly(STORE_A);
        });
        assertThat(kpis.ownDataOnly()).isTrue();
    }

    @Test
    void aCallerWithDashboardSalesSeesEveryCashiersSalesInTheirStores() {
        service.kpis(allSalesManager(), range("2026-10-12", "2026-10-14"));

        ArgumentCaptor<SaleScope> scope = ArgumentCaptor.forClass(SaleScope.class);
        verify(repository, org.mockito.Mockito.atLeastOnce()).completedSales(scope.capture(), any(), any());
        assertThat(scope.getAllValues()).allSatisfy(s -> {
            assertThat(s.soldByUserId()).isNull();
            assertThat(s.storeIds()).containsExactlyInAnyOrder(STORE_A, STORE_B);
        });
    }

    @Test
    void sensitiveFiguresAreOmittedUnlessTheCallerHoldsThePermission() {
        KpiResponse plain = service.kpis(allSalesManager(), range("2026-10-12", "2026-10-14"));

        assertThat(plain.openBills()).isNull();
        assertThat(plain.lowStockCount()).isNull();
        assertThat(plain.outOfStockCount()).isNull();
        assertThat(plain.profitAvailable()).isNull();
        verify(repository, never()).openBills(any());
        verify(repository, never()).stockAtOrBelow(any(), any());
    }

    @Test
    void financialInventoryAndProfitFiguresAppearForTheirPermissionHolders() {
        when(repository.openBills(any())).thenReturn(new OpenBillsRow(new BigDecimal("320.00"), 3));
        when(repository.stockAtOrBelow(any(), any())).thenReturn(List.of(
                new StockRow(STORE_A, "Store A", 1L, "SKU1", "Low item", new BigDecimal("4")),
                new StockRow(STORE_A, "Store A", 2L, "SKU2", "Gone item", BigDecimal.ZERO)));
        UserPrincipal owner = caller(2L, ORG, true, Set.of(), List.of("BUSINESS_OWNER"), "DASHBOARD_VIEW",
                "DASHBOARD_SALES", "DASHBOARD_FINANCIAL", "DASHBOARD_INVENTORY", "DASHBOARD_PROFIT");

        KpiResponse kpis = service.kpis(owner, range("2026-10-12", "2026-10-14"));

        assertThat(kpis.openBills().amount()).isEqualByComparingTo("320.00");
        assertThat(kpis.openBills().count()).isEqualTo(3);
        assertThat(kpis.lowStockCount()).isEqualTo(1);
        assertThat(kpis.outOfStockCount()).isEqualTo(1);
        // No cost price exists anywhere, so profit is explicitly reported as unavailable (not zero).
        assertThat(kpis.profitAvailable()).isFalse();
    }

    // ------------------------------------------------------------------ scoping

    @Test
    void aStoreScopedCallerCannotRequestAnotherStoreAndNothingIsQueried() {
        UserPrincipal manager = allSalesManager();

        assertThatExceptionOfType(AccessDeniedException.class)
                .isThrownBy(() -> service.kpis(manager, new DashboardQuery(LocalDate.parse("2026-10-12"),
                        LocalDate.parse("2026-10-14"), 999L)));

        verify(repository, never()).completedSales(any(), any(), any());
    }

    @Test
    void aCallerWithNoAccessibleStoresGetsEmptyFiguresWithoutQueryingSales() {
        UserPrincipal nobody = caller(3L, ORG, false, Set.of(), List.of("CASHIER"), "DASHBOARD_VIEW", "DASHBOARD_SALES");

        KpiResponse kpis = service.kpis(nobody, range("2026-10-12", "2026-10-14"));

        assertThat(kpis.revenue().value()).isEqualByComparingTo("0");
        verify(repository, never()).completedSales(any(), any(), any());
        assertThat(service.transactions(nobody, range("2026-10-12", "2026-10-14"), null, PageRequest.of(0, 10))).isEmpty();
        verify(repository, never()).transactions(any(), any(), any(), any(), anyString(), org.mockito.ArgumentMatchers.anyBoolean(), anyInt(), anyInt());
    }

    @Test
    void anOrganizationScopedAdminIsLimitedToTheirOrganizationButNotTheirStores() {
        UserPrincipal admin = caller(4L, ORG, false, Set.of(), List.of("ADMIN"), "DASHBOARD_VIEW", "DASHBOARD_SALES");

        service.kpis(admin, range("2026-10-12", "2026-10-14"));

        ArgumentCaptor<SaleScope> scope = ArgumentCaptor.forClass(SaleScope.class);
        verify(repository, org.mockito.Mockito.atLeastOnce()).completedSales(scope.capture(), any(), any());
        assertThat(scope.getAllValues()).allSatisfy(s -> {
            assertThat(s.organizationId()).isEqualTo(ORG);
            assertThat(s.storeIds()).isNull();
        });
    }

    @Test
    void aSuperAdminIsNotRestrictedToAnOrganization() {
        UserPrincipal superAdmin = caller(1L, ORG, true, Set.of(), List.of("SUPER_ADMIN"), "DASHBOARD_VIEW", "DASHBOARD_SALES");

        service.kpis(superAdmin, range("2026-10-12", "2026-10-14"));

        ArgumentCaptor<SaleScope> scope = ArgumentCaptor.forClass(SaleScope.class);
        verify(repository, org.mockito.Mockito.atLeastOnce()).completedSales(scope.capture(), any(), any());
        assertThat(scope.getAllValues()).allSatisfy(s -> assertThat(s.organizationId()).isNull());
    }

    // ----------------------------------------------------------------- time zone

    @Test
    void storesInDifferentZonesFallBackToTheConfiguredDefaultTimezone() {
        when(repository.storesInScope(any())).thenReturn(List.of(
                new StoreInfo(STORE_A, "A", "Asia/Kolkata"), new StoreInfo(STORE_B, "B", "America/New_York")));
        when(configurationService.resolve(eq("DEFAULT_TIMEZONE"), any(ConfigContext.class)))
                .thenReturn(new ResolvedConfig("DEFAULT_TIMEZONE", "Asia/Dubai", null, "GLOBAL", null, true));

        KpiResponse kpis = service.kpis(allSalesManager(), range("2026-10-12", "2026-10-14"));

        assertThat(kpis.timezone()).isEqualTo("Asia/Dubai");
    }

    @Test
    void anInvalidStoreTimezoneFallsBackToUtcInsteadOfFailing() {
        when(repository.storesInScope(any())).thenReturn(List.of(new StoreInfo(STORE_A, "A", "Not/AZone")));

        KpiResponse kpis = service.kpis(allSalesManager(), range("2026-10-12", "2026-10-14"));

        assertThat(kpis.timezone()).isEqualTo("UTC");
    }

    // -------------------------------------------------------------------- charts

    @Test
    void hourlySalesUseTheBusinessZoneAndFlagThePeakHour() {
        when(repository.completedSales(any(), any(), any())).thenReturn(List.of(
                new TimedAmount(jvm("2026-10-13T20:00:00Z"), new BigDecimal("30.00")),   // 01:30 IST
                new TimedAmount(jvm("2026-10-13T20:10:00Z"), new BigDecimal("20.00")),   // 01:40 IST
                new TimedAmount(jvm("2026-10-13T05:00:00Z"), new BigDecimal("10.00"))));  // 10:30 IST

        HourlySalesResponse hourly = service.hourlySales(allSalesManager(), range("2026-10-13", "2026-10-14"));

        assertThat(hourly.points()).hasSize(24);
        assertThat(hourly.points().get(1).revenue()).isEqualByComparingTo("50.00");
        assertThat(hourly.points().get(1).orders()).isEqualTo(2);
        assertThat(hourly.points().get(10).revenue()).isEqualByComparingTo("10.00");
        assertThat(hourly.peakHour()).isEqualTo(1);
    }

    @Test
    void hourlySalesHaveNoPeakWhenThereAreNoSales() {
        assertThat(service.hourlySales(allSalesManager(), range("2026-10-13", "2026-10-14")).peakHour()).isNull();
    }

    @Test
    void categorySalesAreRankedWithPercentagesAndTheTailIsFoldedIntoOther() {
        List<CategoryRow> rows = new ArrayList<>();
        for (int i = 1; i <= 10; i++) {
            rows.add(new CategoryRow((long) i, "Cat " + i, new BigDecimal(100 - i * 5), BigDecimal.ONE));
        }
        when(repository.salesByCategory(any(), any(), any())).thenReturn(rows);

        CategorySalesResponse response = service.salesByCategory(allSalesManager(), range("2026-10-12", "2026-10-14"));

        assertThat(response.categories()).hasSize(9);
        assertThat(response.categories().get(8).name()).isEqualTo("Other");
        assertThat(response.categories().get(8).categoryId()).isNull();
        BigDecimal sumOfPercents = response.categories().stream().map(c -> c.percent()).reduce(BigDecimal.ZERO, BigDecimal::add);
        assertThat(sumOfPercents.doubleValue()).isBetween(99.5, 100.5);
    }

    // -------------------------------------------------------------- transactions

    @Test
    void searchTermsAreLowerCasedAndWildcardsEscaped() {
        assertThat(DashboardServiceImpl.likePattern("  INV-50%_Off!  ")).isEqualTo("%inv-50!%!_off!!%");
        assertThat(DashboardServiceImpl.likePattern("   ")).isNull();
        assertThat(DashboardServiceImpl.likePattern(null)).isNull();
    }

    @Test
    void transactionsMapStatusCustomerCashierAndPaymentMethods() {
        when(repository.transactions(any(), any(), any(), any(), anyString(), org.mockito.ArgumentMatchers.anyBoolean(), anyInt(), anyInt()))
                .thenReturn(List.of(
                        new TransactionRecord(11L, "INV-1", jvm("2026-10-13T20:00:00Z"), "Asha Rao", "Ravi", "Kumar", "ravi",
                                new BigDecimal("250.00"), SaleStatus.COMPLETED, "INR"),
                        new TransactionRecord(12L, null, jvm("2026-10-13T21:00:00Z"), null, null, null, "ravi",
                                new BigDecimal("80.00"), SaleStatus.HELD, "INR")));
        when(repository.countTransactions(any(), any(), any(), any())).thenReturn(2L);
        when(repository.paymentMethodsBySale(anyList())).thenReturn(Map.of(11L, List.of(PaymentMethod.CASH, PaymentMethod.UPI)));

        Page<TransactionRow> page = service.transactions(allSalesManager(), range("2026-10-13", "2026-10-14"), null, PageRequest.of(0, 10));

        assertThat(page.getTotalElements()).isEqualTo(2);
        TransactionRow completed = page.getContent().get(0);
        assertThat(completed.status()).isEqualTo("COMPLETED");
        assertThat(completed.customerName()).isEqualTo("Asha Rao");
        assertThat(completed.cashierName()).isEqualTo("Ravi Kumar");
        assertThat(completed.paymentMethods()).containsExactly("CASH", "UPI");
        assertThat(completed.date().getOffset().getTotalSeconds()).isEqualTo(19800);
        TransactionRow open = page.getContent().get(1);
        assertThat(open.status()).isEqualTo("PENDING");
        assertThat(open.customerName()).isEqualTo("Walk-in customer");
        assertThat(open.cashierName()).isEqualTo("ravi");
        assertThat(open.paymentMethods()).isEmpty();
    }

    @Test
    void unknownSortKeysFallBackToTheDateColumnAndNeverReachTheQuery() {
        when(repository.countTransactions(any(), any(), any(), any())).thenReturn(0L);

        service.transactions(allSalesManager(), range("2026-10-13", "2026-10-14"), null,
                PageRequest.of(0, 10, Sort.by(Sort.Direction.ASC, "1; drop table sale")));

        ArgumentCaptor<String> expression = ArgumentCaptor.forClass(String.class);
        verify(repository).transactions(any(), any(), any(), any(), expression.capture(),
                org.mockito.ArgumentMatchers.anyBoolean(), anyInt(), anyInt());
        assertThat(expression.getValue()).isEqualTo("coalesce(s.completedDate, s.saleDate)");
    }

    @Test
    void knownSortKeysMapToTheirColumnAndDirection() {
        when(repository.countTransactions(any(), any(), any(), any())).thenReturn(0L);

        service.transactions(allSalesManager(), range("2026-10-13", "2026-10-14"), null,
                PageRequest.of(0, 10, Sort.by(Sort.Direction.ASC, "total")));

        verify(repository).transactions(any(), any(), any(), any(), eq("s.totalAmount"), eq(true), anyInt(), anyInt());
    }

    // ----------------------------------------------------------------- inventory

    @Test
    void lowStockUsesEachStoresOwnThresholdAndOutOfStockIsZeroOrLess() {
        when(repository.storesInScope(any())).thenReturn(List.of(
                new StoreInfo(STORE_A, "Store A", "UTC"), new StoreInfo(STORE_B, "Store B", "UTC")));
        when(configurationService.resolve(eq("LOW_STOCK_THRESHOLD"), eq(ConfigContext.ofStore(STORE_A))))
                .thenReturn(new ResolvedConfig("LOW_STOCK_THRESHOLD", "20", null, "STORE", STORE_A, true));
        when(configurationService.resolve(eq("LOW_STOCK_THRESHOLD"), eq(ConfigContext.ofStore(STORE_B))))
                .thenReturn(new ResolvedConfig("LOW_STOCK_THRESHOLD", "10", null, "DEFAULT", null, true));
        when(repository.stockAtOrBelow(any(), any())).thenReturn(List.of(
                new StockRow(STORE_A, "Store A", 1L, "S1", "Out", BigDecimal.ZERO),
                new StockRow(STORE_A, "Store A", 2L, "S2", "Low in A (15 <= 20)", new BigDecimal("15")),
                new StockRow(STORE_B, "Store B", 3L, "S3", "Fine in B (15 > 10)", new BigDecimal("15")),
                new StockRow(STORE_B, "Store B", 4L, "S4", "Low in B", new BigDecimal("9"))));

        InventoryAlertsResponse alerts = service.inventoryAlerts(allSalesManager(), null);

        assertThat(alerts.outOfStockCount()).isEqualTo(1);
        assertThat(alerts.lowStockCount()).isEqualTo(2);
        assertThat(alerts.lowStock()).extracting(a -> a.sku()).containsExactly("S2", "S4");
        ArgumentCaptor<BigDecimal> max = ArgumentCaptor.forClass(BigDecimal.class);
        verify(repository).stockAtOrBelow(any(), max.capture());
        assertThat(max.getValue()).isEqualByComparingTo("20");
    }

    @Test
    void anUnsetOrInvalidThresholdDefaultsToTen() {
        when(configurationService.resolve(eq("LOW_STOCK_THRESHOLD"), any(ConfigContext.class)))
                .thenReturn(new ResolvedConfig("LOW_STOCK_THRESHOLD", "lots", null, "STORE", STORE_A, true));
        when(repository.stockAtOrBelow(any(), any())).thenReturn(List.of(
                new StockRow(STORE_A, "Store A", 1L, "S1", "Low", new BigDecimal("10"))));

        InventoryAlertsResponse alerts = service.inventoryAlerts(allSalesManager(), null);

        assertThat(alerts.lowStockCount()).isEqualTo(1);
        assertThat(alerts.lowStock().get(0).threshold()).isEqualByComparingTo("10");
    }

    @Test
    void inventoryAlertsForAStoreOutsideTheCallersScopeAreDenied() {
        assertThatExceptionOfType(AccessDeniedException.class)
                .isThrownBy(() -> service.inventoryAlerts(allSalesManager(), 999L));
        verify(repository, never()).stockAtOrBelow(any(), any());
        verify(repository, never()).recentRestocks(any(), any(), anyInt());
    }

    @Test
    void salesTrendGroupsDaysIntoWeeksStartingOnMonday() {
        when(repository.completedSales(any(), eq(istMidnight("2026-10-05")), eq(istMidnight("2026-10-19")))).thenReturn(List.of(
                new TimedAmount(jvm("2026-10-06T06:00:00Z"), new BigDecimal("10.00")),   // Tue 6th (week of 5th)
                new TimedAmount(jvm("2026-10-11T06:00:00Z"), new BigDecimal("5.00")),    // Sun 11th (week of 5th)
                new TimedAmount(jvm("2026-10-12T06:00:00Z"), new BigDecimal("7.00"))));  // Mon 12th (week of 12th)

        var trend = service.salesTrend(allSalesManager(), range("2026-10-05", "2026-10-18"), TrendGranularity.WEEK);

        assertThat(trend.granularity()).isEqualTo("WEEK");
        assertThat(trend.current()).hasSize(2);
        assertThat(trend.current().get(0).date()).isEqualTo(LocalDate.parse("2026-10-05"));
        assertThat(trend.current().get(0).revenue()).isEqualByComparingTo("15.00");
        assertThat(trend.current().get(0).orders()).isEqualTo(2);
        assertThat(trend.current().get(1).revenue()).isEqualByComparingTo("7.00");
    }
}
