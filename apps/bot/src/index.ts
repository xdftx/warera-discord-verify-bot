import { InteractionResponseType, InteractionType } from "discord-api-types/v10";
import type {
  APIMessageComponentInteraction,
  APIModalSubmitInteraction,
} from "discord-api-types/v10";
import { buildApi } from "./api";
import { handleWebhookEvent } from "./handlers/install-event";
import {
  verifySignature,
  addRoleToMember,
  removeRoleFromMember,
} from "./lib/discord";
import { fetchPartyById } from "./lib/warera-api";
import { runVerifyStart } from "./handlers/verify";
import { runVerifyConfirm } from "./handlers/confirm";
import type { Env, Link } from "./types";

const DEFERRED_EPHEMERAL = JSON.stringify({
  type: InteractionResponseType.DeferredChannelMessageWithSource,
  data: { flags: 64 },
});

const DEFERRED_UPDATE = JSON.stringify({
  type: InteractionResponseType.DeferredMessageUpdate,
});

const PARTY_ID = "6a767497e2a5702c346717e5";
const GUILD_ID = "1580307712523108485";
const PARTY_ROLE_ID = "1580308726655615158";

const api = buildApi();

export default {
  async fetch(
    req: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(req.url);

    if (url.pathname.startsWith("/api/")) {
      return api.fetch(req, env, ctx);
    }

    if (req.method !== "POST") {
      return new Response("WarEra Discord Verify Bot", { status: 200 });
    }

    const body = await req.text();
    const sig = req.headers.get("x-signature-ed25519");
    const ts = req.headers.get("x-signature-timestamp");

    const ok = await verifySignature(
      env.DISCORD_PUBLIC_KEY,
      body,
      sig,
      ts,
    );

    if (!ok) {
      return new Response("bad signature", { status: 401 });
    }

    const payload = JSON.parse(body);

    // Discord endpoint verification: PING must receive PONG.
    if (payload.type === InteractionType.Ping) {
      return json({ type: InteractionResponseType.Pong });
    }

    if (url.pathname === "/discord/events") {
      if (payload.type === 0) {
        return new Response(null, { status: 204 });
      }

      ctx.waitUntil(
        handleWebhookEvent(env, payload).catch((e) =>
          console.error("webhook event failed:", e),
        ),
      );

      return new Response(null, { status: 204 });
    }

    const interaction = payload;

    if (interaction.type === InteractionType.MessageComponent) {
      const mc = interaction as APIMessageComponentInteraction;
      const customId =
        (mc.data as { custom_id?: string }).custom_id ?? "";

      if (customId === "verify:start") {
        return json(verifyModalResponse());
      }

      ctx.waitUntil(
        safeHandle(env, mc.token, () => handleComponent(mc, env)),
      );

      return new Response(DEFERRED_UPDATE, {
        headers: { "content-type": "application/json" },
      });
    }

    if (interaction.type === InteractionType.ModalSubmit) {
      const ms = interaction as APIModalSubmitInteraction;

      ctx.waitUntil(
        safeHandle(env, ms.token, () => handleModalSubmit(ms, env)),
      );

      return new Response(DEFERRED_EPHEMERAL, {
        headers: { "content-type": "application/json" },
      });
    }

    return new Response("unhandled interaction type", { status: 400 });
  },

  async scheduled(
    event: ScheduledController,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<void> {
    ctx.waitUntil(syncPartyRoles(env));
  },
};

async function syncPartyRoles(env: Env): Promise<void> {
  console.log("Starting WarEra party role synchronization...");

  let party;

  try {
    party = await fetchPartyById(PARTY_ID);
  } catch (error) {
    console.error("Could not fetch WarEra party:", error);
    return;
  }

  const members = new Set(party.members ?? []);

  let cursor: string | undefined;
  let checked = 0;
  let added = 0;
  let removed = 0;

  try {
    do {
      const page = await env.LINKS.list({
        prefix: "d:",
        cursor,
        limit: 1000,
      });

      for (const key of page.keys) {
        const discordUserId = key.name.slice(2);

        const link = (await env.LINKS.get(
          key.name,
          "json",
        )) as Link | null;

        if (!link) continue;

        const isMember = members.has(link.wareraUserId);

        if (isMember) {
          const result = await addRoleToMember({
            botToken: env.DISCORD_BOT_TOKEN,
            guildId: GUILD_ID,
            userId: discordUserId,
            roleId: PARTY_ROLE_ID,
          });

          if (result.ok) {
            added++;
          } else {
            console.error(
              `Could not add role to ${discordUserId}:`,
              result.status,
              result.body,
            );
          }
        } else {
          const result = await removeRoleFromMember({
            botToken: env.DISCORD_BOT_TOKEN,
            guildId: GUILD_ID,
            userId: discordUserId,
            roleId: PARTY_ROLE_ID,
          });

          if (result.ok || result.status === 404) {
            removed++;
          } else {
            console.error(
              `Could not remove role from ${discordUserId}:`,
              result.status,
              result.body,
            );
          }
        }

        checked++;
      }

      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
  } catch (error) {
    console.error("Party role synchronization failed:", error);
    return;
  }

  console.log(
    `Party sync finished. Checked: ${checked}, added: ${added}, removed: ${removed}`,
  );
}

function verifyModalResponse() {
  return {
    type: InteractionResponseType.Modal,
    data: {
      custom_id: "verify_modal",
      title: "Verify your War Era account",
      components: [
        {
          type: 1,
          components: [
            {
              type: 4,
              custom_id: "username",
              label: "War Era username",
              style: 1,
              min_length: 2,
              max_length: 32,
              required: true,
              placeholder: "your in-game username",
            },
          ],
        },
      ],
    },
  };
}

async function handleModalSubmit(
  interaction: APIModalSubmitInteraction,
  env: Env,
): Promise<void> {
  const discordUserId =
    interaction.member?.user?.id ?? interaction.user?.id;
  const guildId = interaction.guild_id;

  if (!discordUserId || !guildId) return;

  const customId =
    (interaction.data as { custom_id?: string }).custom_id ?? "";

  if (customId !== "verify_modal") {
    await editFallback(env, interaction.token, "Unknown modal.");
    return;
  }

  const rows = (interaction.data as {
    components?: Array<{
      components?: Array<{ custom_id?: string; value?: string }>;
    }>;
  }).components ?? [];

  let username = "";

  for (const row of rows) {
    for (const c of row.components ?? []) {
      if (c.custom_id === "username") {
        username = String(c.value ?? "");
      }
    }
  }

  if (!username.trim()) {
    await editFallback(
      env,
      interaction.token,
      "Username is required.",
    );
    return;
  }

  await runVerifyStart({
    env,
    interactionToken: interaction.token,
    discordUserId,
    guildId,
    username: username.trim(),
  });
}

async function handleComponent(
  interaction: APIMessageComponentInteraction,
  env: Env,
): Promise<void> {
  const discordUserId =
    interaction.member?.user?.id ?? interaction.user?.id;
  const guildId = interaction.guild_id;

  if (!discordUserId || !guildId) return;

  const customId = (
    interaction.data as { custom_id: string }
  ).custom_id;

  if (customId === "verify:confirm") {
    await runVerifyConfirm({
      env,
      interactionToken: interaction.token,
      discordUserId,
      guildId,
    });
    return;
  }

  if (customId === "verify:cancel") {
    await env.TOKENS.delete(`p:${discordUserId}`);
    await editFallback(env, interaction.token, "Cancelled.");
    return;
  }
}

async function editFallback(
  env: Env,
  token: string,
  content: string,
): Promise<void> {
  const r = await fetch(
    `https://discord.com/api/v10/webhooks/${env.DISCORD_APP_ID}/${token}/messages/@original`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content,
        components: [],
        allowed_mentions: { parse: [] },
      }),
    },
  );

  if (!r.ok) {
    console.error(
      `editFallback failed: ${r.status} ${await r.text()}`,
    );
  }
}

async function safeHandle(
  env: Env,
  token: string,
  fn: () => Promise<void>,
): Promise<void> {
  try {
    await fn();
  } catch (e) {
    console.error("handler threw:", e);

    try {
      await editFallback(
        env,
        token,
        "Something went wrong. Please try again, and ping a mod if it keeps happening.",
      );
    } catch (inner) {
      console.error("editFallback also threw:", inner);
    }
  }
}

function json(data: unknown): Response {
  return new Response(JSON.stringify(data), {
    headers: { "Content-Type": "application/json" },
  });
}
