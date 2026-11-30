// Typed API client. Uses the seeded master dataset unless VITE_API_BASE_URL is set, then calls GET {base}/api/v1/...
import { masterResources } from "@/data/resources";
import { buildMlAnomalies, buildMlForecast, buildMlModels, buildMlPipeline } from '@/data/ml';
import { DEFAULT_MODEL_VERSION, type ModelVersion, type MlAnomaliesDto, type MlForecastDto, type MlModelsDto, type MlPipelineDto } from '@/types/ml';
import { buildDashboard, buildExplore, buildResourceDetail, buildResources, buildSustainability } from "@/data/aggregate";
import type { Filters } from "@/lib/filters";
import { buildAlerts, buildSavings } from "@/data/budgets";
import { buildBudget, buildKubernetes, buildScenario } from "@/data/platformOps";
import { buildSecurity } from "@/data/security";
import { buildReport } from "@/data/reports";
import { buildIntegrations } from "@/data/integrations";
import { buildSettings } from "@/data/settings";
import { buildFernScore, buildInsights } from "@/data/insights";
import { buildCommitments, buildTeams, buildNotifications } from "@/data/workspaces";
import { buildAnomalies } from "@/data/anomalies";
import { buildAuditLog } from "@/data/audit";
import type { AnomaliesDto, AuditLogDto } from "@/types/workflow";
import type { CommitmentsDto, TeamsDto, NotificationsDto } from "@/types/finops";
import type { FernScoreDto, InsightsDto } from "@/types/finops";
import type { IntegrationsDto, ReportDto, ReportTemplateId, SettingsDto } from "@/types/finops";
import type { AlertsDto, SavingsDto, BudgetDto, KubernetesDto, ScenarioDto, DashboardDto, ExploreDto, GroupBy, ResourceDetailDto, ResourcesDto, SecurityDto, SustainabilityDto } from "@/types/finops";

const base = (import.meta.env["VITE_API_BASE_URL"] as string | undefined)?.replace(/\/$/, "");
export const dataSource: "live" | "demo" = base ? "live" : "demo";

const delay = () => new Promise((r) => setTimeout(r, 300 + Math.random() * 500));
const qs = (f: Filters, extra: Record<string, string> = {}) => new URLSearchParams({ range: f.range, providers: f.providers.join(","), env: f.env, team: f.team, ...extra }).toString();

async function call<T>(path: string, mock: () => T): Promise<T> {
  if (!base) { await delay(); return mock(); }
  const res = await fetch(`${base}/api/v1${path}`);
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return (await res.json()) as T;
}

export const api = {
  getAnomalies: (f: Filters) => call<AnomaliesDto>(`/anomalies?${qs(f)}`, () => buildAnomalies(masterResources, f)),
  getAuditLog: () => call<AuditLogDto>(`/audit-log`, () => buildAuditLog()),
  getMlAnomalies: (f: Filters, version: ModelVersion = DEFAULT_MODEL_VERSION) => call<MlAnomaliesDto>(`/ml/anomalies?${qs(f, { modelVersion: version })}`, () => buildMlAnomalies(masterResources, f, version)),
  getMlForecast: (f: Filters, version: ModelVersion = DEFAULT_MODEL_VERSION) => call<MlForecastDto>(`/ml/forecast?${qs(f, { modelVersion: version })}`, () => buildMlForecast(masterResources, f, version)),
  getMlModels: (f: Filters, version: ModelVersion = DEFAULT_MODEL_VERSION) => call<MlModelsDto>(`/ml/models?${qs(f, { modelVersion: version })}`, () => buildMlModels(version)),
  getMlPipeline: (f: Filters, version: ModelVersion = DEFAULT_MODEL_VERSION) => call<MlPipelineDto>(`/ml/pipeline?${qs(f, { modelVersion: version })}`, () => buildMlPipeline(masterResources, f, version)),
  getCommitments: (f: Filters) => call<CommitmentsDto>(`/commitments?${qs(f)}`, () => buildCommitments(masterResources, f)),
  getTeams: (f: Filters) => call<TeamsDto>(`/teams?${qs(f)}`, () => buildTeams(masterResources, f)),
  getNotifications: (f: Filters) => call<NotificationsDto>(`/notifications?${qs(f)}`, () => buildNotifications(masterResources, f)),
  getFernScore: (f: Filters) => call<FernScoreDto>(`/fern-score?${qs(f)}`, () => buildFernScore(masterResources, f)),
  getInsights: (f: Filters) => call<InsightsDto>(`/insights?${qs(f)}`, () => buildInsights(masterResources, f)),
  getDashboard: (f: Filters) => call<DashboardDto>(`/dashboard?${qs(f)}`, () => buildDashboard(masterResources, f)),
  getExplore: (f: Filters, groupBy: GroupBy) => call<ExploreDto>(`/costs/explore?${qs(f, { groupBy })}`, () => buildExplore(masterResources, f, groupBy)),
  getResources: (f: Filters) => call<ResourcesDto>(`/resources?${qs(f)}`, () => buildResources(masterResources, f)),
  getResource: (id: string) => call<ResourceDetailDto | null>(`/resources/${encodeURIComponent(id)}`, () => buildResourceDetail(masterResources, id)),
  getSustainability: (f: Filters) => call<SustainabilityDto>(`/sustainability?${qs(f)}`, () => buildSustainability(masterResources, f)),
  getKubernetes: (f: Filters) => call<KubernetesDto>(`/kubernetes?${qs(f)}`, () => buildKubernetes(masterResources, f)),
  getBudget: (f: Filters) => call<BudgetDto>(`/budget?${qs(f)}`, () => buildBudget(masterResources, f)),
  getScenario: (f: Filters) => call<ScenarioDto>(`/scenario?${qs(f)}`, () => buildScenario(masterResources, f)),
  getSavings: (f: Filters) => call<SavingsDto>(`/savings?${qs(f)}`, () => buildSavings(masterResources, f)),
  getAlerts: (f: Filters) => call<AlertsDto>(`/alerts?${qs(f)}`, () => buildAlerts(masterResources, f)),
  getReport: (f: Filters, template: ReportTemplateId) => call<ReportDto>(`/reports/${template}?${qs(f)}`, () => buildReport(masterResources, f, template)),
  getIntegrations: () => call<IntegrationsDto>(`/integrations`, () => buildIntegrations(masterResources)),
  getSettings: () => call<SettingsDto>(`/settings`, () => buildSettings()),
  getSecurity: (f: Filters) => call<SecurityDto>(`/security?${qs(f)}`, () => buildSecurity(masterResources, f)),
};
