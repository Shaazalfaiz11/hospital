import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { ExtractedBill, ExtractedBillLLM } from "@medstore/contracts";
import { BILL_INSTRUCTIONS, NonRetryableScanError, prepareImage, tidyExtraction, type BillPage } from "./shared";

/** Alternative bill reader, used when LLM_PROVIDER=claude. */
let client: Anthropic | null = null;
function anthropic() {
  // LLM_API_KEY if given; otherwise the SDK resolves ANTHROPIC_API_KEY or an `ant auth login` profile.
  client ??= process.env.LLM_API_KEY ? new Anthropic({ apiKey: process.env.LLM_API_KEY }) : new Anthropic();
  return client;
}

export async function extractWithClaude(pages: BillPage[]): Promise<ExtractedBill> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const p of pages) {
    if (p.kind === "pdf") {
      content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: p.data.toString("base64") } });
    } else {
      const img = await prepareImage(p.data);
      content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: img.toString("base64") } });
    }
  }
  content.push({ type: "text", text: `Extract this distributor bill (${pages.length} page${pages.length > 1 ? "s" : ""}).` });

  const response = await anthropic().beta.messages.parse({
    model: process.env.LLM_MODEL || "claude-opus-5-5",
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: BILL_INSTRUCTIONS,
    output_config: {
      effort: (process.env.LLM_EFFORT as "low" | "medium" | "high" | undefined) || "medium",
      format: betaZodOutputFormat(ExtractedBillLLM),
    },
    messages: [{ role: "user", content }],
  });

  if (response.stop_reason === "refusal") throw new NonRetryableScanError("The bill could not be read automatically. Please enter it by hand.");
  if (response.stop_reason === "max_tokens") throw new NonRetryableScanError("The bill is too long to read in one go. Split it into fewer pages.");
  const parsed = response.parsed_output;
  if (!parsed) throw new Error("Bill reader returned no structured output");
  return ExtractedBill.parse(tidyExtraction(parsed));
}

export function isClaudeRetryable(e: unknown): boolean {
  if (e instanceof NonRetryableScanError) return false;
  if (e instanceof Anthropic.RateLimitError || e instanceof Anthropic.InternalServerError || e instanceof Anthropic.APIConnectionError) return true;
  if (e instanceof Anthropic.APIError) return (e.status ?? 0) >= 500;
  return false;
}
