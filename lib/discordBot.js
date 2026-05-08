const { Client, GatewayIntentBits, Partials } = require("discord.js");

function normalizeReply(result) {
  if (result == null) return null;
  if (typeof result === "string") return result;
  if (typeof result === "object") return result.reply || result.message || null;
  return String(result);
}

function startDiscordBot({ token, prefix = "!", chatHandler, prefixlessChannelIds = [], sendAsMarkdown = false }) {
  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
    partials: [Partials.Channel],
  });

  function handleReady() {
    try {
      console.log(`Discord client ready as ${client.user.tag}`);
    } catch (e) {
      console.log("Discord client ready");
    }
  }

  // Prefer the new `clientReady` event (v15+). Also call handler if client becomes ready.
  client.once("clientReady", handleReady);
  client.once("ready", handleReady);

  client.on("messageCreate", async (message) => {
    try {
      if (!message || !message.content) return;

      // Log incoming Discord message in JSON form for inspection
      try {
        console.log(
          JSON.stringify(
            {
              event: "discord_incoming_message",
              id: message.id,
              content: message.content,
              author: {
                id: message.author?.id,
                username: message.author?.username,
                discriminator: message.author?.discriminator,
              },
              channelId: message.channelId,
              createdAt: message.createdAt,
            },
            null,
            2,
          ),
        );
      } catch (e) {}
      if (message.author?.bot) return;

      // Support the configured prefix and a trimmed alternative (e.g., "!chat " and "!")
      let matchedPrefix = null;
      if (prefix && message.content.startsWith(prefix)) matchedPrefix = prefix;
      const altPrefix = prefix ? prefix.trim() : "";
      if (!matchedPrefix && altPrefix && message.content.startsWith(altPrefix)) matchedPrefix = altPrefix;
      // Allow prefix-less usage in configured channel IDs
      const isPrefixlessAllowed = Array.isArray(prefixlessChannelIds) && prefixlessChannelIds.includes(message.channelId);
      if (!matchedPrefix && !isPrefixlessAllowed) return;

      // If prefix-less is allowed, treat matchedPrefix as empty string to avoid null length access
      if (!matchedPrefix && isPrefixlessAllowed) matchedPrefix = "";

      const userMessageContent = message.content.slice(matchedPrefix.length).trim();
      if (!userMessageContent) return;

      // Simple ping-pong test command
      const cmd = userMessageContent;
      if (cmd === "ping") {
        try {
          const replyMsg = await message.reply("pong");
          try {
            console.log(
              JSON.stringify(
                {
                  event: "discord_ping",
                  userId: message.author?.id,
                  channelId: message.channelId,
                  latencyMs: replyMsg.createdTimestamp - message.createdTimestamp,
                },
                null,
                2,
              ),
            );
          } catch (e) {}
        } catch (e) {}
        return;
      }

      const userId = message.author.id || message.author.username || "guest";
      const result = await chatHandler(userId, userMessageContent, { sourceId: message.author?.id });
      // Log the handler result for debugging
      try {
        console.log(JSON.stringify({ event: "chat_handler_result", userId: userId, result: result }, null, 2));
      } catch (e) {}

      const reply = normalizeReply(result);
      if (!reply) {
        try {
          console.log(JSON.stringify({ event: "no_reply_generated", userId: userId, channelId: message.channelId }, null, 2));
        } catch (e) {}
      } else {
        try {
          console.log(JSON.stringify({ event: "chat_reply_attempt", userId: userId, channelId: message.channelId, length: reply.length }, null, 2));

          // Prepare reply for Markdown rendering (do NOT wrap in code blocks)
          // Sanitize mentions to avoid pings and split into chunks under Discord limit while preserving paragraphs
          const maxLen = 2000;
          const sanitizeMentions = (s) => s.replace(/@everyone/g, "@\u200beveryone").replace(/@here/g, "@\u200bhere");

          const safeReply = sanitizeMentions(reply);

          // Split by double newlines (paragraphs) to preserve Markdown structure
          const paragraphs = safeReply.split(/\n\s*\n/);
          const chunks = [];
          let current = "";

          for (const p of paragraphs) {
            const part = (current ? "\n\n" : "") + p;
            if ((current + part).length <= maxLen) {
              current += part;
            } else {
              if (current) {
                chunks.push(current);
                current = p;
                if (current.length > maxLen) {
                  // fallback: split by lines
                  const lines = current.split("\n");
                  let buf = "";
                  for (const l of lines) {
                    if ((buf + "\n" + l).trim().length <= maxLen) {
                      buf = buf ? buf + "\n" + l : l;
                    } else {
                      if (buf) chunks.push(buf);
                      if (l.length <= maxLen) buf = l; else {
                        // hard split
                        let rem = l;
                        while (rem.length) {
                          chunks.push(rem.slice(0, maxLen));
                          rem = rem.slice(maxLen);
                        }
                        buf = "";
                      }
                    }
                  }
                  if (buf) chunks.push(buf);
                  current = "";
                }
              } else {
                // current empty but paragraph too large
                if (p.length <= maxLen) {
                  chunks.push(p);
                } else {
                  let rem = p;
                  while (rem.length) {
                    chunks.push(rem.slice(0, maxLen));
                    rem = rem.slice(maxLen);
                  }
                }
                current = "";
              }
            }
          }
          if (current) chunks.push(current);

          let lastSent = null;
          for (const c of chunks) {
            lastSent = await message.reply({ content: c, allowedMentions: { parse: [] } });
          }

          if (lastSent) {
            try {
              console.log(JSON.stringify({ event: "chat_reply_sent", userId: userId, channelId: message.channelId, messageId: lastSent.id }, null, 2));
            } catch (e) {}
          }
        } catch (err) {
          console.error("Failed to send reply to Discord", err);
          try {
            console.log(JSON.stringify({ event: "chat_reply_error", userId: userId, channelId: message.channelId, error: err && err.message ? err.message : String(err) }, null, 2));
          } catch (e) {}
        }
      }
    } catch (err) {
      console.error("Discord message handler error", err);
    }
  });

  client.login(token).catch((err) => console.error("Discord login failed", err));
  return client;
}

module.exports = { startDiscordBot };
