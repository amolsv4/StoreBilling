package com.retailpos.dashboard.service;

import com.retailpos.auth.AccessValidator;
import com.retailpos.auth.userdetails.UserPrincipal;
import com.retailpos.configuration.service.ConfigContext;
import com.retailpos.configuration.service.ConfigurationService;
import com.retailpos.configuration.service.ResolvedConfig;
import com.retailpos.dashboard.DashboardPermissions;
import com.retailpos.dashboard.dto.CategorySales;
import com.retailpos.dashboard.dto.CategorySalesResponse;
import com.retailpos.dashboard.dto.DashboardQuery;
import com.retailpos.dashboard.dto.HourlyPoint;
import com.retailpos.dashboard.dto.HourlySalesResponse;
import com.retailpos.dashboard.dto.InventoryAlertsResponse;
import com.retailpos.dashboard.dto.KpiResponse;
import com.retailpos.dashboard.dto.Metric;
import com.retailpos.dashboard.dto.OpenBills;
import com.retailpos.dashboard.dto.PaymentMethodStat;
import com.retailpos.dashboard.dto.PaymentMethodsResponse;
import com.retailpos.dashboard.dto.RestockedItem;
import com.retailpos.dashboard.dto.RevenueProfitPoint;
import com.retailpos.dashboard.dto.RevenueProfitResponse;
import com.retailpos.dashboard.dto.SalesTrendPoint;
import com.retailpos.dashboard.dto.SalesTrendResponse;
import com.retailpos.dashboard.dto.StockAlert;
import com.retailpos.dashboard.dto.TopProduct;
import com.retailpos.dashboard.dto.TopProductsResponse;
import com.retailpos.dashboard.dto.TransactionRow;
import com.retailpos.dashboard.repository.DashboardQueryRepository;
import com.retailpos.dashboard.repository.DashboardQueryRepository.CategoryRow;
import com.retailpos.dashboard.repository.DashboardQueryRepository.PaymentRow;
import com.retailpos.dashboard.repository.DashboardQueryRepository.RestockRow;
import com.retailpos.dashboard.repository.DashboardQueryRepository.SaleScope;
import com.retailpos.dashboard.repository.DashboardQueryRepository.StockRow;
import com.retailpos.dashboard.repository.DashboardQueryRepository.StoreInfo;
import com.retailpos.dashboard.repository.DashboardQueryRepository.TimedAmount;
import com.retailpos.dashboard.repository.DashboardQueryRepository.TopProductRow;
import com.retailpos.dashboard.repository.DashboardQueryRepository.TransactionRecord;
import com.retailpos.inventory.util.StoreScopeResolver;
import com.retailpos.payment.entity.PaymentMethod;
import com.retailpos.sale.entity.SaleStatus;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@Transactional(readOnly = true)
public class DashboardServiceImpl implements DashboardService {

    /** Region-style id ("UTC"); ZoneOffset.UTC would report its id as the unfriendly "Z". */
    private static final ZoneId UTC = ZoneId.of("UTC");
    private static final String SUPER_ADMIN_ROLE = "SUPER_ADMIN";
    private static final String LOW_STOCK_KEY = "LOW_STOCK_THRESHOLD";
    private static final String TIMEZONE_KEY = "DEFAULT_TIMEZONE";
    private static final BigDecimal DEFAULT_LOW_STOCK_THRESHOLD = BigDecimal.TEN;
    private static final BigDecimal HUNDRED = new BigDecimal("100");
    private static final int MAX_CATEGORIES = 8;
    private static final int STOCK_LIST_SIZE = 8;
    private static final int RESTOCK_LIST_SIZE = 8;
    private static final long RESTOCK_WINDOW_DAYS = 7;

    /** Whitelist of client-selectable sort keys -> JPQL expressions (never interpolate client input into JPQL). */
    private static final Map<String, String> SORT_EXPRESSIONS = Map.of(
            "date", "coalesce(s.completedDate, s.saleDate)",
            "invoice", "s.invoiceNumber",
            "customer", "c.name",
            "cashier", "u.username",
            "total", "s.totalAmount",
            "status", "s.status");

    private final DashboardQueryRepository repository;
    private final AccessValidator accessValidator;
    private final ConfigurationService configurationService;
    private final Clock clock;

    @Autowired
    public DashboardServiceImpl(DashboardQueryRepository repository, AccessValidator accessValidator,
                                ConfigurationService configurationService) {
        this(repository, accessValidator, configurationService, Clock.systemUTC());
    }

    DashboardServiceImpl(DashboardQueryRepository repository, AccessValidator accessValidator,
                         ConfigurationService configurationService, Clock clock) {
        this.repository = repository;
        this.accessValidator = accessValidator;
        this.configurationService = configurationService;
        this.clock = clock;
    }

    // ----------------------------------------------------------------- scope

    /** What this request may touch, resolved once from the caller. */
    private record Ctx(SaleScope scope, ZoneId zone, boolean empty, boolean ownOnly) {
    }

    private Ctx context(UserPrincipal caller, Long storeId) {
        // Throws 403 for an explicit store the caller may not access; otherwise defaults to their own stores.
        Set<Long> storeIds = StoreScopeResolver.resolve(caller, storeId, accessValidator);
        Long organizationId = isSuperAdmin(caller) ? null : caller.getOrganizationId();
        boolean ownOnly = !has(caller, DashboardPermissions.SALES);
        SaleScope scope = new SaleScope(organizationId, storeIds, ownOnly ? caller.getId() : null);
        boolean empty = storeIds != null && storeIds.isEmpty();
        return new Ctx(scope, empty ? UTC : zoneFor(scope), empty, ownOnly);
    }

    /**
     * The business time zone for day/hour bucketing: the zone shared by every store in scope (so picking
     * one store uses that store's zone), otherwise the DEFAULT_TIMEZONE configuration, otherwise UTC.
     */
    private ZoneId zoneFor(SaleScope scope) {
        Set<ZoneId> zones = new LinkedHashSet<>();
        for (StoreInfo store : repository.storesInScope(scope)) {
            zones.add(parseZone(store.timezone(), UTC));
        }
        if (zones.size() == 1) {
            return zones.iterator().next();
        }
        ResolvedConfig configured = configurationService.resolve(TIMEZONE_KEY,
                new ConfigContext(null, null, scope.organizationId(), null));
        return parseZone(configured != null && configured.found() ? configured.value() : null, UTC);
    }

    private static ZoneId parseZone(String id, ZoneId fallback) {
        if (id == null || id.isBlank()) {
            return fallback;
        }
        try {
            return ZoneId.of(id.trim());
        } catch (RuntimeException ex) {
            return fallback;
        }
    }

    private boolean has(UserPrincipal caller, String authority) {
        return caller.getAuthorities().stream().anyMatch(granted -> authority.equals(granted.getAuthority()));
    }

    private boolean isSuperAdmin(UserPrincipal caller) {
        return caller.getRoleCodes() != null && caller.getRoleCodes().contains(SUPER_ADMIN_ROLE);
    }

    // ---------------------------------------------------------------- windows

    /** Inclusive calendar-date range plus its [start, end) bounds in the JVM zone used for stored timestamps. */
    private record Window(LocalDate from, LocalDate to, LocalDateTime start, LocalDateTime end) {

        static Window of(LocalDate from, LocalDate to, ZoneId zone) {
            return new Window(from, to, toJvmLocal(from.atStartOfDay(zone)), toJvmLocal(to.plusDays(1).atStartOfDay(zone)));
        }

        long days() {
            return ChronoUnit.DAYS.between(from, to) + 1;
        }

        List<LocalDate> dates() {
            List<LocalDate> dates = new ArrayList<>();
            for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) {
                dates.add(d);
            }
            return dates;
        }
    }

    private static LocalDateTime toJvmLocal(ZonedDateTime zoned) {
        return zoned.withZoneSameInstant(ZoneId.systemDefault()).toLocalDateTime();
    }

    private static ZonedDateTime inZone(LocalDateTime jvmLocal, ZoneId zone) {
        return jvmLocal.atZone(ZoneId.systemDefault()).withZoneSameInstant(zone);
    }

    // -------------------------------------------------------------- aggregates

    /** Sum and count of a bucket. */
    private record Agg(BigDecimal sum, long count) {
        static final Agg ZERO = new Agg(BigDecimal.ZERO, 0);

        Agg plus(BigDecimal amount) {
            return new Agg(sum.add(amount), count + 1);
        }

        Agg plus(Agg other) {
            return new Agg(sum.add(other.sum), count + other.count);
        }
    }

    /** Day -> aggregate for every day of the window (zero-filled), bucketed in the business time zone. */
    private Map<LocalDate, Agg> daily(List<TimedAmount> rows, Window window, ZoneId zone) {
        Map<LocalDate, Agg> byDay = new LinkedHashMap<>();
        for (LocalDate date : window.dates()) {
            byDay.put(date, Agg.ZERO);
        }
        for (TimedAmount row : rows) {
            LocalDate day = inZone(row.at(), zone).toLocalDate();
            byDay.computeIfPresent(day, (d, agg) -> agg.plus(row.amount()));
        }
        return byDay;
    }

    private static BigDecimal total(Map<LocalDate, Agg> byDay) {
        return byDay.values().stream().map(Agg::sum).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private static long count(Map<LocalDate, Agg> byDay) {
        return byDay.values().stream().mapToLong(Agg::count).sum();
    }

    private static BigDecimal average(BigDecimal sum, long count) {
        return count == 0 ? BigDecimal.ZERO : sum.divide(BigDecimal.valueOf(count), 2, RoundingMode.HALF_UP);
    }

    private static BigDecimal percentChange(BigDecimal current, BigDecimal previous) {
        if (previous == null || previous.signum() == 0) {
            return null;
        }
        return current.subtract(previous).multiply(HUNDRED).divide(previous, 1, RoundingMode.HALF_UP);
    }

    private static BigDecimal percentOf(BigDecimal part, BigDecimal whole) {
        return whole.signum() == 0 ? BigDecimal.ZERO : part.multiply(HUNDRED).divide(whole, 1, RoundingMode.HALF_UP);
    }

    private static Metric metric(BigDecimal value, BigDecimal previous, List<BigDecimal> trend) {
        return new Metric(value, previous, percentChange(value, previous), trend);
    }

    private String currencyOf(Ctx ctx) {
        if (ctx.empty()) {
            return null;
        }
        List<String> currencies = repository.currencies(ctx.scope());
        return currencies.size() == 1 ? currencies.get(0) : null;
    }

    private List<TimedAmount> sales(Ctx ctx, Window window) {
        return ctx.empty() ? List.of() : repository.completedSales(ctx.scope(), window.start(), window.end());
    }

    private List<TimedAmount> saleLines(Ctx ctx, Window window) {
        return ctx.empty() ? List.of() : repository.completedSaleLines(ctx.scope(), window.start(), window.end());
    }

    // ------------------------------------------------------------------- KPIs

    @Override
    public KpiResponse kpis(UserPrincipal caller, DashboardQuery query) {
        Ctx ctx = context(caller, query.storeId());
        ZoneId zone = ctx.zone();

        Window current = Window.of(query.from(), query.to(), zone);
        Window previous = Window.of(query.from().minusDays(current.days()), query.from().minusDays(1), zone);
        LocalDate today = LocalDate.ofInstant(clock.instant(), zone);
        Window lastWeek = Window.of(today.minusDays(6), today, zone);

        Map<LocalDate, Agg> currentDaily = daily(sales(ctx, current), current, zone);
        Map<LocalDate, Agg> previousDaily = daily(sales(ctx, previous), previous, zone);
        Map<LocalDate, Agg> weekDaily = daily(sales(ctx, lastWeek), lastWeek, zone);
        Map<LocalDate, Agg> currentUnits = daily(saleLines(ctx, current), current, zone);
        Map<LocalDate, Agg> previousUnits = daily(saleLines(ctx, previous), previous, zone);

        BigDecimal revenue = total(currentDaily);
        BigDecimal previousRevenue = total(previousDaily);
        long orders = count(currentDaily);
        long previousOrders = count(previousDaily);

        Metric todaySales = metric(weekDaily.get(today).sum(), weekDaily.get(today.minusDays(1)).sum(),
                weekDaily.values().stream().map(Agg::sum).toList());
        Metric ordersMetric = metric(BigDecimal.valueOf(orders), BigDecimal.valueOf(previousOrders),
                currentDaily.values().stream().map(agg -> BigDecimal.valueOf(agg.count())).toList());
        Metric revenueMetric = metric(revenue, previousRevenue, currentDaily.values().stream().map(Agg::sum).toList());
        Metric aovMetric = metric(average(revenue, orders), average(previousRevenue, previousOrders),
                currentDaily.values().stream().map(agg -> average(agg.sum(), agg.count())).toList());
        Metric unitsMetric = metric(total(currentUnits), total(previousUnits),
                currentUnits.values().stream().map(Agg::sum).toList());

        OpenBills openBills = null;
        if (has(caller, DashboardPermissions.FINANCIAL)) {
            var row = ctx.empty() ? null : repository.openBills(ctx.scope());
            openBills = row == null ? new OpenBills(BigDecimal.ZERO, 0) : new OpenBills(row.amount(), row.count());
        }

        Long lowStock = null;
        Long outOfStock = null;
        if (has(caller, DashboardPermissions.INVENTORY)) {
            StockSnapshot snapshot = stockSnapshot(ctx);
            lowStock = (long) snapshot.low().size();
            outOfStock = (long) snapshot.out().size();
        }

        // Cost price is not captured anywhere yet, so profit can never be computed; say so explicitly.
        Boolean profitAvailable = has(caller, DashboardPermissions.PROFIT) ? Boolean.FALSE : null;

        return new KpiResponse(zone.getId(), currencyOf(ctx), current.from(), current.to(), previous.from(), previous.to(),
                ctx.ownOnly(), todaySales, ordersMetric, revenueMetric, aovMetric, unitsMetric, openBills, lowStock,
                outOfStock, profitAvailable);
    }

    // ----------------------------------------------------------------- charts

    @Override
    public SalesTrendResponse salesTrend(UserPrincipal caller, DashboardQuery query, TrendGranularity granularity) {
        Ctx ctx = context(caller, query.storeId());
        Window current = Window.of(query.from(), query.to(), ctx.zone());
        Window previous = Window.of(query.from().minusDays(current.days()), query.from().minusDays(1), ctx.zone());
        return new SalesTrendResponse(ctx.zone().getId(), currencyOf(ctx), granularity.name(),
                bucket(daily(sales(ctx, current), current, ctx.zone()), granularity),
                bucket(daily(sales(ctx, previous), previous, ctx.zone()), granularity));
    }

    private List<SalesTrendPoint> bucket(Map<LocalDate, Agg> byDay, TrendGranularity granularity) {
        Map<LocalDate, Agg> buckets = new LinkedHashMap<>();
        byDay.forEach((date, agg) -> buckets.merge(bucketStart(date, granularity), agg, Agg::plus));
        return buckets.entrySet().stream()
                .map(entry -> new SalesTrendPoint(entry.getKey(), entry.getValue().sum(), entry.getValue().count()))
                .toList();
    }

    private static LocalDate bucketStart(LocalDate date, TrendGranularity granularity) {
        return switch (granularity) {
            case DAY -> date;
            case WEEK -> date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            case MONTH -> date.withDayOfMonth(1);
        };
    }

    @Override
    public HourlySalesResponse hourlySales(UserPrincipal caller, DashboardQuery query) {
        Ctx ctx = context(caller, query.storeId());
        Window window = Window.of(query.from(), query.to(), ctx.zone());
        BigDecimal[] revenue = new BigDecimal[24];
        long[] orders = new long[24];
        java.util.Arrays.fill(revenue, BigDecimal.ZERO);
        for (TimedAmount row : sales(ctx, window)) {
            int hour = inZone(row.at(), ctx.zone()).getHour();
            revenue[hour] = revenue[hour].add(row.amount());
            orders[hour]++;
        }
        List<HourlyPoint> points = new ArrayList<>(24);
        Integer peak = null;
        for (int hour = 0; hour < 24; hour++) {
            points.add(new HourlyPoint(hour, revenue[hour], orders[hour]));
            if (revenue[hour].signum() > 0 && (peak == null || revenue[hour].compareTo(revenue[peak]) > 0)) {
                peak = hour;
            }
        }
        return new HourlySalesResponse(ctx.zone().getId(), currencyOf(ctx), points, peak);
    }

    @Override
    public CategorySalesResponse salesByCategory(UserPrincipal caller, DashboardQuery query) {
        Ctx ctx = context(caller, query.storeId());
        Window window = Window.of(query.from(), query.to(), ctx.zone());
        List<CategoryRow> rows = ctx.empty() ? List.of() : repository.salesByCategory(ctx.scope(), window.start(), window.end());
        BigDecimal total = rows.stream().map(CategoryRow::amount).reduce(BigDecimal.ZERO, BigDecimal::add);

        List<CategorySales> categories = new ArrayList<>();
        BigDecimal otherAmount = BigDecimal.ZERO;
        BigDecimal otherQuantity = BigDecimal.ZERO;
        for (int i = 0; i < rows.size(); i++) {
            CategoryRow row = rows.get(i);
            if (i < MAX_CATEGORIES) {
                categories.add(new CategorySales(row.id(), row.name(), row.amount(), row.quantity(), percentOf(row.amount(), total)));
            } else {
                otherAmount = otherAmount.add(row.amount());
                otherQuantity = otherQuantity.add(row.quantity());
            }
        }
        if (otherAmount.signum() > 0) {
            categories.add(new CategorySales(null, "Other", otherAmount, otherQuantity, percentOf(otherAmount, total)));
        }
        return new CategorySalesResponse(currencyOf(ctx), total, categories);
    }

    @Override
    public PaymentMethodsResponse paymentMethods(UserPrincipal caller, DashboardQuery query) {
        Ctx ctx = context(caller, query.storeId());
        Window window = Window.of(query.from(), query.to(), ctx.zone());
        List<PaymentRow> rows = ctx.empty() ? List.of() : repository.paymentMethods(ctx.scope(), window.start(), window.end());
        BigDecimal total = rows.stream().map(PaymentRow::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        List<PaymentMethodStat> methods = rows.stream()
                .map(row -> new PaymentMethodStat(row.method().name(), row.count(), row.amount(), percentOf(row.amount(), total)))
                .toList();
        return new PaymentMethodsResponse(currencyOf(ctx), total, methods);
    }

    @Override
    public RevenueProfitResponse revenueProfit(UserPrincipal caller, DashboardQuery query) {
        Ctx ctx = context(caller, query.storeId());
        Window window = Window.of(query.from(), query.to(), ctx.zone());
        List<RevenueProfitPoint> points = daily(sales(ctx, window), window, ctx.zone()).entrySet().stream()
                .map(entry -> new RevenueProfitPoint(entry.getKey(), entry.getValue().sum(), null))
                .toList();
        return new RevenueProfitResponse(ctx.zone().getId(), currencyOf(ctx), false, points);
    }

    @Override
    public TopProductsResponse topProducts(UserPrincipal caller, DashboardQuery query, int limit) {
        Ctx ctx = context(caller, query.storeId());
        Window window = Window.of(query.from(), query.to(), ctx.zone());
        List<TopProductRow> rows = ctx.empty() ? List.of()
                : repository.topProducts(ctx.scope(), window.start(), window.end(), limit);
        BigDecimal best = rows.isEmpty() ? BigDecimal.ZERO : rows.get(0).revenue();
        List<TopProduct> products = rows.stream()
                .map(row -> new TopProduct(row.productId(), row.name(), row.sku(), row.quantity(), row.revenue(),
                        percentOf(row.revenue(), best)))
                .toList();
        return new TopProductsResponse(currencyOf(ctx), products);
    }

    // ----------------------------------------------------------- transactions

    @Override
    public Page<TransactionRow> transactions(UserPrincipal caller, DashboardQuery query, String search, Pageable pageable) {
        Ctx ctx = context(caller, query.storeId());
        if (ctx.empty()) {
            return Page.empty(pageable);
        }
        Window window = Window.of(query.from(), query.to(), ctx.zone());
        String like = likePattern(search);

        Sort.Order order = pageable.getSort().stream().findFirst().orElse(null);
        String sortExpression = SORT_EXPRESSIONS.getOrDefault(order == null ? "date" : order.getProperty(),
                SORT_EXPRESSIONS.get("date"));
        boolean ascending = order != null && order.isAscending();

        List<TransactionRecord> records = repository.transactions(ctx.scope(), window.start(), window.end(), like,
                sortExpression, ascending, (int) pageable.getOffset(), pageable.getPageSize());
        long total = repository.countTransactions(ctx.scope(), window.start(), window.end(), like);
        Map<Long, List<PaymentMethod>> methods = repository.paymentMethodsBySale(
                records.stream().map(TransactionRecord::id).toList());

        List<TransactionRow> rows = records.stream()
                .map(record -> new TransactionRow(record.id(), record.invoiceNumber(),
                        inZone(record.at(), ctx.zone()).toOffsetDateTime(),
                        record.customerName() == null || record.customerName().isBlank() ? "Walk-in customer" : record.customerName(),
                        cashierName(record), methods.getOrDefault(record.id(), List.of()).stream().map(PaymentMethod::name).toList(),
                        record.total(), record.status() == SaleStatus.COMPLETED ? "COMPLETED" : "PENDING", record.currency()))
                .toList();
        return new PageImpl<>(rows, pageable, total);
    }

    private static String cashierName(TransactionRecord record) {
        String full = ((record.cashierFirstName() == null ? "" : record.cashierFirstName()) + " "
                + (record.cashierLastName() == null ? "" : record.cashierLastName())).trim();
        return full.isEmpty() ? record.cashierUsername() : full;
    }

    /** Lower-cased, wildcard-escaped (escape char {@code !}) contains-pattern; {@code null} for a blank search. */
    static String likePattern(String search) {
        if (search == null || search.isBlank()) {
            return null;
        }
        String escaped = search.trim().toLowerCase()
                .replace("!", "!!").replace("%", "!%").replace("_", "!_");
        return "%" + escaped + "%";
    }

    // ---------------------------------------------------------------- inventory

    private record StockSnapshot(List<StockAlert> low, List<StockAlert> out) {
    }

    @Override
    public InventoryAlertsResponse inventoryAlerts(UserPrincipal caller, Long storeId) {
        Ctx ctx = context(caller, storeId);
        if (ctx.empty()) {
            return new InventoryAlertsResponse(0, 0, List.of(), List.of(), List.of());
        }
        StockSnapshot snapshot = stockSnapshot(ctx);

        LocalDateTime since = LocalDateTime.ofInstant(clock.instant().minus(RESTOCK_WINDOW_DAYS, ChronoUnit.DAYS),
                ZoneId.systemDefault());
        List<RestockedItem> restocked = repository.recentRestocks(ctx.scope(), since, RESTOCK_LIST_SIZE).stream()
                .map(row -> toRestockedItem(row, ctx.zone()))
                .toList();

        return new InventoryAlertsResponse(snapshot.low().size(), snapshot.out().size(),
                snapshot.low().stream().limit(STOCK_LIST_SIZE).toList(),
                snapshot.out().stream().limit(STOCK_LIST_SIZE).toList(), restocked);
    }

    private static RestockedItem toRestockedItem(RestockRow row, ZoneId zone) {
        String source = row.type() == com.retailpos.inventory.service.InventoryTransactionType.PURCHASE ? "Purchase" : "Transfer";
        return new RestockedItem(row.productId(), row.sku(), row.name(), row.storeName(), row.quantityAdded(),
                inZone(row.at(), zone).toOffsetDateTime(), source);
    }

    /** Products out of stock (qty <= 0) and low on stock (0 < qty <= the store's threshold), most urgent first. */
    private StockSnapshot stockSnapshot(Ctx ctx) {
        if (ctx.empty()) {
            return new StockSnapshot(List.of(), List.of());
        }
        Map<Long, BigDecimal> thresholds = new LinkedHashMap<>();
        for (StoreInfo store : repository.storesInScope(ctx.scope())) {
            thresholds.put(store.id(), thresholdFor(store.id()));
        }
        if (thresholds.isEmpty()) {
            return new StockSnapshot(List.of(), List.of());
        }
        BigDecimal max = thresholds.values().stream().max(Comparator.naturalOrder()).orElse(DEFAULT_LOW_STOCK_THRESHOLD);

        List<StockAlert> low = new ArrayList<>();
        List<StockAlert> out = new ArrayList<>();
        for (StockRow row : repository.stockAtOrBelow(ctx.scope(), max)) {
            BigDecimal threshold = thresholds.getOrDefault(row.storeId(), DEFAULT_LOW_STOCK_THRESHOLD);
            StockAlert alert = new StockAlert(row.productId(), row.sku(), row.name(), row.storeId(), row.storeName(),
                    row.quantity(), threshold);
            if (row.quantity().signum() <= 0) {
                out.add(alert);
            } else if (row.quantity().compareTo(threshold) <= 0) {
                low.add(alert);
            }
        }
        return new StockSnapshot(low, out);
    }

    private BigDecimal thresholdFor(Long storeId) {
        ResolvedConfig resolved = configurationService.resolve(LOW_STOCK_KEY, ConfigContext.ofStore(storeId));
        if (resolved == null || !resolved.found() || resolved.value() == null) {
            return DEFAULT_LOW_STOCK_THRESHOLD;
        }
        try {
            BigDecimal value = new BigDecimal(resolved.value().trim());
            return value.signum() < 0 ? DEFAULT_LOW_STOCK_THRESHOLD : value;
        } catch (NumberFormatException ex) {
            return DEFAULT_LOW_STOCK_THRESHOLD;
        }
    }

}
