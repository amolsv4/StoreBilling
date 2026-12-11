package com.retailpos.dashboard;

/**
 * Authority codes that gate the dashboard. Layered, so a role gets exactly the widgets it needs:
 * VIEW opens the dashboard with the caller's own sales; SALES widens it to everyone's sales within the
 * caller's stores; INVENTORY and FINANCIAL unlock stock and payment figures; PROFIT unlocks cost-based
 * figures (margins). They are plain permissions in the existing role/permission tables, so which role
 * holds which is configured in the Role screen like any other permission.
 */
public final class DashboardPermissions {

    public static final String VIEW = "DASHBOARD_VIEW";
    public static final String SALES = "DASHBOARD_SALES";
    public static final String INVENTORY = "DASHBOARD_INVENTORY";
    public static final String FINANCIAL = "DASHBOARD_FINANCIAL";
    public static final String PROFIT = "DASHBOARD_PROFIT";

    private DashboardPermissions() {
    }
}
