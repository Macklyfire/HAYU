import { createContext, useContext, useMemo, ReactNode } from "react";
import { EXECUTION_MODE_CONFIG, type ExecutionMode, type ExecutionModeConfig } from "@/pms/lib/constants";
import type { WorkspaceState } from "@/pms/lib/projects";

type ExecutionModeContextValue = Omit<ExecutionModeConfig, "isUserCommittee"> & {
  /** Active execution mode */
  mode: ExecutionMode;
  /** True when User Committee mode */
  isUserCommittee: boolean;
  /** True when Contract mode */
  isContract: boolean;
};

const ExecutionModeContext = createContext<ExecutionModeContextValue | null>(null);

export interface ExecutionModeProviderProps {
  children: ReactNode;
  workspaceState?: WorkspaceState | null;
  /** Fallback mode when no project is open (defaults to contract) */
  defaultMode?: ExecutionMode;
}

export const ExecutionModeProvider = ({ children, workspaceState, defaultMode = "contract" }: ExecutionModeProviderProps) => {
  const rawMode = workspaceState?.executionMode;
  const mode: ExecutionMode = rawMode === "user_committee" || rawMode === "contract" ? rawMode : defaultMode;
  const config = EXECUTION_MODE_CONFIG[mode];
  const value = useMemo<ExecutionModeContextValue>(() => ({
    ...config,
    mode,
    isUserCommittee: config.isUserCommittee,
    isContract: !config.isUserCommittee,
  }), [config, mode]);

  return (
    <ExecutionModeContext.Provider value={value}>
      {children}
    </ExecutionModeContext.Provider>
  );
};

export const useExecutionMode = (): ExecutionModeContextValue => {
  const ctx = useContext(ExecutionModeContext);
  if (!ctx) {
    throw new Error("useExecutionMode must be used within an ExecutionModeProvider");
  }
  return ctx;
};