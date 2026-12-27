// Shapes of the records this app reads and sends (type checking only; nothing here runs).
// Money is in US dollars.

/** @typedef {import('./pricing.js').Assumptions} Assumptions */

/**
 * A price list (a set of plans) with the assumptions used to project it.
 * @typedef {{ id: number, name: string, notes: string, assumptions: Partial<Assumptions>,
 *   is_live: boolean, created_at: string }} PriceList
 */

/**
 * A plan on a price list: a base fee covering some units, then a price per extra unit.
 * @typedef {object} Plan
 * @property {number} id
 * @property {number} model_id the price list it belongs to
 * @property {string} name
 * @property {number} base_fee per month
 * @property {number} included units covered by the base fee
 * @property {number} overage price per extra unit
 * @property {number} unit_cost what one unit costs to serve
 * @property {number} serve_cost fixed cost to serve a customer per month
 * @property {number} mix % of new customers who pick it
 * @property {number} churn % lost per month
 * @property {number} typical_units
 * @property {number} cac cost to acquire a customer (0 uses the price list's default)
 * @property {number} position
 */

/**
 * @typedef {{ id: number, name: string, segment: string, plan_id: number | null,
 *   start_month: string, cac: number, churned_on: string | null }} Customer
 */
/** One customer's units in one month (YYYY-MM). */
/** @typedef {{ id: number, customer_id: number, month: string, units: number }} Usage */

/**
 * @typedef {{ models: PriceList[], plans: Plan[], customers: Customer[], usage: Usage[],
 *   lastFull: string }} AllData
 */

export {};
