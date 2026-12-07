import { t } from "@/lib/i18n";
import { useRef, useState, type ReactNode, type PointerEvent as RPE } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { AnimatedNumber, useAppReducedMotion } from "@/components/motion";
import { Area, ComposedChart, CartesianGrid, Line, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Calculator, Leaf, Move3d, TrendingUp } from "lucide-react";
import { fmtMoney, fmtMoneyCompact } from "@/lib/finops-data";
import { useDashboardData } from "@/lib/queries";
import { DataTableView, TableToggle } from "./States";
import type { TopoNodeDto as TopoNode } from "@/types/finops";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

const Label = ({ children }: { children: ReactNode }) => <p className="text-[15px] font-medium leading-snug text-foreground">{children}</p>;
const tip = { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12, color: "var(--foreground)" };

/** Subtle 3D tilt wrapper for bento cards. */
export function Tilt({ children, className = "" }: { children: ReactNode; className?: string }) {
  const reduce = useAppReducedMotion();
  const mx = useMotionValue(0), my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [3, -3]), { stiffness: 200, damping: 20 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-3, 3]), { stiffness: 200, damping: 20 });
  const move = (e: RPE<HTMLDivElement>) => {
    if (reduce || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5); my.set((e.clientY - r.top) / r.height - 0.5);
  };
  return (
    <motion.div style={{ rotateX: rx, rotateY: ry, transformPerspective: 1200 }} onPointerMove={move} onPointerLeave={() => { mx.set(0); my.set(0); }}
      initial={reduce ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className={`h-full ${className}`}>
      {children}
    </motion.div>
  );
}

/* ---------- 3D topology (CSS-projected SVG graph, drag to rotate) ---------- */
const healthColor = { ok: "var(--chart-2)", oversized: "var(--warning)", anomaly: "var(--destructive)" } as const;
export function Topology3D() {
  const { nodes: topoNodes, edges: topoEdges } = useDashboardData().topology;
  const [asTable, setAsTable] = useState(false);
  const [yaw, setYaw] = useState(0.5);
  const [pitch, setPitch] = useState(-0.25);
  const [hover, setHover] = useState<TopoNode | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const project = (n: { x: number; y: number; z: number }) => {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const x1 = n.x * cy - n.z * sy, z1 = n.x * sy + n.z * cy;
    const y1 = n.y * cp - z1 * sp, z2 = n.y * sp + z1 * cp;
    const s = 420 / (420 + z2);
    return { x: 300 + x1 * s, y: 190 + y1 * s, s, z: z2 };
  };
  // Fit the projected graph inside the viewBox with padding so no node or label clips.
  const raw = Object.fromEntries(topoNodes.map((n) => [n.id, project(n)]));
  const xs = Object.values(raw).map((p) => p.x), ys = Object.values(raw).map((p) => p.y);
  const pad = 40, minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const fit = Math.min((600 - 2 * pad) / Math.max(1, maxX - minX), (380 - 2 * pad) / Math.max(1, maxY - minY), 1);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const pts = Object.fromEntries(Object.entries(raw).map(([id, p]) => [id, { ...p, x: 300 + (p.x - cx) * fit, y: 190 + (p.y - cy) * fit, s: p.s * fit }]));
  const sorted = [...topoNodes].sort((a, b) => pts[b.id]!.z - pts[a.id]!.z);
  return (
    <article className="organic-card flex h-full flex-col p-7">
      <div className="flex items-start justify-between gap-3">
        <div><Label>{t("insights.cloudTopology")}</Label><p className="mt-1 text-[13px] text-muted-foreground">{t("insights.regionsVpcsAndClustersSimplified")}</p></div>
        <div className="flex items-center gap-1"><TableToggle on={asTable} onChange={setAsTable} /><Move3d className="size-4 text-muted-foreground" /></div>
      </div>
      {asTable ? <div className="mt-4 h-[300px]"><DataTableView caption={t("insights.cloudTopologyNodes")} columns={[t("label.node"), t("label.type"), t("label.health"), t("common.costMo")]} rows={topoNodes.map((n) => [n.label, n.kind, n.health === "ok" ? t("common.healthy") : n.health, fmtMoney(n.cost)])} /></div> :
      <div className="relative mt-4 flex-1 cursor-grab touch-pan-y select-none active:cursor-grabbing"
        onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { const start = drag.current; if (!start) return; const dx = e.clientX - start.x, dy = e.clientY - start.y; setYaw((y) => y + dx * 0.008); if (e.pointerType !== "touch") setPitch((p) => Math.max(-1.2, Math.min(1.2, p + dy * 0.006))); drag.current = { x: e.clientX, y: e.clientY }; }}
        onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }}>
        <svg viewBox="0 0 600 380" className="h-full min-h-[300px] w-full">
          {topoEdges.map((e) => { const a = pts[e.from]!, b = pts[e.to]!; return <line key={e.from + e.to} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--border)" strokeWidth={1.2} />; })}
          {sorted.map((n, i) => {
            const p = pts[n.id]!; const r = (n.kind === "region" ? 14 : n.kind === "vpc" ? 9 : 7) * p.s; const c = healthColor[n.health];
            const below = i % 2 === 0;
            return (
              <g key={n.id} onPointerEnter={() => setHover(n)} onPointerLeave={() => setHover(null)} style={{ opacity: 0.55 + 0.45 * Math.min(1, p.s) }}>
                {n.health !== "ok" && <motion.circle cx={p.x} cy={p.y} r={r} fill={c} initial={{ opacity: 0.5, scale: 0.8 }} animate={{ opacity: 0, scale: 1.6 }} transition={{ duration: 0.6 }} />}
                <circle cx={p.x} cy={p.y} r={r} fill="var(--card)" stroke={c} strokeWidth={n.kind === "region" ? 2 : 1.5} />
                <circle cx={p.x} cy={p.y} r={r * 0.35} fill={c} />
                <text x={p.x} y={below ? p.y + r + 15 : p.y - r - 7} textAnchor="middle" className="fill-muted-foreground font-mono" fontSize={12}
                  stroke="var(--card)" strokeWidth={3.5} strokeLinejoin="round" style={{ paintOrder: "stroke" }}>{n.label}</text>
              </g>
            );
          })}
        </svg>
        {hover && (
          <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="pointer-events-none absolute left-3 top-3 rounded-xl border border-border bg-popover px-3 py-2 text-xs">
            <p className="font-medium">{hover.label} <span className="text-muted-foreground">· {hover.kind}</span></p>
            <p className="metric-numbers mt-0.5">{fmtMoney(hover.cost)}/mo · {hover.health === "ok" ? t("insights.healthy") : hover.health}</p>
          </motion.div>
        )}
      </div>}
      <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-muted-foreground">
        {(["ok", "oversized", "anomaly"] as const).map((h) => <span key={h} className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: healthColor[h] }} />{h === "ok" ? t("common.healthy") : h === "oversized" ? t("insights.oversized") : t("common.anomaly")}</span>)}
        <span className="ml-auto">{t("insights.dragToRotateTheView")}</span>
      </div>
    </article>
  );
}

/* ---------- GreenOps ---------- */
const ratingTone = { A: "bg-success-soft text-success", B: "bg-success-soft text-success", C: "bg-warning-soft text-warning", D: "bg-destructive-soft text-destructive" } as const;
export function GreenOps() {
  const reduce = useAppReducedMotion();
  const carbonRegions = useDashboardData().carbon;
  const [asTable, setAsTable] = useState(false);
  const tons = carbonRegions.reduce((a, b) => a + b.tons, 0);
  const avg = tons ? carbonRegions.reduce((a, b) => a + b.intensity * b.tons, 0) / tons : 0;
  const max = Math.max(1, ...carbonRegions.map((r) => r.intensity));
  return (
    <article className="organic-card h-full p-7">
      <div className="flex items-start justify-between"><Label>{t("insights.carbonFootprintGreenops")}</Label><div className="flex items-center gap-1"><TableToggle on={asTable} onChange={setAsTable} /><Leaf className="size-4 text-success" /></div></div>
      <div className="mt-3 flex items-end gap-7">
        <div><p className="metric-numbers text-3xl"><AnimatedNumber value={tons} format={(n) => n.toFixed(1)} /> t</p><p className="text-[11px] text-muted-foreground">{t("insights.coEInPeriodEst")}</p></div>
        <div><p className="metric-numbers text-xl">{Math.round(avg)}</p><p className="text-[11px] text-muted-foreground">{t("insights.avgGcoKwh")}</p></div>
      </div>
      {asTable ? <div className="mt-5"><DataTableView caption={t("insights.carbonIntensityByRegion")} columns={[t("resourcesTable.region"), t("common.provider"), "gCO₂/kWh", t("label.rating"), "t CO₂e"]} rows={carbonRegions.map((r) => [r.region, r.provider, r.intensity, r.rating, r.tons.toFixed(1)])} /></div> :
      <ul className="mt-5 space-y-3">
        {carbonRegions.map((r, i) => (
          <li key={r.region}>
            <div className="flex items-center justify-between text-xs"><span><span className="font-mono">{r.region}</span> <span className="text-muted-foreground">· {r.provider}</span></span>
              <span className="flex items-center gap-2"><span className="metric-numbers text-muted-foreground">{r.intensity} g</span><span className={`rounded-full px-1.5 text-[10px] font-semibold ${ratingTone[r.rating]}`}>{r.rating}</span></span></div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted">
              <motion.div className="h-full rounded-full" style={{ background: r.rating <= "B" ? "var(--success)" : r.rating === "C" ? "var(--warning)" : "var(--destructive)", transformOrigin: "left" }}
                initial={reduce ? { scaleX: (r.intensity / max) } : { scaleX: 0 }} whileInView={{ scaleX: (r.intensity / max) }} viewport={{ once: true }} transition={{ duration: reduce ? 0 : 0.6, delay: reduce ? 0 : i * 0.04, ease: [0.22, 1, 0.36, 1] }} />
            </div>
          </li>
        ))}
      </ul>}
    </article>
  );
}

/* ---------- Anomaly forecast with prediction band ---------- */
export function AnomalyForecast() {
  const { forecast: data, trend, kpis } = useDashboardData();
  const [asTable, setAsTable] = useState(false);
  const top = kpis.anomalies[0];
  const spike = data.find((_, i) => trend[i]?.anomaly === top?.title);
  return (
    <article className="organic-card h-full p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><Label>{t("insights.anomalyDetectionSpendForecast")}</Label><p className="mt-1 text-[13px] text-muted-foreground">{t("insights.dailySpendVs90Confidence")}</p></div>
        <motion.span initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="inline-flex items-center gap-1.5 rounded-full bg-destructive-soft px-2.5 py-1 text-[11px] font-medium text-destructive">
          <span className="size-1.5 rounded-full bg-destructive" /><TrendingUp className="size-3" />{top ? t("insights.changeSpikeInTitle", { change: top.change, title: top.title }) : t("insights.noActiveAnomalies")}
        </motion.span>
        <TableToggle on={asTable} onChange={setAsTable} />
      </div>
      <div className="mt-4 h-64">
        {asTable ? <DataTableView caption={t("insights.dailySpendVsForecast")} columns={[t("label.day"), t("label.actual"), t("common.forecast"), t("label.bandLow"), t("label.bandHigh")]} rows={data.map((d) => [d.day, d.actual === null ? "—" : fmtMoney(d.actual), fmtMoney(d.forecast), fmtMoney(d.band[0]), fmtMoney(d.band[1])])} /> :
        <ResponsiveContainer>
          <ComposedChart data={data} margin={{ left: -10, right: 8 }}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="day" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} minTickGap={24} />
            <YAxis tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} tickFormatter={(v) => fmtMoneyCompact(Number(v))} />
            <Tooltip contentStyle={tip} formatter={(v) => Array.isArray(v) ? `${fmtMoney(Number(v[0]))} – ${fmtMoney(Number(v[1]))}` : fmtMoney(Number(v))} />
            <Area dataKey="band" name={t("label.confidence")} stroke="none" fill="var(--chart-1)" fillOpacity={0.1} isAnimationActive={false} />
            <Line dataKey="forecast" name={t("common.forecast")} stroke="var(--muted-foreground)" strokeDasharray="4 4" dot={false} strokeWidth={1.2} isAnimationActive={false} />
            <Line dataKey="actual" name={t("label.actual")} stroke="var(--chart-2)" dot={false} strokeWidth={2} connectNulls={false} isAnimationActive={false} />
            {spike && <ReferenceDot x={spike.day} y={spike.actual ?? 0} r={5} fill="var(--destructive)" stroke="var(--card)" strokeWidth={2} />}
          </ComposedChart>
        </ResponsiveContainer>}
      </div>
    </article>
  );
}
