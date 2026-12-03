const assert = require("node:assert/strict");
const kora = require("./server");

(async () => {
  assert.equal(await kora.reply({ agent: "test" }), "ok");
  console.log("Server smoke test passed.");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
