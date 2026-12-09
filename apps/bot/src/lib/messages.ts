/**
 * Centralized copy and embed builders.
 */

export const COLOR_PRIMARY = 0xc8821e;

export const CREDIT_AUTHOR = {
  name: "WarEra Party Verification",
};

export interface Embed {
  description?: string;
  color?: number;
  author?: { name: string; url?: string };
  footer?: { text: string };
  title?: string;
}

function brandedEmbed(description: string): Embed {
  return { description, color: COLOR_PRIMARY, author: CREDIT_AUTHOR };
}

export const messages = {
  verifiedSuccess: () =>
    brandedEmbed("✓ Successfully verified! You are a member of the required WarEra party and received the Party Member role."),

  roleHierarchyFailure: () => brandedEmbed([
    "Couldn't finish verification: the bot can't assign the Party Member role.",
    "",
    "Ask a moderator to move the bot role above the Party Member role in Server Settings → Roles.",
  ].join("\n")),

  somethingWentWrong: () =>
    "Something went wrong. Please try again, and contact a moderator if the problem continues.",

  adminOnly: () => "Only admins can do that.",

  noPendingVerification: () =>
    "No pending verification found, or it expired. Click Verify again.",

  tokenNotFound: (token: string, username: string) => [
    `No company containing the token \`${token}\` was found on **${username}**.`,
    "",
    "Rename one of your companies to include the token, save, then click Confirm again.",
  ].join("\n"),

  setupIncomplete: () =>
    "Verification setup is incomplete. Please contact a server administrator.",

  countryRequired: () =>
    "Country information is not required for party verification.",

  countryNotAllowed: () =>
    "Nationality restrictions are not used for party verification.",

  rateLimitVerifyStart: (mins: number) =>
    `You've started verification too many times. Try again in ${mins} minutes.`,

  rateLimitConfirm: (mins: number) =>
    `Too many confirmation attempts. Click Verify again in ${mins} minutes.`,

  rateLimitGlobal: () =>
    "The bot is rate-limited globally right now. Try again in a minute.",

  apiDown: () =>
    "The War Era API is currently unavailable. Try again in a few minutes.",

  apiRateLimited: () =>
    "The War Era API rate-limited us. Wait a minute and try again.",

  apiError: (status: number) =>
    `War Era API error (${status}).`,

  apiUnreachable: () =>
    "Couldn't reach the War Era API. Try again in a minute.",
};
