import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireAdminPage } from "@/lib/auth";
import { Badge, btn, Card, EmptyState, input, PageHeader } from "@/components/ui";
import { addAdmin, removeAdmin, setAdminRole } from "@/lib/admin/admin-actions";
import { envOwnerIds } from "@/lib/admin/owners";
import { ActionForm, SubmitButton } from "../../_components/action-form";
import { Field, SelectField } from "../../_components/fields";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admins" };

const ROLES = [
  { value: "admin", label: "Admin (challenges, players, scores)" },
  { value: "owner", label: "Owner (everything)" },
];

export default async function AdminsPage() {
  const session = await requireAdminPage();
  if (session.role !== "owner") redirect("/admin");
  const admins = await prisma.adminUser.findMany({ orderBy: [{ role: "desc" }, { addedAt: "asc" }] });
  const envOwners = envOwnerIds();

  return (
    <div className="space-y-6">
      <PageHeader title="Admins" subtitle="Who can sign in to /admin with Discord. Owner only." />

      <Card className="!p-0">
        {admins.length === 0 ? (
          <div className="p-4">
            <EmptyState>No Discord admins yet. Add one below.</EmptyState>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted">
                <tr className="border-b border-line">
                  <th scope="col" className="px-3 py-2">Name</th>
                  <th scope="col" className="px-3 py-2">Discord ID</th>
                  <th scope="col" className="px-3 py-2">Role</th>
                  <th scope="col" className="px-3 py-2">Added</th>
                  <th scope="col" className="px-3 py-2 text-right"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {admins.map((a) => {
                  const self = session.sub === `discord:${a.discordUserId}`;
                  return (
                    <tr key={a.id} className="border-b border-line last:border-0">
                      <td className="px-3 py-2 whitespace-nowrap">
                        {a.name ?? <span className="text-muted">(no name)</span>} {self && <Badge tone="accent">you</Badge>}
                      </td>
                      <td className="px-3 py-2 tabular text-muted">{a.discordUserId}</td>
                      <td className="px-3 py-2">
                        <ActionForm action={setAdminRole} className="flex items-center gap-1">
                          <input type="hidden" name="id" value={a.id} />
                          <label htmlFor={`role-${a.id}`} className="sr-only">
                            Role for {a.name ?? a.discordUserId}
                          </label>
                          <select id={`role-${a.id}`} name="role" defaultValue={a.role} className={`${input} !w-auto !py-1`}>
                            <option value="admin">admin</option>
                            <option value="owner">owner</option>
                          </select>
                          <SubmitButton className={`${btn.secondary} !px-2 !py-1`} pendingText="…">
                            Set
                          </SubmitButton>
                        </ActionForm>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-xs text-muted">
                        {a.addedAt.toISOString().slice(0, 10)}
                        {a.addedBy ? ` by ${a.addedBy.replace(/\s*\(.*\)$/, "")}` : ""}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <ActionForm action={removeAdmin} confirm={`Remove ${a.name ?? a.discordUserId} as admin?`}>
                          <input type="hidden" name="id" value={a.id} />
                          <SubmitButton className={`${btn.secondary} !px-2 !py-1 text-danger`} pendingText="…">
                            Remove
                          </SubmitButton>
                        </ActionForm>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Add an admin">
        <ActionForm action={addAdmin} className="grid gap-4 sm:grid-cols-3 sm:items-end" resetOnSuccess>
          <Field
            label="Discord user ID"
            name="discordUserId"
            required
            placeholder="123456789012345678"
            hint="Discord → Settings → Advanced → Developer Mode, then right-click the user → Copy User ID."
          />
          <Field label="Name" name="name" placeholder="Shown in this list" />
          <SelectField label="Role" name="role" defaultValue="admin" options={ROLES} />
          <div className="sm:col-span-3">
            <SubmitButton className={btn.primary}>Add admin</SubmitButton>
          </div>
        </ActionForm>
      </Card>

      <Card title="Other ways in">
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
          <li>
            <code>OWNER_DISCORD_IDS</code>:{" "}
            {envOwners.length ? envOwners.join(", ") : "not set"} — always owners, cannot be removed here.
          </li>
          <li>
            <code>ADMIN_PASSWORD</code>: owner password login is {process.env.ADMIN_PASSWORD ? "enabled" : "disabled"}. Unset it once
            Discord admins are configured.
          </li>
        </ul>
      </Card>
    </div>
  );
}
