import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { ExtractedBill, ExtractedBillLLM } from "@medstore/contracts";
import { BILL_INSTRUCTIONS, NonRetryableScanError, prepareImage, tidyExtraction, type BillPage } from "./shared";

let client: GoogleGenAI | null = null;
function gemini() {
  if (!process.env.GEMINI_API_KEY) throw new NonRetryableScanError("Bill reading is not set up: GEMINI_API_KEY is missing.");
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
}

/** JSON schema sent to Gemini, generated from the same zod contract the server validates with. */
const responseSchema = (() => {
  const { $schema: _drop, ...schema } = z.toJSONSchema(ExtractedBillLLM) as Record<string, unknown>;
  return schema;
})();

/** One request per bill (all pages together, so totals on the last page are read with the lines). */
export async function extractWithGemini(pages: BillPage[]): Promise<ExtractedBill> {
  const input: (
    | { type: "text"; text: string }
    | { type: "image"; data: string; mime_type: string }
    | { type: "document"; data: string; mime_type: string }
  )[] = [];
  for (const p of pages) {
    if (p.kind === "pdf") input.push({ type: "document", data: p.data.toString("base64"), mime_type: "application/pdf" });
    else input.push({ type: "image", data: (await prepareImage(p.data)).toString("base64"), mime_type: "image/jpeg" });
  }
  input.push({ type: "text", text: `Extract this distributor bill (${pages.length} page${pages.length > 1 ? "s" : ""}).` });

  const interaction = await gemini().interactions.create({
    model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
    system_instruction: BILL_INSTRUCTIONS,
    input,
    store: false, // distributor bills are not kept on Google's servers
    generation_config: {
      max_output_tokens: 16000,
      thinking_level: process.env.GEMINI_THINKING || "medium",
    },
    response_format: { type: "text", mime_type: "application/json", schema: responseSchema },
  });

  if (interaction.status && interaction.status !== "completed") {
    throw new Error(`Bill reader finished with status "${interaction.status}"`);
  }
  const text = interaction.output_text;
  if (!text) throw new NonRetryableScanError("The bill could not be read automatically. Please enter it by hand.");
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new NonRetryableScanError("The bill reader returned an incomplete answer. Try a clearer photo or fewer pages.");
  }
  const loose = ExtractedBillLLM.safeParse(raw);
  if (!loose.success) throw new NonRetryableScanError("The bill reader's answer did not match the expected layout.");
  return ExtractedBill.parse(tidyExtraction(loose.data));
}

/** Rate limits, server errors and dropped connections are worth retrying; bad requests are not. */
export function isGeminiRetryable(e: unknown): boolean {
  if (e instanceof NonRetryableScanError) return false;
  const status = (e as { status?: unknown })?.status;
  if (typeof status === "number") return status === 429 || status >= 500;
  const name = (e as { name?: string })?.name ?? "";
  return /Connection|Timeout|Abort/i.test(name);
}
