// "Your account" page (a server component): details, data download, activity and account controls.
import Link from 'next/link';
import { Card, Empty, PageHead } from './ui.jsx';
import { When } from './date-format.jsx';
import { ActionForm } from './action-form.jsx';

/** @typedef {import('./auth.js').AuthState} AuthState */
/** @typedef {(prev: AuthState, fd: FormData) => Promise<AuthState>} FormAction */
/**
 * @param {{ user: import('./auth.js').User,
 *   data: Awaited<ReturnType<typeof import('./account.js').accountData>>,
 *   actions: { rename: FormAction, signOutOthers: FormAction, deleteAccount: FormAction } }} props
 */
export function AccountView({ user, data, actions }) {
  const demo = user.is_demo;
  const total = data.tables.reduce((s, t) => s + t.rows, 0);
  return (
    <>
      <PageHead title="Your account" sub="Your details, your data and where you're signed in.">
        {user.access && (
          <Link className="btn" href="/admin">
            {user.access === 'owner' ? 'Owner view' : 'Owner view (demo)'}
          </Link>
        )}
      </PageHead>
      <div className="grid g2">
        <Card title="Details">
          <dl className="facts">
            <dt>Email</dt>
            <dd>{user.email}</dd>
            <dt>Role</dt>
            <dd>
              <span className={'tag' + (user.access === 'owner' ? ' brand' : '')}>
                {demo ? 'shared demo' : user.access === 'owner' ? 'owner' : 'member'}
              </span>
            </dd>
            <dt>Joined</dt>
            <dd>
              <When value={user.created_at} />
            </dd>
            <dt>Signed in on</dt>
            <dd>
              {data.sessions} device{data.sessions === 1 ? '' : 's'}
            </dd>
          </dl>
          {demo ? (
            <p className="note">
              This is the shared demo account.{' '}
              <Link href="/login?mode=signup">Create your own account</Link> to keep your work
              private.
            </p>
          ) : (
            <ActionForm action={actions.rename} submit="Save name" label="Change your name">
              <label className="sr-only" htmlFor="acct-name">
                Your name
              </label>
              <input
                id="acct-name"
                name="name"
                defaultValue={user.name}
                required
                maxLength={80}
                autoComplete="name"
              />
            </ActionForm>
          )}
        </Card>
        <Card
          title="Download your data"
          sub="Everything you saved here, as one JSON file or one CSV per table."
        >
          {total ? (
            <>
              <p>
                <a className="btn p" href="/api/account/export?format=json" download>
                  Download everything (JSON)
                </a>
              </p>
              <ul className="dl-list">
                {data.tables.map((t) => (
                  <li key={t.key}>
                    <span>
                      {t.label}{' '}
                      <span className="note">· {t.rows.toLocaleString('en-US')} rows</span>
                    </span>
                    {t.rows > 0 && (
                      <a
                        className="btn sm ghost"
                        href={`/api/account/export?format=csv&table=${t.key}`}
                        download
                        aria-label={`Download ${t.label} as CSV`}
                      >
                        CSV
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <Empty title="Nothing saved yet">
              Once you add records, you can download them here at any time.
            </Empty>
          )}
        </Card>
      </div>
      <Card
        title="Recent activity"
        sub="Your latest sign-ins and changes."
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
                  {a.action}
                  {a.detail && <span className="note"> · {a.detail}</span>}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No activity yet">Sign-ins and changes you make show up here.</Empty>
        )}
      </Card>
      {!demo && (
        <div className="grid g2" style={{ marginTop: 16 }}>
          <Card title="Other devices" sub="Signed out everywhere except this browser.">
            <p className="note">
              {data.otherSessions
                ? `You're also signed in on ${data.otherSessions} other device${data.otherSessions === 1 ? '' : 's'}.`
                : 'This is the only device signed in.'}
            </p>
            <ActionForm action={actions.signOutOthers} submit="Sign out other devices" />
          </Card>
          <Card title="Delete account" className="danger-zone">
            <p className="note">
              Deletes your account and everything in it, straight away. This can't be undone, so
              download your data first if you want a copy.
            </p>
            <ActionForm
              action={actions.deleteAccount}
              submit="Delete my account"
              tone="danger"
              confirm="Delete your account and all its data for good?"
              label="Delete your account"
            >
              <label htmlFor="acct-confirm">Type your email to confirm</label>
              <input
                id="acct-confirm"
                name="confirm"
                type="email"
                required
                autoComplete="off"
                placeholder={user.email}
              />
            </ActionForm>
          </Card>
        </div>
      )}
    </>
  );
}
