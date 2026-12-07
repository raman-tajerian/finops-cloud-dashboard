import { t } from "@/lib/i18n";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { can, deniedMessage, roleAllows, type PermissionAction } from "@/lib/permissions";
import { useSession } from "@/lib/session-store";

/** Reactive permission check for the current demo role. */
export function useCan(action: PermissionAction) {
  return roleAllows(useSession((s) => s.role), action);
}
/** Code-level guard for handlers: returns false and explains why when the demo role is not allowed. */
export function allowOrExplain(action: PermissionAction): boolean {
  if (can(action)) return true;
  toast.error(t("common.deniedmessageDemoRole", { deniedMessage: deniedMessage(action) }));
  return false;
}

/**
 * Renders children normally when allowed. Otherwise the controls are inert (not focusable, not clickable)
 * and one focusable wrapper explains the required role, so keyboard users can read it and tab onwards.
 */
export function Gated({ action, children, className = "inline-flex", dim = true }: { action: PermissionAction; children: ReactNode; className?: string; dim?: boolean }) {
  const allowed = useCan(action);
  if (allowed) return <>{children}</>;
  const message = deniedMessage(action);
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0} role="group" aria-label={t("roleGate.messageDisabled", { message })} data-gated={action} className={`${className} cursor-not-allowed rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring`}>
            <span inert className={`${className} pointer-events-none ${dim ? "opacity-50" : ""}`}>{children}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent>{message}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
