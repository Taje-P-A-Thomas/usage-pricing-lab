// The tables that hold each account's own records: used for "Download my data" and the
// owner view's record counts (see @pillar/core/account and @pillar/core/admin).
/** @type {import('@pillar/core/db').OwnedTable[]} */
export const OWNED = [
  { key: 'models', label: 'Pricing models', table: 'ue_models' },
  { key: 'plans', label: 'Plans', table: 'ue_plans' },
  { key: 'customers', label: 'Customers', table: 'ue_customers' },
  { key: 'usage', label: 'Monthly usage', table: 'ue_usage' },
];
