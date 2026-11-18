import type { Diagnosis, LlmProvider } from "@hotfix/shared";

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface DiagnoseRequest {
  system: string;
  messages: ChatTurn[];
}

export interface DiagnoseResult {
  diagnosis: Diagnosis;
  /** JSON text of the diagnosis, for replaying in a repair turn. */
  rawText: string;
  usage: { inputTokens: number; outputTokens: number };
  model: string;
}

export interface LlmClient {
  readonly provider: LlmProvider;
  readonly model: string;
  diagnose(request: DiagnoseRequest): Promise<DiagnoseResult>;
  /** Cheap call to verify credentials. */
  ping(): Promise<void>;
}

export class LlmError extends Error {
  constructor(
    message: string,
    readonly retryable = false,
  ) {
    super(message);
    this.name = "LlmError";
  }
}
