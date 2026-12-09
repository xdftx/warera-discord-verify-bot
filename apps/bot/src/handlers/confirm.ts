import type { Env, Link, PendingToken } from "../types";
import { addRoleToMember, editOriginalResponse } from "../lib/discord";
import { consume, LIMITS } from "../lib/rate-limit";
import {
  fetchCompanies,
  isUserInParty,
} from "../lib/warera-api";
import { friendlyApiError } from "../lib/warera-errors";
import { messages } from "../lib/messages";

const WARERA_PARTY_ID = "6a767497e2a5702c346717e5";
const PARTY_MEMBER_ROLE_ID = "1580308726655615158";

export async function runVerifyConfirm(args: {
  env: Env;
  interactionToken: string;
  discordUserId: string;
  guildId: string;
}): Promise<void> {
  const editText = (content: string) =>
    editOriginalResponse({
      appId: args.env.DISCORD_APP_ID,
      interactionToken: args.interactionToken,
      content,
      components: [],
    });

  const limit = await consume(
    args.env.TOKENS,
    `rl:confirm:${args.discordUserId}`,
    LIMITS.verifyConfirm,
  );

  if (!limit.ok) {
    await editText(
      messages.rateLimitConfirm(Math.ceil(limit.retryAfterSec / 60)),
    );
    return;
  }

  const pending = await args.env.TOKENS.get(
    `p:${args.discordUserId}`,
    "json",
  ) as PendingToken | null;

  if (!pending) {
    await editText(messages.noPendingVerification());
    return;
  }

  let companies;

  try {
    companies = await fetchCompanies(pending.wareraUserId);
  } catch (e) {
    await editText(friendlyApiError(e));
    return;
  }

  const tokenLower = pending.token.toLowerCase();

  const match = companies.find(
    (c) => (c.name ?? "").toLowerCase().includes(tokenLower),
  );

  if (!match) {
    await editText(
      messages.tokenNotFound(pending.token, pending.wareraUsername),
    );
    return;
  }

  let isMember: boolean;

  try {
    isMember = await isUserInParty(
      WARERA_PARTY_ID,
      pending.wareraUserId,
    );
  } catch (e) {
    console.error("War Era party check failed:", e);
    await editText(
      "تعذر التحقق من عضويتك في الحزب حاليًا. حاول مرة أخرى لاحقًا.",
    );
    return;
  }

  if (!isMember) {
    await editText(
      "تم إثبات ملكية حسابك، لكنك لست عضوًا في الحزب المطلوب. لن تحصل على رتبة Party Member.",
    );
    return;
  }

  const result = await addRoleToMember({
    botToken: args.env.DISCORD_BOT_TOKEN,
    guildId: args.guildId,
    userId: args.discordUserId,
    roleId: PARTY_MEMBER_ROLE_ID,
  });

  if (!result.ok) {
    console.error(
      "Failed to add Party Member role:",
      result.status,
      result.body,
    );

    await editText(
      "تعذر منحك رتبة الحزب. يرجى التواصل مع إدارة السيرفر.",
    );
    return;
  }

  const link: Link = {
    wareraUserId: pending.wareraUserId,
    wareraUsername: pending.wareraUsername,
    verifiedAt: Math.floor(Date.now() / 1000),
  };

  await Promise.all([
    args.env.LINKS.put(
      `d:${args.discordUserId}`,
      JSON.stringify(link),
    ),
    args.env.LINKS.put(
      `w:${pending.wareraUserId}`,
      args.discordUserId,
    ),
    args.env.TOKENS.delete(`p:${args.discordUserId}`),
  ]);

  await editText(
    "تم التحقق بنجاح! أنت عضو في الحزب وحصلت على رتبة Party Member. 🎉",
  );
}
