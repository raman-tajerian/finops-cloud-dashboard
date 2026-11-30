import { useState } from "react";
import { Copy, Moon, Pencil, Plus, Sun, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { AnimatedNumber } from "@/components/motion";
import { useSettings } from "@/lib/queries";
import { setSession, useSession, type DemoSettings } from "@/lib/session-store";
import { isEmail } from "@/lib/validators";
import { fakeKey } from "@/data/settings";
import { DEMO_TODAY, fmtDemoDate } from "@/data/resources";
import { teams } from "@/lib/filters";
import type { MemberRole, SettingsDto, TagMappingDto } from "@/types/finops";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PageTabs, TabContent } from "./PageTabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CardSkeleton, EmptyState, ErrorState, PageHero } from "./States";
import { Demo } from "./Reports";
import { AuditLog } from "./AuditLog";
import { Gated } from "./RoleGate";
import { can, deniedMessage, type PermissionAction } from "@/lib/permissions";
import { changeMemberRole } from "@/lib/workflow";
import { CURRENCIES, useCurrency, useSetCurrency, type Currency } from "@/lib/money";

function CurrencyButton({ c }: { c: Currency }) {
  const active = useCurrency();
  const setCurrency = useSetCurrency();
  return <Button variant={active === c ? "default" : "secondary"} aria-pressed={active === c} onClick={() => setCurrency(c)}>{c}</Button>;
}

export const SETTINGS_TABS = [["profile", "Profile"], ["workspace", "Workspace"], ["members", "Team members"], ["allocation", "Cost allocation"], ["notifications", "Notifications"], ["keys", "API keys"], ["appearance", "Appearance"], ["audit", "Audit log"]] as const;
const ROLES: MemberRole[] = ["Admin", "Editor", "Viewer"];
const today = DEMO_TODAY.toISOString().slice(0, 10);

export function SettingsWorkspace({ tab, dialog, onTab, onDialog }: { tab: string; dialog: string; onTab: (t: string) => void; onDialog: (d: string) => void }) {
  const q = useSettings();
  const ss = useSession((s) => s.settings);
  if (q.isPending) return <CardSkeleton h="h-48" />;
  if (q.isError) return <ErrorState message="We couldn't load settings." onRetry={() => q.refetch()} />;
  const d: SettingsDto = { ...q.data, ...Object.fromEntries(Object.entries(ss).filter(([, v]) => v !== undefined)) } as SettingsDto;
  // Personal preferences (profile, appearance) are open to every role; everything else is checked here, not only in the UI.
  const save: Saver = (patch, msg = "Saved (demo, this session only)", action = "preferences.change") => {
    if (!can(action)) { toast.error(`${deniedMessage(action)} · Demo role`); return false; }
    setSession((s) => ({ ...s, settings: { ...s.settings, ...patch } })); toast.success(msg); return true;
  };
  const gate = (action: PermissionAction): Saver => (patch, msg) => save(patch, msg, action);
  const profileFields = Object.values(d.profile);
  const profileCompleteness = Math.round((profileFields.filter((v) => v.trim()).length / Math.max(1, profileFields.length)) * 100);
  return (
    <div className="space-y-4">
      <PageTabs tabs={SETTINGS_TABS.map(([id, label]) => ({ id, label }))} value={tab} onChange={onTab} ariaLabel="Settings sections" />
      <p className="flex items-center gap-2 text-xs text-muted-foreground"><Demo /> Changes are kept for this session only.</p>
      <TabContent tab={tab}>
      {tab === "profile" && <div className="space-y-8"><PageHero label="Profile completeness" value={<AnimatedNumber value={profileCompleteness} format={(n) => `${Math.round(n)}%`} />} change={`${d.members.length} workspace members`} description="Your personal details and workspace preferences, kept together in one calm place." /><FormCard fields={[["name", "Name"], ["email", "Email"], ["title", "Title"]]} value={d.profile} validate={(v) => (isEmail(v["email"] ?? "") ? null : { email: "Enter a valid email." })} onSave={(v) => save({ profile: v as SettingsDto["profile"] })} /></div>}
      {tab === "workspace" && <FormCard action="settings.change" fields={[["name", "Workspace name"], ["currency", "Currency"], ["timezone", "Timezone"]]} value={d.workspace} validate={(v) => ((v["name"] ?? "").trim() ? null : { name: "Name is required." })} onSave={(v) => save({ workspace: v as SettingsDto["workspace"] }, undefined, "settings.change")} />}
      {tab === "members" && <Members d={d} open={dialog === "invite"} onOpen={(o) => onDialog(o ? "invite" : "")} save={gate("members.manage")} />}
      {tab === "allocation" && <Allocation rows={d.mappings} save={gate("settings.change")} />}
      {tab === "notifications" && (
        <div className="organic-card overflow-x-auto p-2"><table className="density-table w-full min-w-[420px] text-sm">
          <thead className="text-left text-xs text-muted-foreground"><tr><th className="px-3 py-2 font-medium">Event</th>{d.channels.map((c) => <th key={c} className="px-3 py-2 font-medium">{c}</th>)}</tr></thead>
          <tbody>{d.events.map((e) => <tr key={e} className="border-t border-border"><td className="px-3 py-2">{e}</td>{d.channels.map((c) => { const k = `${e}|${c}`; const on = ss.notify[k] ?? c === "Email"; return <td key={c} className="px-3 py-2"><Gated action="settings.change"><Switch checked={on} aria-label={`${e} via ${c}`} onCheckedChange={(v) => { if (can("settings.change")) setSession((s) => ({ ...s, settings: { ...s.settings, notify: { ...s.settings.notify, [k]: v } } })); }} /></Gated></td>; })}</tr>)}</tbody>
        </table></div>
      )}
      {tab === "keys" && <Keys d={d} open={dialog === "create-key"} onOpen={(o) => onDialog(o ? "create-key" : "")} save={gate("apikeys.manage")} />}
      {tab === "appearance" && (<div className="space-y-6">
        <div className="organic-card space-y-4 p-7"><Label>Theme</Label>
          <div className="flex gap-2">{(["light", "dark"] as const).map((v) => <Button key={v} variant={ss.theme === v ? "default" : "secondary"} aria-pressed={ss.theme === v} className="capitalize" onClick={() => save({ theme: v }, `${v === "dark" ? "Dark" : "Light"} theme enabled (demo, this session only)`)}>{v === "light" ? <Sun /> : <Moon />}{v}</Button>)}</div>
          <p className="text-xs text-muted-foreground">Light is the default. Your choice lasts for this session only.</p>
        </div>
        <div className="organic-card space-y-4 p-7"><Label>Table density</Label>
          <div className="flex gap-2">{(["comfortable", "compact"] as const).map((v) => <Button key={v} variant={ss.density === v ? "default" : "secondary"} aria-pressed={ss.density === v} className="capitalize" onClick={() => save({ density: v })}>{v}</Button>)}</div>
          <p className="text-xs text-muted-foreground">Applies to every data table in the app.</p>
        </div>
        <div className="organic-card space-y-4 p-7"><Label>Display currency</Label>
          <div className="flex gap-2">{CURRENCIES.map((c) => <CurrencyButton key={c} c={c} />)}</div>
          <p className="text-xs text-muted-foreground">Demo rates — all figures are computed in USD and converted for display. Saved in the page link.</p>
        </div>
        <div className="organic-card flex items-center justify-between gap-4 p-7">
          <div><Label>Reduce motion</Label>
            <p className="mt-1 text-xs text-muted-foreground">Turns off counters, draw-ins, staggers and page transitions — content simply fades in. Also follows your system setting.</p>
          </div>
          <Switch checked={ss.reduceMotion} aria-label="Reduce motion" onCheckedChange={(v) => save({ reduceMotion: v }, v ? "Motion reduced (demo, this session only)" : "Motion restored (demo, this session only)")} />
        </div>
      </div>)}
      {tab === "audit" && <AuditLog />}
      </TabContent>
    </div>
  );
}

type Saver = (patch: Partial<DemoSettings>, msg?: string, action?: PermissionAction) => boolean;

function FormCard({ fields, value, validate, onSave, action = "preferences.change" }: { action?: PermissionAction; fields: [string, string][]; value: Record<string, string>; validate: (v: Record<string, string>) => Record<string, string> | null; onSave: (v: Record<string, string>) => void }) {
  const [v, setV] = useState(value);
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <form className="organic-card grid max-w-xl gap-4 p-7" onSubmit={(e) => { e.preventDefault(); const er = validate(v); setErrors(er ?? {}); if (!er) onSave(v); }}>
      {fields.map(([k, l]) => <div key={k} className="grid gap-1.5"><Label htmlFor={`f-${k}`}>{l}</Label><Input id={`f-${k}`} value={v[k] ?? ""} aria-invalid={!!errors[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />{errors[k] && <p className="text-xs text-destructive">{errors[k]}</p>}</div>)}
      <Gated action={action} className="inline-flex justify-self-start"><Button type="submit" className="justify-self-start">Save</Button></Gated>
    </form>
  );
}

function Members({ d, open, onOpen, save }: { d: SettingsDto; open: boolean; onOpen: (o: boolean) => void; save: Saver }) {
  const [email, setEmail] = useState(""); const [role, setRole] = useState<MemberRole>("Viewer"); const [err, setErr] = useState<string | null>(null);
  const invite = () => {
    if (!isEmail(email)) return setErr("Enter a valid email address.");
    if (d.members.some((m) => m.email === email.trim())) return setErr("This person is already a member.");
    if (!save({ members: [...d.members, { id: `m-${d.members.length + 1}`, name: email.split("@")[0] ?? email, email: email.trim(), role, lastActive: "Invited" }] }, `Invite recorded for ${email} (demo, not sent)`)) return;
    setEmail(""); setErr(null); onOpen(false);
  };
  return (
    <div className="space-y-3">
      <div className="flex justify-end"><Gated action="members.manage"><Button onClick={() => onOpen(true)}><Plus className="size-4" />Invite member</Button></Gated></div>
      {d.members.length === 0 ? <EmptyState icon={Users} title="No team members have been added to this workspace." action="Invite member" onAction={() => onOpen(true)} /> : (
        <div className="organic-card overflow-x-auto"><table className="density-table w-full min-w-[560px] text-sm">
          <thead className="text-left text-xs text-muted-foreground"><tr><th className="px-4 py-2 font-medium">Name</th><th className="px-4 py-2 font-medium">Email</th><th className="px-4 py-2 font-medium">Role</th><th className="px-4 py-2 font-medium">Last active</th></tr></thead>
          <tbody>{d.members.map((m) => <tr key={m.id} className="border-t border-border"><td className="px-4 py-2 font-medium">{m.name}</td><td className="px-4 py-2">{m.email}</td>
            <td className="px-4 py-2"><Gated action="role.change"><Select value={m.role} onValueChange={(r) => { if (changeMemberRole(m, r, d.members.map((x) => x.id === m.id ? { ...x, role: r as MemberRole } : x))) toast.success(`${m.name} is now ${r} (demo, this session only)`); else if (!can("role.change")) toast.error(`${deniedMessage("role.change")} · Demo role`); }}><SelectTrigger className="h-9 w-28" aria-label={`Role for ${m.name}`}><SelectValue /></SelectTrigger><SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select></Gated></td>
            <td className="px-4 py-2">{m.lastActive === "Invited" ? "Invited" : fmtDemoDate(m.lastActive)}</td></tr>)}</tbody></table></div>
      )}
      <Dialog open={open} onOpenChange={onOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Invite member</DialogTitle><DialogDescription>Demo — no invitation email is sent.</DialogDescription></DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-1.5"><Label htmlFor="inv-email">Email</Label><Input id="inv-email" type="email" value={email} aria-invalid={!!err} onChange={(e) => { setEmail(e.target.value); setErr(null); }} />{err && <p className="text-xs text-destructive">{err}</p>}</div>
            <div className="grid gap-1.5"><Label>Role</Label><Select value={role} onValueChange={(r) => setRole(r as MemberRole)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select></div>
          </div>
          <DialogFooter><Button variant="secondary" onClick={() => onOpen(false)}>Cancel</Button><Button onClick={invite}>Send invite</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Allocation({ rows, save }: { rows: TagMappingDto[]; save: Saver }) {
  const [edit, setEdit] = useState<TagMappingDto | null>(null); const [err, setErr] = useState<string | null>(null);
  const commit = () => {
    if (!edit) return;
    if (!edit.tagKey.trim() || !edit.tagValue.trim()) return setErr("Tag key and value are required.");
    save({ mappings: rows.some((r) => r.id === edit.id) ? rows.map((r) => r.id === edit.id ? edit : r) : [...rows, edit] });
    setEdit(null); setErr(null);
  };
  return (
    <div className="space-y-3">
      <div className="flex justify-end"><Gated action="settings.change"><Button onClick={() => setEdit({ id: `t-${rows.length + 1}-${rows.at(-1)?.id ?? "0"}`, tagKey: "costCenter", tagValue: "", team: "Platform" })}><Plus className="size-4" />Add mapping</Button></Gated></div>
      {rows.length === 0 ? <EmptyState icon={Users} title="No allocation tag rules have been added to this workspace." action="Add mapping" onAction={() => setEdit({ id: "t-1", tagKey: "costCenter", tagValue: "", team: "Platform" })} /> : (
        <div className="organic-card overflow-x-auto"><table className="density-table w-full min-w-[480px] text-sm">
          <thead className="text-left text-xs text-muted-foreground"><tr><th className="px-4 py-2 font-medium">Tag key</th><th className="px-4 py-2 font-medium">Tag value</th><th className="px-4 py-2 font-medium">Team</th><th className="px-4 py-2" /></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id} className="border-t border-border"><td className="px-4 py-2">{r.tagKey}</td><td className="px-4 py-2">{r.tagValue}</td><td className="px-4 py-2">{r.team}</td>
            <td className="px-4 py-2 text-right"><Gated action="settings.change"><Button size="sm" variant="ghost" aria-label="Edit mapping" onClick={() => setEdit(r)}><Pencil className="size-4" /></Button><Button size="sm" variant="ghost" aria-label="Delete mapping" onClick={() => save({ mappings: rows.filter((x) => x.id !== r.id) }, "Mapping deleted")}><Trash2 className="size-4" /></Button></Gated></td></tr>)}</tbody></table></div>
      )}
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Tag mapping</DialogTitle><DialogDescription>Map a resource tag to a team.</DialogDescription></DialogHeader>
          {edit && <div className="grid gap-4">
            <div className="grid gap-1.5"><Label htmlFor="tk">Tag key</Label><Input id="tk" value={edit.tagKey} onChange={(e) => setEdit({ ...edit, tagKey: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label htmlFor="tv">Tag value</Label><Input id="tv" value={edit.tagValue} onChange={(e) => setEdit({ ...edit, tagValue: e.target.value })} /></div>
            <div className="grid gap-1.5"><Label>Team</Label><Select value={edit.team} onValueChange={(t) => setEdit({ ...edit, team: t })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{teams.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
            {err && <p className="text-xs text-destructive">{err}</p>}
          </div>}
          <DialogFooter><Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button><Button onClick={commit}>Save</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Keys({ d, open, onOpen, save }: { d: SettingsDto; open: boolean; onOpen: (o: boolean) => void; save: Saver }) {
  const [name, setName] = useState(""); const [shown, setShown] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const create = () => {
    if (!name.trim()) return setErr("Give the key a name.");
    const k = fakeKey(d.keys.length + 1);
    if (!save({ keys: [...d.keys, { id: `k-${d.keys.length + 1}`, name: name.trim(), masked: `fern_demo_••••••••${k.slice(-4)}`, created: today, lastUsed: null }] }, "Demo key created")) return;
    setShown(k); setName(""); setErr(null);
  };
  const close = () => { setShown(null); onOpen(false); };
  return (
    <div className="space-y-3">
      <div className="flex justify-end"><Gated action="apikeys.manage"><Button onClick={() => onOpen(true)}><Plus className="size-4" />Create key</Button></Gated></div>
      <div className="organic-card overflow-x-auto"><table className="density-table w-full min-w-[520px] text-sm">
        <thead className="text-left text-xs text-muted-foreground"><tr><th className="px-4 py-2 font-medium">Name</th><th className="px-4 py-2 font-medium">Key</th><th className="px-4 py-2 font-medium">Created</th><th className="px-4 py-2 font-medium">Last used</th><th className="px-4 py-2" /></tr></thead>
        <tbody>{d.keys.map((k) => <tr key={k.id} className="border-t border-border"><td className="px-4 py-2 font-medium">{k.name}</td><td className="px-4 py-2 font-mono text-xs">{k.masked}</td><td className="px-4 py-2">{fmtDemoDate(k.created)}</td><td className="px-4 py-2">{k.lastUsed ? fmtDemoDate(k.lastUsed) : "Never"}</td>
          <td className="px-4 py-2 text-right"><Gated action="apikeys.manage"><Button size="sm" variant="ghost" aria-label={`Revoke ${k.name}`} onClick={() => save({ keys: d.keys.filter((x) => x.id !== k.id) }, "Key revoked")}><Trash2 className="size-4" /></Button></Gated></td></tr>)}</tbody></table></div>
      <Dialog open={open} onOpenChange={(o) => (o ? onOpen(true) : close())}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create API key</DialogTitle><DialogDescription>Demo only. The key below is fake and works nowhere. Never store real secrets in this app.</DialogDescription></DialogHeader>
          {shown ? (
            <div className="grid gap-3"><p className="text-sm">Shown once — it will be masked after you close this dialog.</p>
              <div className="flex items-center gap-2 rounded-xl border border-border p-3"><code className="min-w-0 flex-1 break-all text-xs">{shown}</code><Button size="sm" variant="ghost" aria-label="Copy key" onClick={() => { void navigator.clipboard?.writeText(shown); toast.success("Copied fake key"); }}><Copy className="size-4" /></Button></div></div>
          ) : (
            <div className="grid gap-1.5"><Label htmlFor="key-name">Name</Label><Input id="key-name" value={name} aria-invalid={!!err} onChange={(e) => { setName(e.target.value); setErr(null); }} />{err && <p className="text-xs text-destructive">{err}</p>}</div>
          )}
          <DialogFooter>{shown ? <Button onClick={close}>Done</Button> : <><Button variant="secondary" onClick={close}>Cancel</Button><Button onClick={create}>Create</Button></>}</DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
