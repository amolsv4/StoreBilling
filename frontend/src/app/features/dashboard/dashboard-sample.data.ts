import { Metric, RevenueProfitPoint } from '../../core/models/dashboard.model';
import { DateRange } from '../../core/services/dashboard-filter.service';
import { eachDate } from '../../core/utils/dates';

/**
 * ILLUSTRATIVE DATA - nothing here comes from the database.
 *
 * Gross profit and margin need a cost price per product, which the system does not record yet (sale lines
 * carry only the selling price). Until cost capture exists, the profit widgets render this clearly-labelled
 * sample so the layout and permissions can be reviewed. To go live: have the backend's revenue-profit
 * endpoint return `profitAvailable = true` with real `profit` values, and the widgets switch automatically.
 *
 * Deterministic (sine-based, no randomness) so screenshots and tests are stable.
 */
export function sampleRevenueProfit(range: DateRange): RevenueProfitPoint[] {
  return eachDate(range.from, range.to).map((date, i) => {
    const revenue = 42000 + 9000 * Math.sin(i / 2.3) + 5200 * Math.cos(i * 0.9) + (i % 7 === 5 || i % 7 === 6 ? 7000 : 0);
    const margin = 0.23 + 0.03 * Math.sin(i / 3.1);
    return { date, revenue: Math.round(revenue), profit: Math.round(revenue * margin) };
  });
}

/** Sample gross-profit tile derived from the sample series above. */
export function sampleGrossProfit(range: DateRange): { metric: Metric; marginPercent: number } {
  const points = sampleRevenueProfit(range);
  const profit = points.reduce((sum, p) => sum + (p.profit ?? 0), 0);
  const revenue = points.reduce((sum, p) => sum + p.revenue, 0);
  const previous = Math.round(profit * 0.93);
  return {
    metric: {
      value: profit,
      previous,
      changePercent: Math.round(((profit - previous) / previous) * 1000) / 10,
      trend: points.map((p) => p.profit ?? 0)
    },
    marginPercent: revenue > 0 ? Math.round((profit / revenue) * 1000) / 10 : 0
  };
}
