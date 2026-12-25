/** Which AI reads photo/PDF bills. Excel/CSV never uses AI. Default: Gemini. Kept free of SDK imports. */
export const llmProvider = () => (process.env.LLM_PROVIDER === "claude" ? "claude" : "gemini");

export const aiReaderConfigured = () =>
  llmProvider() === "claude" ? Boolean(process.env.LLM_API_KEY || process.env.ANTHROPIC_API_KEY) : Boolean(process.env.GEMINI_API_KEY);
