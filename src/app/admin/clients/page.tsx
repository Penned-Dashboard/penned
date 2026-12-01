import { DashboardShell, SectionCard } from "@/components/dashboard-shell";
import { setClientFollowUpsPausedAction } from "@/app/admin/actions";
import { requireRole } from "@/lib/auth";
import { readClientEmailPrefs } from "@/lib/email-prefs";
import { getTeamClients } from "@/lib/team-data";

export default async function AdminClientsPage() {
  const user = await requireRole("admin");
  const clients = await getTeamClients();

  return (
    <DashboardShell role="admin" title="Clients" description="" currentPath="/admin/clients" userName={user.fullName}>
      <SectionCard title="Client accounts" description="Company, owner, terms accepted, UK VAT flag. Pause the getting-started notes when a client has replied.">
        {clients.length === 0 ? (
          <p className="text-sm text-slate-500">No client accounts yet.</p>
        ) : (
          <ul className="space-y-3">
            {clients.map((client) => {
              const prefs = readClientEmailPrefs("notification_prefs" in client ? client.notification_prefs : null);
              const stoppedByClient = !prefs.followUps || !prefs.enabled;
              return (
                <li
                  key={client.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-slate-200 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--penned-navy)]">{client.company_name || client.full_name}</p>
                    <p className="text-sm text-slate-500">
                      {client.full_name} · {client.email}
                      {"is_uk_company" in client && client.is_uk_company ? " · UK VAT" : ""}
                      {"terms_accepted_at" in client && client.terms_accepted_at ? " · Terms accepted" : ""}
                    </p>
                    <p className="text-sm text-slate-500">
                      Getting-started notes:{" "}
                      {stoppedByClient ? "stopped by the client" : prefs.followUpsPaused ? "paused" : "on until they order"}
                    </p>
                  </div>
                  {stoppedByClient ? null : (
                    <form action={setClientFollowUpsPausedAction}>
                      <input name="clientId" type="hidden" value={client.id} />
                      <input name="paused" type="hidden" value={prefs.followUpsPaused ? "false" : "true"} />
                      <button className="button-secondary button-small" type="submit">
                        {prefs.followUpsPaused ? "Resume notes" : "Pause notes"}
                      </button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>
    </DashboardShell>
  );
}
