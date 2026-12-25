import type { ExtractedBill } from "@medstore/contracts";
import { extractWithClaude, isClaudeRetryable } from "./claude";
import { extractWithGemini, isGeminiRetryable } from "./gemini";
import type { BillPage } from "./shared";

import { llmProvider } from "./config";

export { aiReaderConfigured, llmProvider } from "./config";

export function readBillWithAI(pages: BillPage[]): Promise<ExtractedBill> {
  return llmProvider() === "claude" ? extractWithClaude(pages) : extractWithGemini(pages);
}

export function isRetryable(e: unknown): boolean {
  return llmProvider() === "claude" ? isClaudeRetryable(e) : isGeminiRetryable(e);
}

