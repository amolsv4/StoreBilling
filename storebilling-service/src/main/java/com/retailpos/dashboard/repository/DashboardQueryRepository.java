package com.retailpos.dashboard.repository;

import com.retailpos.inventory.service.InventoryTransactionType;
import com.retailpos.payment.entity.PaymentMethod;
import com.retailpos.payment.entity.PaymentStatus;
import com.retailpos.sale.entity.SaleStatus;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import jakarta.persistence.TypedQuery;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Read-only aggregate queries behind the dashboard. Every query takes a {@link SaleScope} - the
 * organization, store set and (optionally) cashier the caller is limited to - so the restriction is
 * applied in the query itself, never by filtering a wider result afterwards.
 *
 * <p>Timestamps are exchanged as {@link LocalDateTime} in the JVM's default zone, exactly like every
 * JPA entity in the application, so range bounds and results stay consistent with how rows were
 * written. Bucketing by day/hour in a business time zone is done by the service on the returned
 * rows rather than with database time-zone functions.
 */
@Repository
@Transactional(readOnly = true)
public class DashboardQueryRepository {

    /** Rows returned for stock alerts before per-store thresholds are applied in the service. */
    private static final int STOCK_ROW_CAP = 1000;

    @PersistenceContext
    private EntityManager em;

    // ------------------------------------------------------------------ scope

    /**
     * @param organizationId limit to one organization ({@code null} = any)
     * @param storeIds       limit to these stores ({@code null} = any store; an empty collection matches nothing)
     * @param soldByUserId   limit to sales made by this cashier ({@code null} = all cashiers)
     */
    public record SaleScope(Long organizationId, Collection<Long> storeIds, Long soldByUserId) {

        /** JPQL predicate fragment (leading " and ...") for a Sale aliased {@code s}. */
        String saleClause() {
            StringBuilder sb = new StringBuilder();
            if (organizationId != null) {
                sb.append(" and s.organization.id = :orgId");
            }
            if (storeIds != null) {
                sb.append(storeIds.isEmpty() ? " and 1 = 0" : " and s.store.id in :storeIds");
            }
            if (soldByUserId != null) {
                sb.append(" and s.soldByUser.id = :soldBy");
            }
            return sb.toString();
        }

        /** JPQL predicate fragment for a Store aliased {@code st}. */
        String storeClause() {
            StringBuilder sb = new StringBuilder();
            if (organizationId != null) {
                sb.append(" and st.organization.id = :orgId");
            }
            if (storeIds != null) {
                sb.append(storeIds.isEmpty() ? " and 1 = 0" : " and st.id in :storeIds");
            }
            return sb.toString();
        }

        void bind(Query query) {
            if (organizationId != null) {
                query.setParameter("orgId", organizationId);
            }
            if (storeIds != null && !storeIds.isEmpty()) {
                query.setParameter("storeIds", storeIds);
            }
            if (soldByUserId != null) {
                query.setParameter("soldBy", soldByUserId);
            }
        }
    }

    // --------------------------------------------------------------- row types

    public record TimedAmount(LocalDateTime at, BigDecimal amount) {
    }

    public record CategoryRow(Long id, String name, BigDecimal amount, BigDecimal quantity) {
    }

    public record PaymentRow(PaymentMethod method, long count, BigDecimal amount) {
    }

    public record TopProductRow(Long productId, String name, String sku, BigDecimal quantity, BigDecimal revenue) {
    }

    public record OpenBillsRow(BigDecimal amount, long count) {
    }

    public record StoreInfo(Long id, String name, String timezone) {
    }

    public record StockRow(Long storeId, String storeName, Long productId, String sku, String name, BigDecimal quantity) {
    }

    public record RestockRow(String storeName, Long productId, String sku, String name, BigDecimal quantityAdded,
                             LocalDateTime at, InventoryTransactionType type) {
    }

    public record TransactionRecord(Long id, String invoiceNumber, LocalDateTime at, String customerName,
                                    String cashierFirstName, String cashierLastName, String cashierUsername,
                                    BigDecimal total, SaleStatus status, String currency) {
    }

    // ------------------------------------------------------------------ sales

    /** (completion time, total) of every completed sale in [start, end) - the service buckets and sums these. */
    public List<TimedAmount> completedSales(SaleScope scope, LocalDateTime start, LocalDateTime end) {
        TypedQuery<Object[]> query = em.createQuery(
                "select s.completedDate, s.totalAmount from Sale s"
                        + " where s.status = :completed and s.completedDate >= :start and s.completedDate < :end"
                        + scope.saleClause(), Object[].class);
        bindWindow(query, scope, start, end);
        return query.getResultList().stream()
                .map(row -> new TimedAmount((LocalDateTime) row[0], (BigDecimal) row[1]))
                .toList();
    }

    /** (completion time, quantity) of every sale line of a completed sale in [start, end). */
    public List<TimedAmount> completedSaleLines(SaleScope scope, LocalDateTime start, LocalDateTime end) {
        TypedQuery<Object[]> query = em.createQuery(
                "select s.completedDate, l.quantity from SaleLine l join l.sale s"
                        + " where s.status = :completed and s.completedDate >= :start and s.completedDate < :end"
                        + scope.saleClause(), Object[].class);
        bindWindow(query, scope, start, end);
        return query.getResultList().stream()
                .map(row -> new TimedAmount((LocalDateTime) row[0], (BigDecimal) row[1]))
                .toList();
    }

    public List<CategoryRow> salesByCategory(SaleScope scope, LocalDateTime start, LocalDateTime end) {
        TypedQuery<Object[]> query = em.createQuery(
                "select c.id, c.name, sum(l.lineTotal), sum(l.quantity)"
                        + " from SaleLine l join l.sale s join l.product p join p.category c"
                        + " where s.status = :completed and s.completedDate >= :start and s.completedDate < :end"
                        + scope.saleClause()
                        + " group by c.id, c.name order by sum(l.lineTotal) desc", Object[].class);
        bindWindow(query, scope, start, end);
        return query.getResultList().stream()
                .map(row -> new CategoryRow((Long) row[0], (String) row[1], (BigDecimal) row[2], (BigDecimal) row[3]))
                .toList();
    }

    public List<PaymentRow> paymentMethods(SaleScope scope, LocalDateTime start, LocalDateTime end) {
        TypedQuery<Object[]> query = em.createQuery(
                "select pt.paymentMethod, count(pt), sum(pt.amount) from PaymentTransaction pt join pt.sale s"
                        + " where pt.status = :paymentStatus and s.status = :completed"
                        + " and s.completedDate >= :start and s.completedDate < :end"
                        + scope.saleClause()
                        + " group by pt.paymentMethod order by sum(pt.amount) desc", Object[].class);
        bindWindow(query, scope, start, end);
        query.setParameter("paymentStatus", PaymentStatus.COMPLETED);
        return query.getResultList().stream()
                .map(row -> new PaymentRow((PaymentMethod) row[0], (Long) row[1], (BigDecimal) row[2]))
                .toList();
    }

    public List<TopProductRow> topProducts(SaleScope scope, LocalDateTime start, LocalDateTime end, int limit) {
        TypedQuery<Object[]> query = em.createQuery(
                "select l.product.id, l.productName, l.sku, sum(l.quantity), sum(l.lineTotal)"
                        + " from SaleLine l join l.sale s"
                        + " where s.status = :completed and s.completedDate >= :start and s.completedDate < :end"
                        + scope.saleClause()
                        + " group by l.product.id, l.productName, l.sku order by sum(l.lineTotal) desc", Object[].class);
        bindWindow(query, scope, start, end);
        query.setMaxResults(limit);
        return query.getResultList().stream()
                .map(row -> new TopProductRow((Long) row[0], (String) row[1], (String) row[2],
                        (BigDecimal) row[3], (BigDecimal) row[4]))
                .toList();
    }

    /** Bills with items that are not completed yet. Empty drafts (total 0) are not "pending payments". */
    public OpenBillsRow openBills(SaleScope scope) {
        TypedQuery<Object[]> query = em.createQuery(
                "select sum(s.totalAmount), count(s) from Sale s where s.status in :open and s.totalAmount > 0"
                        + scope.saleClause(), Object[].class);
        query.setParameter("open", EnumSet.of(SaleStatus.DRAFT, SaleStatus.HELD));
        scope.bind(query);
        Object[] row = query.getSingleResult();
        return new OpenBillsRow(row[0] == null ? BigDecimal.ZERO : (BigDecimal) row[0], (Long) row[1]);
    }

    /** The currencies used by sales in scope (at most two are returned - enough to tell "single" from "mixed"). */
    public List<String> currencies(SaleScope scope) {
        TypedQuery<String> query = em.createQuery(
                "select distinct s.currency from Sale s where 1 = 1" + scope.saleClause(), String.class);
        scope.bind(query);
        query.setMaxResults(2);
        return query.getResultList();
    }

    // ----------------------------------------------------------- transactions

    public List<TransactionRecord> transactions(SaleScope scope, LocalDateTime start, LocalDateTime end,
                                                String likePattern, String sortExpression, boolean ascending,
                                                int offset, int size) {
        String jpql = "select s.id, s.invoiceNumber, coalesce(s.completedDate, s.saleDate), c.name,"
                + " u.firstName, u.lastName, u.username, s.totalAmount, s.status, s.currency"
                + transactionFrom(scope, likePattern)
                + " order by " + sortExpression + (ascending ? " asc" : " desc") + ", s.id desc";
        TypedQuery<Object[]> query = em.createQuery(jpql, Object[].class);
        bindTransactionFilter(query, scope, start, end, likePattern);
        query.setFirstResult(offset);
        query.setMaxResults(size);
        return query.getResultList().stream()
                .map(row -> new TransactionRecord((Long) row[0], (String) row[1], (LocalDateTime) row[2],
                        (String) row[3], (String) row[4], (String) row[5], (String) row[6], (BigDecimal) row[7],
                        (SaleStatus) row[8], (String) row[9]))
                .toList();
    }

    public long countTransactions(SaleScope scope, LocalDateTime start, LocalDateTime end, String likePattern) {
        TypedQuery<Long> query = em.createQuery("select count(s)" + transactionFrom(scope, likePattern), Long.class);
        bindTransactionFilter(query, scope, start, end, likePattern);
        return query.getSingleResult();
    }

    /** sale id -> distinct payment methods, in the order they were taken. */
    public Map<Long, List<PaymentMethod>> paymentMethodsBySale(Collection<Long> saleIds) {
        Map<Long, List<PaymentMethod>> result = new LinkedHashMap<>();
        if (saleIds.isEmpty()) {
            return result;
        }
        TypedQuery<Object[]> query = em.createQuery(
                "select pt.sale.id, pt.paymentMethod from PaymentTransaction pt where pt.sale.id in :ids order by pt.id",
                Object[].class);
        query.setParameter("ids", saleIds);
        for (Object[] row : query.getResultList()) {
            List<PaymentMethod> methods = result.computeIfAbsent((Long) row[0], id -> new ArrayList<>());
            if (!methods.contains((PaymentMethod) row[1])) {
                methods.add((PaymentMethod) row[1]);
            }
        }
        return result;
    }

    private String transactionFrom(SaleScope scope, String likePattern) {
        return " from Sale s left join s.customer c join s.soldByUser u"
                + " where s.totalAmount > 0"
                + " and coalesce(s.completedDate, s.saleDate) >= :start and coalesce(s.completedDate, s.saleDate) < :end"
                + scope.saleClause()
                + (likePattern == null ? ""
                : " and (lower(s.invoiceNumber) like :q escape '!' or lower(c.name) like :q escape '!'"
                + " or lower(u.username) like :q escape '!'"
                + " or lower(concat(u.firstName, ' ', u.lastName)) like :q escape '!')");
    }

    private void bindTransactionFilter(Query query, SaleScope scope, LocalDateTime start, LocalDateTime end,
                                       String likePattern) {
        query.setParameter("start", start);
        query.setParameter("end", end);
        scope.bind(query);
        if (likePattern != null) {
            query.setParameter("q", likePattern);
        }
    }

    // -------------------------------------------------------------- inventory

    /** Active stores inside the scope (org + store restriction); the sale/cashier part of the scope is ignored. */
    public List<StoreInfo> storesInScope(SaleScope scope) {
        TypedQuery<Object[]> query = em.createQuery(
                "select st.id, st.name, st.timezone from Store st where st.active = true" + scope.storeClause()
                        + " order by st.name", Object[].class);
        if (scope.organizationId() != null) {
            query.setParameter("orgId", scope.organizationId());
        }
        if (scope.storeIds() != null && !scope.storeIds().isEmpty()) {
            query.setParameter("storeIds", scope.storeIds());
        }
        return query.getResultList().stream()
                .map(row -> new StoreInfo((Long) row[0], (String) row[1], (String) row[2]))
                .toList();
    }

    /** Inventory rows at or below {@code maxQuantity} for active products in active stores of the scope. */
    public List<StockRow> stockAtOrBelow(SaleScope scope, BigDecimal maxQuantity) {
        TypedQuery<Object[]> query = em.createQuery(
                "select st.id, st.name, p.id, p.sku, p.name, i.quantityOnHand"
                        + " from Inventory i, Store st, Product p"
                        + " where st.id = i.storeId and p.id = i.productId and p.active = true and st.active = true"
                        + " and i.quantityOnHand <= :max" + scope.storeClause()
                        + " order by i.quantityOnHand asc, p.name asc", Object[].class);
        query.setParameter("max", maxQuantity);
        if (scope.organizationId() != null) {
            query.setParameter("orgId", scope.organizationId());
        }
        if (scope.storeIds() != null && !scope.storeIds().isEmpty()) {
            query.setParameter("storeIds", scope.storeIds());
        }
        query.setMaxResults(STOCK_ROW_CAP);
        return query.getResultList().stream()
                .map(row -> new StockRow((Long) row[0], (String) row[1], (Long) row[2], (String) row[3],
                        (String) row[4], (BigDecimal) row[5]))
                .toList();
    }

    /** Most recent stock increases from purchases or incoming transfers since {@code since}. */
    public List<RestockRow> recentRestocks(SaleScope scope, LocalDateTime since, int limit) {
        TypedQuery<Object[]> query = em.createQuery(
                "select st.name, p.id, p.sku, p.name, t.quantityChange, t.createdDate, t.transactionType"
                        + " from InventoryTransaction t, Store st, Product p"
                        + " where st.id = t.storeId and p.id = t.productId"
                        + " and t.transactionType in :types and t.quantityChange > 0 and t.createdDate >= :since"
                        + scope.storeClause()
                        + " order by t.createdDate desc", Object[].class);
        query.setParameter("types", Set.of(InventoryTransactionType.PURCHASE, InventoryTransactionType.TRANSFER_IN));
        query.setParameter("since", since);
        if (scope.organizationId() != null) {
            query.setParameter("orgId", scope.organizationId());
        }
        if (scope.storeIds() != null && !scope.storeIds().isEmpty()) {
            query.setParameter("storeIds", scope.storeIds());
        }
        query.setMaxResults(limit);
        return query.getResultList().stream()
                .map(row -> new RestockRow((String) row[0], (Long) row[1], (String) row[2], (String) row[3],
                        (BigDecimal) row[4], (LocalDateTime) row[5], (InventoryTransactionType) row[6]))
                .toList();
    }

    // ---------------------------------------------------------------- helpers

    private void bindWindow(Query query, SaleScope scope, LocalDateTime start, LocalDateTime end) {
        query.setParameter("completed", SaleStatus.COMPLETED);
        query.setParameter("start", start);
        query.setParameter("end", end);
        scope.bind(query);
    }
}
