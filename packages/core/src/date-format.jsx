'use client';
import { useSyncExternalStore } from 'react';
import { F, HOME_FORMAT } from './fmt.js';

/** @typedef {import('./fmt.js').DateFormat} DateFormat */
const noop = () => () => {};
/** @type {DateFormat | null} */
let visitor = null;
/** @returns {DateFormat} */
const visitorFormat = () =>
  (visitor ??= {
    tag: undefined,
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone || HOME_FORMAT.zone,
  });

/**
 * The visitor's own date format and time zone, once the page has hydrated (the home format before
 * then, so the server HTML and the first browser render agree). Pass it to F.d and F.dt.
 * @returns {DateFormat}
 */
export function useDateFormat() {
  return useSyncExternalStore(noop, visitorFormat, () => HOME_FORMAT);
}

/**
 * A date or date-time in the visitor's own format and clock, for server components.
 * @param {{ value: string | number | Date | null | undefined, time?: boolean }} props
 */
export function When({ value, time = false }) {
  const f = useDateFormat();
  return <>{time ? F.dt(value, f) : F.d(value, f)}</>;
}
