import { createContext, useContext, useMemo, ReactNode } from "react";
import { EXECUTION_MODE_CONFIG, type ExecutionMode, type ExecutionModeConfig } from "@/lib/constants";
import type { WorkspaceState } from "@/lib/projects";

interface ExecutionModeContextValue extends ExecutionModeConfig {
  /** Active execution mode */
  mode: ExecutionMode;
  /** True when User Committee mode */
  isUserCommittee: boolean;
  /** True when Contract mode */
  isContract: boolean;
}

const ExecutionModeContext = createContext<ExecutionModeContextValue | null>(null);

export interface ExecutionModeProviderProps {
  children: ReactNode;
  workspaceState?: WorkspaceState | null;
  /** Fallback mode when no project is open (defaults to contract) */
  defaultMode?: ExecutionMode;
}

export const ExecutionModeProvider = ({ children, workspaceState, defaultMode = "contract" }: ExecutionModeProviderProps) => {
  const mode: ExecutionMode = workspaceState?.executionMode === "user_committee" ? "user_committee" : (workspaceState?.executionMode === "contract" ? "contract" : defaultMode);
  const config = EXECUTION_MODE_CONFIG[mode];
  const value = useMemo<ExecutionModeContextValue>(() => ({
    ...config,
    mode,
    isUserCommittee: mode === "user_committee",
    isContract: mode === "contract",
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