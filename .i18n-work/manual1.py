import json,re,sys
W="/dev-server/.i18n-work/"; S="/dev-server/src/"
d=json.load(open(W+"dict.json"))
def K(key,text): d[key]=text; return key
def edit(path, pairs, imp=None):
    s=open(S+path).read()
    for a,b in pairs:
        if a not in s: print("MISSING",path,a[:70]); continue
        s=s.replace(a,b)
    if imp:
        m=re.search(r'import \{([^}]*)\} from "@/lib/i18n";',s)
        if m:
            names=[x.strip() for x in m.group(1).split(",")]
            for n in imp:
                if n not in names: names.append(n)
            s=s.replace(m.group(0),'import { '+", ".join(names)+' } from "@/lib/i18n";')
        else: s='import { '+", ".join(imp)+' } from "@/lib/i18n";\n'+s
    open(S+path,"w").write(s)
F="components/finops/"
edit(F+"States.tsx",[('aria-hidden />{children}</span>;','aria-hidden />{typeof children === "string" ? tLabel(children) : children}</span>;'),
 ('`${this.props.label ?? t("label.thisCard")} failed to render. Try again.`','t("states.cardFailed", { label: this.props.label ?? t("label.thisCard") })')],["t","tLabel"])
K("states.cardFailed","{label} failed to render. Try again.")
edit(F+"AnomalyWorkflow.tsx",[('ANOMALY_STATUSES.map((s): [string, string] => [s, s])','ANOMALY_STATUSES.map((s): [string, string] => [s, tLabel(s)])'),
 ('setAnnounce(`${r.title}: status changed to ${status}`)','setAnnounce(t("anomalyWorkflow.announceStatus", { title: r.title, status: tLabel(status) }))'),
 ('announce(`Comment added to ${row.title}`)','announce(t("anomalyWorkflow.announceComment", { title: row.title }))'),
 ('setAnnounce(`${n} anomalies updated: ${what}`)','setAnnounce(t("anomalyWorkflow.announceBulk", { count: n, what }))')],["t","tLabel"])
K("anomalyWorkflow.announceStatus","{title}: status changed to {status}"); K("anomalyWorkflow.announceComment","Comment added to {title}"); K("anomalyWorkflow.announceBulk","{count} anomalies updated: {what}")
edit(F+"Security.tsx",[('`${label}: all`','t("security.filterAll", { label })'),('(RULE_LABELS[o] ?? o)','(RULE_LABELS[o] ?? tLabel(o))'),
 ('`${findings.length} findings for the active filters · ${[...counts].map(([s, n]) => `${n} ${s}`).join(" · ") || t("label.noneOpen")}`','t("security.findingsSummary", { count: findings.length, breakdown: [...counts].map(([s, n]) => `${n} ${tLabel(s)}`).join(" · ") || t("label.noneOpen") })')],["t","tLabel"])
K("security.filterAll","{label}: all"); d["security.findingsSummary"]={"one":"{count} finding for the active filters · {breakdown}","other":"{count} findings for the active filters · {breakdown}"}
edit(F+"ResourcesTable.tsx",[('x === "All" ? t("resourcesTable.allStatuses") : x}','x === "All" ? t("resourcesTable.allStatuses") : tLabel(x)}')],["t","tLabel"])
edit(F+"Operations.tsx",[('style={{ background: podColor[s] }} />{s}</span>','style={{ background: podColor[s] }} />{tLabel(s)}</span>'),
 ('`${c.podsHealthy}/${c.podsTotal} pods healthy`','t("operations.podsHealthy", { healthy: c.podsHealthy, total: c.podsTotal })'),
 ('`${c.provider} ${c.service} in ${c.region}, with ${c.nodes} nodes and resource-derived cluster health.`','t("operations.clusterHero", { provider: c.provider, service: c.service, region: c.region, nodes: c.nodes })'),
 ('`${c.podsFailed} failed or pending`','t("operations.failedOrPending", { count: c.podsFailed })')],["t","tLabel"])
K("operations.podsHealthy","{healthy}/{total} pods healthy"); K("operations.clusterHero","{provider} {service} in {region}, with {nodes} nodes and resource-derived cluster health."); K("operations.failedOrPending","{count} failed or pending")
edit(F+"Recommendations.tsx",[('<SelectItem key={o} value={o}>{o}</SelectItem>','<SelectItem key={o} value={o}>{tLabel(o)}</SelectItem>'),
 ('`${d.items.filter((i) => st(i.id) === "Open" || st(i.id) === "In progress").length} actions to review`','t("recommendations.actionsToReview", { count: d.items.filter((i) => st(i.id) === "Open" || st(i.id) === "In progress").length })')],["t","tLabel"])
d["recommendations.actionsToReview"]={"one":"{count} action to review","other":"{count} actions to review"}
edit(F+"Reports.tsx",[('RANGES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)','RANGES.map(([v, l]) => <SelectItem key={v} value={v}>{tLabel(l)}</SelectItem>)'),
 ('setError(`Invalid email: ${bad.join(", ")}`)','setError(t("reports.invalidEmail", { emails: bad.join(", ") }))'),
 ('setError(`${deniedMessage("report.schedule")} (demo role).`)','setError(t("reports.deniedDemoRole", { message: deniedMessage("report.schedule") }))')],["t","tLabel"])
K("reports.invalidEmail","Invalid email: {emails}"); K("reports.deniedDemoRole","{message} (demo role).")
for x in ["Last 7 days","Month to date","Quarter","Profile","Workspace","Team members","Cost allocation","Notifications","API keys","Appearance","Audit log","Admin","Editor","Viewer","Dark","Light","Pinned","Recent","Pages","Tabs","Resources","Recommendations","Findings","Settings","Actions","Running","Pending","Failed","Idle","Warning","Healthy","Critical","High","Medium","Low","Open","In progress","Done","Ignored","Snoozed","Resolved","Accepted risk","New","Investigating","False positive","Idle resources","Right-sizing","Reserved / Savings Plans","Storage tiering","Unused volumes and IPs","Scheduling","Connected","Not connected","Error","Success","Active","Expired","Passing","Failing","Not assessed","Oversized","Stopped","Enabled","Disabled","Invited","Email","Monthly","Quarterly","Weekly","Daily","Production demo","Candidate","Archived","Passed","Blocked","Unread","Read","Anomaly","Budget","Security","Recommendation","Owner","Member"]:
    if x not in d.values(): K("label."+re.sub(r'[^A-Za-z0-9]+(.)?',lambda m:(m.group(1) or "").upper(),x[0].lower()+x[1:]),x)
edit(F+"Settings.tsx",[('SETTINGS_TABS.map(([id, label]) => ({ id, label }))','SETTINGS_TABS.map(([id, label]) => ({ id, label: tLabel(label) }))'),
 ('<SelectItem key={r} value={r}>{r}</SelectItem>','<SelectItem key={r} value={r}>{tLabel(r)}</SelectItem>'),
 ('`${v === "dark" ? "Dark" : "Light"} theme enabled (demo, this session only)`','t("settings.themeEnabled", { theme: tLabel(v === "dark" ? "Dark" : "Light") })'),
 ('{v === "light" ? <Sun /> : <Moon />}{v}</Button>','{v === "light" ? <Sun /> : <Moon />}{tLabel(v === "dark" ? "Dark" : "Light")}</Button>'),
 ('`Invite recorded for ${email} (demo, not sent)`','t("settings.inviteRecorded", { email })')],["t","tLabel"])
K("settings.themeEnabled","{theme} theme enabled (demo, this session only)"); K("settings.inviteRecorded","Invite recorded for {email} (demo, not sent)")
edit(F+"Shell.tsx",[('<section key={label} aria-label={label}><p className="px-3 pb-1 text-[11px] font-medium uppercase text-muted-foreground">{label}</p>','<section key={label} aria-label={tLabel(label)}><p className="px-3 pb-1 text-[11px] font-medium uppercase text-muted-foreground">{tLabel(label)}</p>'),
 ('<DropdownMenuRadioItem key={r} value={r}>{r}</DropdownMenuRadioItem>','<DropdownMenuRadioItem key={r} value={r}>{tLabel(r)}</DropdownMenuRadioItem>')],["t","tLabel"])
edit(F+"NavigationPalette.tsx",[('heading={group}>','heading={tLabel(group)}>')],["t","tLabel"])
edit(F+"Integrations.tsx",[('`${list.filter((i) => i.status === "Error").length} need attention`','t("integrations.needAttention", { count: list.filter((i) => i.status === "Error").length })')])
d["integrations.needAttention"]={"one":"{count} needs attention","other":"{count} need attention"}
edit(F+"ModelInsights.tsx",[('`Activate ${confirmation} as the production demo version?`','t("modelInsights.activateConfirm", { version: confirmation ?? "" })')])
K("modelInsights.activateConfirm","Activate {version} as the production demo version?")
edit(F+"Platform.tsx",[('`Impact · since ${a.since}`','t("platform.impactSince", { since: a.since })')])
K("platform.impactSince","Impact · since {since}")
edit(F+"Overview.tsx",[('{ count: markers.length, value: markers.length === 1 ? "" : "s" }','{ count: markers.length }')])
k="overview.dailySpendDashedForecastWith"; print(d[k]); d[k]={"one":d[k].replace("{value}",""),"other":d[k].replace("{value}","s")}
edit(F+"Explorer.tsx",[('return [[groupLabels[group], "current_usd"','return [[withLanguage("en", () => groupLabels[group]), "current_usd"')],["t","withLanguage"])
edit("lib/permissions.ts",[('`Requires ${MIN_ROLE[action]} role`','t("permissions.requiresRole", { role: tLabel(MIN_ROLE[action]) })')],["t","tLabel"])
K("permissions.requiresRole","Requires {role} role")
edit("lib/glossary.ts",[('s.includes("cost per")','(s.includes("cost per") || s.includes("kostnad per"))'),('s.includes("idle waste")','(s.includes("idle waste") || s.includes("outnyttjade resurser"))')])
# insights
for k,v in {"insight.moverUp":"{name} is the biggest cost mover, up {figure} versus the previous period.","insight.moverDown":"{name} is the biggest cost mover, down {figure} versus the previous period.","insight.saving":"{title} is the largest open opportunity, worth {figure} per month.","insight.budgetCompany":"The company cloud budget is projected to be exceeded by {figure} this month.","insight.budgetScope":"The {scope} budget is projected to be exceeded by {figure} this month.","insight.greener":"Moving {workload} to {region} could avoid {figure} in the selected period."}.items(): d[k]=v
d["insight.security"]={"one":"{figure} critical security finding(s) need attention.","other":"{figure} critical security finding(s) need attention."}
json.dump(d,open(W+"dict.json","w"),indent=1,ensure_ascii=False)
