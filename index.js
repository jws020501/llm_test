const express = require("express");
const path = require("node:path");
const dotenvResult = require("dotenv").config();
const llm = require("./lib/llm");
const { startDiscordBot } = require("./lib/discordBot");

const app = express();
const port = process.env.PORT || 3000;
const model = process.env.OLLAMA_MODEL || "gemma4";

app.use(express.json());
app.use(express.static("public"));

app.get("/health", (req, res) => {
  res.json({
    message: "Express 서버가 실행 중입니다.",
    model,
  });
});

app.get("/memory", (req, res) => {
  const { userId = "guest" } = req.query;

  if (typeof userId !== "string" || !userId.trim()) {
    return res.status(400).json({ error: "userId는 비어 있지 않은 문자열이어야 합니다." });
  }

  const normalizedUserId = userId.trim();
  const history = llm.getMemory(normalizedUserId);

  return res.json({ userId: normalizedUserId, memorySize: history.length, history });
});

app.post("/chat", async (req, res) => {
  const { message, userId = "guest" } = req.body;

  // Log incoming HTTP chat callback body for inspection
  try {
    console.log(JSON.stringify({ event: "http_chat_callback", body: req.body }, null, 2));
  } catch (e) {}

  if (!message || typeof message !== "string") {
    return res.status(400).json({ error: "요청 본문에 문자열 message 필드가 필요합니다." });
  }

  if (typeof userId !== "string" || !userId.trim()) {
    return res.status(400).json({ error: "userId는 비어 있지 않은 문자열이어야 합니다." });
  }

  const normalizedUserId = userId.trim();

  try {
    const result = await llm.chatWithUser(normalizedUserId, message);
    return res.json({ reply: result.reply, userId: normalizedUserId, memorySize: result.memorySize });
  } catch (error) {
    return res.status(500).json({ error: "Ollama 요청 처리 중 오류가 발생했습니다.", details: error.message });
  }
});

app.post("/memory/reset", (req, res) => {
  const { userId = "guest" } = req.body;

  if (typeof userId !== "string" || !userId.trim()) {
    return res.status(400).json({ error: "userId는 비어 있지 않은 문자열이어야 합니다." });
  }

  const normalizedUserId = userId.trim();
  const result = llm.resetMemory(normalizedUserId);
  return res.json(result);
});

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});

// Discord bot integration (optional)
const discordToken = process.env.DISCORD_TOKEN;
const discordPrefix = process.env.DISCORD_PREFIX || "!chat ";
const prefixlessChannelsEnv = process.env.DISCORD_PREFIXLESS_CHANNELS || ""; // comma-separated channel IDs
const prefixlessChannelIds = prefixlessChannelsEnv.split(",").map((s) => s.trim()).filter(Boolean);
const sendAsMarkdown = (process.env.DISCORD_SEND_MARKDOWN || "").toLowerCase() === "true" || (process.env.DISCORD_SEND_MARKDOWN || "") === "1";

// Startup environment summary (do NOT print secrets)
try {
  console.log(JSON.stringify({
    event: "env_summary",
    dotenvLoaded: !!dotenvResult.parsed,
    dotenvError: dotenvResult.error ? String(dotenvResult.error) : null,
    discordTokenPresent: !!process.env.DISCORD_TOKEN,
    discordPrefix: typeof process.env.DISCORD_PREFIX === "string" ? process.env.DISCORD_PREFIX : discordPrefix,
    prefixlessChannelCount: prefixlessChannelIds.length,
    prefixlessChannelIds: prefixlessChannelIds,
    port: process.env.PORT || port,
  }, null, 2));
} catch (e) {}

if (discordToken) {
  startDiscordBot({ token: discordToken, prefix: discordPrefix, chatHandler: llm.chatWithUser, prefixlessChannelIds, sendAsMarkdown });
} else {
  console.log("DISCORD_TOKEN not set; Discord bot disabled.");
}