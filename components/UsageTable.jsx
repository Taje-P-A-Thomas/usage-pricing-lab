// Usage Pricing Lab: a customer's saved months of usage, newest first, with the bill for each.
import { bill } from '@/lib/pricing';
import { usd, units, monthLabel } from './util';

/** `plan` is the customer's pricing plan (or null), used to show each month's bill. */
/**
 * @param {{ usage: import('@/lib/types').Usage[], plan: import('@/lib/pricing').PlanPrice | null | undefined,
 *   onDelete: (id: number) => void }} props
 */
export function UsageTable({ usage, plan, onDelete }) {
  return (
    <div className="tbl-wrap" style={{ maxHeight: 240 }}>
      <table>
        <thead>
          <tr>
            <th>Month</th>
            <th>Units</th>
            <th>Bill</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {usage
            .slice()
            .reverse()
            .map((u) => (
              <tr key={u.id}>
                <td>{monthLabel(u.month)}</td>
                <td>{units(u.units)}</td>
                <td>{plan ? usd(bill(plan, u.units).total, 2) : '—'}</td>
                <td>
                  <button
                    className="btn sm ghost"
                    onClick={() => onDelete(u.id)}
                    aria-label="Delete month"
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
