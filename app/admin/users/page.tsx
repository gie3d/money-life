import type { Metadata } from "next";
import Breadcrumb from "@/components/Breadcrumb";
import RemoveUserButton from "@/components/RemoveUserButton";
import { pool } from "@/lib/db";
import { day } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Users" };

type Row = { id: number; email: string; name: string; currency: string; isAdmin: boolean; joined: string; assets: number; signedIn: boolean };

export default async function UsersPage() {
  const me = await requireAdmin();
  const { rows } = await pool.query(
    `SELECT u.id, u.email, u.name, u.currency, u.is_admin, to_char(u.created_at, 'YYYY-MM-DD') AS joined,
            (SELECT count(*) FROM accounts a WHERE a.user_id = u.id) AS assets,
            EXISTS (SELECT 1 FROM sessions s WHERE s.user_id = u.id AND s.expires_at > now()) AS signed_in
     FROM users u ORDER BY u.created_at, u.id`,
  );
  const users: Row[] = rows.map((r) => ({
    id: Number(r.id), email: r.email, name: r.name, currency: r.currency, isAdmin: r.is_admin, joined: r.joined, assets: Number(r.assets), signedIn: r.signed_in,
  }));

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6">
      <Breadcrumb items={[{ label: "Home", href: "/" }, { label: "Settings", href: "/settings" }, { label: "Users" }]} />
      <div>
        <h1 className="text-3xl">Users</h1>
        <p className="mt-1 text-sm text-ink-3">
          {users.length} {users.length === 1 ? "user" : "users"}. Removing one deletes their account and everything they entered.
          Admins are made, and unmade, with SQL on the server only.
        </p>
      </div>
      <section className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] text-sm">
            <thead>
              <tr className="eyebrow text-left">
                <th className="py-2 pl-4 sm:pl-6">Name</th>
                <th className="py-2">Email</th>
                <th className="py-2">Currency</th>
                <th className="py-2">Joined</th>
                <th className="py-2 text-right">Assets</th>
                <th className="py-2">Status</th>
                <th className="py-2 pr-4 sm:pr-6"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-line">
                  <td className="py-2.5 pl-4 font-semibold sm:pl-6">
                    {u.name}
                    {u.id === me.id && <span className="ml-1.5 text-xs font-normal text-ink-3">(you)</span>}
                  </td>
                  <td className="py-2.5">{u.email}</td>
                  <td className="py-2.5">{u.currency}</td>
                  <td className="num py-2.5">{day(u.joined)}</td>
                  <td className="num py-2.5 text-right">{u.assets}</td>
                  <td className="py-2.5">
                    <span className="flex gap-1.5">
                      {u.isAdmin && <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand">Admin</span>}
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${u.signedIn ? "bg-go-soft text-go-text" : "bg-surface-2 text-ink-3"}`}>
                        {u.signedIn ? "Signed in" : "Signed out"}
                      </span>
                    </span>
                  </td>
                  <td className="py-1.5 pr-4 text-right sm:pr-6">
                    {!u.isAdmin && <RemoveUserButton userId={u.id} label={`${u.name} (${u.email})`} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
