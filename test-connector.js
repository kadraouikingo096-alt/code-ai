const assert = require("node:assert/strict");
const { createOpenAICompatibleClient } = require("./llm-client");

async function main() {
  const disabled = createOpenAICompatibleClient({ url: "", model: "" });
  assert.equal(disabled.isConfigured(), false);
  assert.equal(await disabled.chat({ messages: [{ role: "user", content: "hello" }] }), null);

  const configured = createOpenAICompatibleClient({
    url: "https://example.invalid/v1/chat/completions",
    model: "test-model",
    apiKey: "test-key"
  });
  assert.equal(configured.isConfigured(), true);
  assert.equal(configured.model, "test-model");

  const originalFetch = global.fetch;
  let received = null;
  global.fetch = async (url, options) => {
    received = { url, options };
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: "connected" } }] })
    };
  };

  try {
    const result = await configured.chat({
      system: "You are Kora.",
      messages: [
        { role: "user", content: "Test message" },
        { role: "system", content: "This message must be filtered out" }
      ]
    });
    assert.equal(result, "connected");
    assert.equal(received.url, "https://example.invalid/v1/chat/completions");
    assert.equal(received.options.headers.Authorization, "Bearer test-key");
    const body = JSON.parse(received.options.body);
    assert.equal(body.model, "test-model");
    assert.equal(body.messages.length, 2);
    assert.equal(body.messages[0].role, "system");
    assert.equal(body.messages[1].role, "user");
  } finally {
    global.fetch = originalFetch;
  }

  console.log("Connector tests passed.");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
