// Who may open the owner (admin) view. Kept free of imports so both the server and the page frame
// can use it.

/**
 * What the admin view lets an account do: `owner` sees and manages everything, `demo` sees a
 * read-only version with names and emails hidden, and null (every other member) can't open it.
 * @typedef {'owner' | 'demo' | null} Access
 */

/**
 * The email addresses named in ADMIN_EMAILS (or OWNER_EMAILS), comma separated. Optional: an
 * account can also be made an owner by setting its role to 'owner' in the database.
 * @param {Record<string, string | undefined>} [env]
 * @returns {string[]}
 */
export function ownerEmails(env = process.env) {
  return String(env.ADMIN_EMAILS || env.OWNER_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * @param {{ email: string, is_demo: boolean, role?: string } | null | undefined} user
 * @param {Record<string, string | undefined>} [env]
 * @returns {Access}
 */
export function accessOf(user, env = process.env) {
  if (!user) return null;
  if (user.is_demo) return 'demo';
  if (user.role === 'owner' || ownerEmails(env).includes(user.email.toLowerCase())) return 'owner';
  return null;
}
