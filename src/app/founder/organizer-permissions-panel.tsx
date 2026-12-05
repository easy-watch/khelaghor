"use client";

import { useCallback, useEffect, useState } from "react";
import { useDict } from "@/components/i18n/locale-provider";
import { RefreshCw } from "lucide-react";

interface OrganizerUser {
  id: string;
  email: string | null;
  name: string;
  canCreateTournament: boolean;
  accessRequestedAt?: string | null;
}

interface OrganizerResponse {
  users: OrganizerUser[];
  requests: OrganizerUser[];
  candidates: OrganizerUser[];
}

export function OrganizerPermissionsPanel() {
  const dict = useDict();
  const [email, setEmail] = useState("");
  const [users, setUsers] = useState<OrganizerUser[]>([]);
  const [requests, setRequests] = useState<OrganizerUser[]>([]);
  const [candidates, setCandidates] = useState<OrganizerUser[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadUsers = useCallback(async () => {
    const response = await fetch("/api/founder/organizers", { cache: "no-store" });
    const data = (await response.json()) as OrganizerResponse & { error?: string };
    if (!response.ok) throw new Error(data.error || dict.founder.permissionRequestFailed);
    setUsers(data.users);
    setRequests(data.requests);
    setCandidates(data.candidates);
  }, [dict.founder.permissionRequestFailed]);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        await loadUsers();
        if (active) setError(null);
      } catch (loadError: unknown) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : dict.founder.permissionRequestFailed);
        }
      }
    };
    void refresh();
    const intervalId = window.setInterval(() => void refresh(), 30_000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refresh);
    };
  }, [dict.founder.permissionRequestFailed, loadUsers]);

  async function setPermission(targetEmail: string, permission: boolean) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/founder/organizers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, canCreateTournament: permission }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || dict.founder.permissionRequestFailed);
      }
      setEmail("");
      setNotice(permission ? dict.founder.permissionGranted : dict.founder.permissionRevoked);
      await loadUsers();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : dict.founder.permissionRequestFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-5">
      <div className="space-y-1">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-extrabold text-foreground">
              {dict.founder.approvedOrganizersTitle}
            </h2>
            <p className="text-sm text-muted-foreground">
              {dict.founder.approvedOrganizersDescription}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setRefreshing(true);
              void loadUsers()
                .then(() => setError(null))
                .catch((loadError: unknown) => {
                  setError(loadError instanceof Error ? loadError.message : dict.founder.permissionRequestFailed);
                })
                .finally(() => setRefreshing(false));
            }}
            disabled={refreshing || busy}
            aria-label={dict.founder.refreshAccessRequests}
            title={dict.founder.refreshAccessRequests}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-foreground disabled:opacity-50 dark:border-slate-700"
          >
            <RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} />
            <span>{dict.founder.refreshAccessRequests}</span>
          </button>
        </div>
      </div>

      <form
        className="mt-4 flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          void setPermission(email, true);
        }}
      >
        <input
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder={dict.founder.organizerEmailPlaceholder}
          className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-200 bg-background px-3 text-sm dark:border-slate-700"
        />
        <button
          type="submit"
          disabled={busy}
          className="min-h-[44px] rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white disabled:opacity-50"
        >
          {dict.founder.grantTournamentPermission}
        </button>
      </form>

      {(error || notice) && (
        <p role={error ? "alert" : "status"} className={`mt-3 text-sm ${error ? "text-rose-600" : "text-emerald-700"}`}>
          {error || notice}
        </p>
      )}

      <div className="mt-5 space-y-4">
        <OrganizerList
          title={dict.founder.accessRequestsTitle}
          users={requests}
          actionLabel={dict.founder.grantTournamentPermission}
          disabled={busy}
          onAction={(user) => user.email && void setPermission(user.email, true)}
        />
        <OrganizerList
          title={dict.founder.approved}
          users={users}
          actionLabel={dict.founder.revokeTournamentPermission}
          disabled={busy}
          onAction={(user) => user.email && void setPermission(user.email, false)}
        />
        <OrganizerList
          title={dict.founder.notApproved}
          users={candidates}
          actionLabel={dict.founder.grantTournamentPermission}
          disabled={busy}
          onAction={(user) => user.email && void setPermission(user.email, true)}
        />
      </div>
    </section>
  );
}

function OrganizerList({
  title,
  users,
  actionLabel,
  disabled,
  onAction,
}: {
  title: string;
  users: OrganizerUser[];
  actionLabel: string;
  disabled: boolean;
  onAction: (user: OrganizerUser) => void;
}) {
  const dict = useDict();
  return (
    <div>
      <h3 className="mb-2 text-sm font-bold text-foreground">{title}</h3>
      {users.length === 0 ? (
        <p className="text-sm text-muted-foreground">{dict.common.empty}</p>
      ) : (
        <ul className="divide-y divide-border/60">
          {users.map((user) => (
            <li key={user.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">{user.name}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onAction(user)}
                className="min-h-[40px] rounded-lg border border-slate-200 px-3 text-xs font-semibold text-foreground disabled:opacity-50 dark:border-slate-700"
              >
                {actionLabel}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
