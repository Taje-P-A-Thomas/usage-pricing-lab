// The owner view's page (a server component): totals, data health, accounts and recent activity.
import Link from 'next/link';
import { Card, Empty, Kpi, PageHead } from './ui.jsx';
import { When } from './date-format.jsx';
import { ActionForm } from './action-form.jsx';
import { ROLES } from './schema.js';

/** @typedef {import('./admin.js').AdminData} AdminData */
/** @typedef {import('./auth.js').AuthState} AuthState */

const TONE = { ok: 'ok', warn: 'warn', bad: 'bad' };
const WORD = { ok: 'Healthy', warn: 'Attention', bad: 'Problem' };

/**
 * @param {{ app: import('./meta.js').AppInfo, user: import('./auth.js').User,
 *   data: AdminData | null, setRole: (prev: AuthState, fd: FormData) => Promise<AuthState> }} props
 */
export function AdminView({ app, user, data, setRole }) {
  if (!data)
    return (
      <>
        <PageHead title="Owner view" sub="Accounts, activity and data health for this app." />
        <Card>
          <Empty title="This page is for the app's owner">
            Your account is a member account, so it sees only its own records. Owners are the
            accounts listed in the app's ADMIN_EMAILS setting or given the owner role. You can still
            download everything you saved from <Link href="/account">your account</Link>.
          </Empty>
        </Card>
      </>
    );
  const demo = data.access === 'demo';
  const { totals, paging } = data;
  return (
    <>
      <PageHead
        title="Owner view"
        sub={`Everyone who uses ${app.name}, what they keep here and how the app is running.`}
      />
      {demo && (
        <p className="callout" role="note">
          Demo preview: this is what the app's owner sees, read-only. Other people's names and
          emails are hidden, and roles can't be changed from the demo account.
        </p>
      )}
      <div className="grid g4">
        <Kpi label="Accounts" value={totals.accounts} note="Not counting the demo" />
        <Kpi label="New this week" value={totals.new7} />
        <Kpi label="Active this week" value={totals.active7} />
        <Kpi label="Records saved" value={totals.records} note="All accounts, demo included" />
      </div>
      <div className="grid g2" style={{ marginTop: 16 }}>
        <Card title="Data health" sub="Checked each time this page opens.">
          <ul className="health">
            {data.health.map((h) => (
              <li key={h.label}>
                <span className={'tag ' + TONE[h.status]}>{WORD[h.status]}</span>
                <span>
                  <b>{h.label}</b>
                  <span className="note"> {h.note}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Records by table">
          {data.tables.length ? (
            <div className="tbl-wrap">
              <table className="t">
                <thead>
                  <tr>
                    <th scope="col">Table</th>
                    <th scope="col" className="num">
                      Rows
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.tables.map((t) => (
                    <tr key={t.label}>
                      <td>{t.label}</td>
                      <td className="num">{t.rows.toLocaleString('en-US')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No tables listed">This app keeps no per-account records.</Empty>
          )}
        </Card>
      </div>
      <Card
        title="Accounts"
        sub={`${paging.total} account${paging.total === 1 ? '' : 's'}, newest first.`}
        style={{ marginTop: 16 }}
      >
        {data.users.length ? (
          <div className="tbl-wrap">
            <table className="t">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Email</th>
                  <th scope="col">Role</th>
                  <th scope="col" className="num">
                    Records
                  </th>
                  <th scope="col" className="num">
                    Devices
                  </th>
                  <th scope="col">Joined</th>
                  <th scope="col">Last seen</th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u.id} className={u.id === user.id ? 'hl' : ''}>
                    <td>
                      {u.name}
                      {u.id === user.id && <span className="note"> (you)</span>}
                    </td>
                    <td>{u.email ?? <span className="note">Hidden in the demo</span>}</td>
                    <td>
                      {demo || u.is_demo || u.id === user.id ? (
                        <span className={'tag' + (u.role === 'owner' ? ' brand' : '')}>
                          {u.is_demo ? 'demo' : u.role}
                        </span>
                      ) : (
                        <ActionForm action={setRole} submit="Save" label={`Role for ${u.name}`}>
                          <input type="hidden" name="user_id" value={u.id} />
                          <select
                            name="role"
                            defaultValue={u.role}
                            aria-label={`Role for ${u.name}`}
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </ActionForm>
                      )}
                    </td>
                    <td className="num">{u.records.toLocaleString('en-US')}</td>
                    <td className="num">{u.sessions}</td>
                    <td>
                      <When value={u.created_at} />
                    </td>
                    <td>{u.last_seen_at ? <When value={u.last_seen_at} time /> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="No accounts yet">Sign-ups appear here as soon as they happen.</Empty>
        )}
        {paging.pages > 1 && (
          <nav className="pager" aria-label="Account pages">
            {paging.page > 1 && (
              <Link className="btn sm ghost" href={`/admin?page=${paging.page - 1}`}>
                ← Newer
              </Link>
            )}
            <span className="note">
              Page {paging.page} of {paging.pages}
            </span>
            {paging.page < paging.pages && (
              <Link className="btn sm ghost" href={`/admin?page=${paging.page + 1}`}>
                Older →
              </Link>
            )}
          </nav>
        )}
      </Card>
      <Card
        title="Recent activity"
        sub="The latest 40 changes across all accounts."
        style={{ marginTop: 16 }}
      >
        {data.activity.length ? (
          <ul className="feed">
            {data.activity.map((a) => (
              <li key={a.id}>
                <span className="feed-when">
                  <When value={a.at} time />
                </span>
                <span>
                  <b>{a.who}</b> {a.action.charAt(0).toLowerCase() + a.action.slice(1)}
                  {a.detail && <span className="note"> · {a.detail}</span>}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="Nothing yet">Sign-ins, saves and deletes show up here.</Empty>
        )}
      </Card>
    </>
  );
}
