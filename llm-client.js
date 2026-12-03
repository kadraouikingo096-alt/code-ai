// Kora OpenAI-compatible language model connector.
// This module is independent from the HTTP server and can be reused by other Node.js projects.
// Node.js 18+ is required for the built-in fetch API.
"use strict";

function createOpenAICompatibleClient(options = {}) {
  const url = String(options.url ?? process.env.LLM_URL ?? "").trim();
  const model = String(options.model ?? process.env.LLM_MODEL ?? "").trim();
  const apiKey = String(options.apiKey ?? process.env.LLM_KEY ?? "").trim();
  const timeoutMs = Number.isFinite(Number(options.timeoutMs))
    ? Math.max(1000, Math.min(180000, Number(options.timeoutMs)))
    : 80000;
  const defaultTemperature = Number.isFinite(Number(options.temperature))
    ? Math.max(0, Math.min(2, Number(options.temperature)))
    : 0.35;

  function isConfigured() {
    return Boolean(url && model);
  }

  async function chat({ system = "", messages = [], temperature = defaultTemperature } = {}) {
    if (!isConfigured() || typeof fetch !== "function") return null;

    const history = (Array.isArray(messages) ? messages : [])
      .filter(message =>
        message &&
        typeof message.content === "string" &&
        (message.role === "user" || message.role === "assistant")
      )
      .slice(-18)
      .map(message => ({
        role: message.role,
        content: message.content.slice(0, 24000)
      }));

    if (!history.some(message => message.role === "user")) return null;

    const safeTemperature = Number.isFinite(Number(temperature))
      ? Math.max(0, Math.min(2, Number(temperature)))
      : defaultTemperature;
    const requestBody = {
      model,
      messages: [
        { role: "system", content: String(system || "") },
        ...history
      ],
      stream: false,
      temperature: safeTemperature
    };

    const headers = { "Content-Type": "application/json" };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    try {
      const signal = typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(timeoutMs)
        : undefined;
      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(requestBody),
        ...(signal ? { signal } : {})
      });

      if (!response.ok) {
        // Keep credentials and response bodies out of logs.
        console.warn(`[Kora LLM] Provider returned HTTP ${response.status}. Check LLM_URL, LLM_MODEL and LLM_KEY.`);
        return null;
      }

      const data = await response.json();
      const content = data?.choices?.[0]?.message?.content;
      if (typeof content === "string" && content.trim()) return content.trim();

      console.warn("[Kora LLM] Provider response did not contain choices[0].message.content.");
      return null;
    } catch (error) {
      const reason = error && error.name === "TimeoutError" ? "request timed out" : "connection failed";
      console.warn(`[Kora LLM] ${reason}. Check that the provider is reachable and the endpoint is correct.`);
      return null;
    }
  }

  return Object.freeze({
    chat,
    isConfigured,
    get model() { return model; }
  });
}

module.exports = { createOpenAICompatibleClient };
