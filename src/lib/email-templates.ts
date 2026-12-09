/**
 * Email copy and layout. Every template returns plain data; `renderEmail`
 * turns it into the HTML and text bodies. All dynamic text is escaped here,
 * so templates pass plain strings only.
 */

export type EmailLink = { label: string; url: string };

export type EmailBlock =
  | { kind: "p"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "steps"; items: string[] }
  | { kind: "quote"; text: string }
  | { kind: "links"; items: EmailLink[] }
  | { kind: "link"; label: string; url: string };

export type EmailContent = {
  subject: string;
  /** First name for "Hi {name},". Omit for internal team emails. */
  greetingName?: string;
  blocks: EmailBlock[];
  button?: EmailLink;
  afterButton?: EmailBlock[];
  /** Link to the settings page where order updates can be turned off. */
  settingsUrl?: string;
  /** Signature under the email. Defaults to "The Penned team". */
  signOff?: string;
  /** Sender name, e.g. "Liam at Penned". Defaults to the name in EMAIL_FROM. */
  fromName?: string;
  /** One-click link that stops the getting-started notes (shown in the footer). */
  stopUrl?: string;
};

const NAVY = "#17253f";
const LIME = "#ddf479";
/**
 * Logo images are always loaded from the live dashboard, so they also work in
 * emails sent from preview builds. PNG, because many inboxes block SVG.
 */
const BRAND_ASSETS = "https://app.penned.io/brand";
const PAGE = "#f4f7fb";
const MUTED = "#5b6678";
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Keep subjects on one line and a sensible length. */
function cleanSubject(value: string) {
  const single = value.replace(/\s+/g, " ").trim();
  return single.length > 140 ? `${single.slice(0, 137)}...` : single;
}

function truncate(value: string, max = 1200) {
  const trimmed = value.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 3)}...` : trimmed;
}

function blockHtml(block: EmailBlock): string {
  const p = `margin:0 0 16px;font-size:16px;line-height:24px;color:${NAVY};`;
  switch (block.kind) {
    case "p":
      return `<p style="${p}">${escapeHtml(block.text)}</p>`;
    case "list":
      return `<ul style="margin:0 0 16px;padding:0 0 0 20px;font-size:16px;line-height:24px;color:${NAVY};">${block.items
        .map((item) => `<li style="margin:0 0 4px;">${escapeHtml(item)}</li>`)
        .join("")}</ul>`;
    case "steps":
      return `<ol style="margin:0 0 16px;padding:0 0 0 20px;font-size:16px;line-height:24px;color:${NAVY};">${block.items
        .map((item) => `<li style="margin:0 0 4px;">${escapeHtml(item)}</li>`)
        .join("")}</ol>`;
    case "quote":
      return `<blockquote style="margin:0 0 16px;padding:12px 16px;border-left:3px solid ${LIME};background:${PAGE};font-size:16px;line-height:24px;color:${NAVY};white-space:pre-wrap;">${escapeHtml(truncate(block.text))}</blockquote>`;
    case "links":
      return `<ul style="margin:0 0 16px;padding:0 0 0 20px;font-size:16px;line-height:24px;color:${NAVY};">${block.items
        .map(
          (item) =>
            `<li style="margin:0 0 4px;"><a href="${escapeHtml(item.url)}" style="color:${NAVY};">${escapeHtml(item.label)}</a></li>`,
        )
        .join("")}</ul>`;
    case "link":
      return `<p style="${p}"><a href="${escapeHtml(block.url)}" style="color:${NAVY};font-weight:600;">${escapeHtml(block.label)}</a></p>`;
  }
}

function blockText(block: EmailBlock): string {
  switch (block.kind) {
    case "p":
      return block.text;
    case "list":
      return block.items.map((item) => `- ${item}`).join("\n");
    case "steps":
      return block.items.map((item, index) => `${index + 1}. ${item}`).join("\n");
    case "quote":
      return truncate(block.text)
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n");
    case "links":
      return block.items.map((item) => `- ${item.label}: ${item.url}`).join("\n");
    case "link":
      return `${block.label}: ${block.url}`;
  }
}

export function renderEmail(content: EmailContent) {
  const greeting = content.greetingName ? `Hi ${content.greetingName},` : "";
  const footer = "You're getting this email because you have a Penned account.";
  const signOff = content.signOff ?? "The Penned team";

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(content.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${PAGE};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAGE};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td bgcolor="${NAVY}" style="background:${NAVY};border-radius:12px 12px 0 0;padding:20px 28px;">
<a href="https://penned.io" style="text-decoration:none;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding:0 12px 0 0;vertical-align:middle;"><img src="${BRAND_ASSETS}/penned-mark.png" width="36" height="36" alt="" style="display:block;border:0;width:36px;height:36px;"></td>
<td style="vertical-align:middle;"><img src="${BRAND_ASSETS}/penned-wordmark-light.png" width="100" height="26" alt="Penned" style="display:block;border:0;width:100px;height:26px;font-family:${FONT};font-size:22px;font-weight:700;color:#ffffff;"></td>
</tr></table>
</a>
</td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:0 0 12px 12px;padding:32px 28px 16px;font-family:${FONT};">
${greeting ? `<p style="margin:0 0 16px;font-size:16px;line-height:24px;color:${NAVY};">${escapeHtml(greeting)}</p>` : ""}
${content.blocks.map(blockHtml).join("\n")}
${
  content.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;"><tr><td bgcolor="${LIME}" style="background:${LIME};border-radius:999px;"><a href="${escapeHtml(content.button.url)}" style="display:inline-block;padding:13px 26px;font-family:${FONT};font-size:16px;font-weight:700;color:${NAVY};text-decoration:none;border-radius:999px;">${escapeHtml(content.button.label)}</a></td></tr></table>`
    : ""
}
${(content.afterButton ?? []).map(blockHtml).join("\n")}
${content.greetingName ? `<p style="margin:0 0 16px;font-size:16px;line-height:24px;color:${NAVY};">${escapeHtml(signOff)}</p>` : ""}
</td></tr>
<tr><td style="padding:16px 4px 0;font-family:${FONT};font-size:13px;line-height:20px;color:${MUTED};">
${
  content.stopUrl
    ? `Don&#39;t want these notes? <a href="${escapeHtml(content.stopUrl)}" style="color:${MUTED};">Stop them here</a>. You&#39;ll still get emails about your orders.<br><br>`
    : ""
}${escapeHtml(footer)}${
    content.settingsUrl
      ? ` You can turn order updates on or off in your <a href="${escapeHtml(content.settingsUrl)}" style="color:${MUTED};">settings</a>.`
      : ""
  }
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const textParts = [
    greeting,
    ...content.blocks.map(blockText),
    content.button ? `${content.button.label}: ${content.button.url}` : "",
    ...(content.afterButton ?? []).map(blockText),
    content.greetingName ? signOff : "",
    "--",
    content.stopUrl
      ? `Don't want these notes? Stop them here: ${content.stopUrl}\nYou'll still get emails about your orders.`
      : "",
    content.settingsUrl
      ? `${footer} You can turn order updates on or off in your settings: ${content.settingsUrl}`
      : footer,
  ].filter(Boolean);

  return {
    subject: cleanSubject(content.subject),
    html,
    text: textParts.join("\n\n"),
    ...(content.fromName ? { fromName: content.fromName } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* Shared shapes                                                       */
/* ------------------------------------------------------------------ */

export type OrderSummary = {
  title: string;
  contentType: string;
  wordCount: number | null;
  language: string;
  /** Already formatted, or "" when unknown. */
  dueLabel: string;
  /** Already formatted, or "" when unknown. */
  costLabel: string;
  url: string;
};

function specLine(order: Pick<OrderSummary, "contentType" | "wordCount" | "language">) {
  return [
    order.contentType,
    order.wordCount ? `${order.wordCount.toLocaleString("en-GB")} words` : "",
    order.language,
  ]
    .filter(Boolean)
    .join(", ");
}

/* ------------------------------------------------------------------ */
/* Clients                                                             */
/* ------------------------------------------------------------------ */

export function clientWelcome(input: { firstName: string; newOrderUrl: string }): EmailContent {
  return {
    subject: "Welcome to Penned",
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: "Your Penned account is ready." },
      {
        kind: "p",
        text: "To place your first order, send us a brief: what you need, who it's for and when you need it. We check every brief before a writer starts, and we'll email you when your draft is ready to review.",
      },
      { kind: "p", text: "It's free to have an account. You only pay when you place an order." },
    ],
    button: { label: "Send my first brief", url: input.newOrderUrl },
    afterButton: [{ kind: "p", text: "If you have a question, reply to this email." }],
  };
}

/* ------------------------------------------------------------------ */
/* Clients: getting-started notes before the first order               */
/* ------------------------------------------------------------------ */

/**
 * Five short notes from Liam to a client who has signed up and not ordered
 * (wording approved 1 Dec 2026; timing in first-order-schedule.ts). Each one
 * answers one reason for holding back and has at most one button.
 */
const FOLLOW_UP_SENDER = { signOff: "Liam", fromName: "Liam at Penned" } as const;

export type FollowUpSource = "freelancers" | "ai" | "marketplace" | "in-house" | "other";

type FollowUpBase = { firstName: string; stopUrl: string };

/** About day 1: a person says hello. The reply is the action, so no button. */
export function firstOrderHello(input: FollowUpBase): EmailContent {
  return {
    ...FOLLOW_UP_SENDER,
    subject: "A quick hello from Liam at Penned",
    greetingName: input.firstName,
    blocks: [
      {
        kind: "p",
        text: "I'm Liam and I run Penned. Replies to these emails come to me, so ask me anything that's unclear.",
      },
      {
        kind: "p",
        text: "One question: what's the first piece you'd like written? Reply with a line or two and I'll tell you which writing level fits and what it would cost.",
      },
    ],
    stopUrl: input.stopUrl,
  };
}

/** About day 3: a brief is quick to write. `piece` is e.g. "a blog post". */
export function firstOrderBrief(input: FollowUpBase & { piece: string; newOrderUrl: string }): EmailContent {
  return {
    ...FOLLOW_UP_SENDER,
    subject: "A brief can be three lines",
    greetingName: input.firstName,
    blocks: [
      {
        kind: "p",
        text: `You don't need a long document to place an order. For ${input.piece}, this is enough:`,
      },
      {
        kind: "list",
        items: [
          "The topic or working title",
          "Who it's for",
          "Anything it must include, such as a keyword or a link",
        ],
      },
      {
        kind: "p",
        text: "We read every brief before a writer starts and ask you if something is missing. Your draft comes back within 72 hours of us accepting it.",
      },
    ],
    button: { label: "Send my first brief", url: input.newOrderUrl },
    stopUrl: input.stopUrl,
  };
}

const PROOF_BY_SOURCE: Record<FollowUpSource, { subject: string; text: string }> = {
  freelancers: {
    subject: "When a freelancer goes quiet",
    text: "Freelancers are great until one goes quiet the week a client deadline lands. With Penned the deadline is ours: your draft is due 72 hours after we accept the brief, and if we're late, 25% of the price goes back to you. If you like a writer, you can ask for them again on your next order.",
  },
  ai: {
    subject: "After the AI draft",
    text: "AI gets you a draft in minutes, and then someone has to make it read like a person wrote it. On our AI-drafted, native-edited level a native editor has already done that before you see it, at {standardRate} a word. If a client has said no AI at all, Native-written is written entirely by a professional native writer and comes with an AI-detection report.",
  },
  marketplace: {
    subject: "Without picking a writer",
    text: "On a marketplace you pick a writer from a list and hope. With Penned, finding the writer is our job. We read your brief before anyone starts and ask you if something is missing. If the draft still misses, you can ask for changes as often as you need for 14 days, within your brief.",
  },
  "in-house": {
    subject: "For the weeks your team is full",
    text: "When your own writers are full, the choice is usually to turn work down or rush it. You can send us the overflow instead. There is no contract and no minimum, so the months you don't need us cost nothing.",
  },
  other: {
    subject: "See the writing before you order",
    text: "If a draft isn't right, you can ask for changes as often as you need for 14 days, within your brief.",
  },
};

/** About day 7: proof, matched to what the client uses now. */
export function firstOrderProof(
  input: FollowUpBase & { source: FollowUpSource; standardRate: string; samplesUrl: string },
): EmailContent {
  const matched = PROOF_BY_SOURCE[input.source];
  return {
    ...FOLLOW_UP_SENDER,
    subject: matched.subject,
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: matched.text.replace("{standardRate}", input.standardRate) },
      { kind: "p", text: "The quickest way to judge us is to read what we've written." },
    ],
    button: { label: "Read the samples", url: input.samplesUrl },
    stopUrl: input.stopUrl,
  };
}

/** About day 14: price and risk. */
export function firstOrderPrice(
  input: FollowUpBase & { standardRate: string; examplePrice: string; newOrderUrl: string },
): EmailContent {
  return {
    ...FOLLOW_UP_SENDER,
    subject: "What a first order costs",
    greetingName: input.firstName,
    blocks: [
      {
        kind: "p",
        text: `AI-drafted, native-edited writing is ${input.standardRate} a word, so a 1,000-word blog post in English is ${input.examplePrice} (plus VAT for UK companies). You see the exact price on the order page before you confirm.`,
      },
      {
        kind: "p",
        text: "You can pay upfront for a one-off order, or top up a budget in advance to save: top-ups of $5,000 or more get 5% to 10% extra credit.",
      },
      {
        kind: "p",
        text: "There is no contract, no minimum and no platform fee. If we deliver late, 25% of the price goes back on your balance.",
      },
    ],
    button: { label: "See my price", url: input.newOrderUrl },
    afterButton: [
      {
        kind: "p",
        text: "If you'd rather talk it through, reply here or book a call from the Help page in your dashboard.",
      },
    ],
    stopUrl: input.stopUrl,
  };
}

/** About day 30: the last note. */
export function firstOrderLastNote(input: FollowUpBase & { dashboardUrl: string }): EmailContent {
  return {
    ...FOLLOW_UP_SENDER,
    subject: "Shall I leave you to it?",
    greetingName: input.firstName,
    blocks: [
      {
        kind: "p",
        text: "This is my last note. Your account stays open and free, and you can order whenever something comes up.",
      },
      {
        kind: "p",
        text: "If Penned wasn't the right fit, I'd like to know why. One line in reply would help us a lot.",
      },
    ],
    button: { label: "Open my dashboard", url: input.dashboardUrl },
    stopUrl: input.stopUrl,
  };
}

/** Topped up but not ordered: one note, in place of the rest. */
export function firstOrderBudgetReady(input: FollowUpBase & { newOrderUrl: string }): EmailContent {
  return {
    ...FOLLOW_UP_SENDER,
    subject: "Your budget is ready",
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: "Your top-up has arrived and your budget is ready to use." },
      {
        kind: "p",
        text: "To place your first order, send us a brief: the topic, who it's for and anything it must include. We read every brief before a writer starts.",
      },
    ],
    button: { label: "Send my first brief", url: input.newOrderUrl },
    afterButton: [{ kind: "p", text: "If you'd like a hand with the first one, reply to this email." }],
    stopUrl: input.stopUrl,
  };
}

export function clientOrderReceived(input: {
  firstName: string;
  order: OrderSummary;
  settingsUrl: string;
}): EmailContent {
  const { order } = input;
  return {
    subject: `We've got your order: ${order.title}`,
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: "Thanks for your order. Here's what we have:" },
      {
        kind: "list",
        items: [
          order.title,
          specLine(order),
          order.dueLabel ? `Due: ${order.dueLabel}` : "",
          order.costLabel ? `Cost: ${order.costLabel}` : "",
        ].filter(Boolean),
      },
      {
        kind: "p",
        text: "We're checking your brief now. If anything is unclear, we'll ask before a writer starts. We'll email you when your draft is ready to review.",
      },
    ],
    button: { label: "View my order", url: order.url },
    settingsUrl: input.settingsUrl,
  };
}

export function clientBatchReceived(input: {
  firstName: string;
  orders: OrderSummary[];
  totalCostLabel: string;
  ordersUrl: string;
  settingsUrl: string;
}): EmailContent {
  const count = input.orders.length;
  return {
    subject: `We've got your ${count} orders`,
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: `Thanks for your bulk order. Here are the ${count} pieces we have:` },
      {
        kind: "list",
        items: input.orders.map((order) => `${order.title} (${specLine(order)})`),
      },
      ...(input.totalCostLabel
        ? [{ kind: "p" as const, text: `Total cost: ${input.totalCostLabel}` }]
        : []),
      {
        kind: "p",
        text: "We're checking your briefs now. If anything is unclear, we'll ask before a writer starts.",
      },
      {
        kind: "p",
        text: "To keep your inbox clear, we won't email you about every piece. We'll tell you when the first draft is ready, send one summary a day while more arrive, and tell you when they're all done.",
      },
    ],
    button: { label: "View my orders", url: input.ordersUrl },
    settingsUrl: input.settingsUrl,
  };
}

export function clientDraftReady(input: {
  firstName: string;
  orderTitle: string;
  orderUrl: string;
  settingsUrl: string;
}): EmailContent {
  return {
    subject: `Your draft is ready to review: ${input.orderTitle}`,
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: `Your draft of "${input.orderTitle}" is ready for you.` },
      {
        kind: "p",
        text: "Read it through, then either approve it or ask for changes. If you want changes, tell us what to fix and your writer will revise it.",
      },
    ],
    button: { label: "Review my draft", url: input.orderUrl },
    settingsUrl: input.settingsUrl,
  };
}

export function clientRevisedDraftReady(input: {
  firstName: string;
  orderTitle: string;
  orderUrl: string;
  settingsUrl: string;
}): EmailContent {
  return {
    subject: `Your revised draft is ready: ${input.orderTitle}`,
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: `Your writer has made the changes you asked for on "${input.orderTitle}".` },
      { kind: "p", text: "Take a look, then approve it or tell us what still needs work." },
    ],
    button: { label: "Review the changes", url: input.orderUrl },
    settingsUrl: input.settingsUrl,
  };
}

export function clientOrderCancelled(input: {
  firstName: string;
  orderTitle: string;
  amountLabel: string;
  budgetUrl: string;
}): EmailContent {
  return {
    subject: `Order cancelled: ${input.orderTitle}`,
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: `Your order "${input.orderTitle}" has been cancelled.` },
      ...(input.amountLabel
        ? [
            {
              kind: "p" as const,
              text: `${input.amountLabel} will be returned to your content budget. You can use it on any future order.`,
            },
          ]
        : []),
    ],
    button: { label: "View my budget", url: input.budgetUrl },
    afterButton: [
      {
        kind: "p",
        text: "If you weren't expecting this, reply to this email and we'll look into it.",
      },
    ],
  };
}

export function clientTopUpReceived(input: {
  firstName: string;
  amountLabel: string;
  bonusLabel: string;
  balanceLabel: string;
  budgetUrl: string;
}): EmailContent {
  return {
    subject: `Top-up received: ${input.amountLabel}`,
    greetingName: input.firstName,
    blocks: [
      {
        kind: "p",
        text: input.bonusLabel
          ? `We've added ${input.amountLabel} to your content budget, plus ${input.bonusLabel} of pre-pay credit.`
          : `We've added ${input.amountLabel} to your content budget.`,
      },
      ...(input.balanceLabel
        ? [{ kind: "p" as const, text: `Your balance is now ${input.balanceLabel}.` }]
        : []),
    ],
    button: { label: "View my budget", url: input.budgetUrl },
  };
}

/* Bulk orders and the daily summary */

export type BatchProgress = { total: number; ready: number; approved: number };

function progressLine(progress: BatchProgress) {
  return `${progress.ready} of ${progress.total} drafts ready, ${progress.approved} approved.`;
}

export function clientBatchFirstReady(input: {
  firstName: string;
  orderTitle: string;
  orderUrl: string;
  total: number;
  settingsUrl: string;
}): EmailContent {
  return {
    subject: `The first of your ${input.total} drafts is ready`,
    greetingName: input.firstName,
    blocks: [
      {
        kind: "p",
        text: `The first draft from your bulk order is ready to review: "${input.orderTitle}".`,
      },
      {
        kind: "p",
        text: "It's worth reading this one now. If the tone or direction needs adjusting, it's best to tell us early.",
      },
      {
        kind: "p",
        text: "From here we'll send one summary a day while more drafts arrive, and tell you when they're all done.",
      },
    ],
    button: { label: "Review my draft", url: input.orderUrl },
    settingsUrl: input.settingsUrl,
  };
}

export function clientBatchAllReady(input: {
  firstName: string;
  total: number;
  waiting: EmailLink[];
  ordersUrl: string;
  settingsUrl: string;
}): EmailContent {
  return {
    subject: `All ${input.total} drafts are ready`,
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: `Every draft from your bulk order of ${input.total} is now written.` },
      ...(input.waiting.length
        ? [
            { kind: "p" as const, text: "Waiting for your review:" },
            { kind: "links" as const, items: input.waiting },
          ]
        : []),
      { kind: "p", text: "Approve each one, or ask for changes and your writer will revise it." },
    ],
    button: { label: "Review my drafts", url: input.ordersUrl },
    settingsUrl: input.settingsUrl,
  };
}

export function clientDailySummary(input: {
  firstName: string;
  waiting: EmailLink[];
  newCount: number;
  batches: BatchProgress[];
  ordersUrl: string;
  settingsUrl: string;
}): EmailContent {
  const count = input.waiting.length;
  return {
    subject:
      count === 1 ? "1 draft is waiting for your review" : `${count} drafts are waiting for your review`,
    greetingName: input.firstName,
    blocks: [
      {
        kind: "p",
        text:
          input.newCount === 1
            ? "Here's your daily summary. 1 draft has arrived since the last one."
            : `Here's your daily summary. ${input.newCount} drafts have arrived since the last one.`,
      },
      { kind: "p", text: "Waiting for your review:" },
      { kind: "links", items: input.waiting },
      ...input.batches.map((batch) => ({
        kind: "p" as const,
        text: `Bulk order progress: ${progressLine(batch)}`,
      })),
    ],
    button: { label: "Review my drafts", url: input.ordersUrl },
    settingsUrl: input.settingsUrl,
  };
}

export function clientBatchComplete(input: {
  firstName: string;
  approved: number;
  total: number;
  ordersUrl: string;
  newOrderUrl: string;
  settingsUrl: string;
}): EmailContent {
  return {
    subject: "Your bulk order is complete",
    greetingName: input.firstName,
    blocks: [
      {
        kind: "p",
        text:
          input.approved === input.total
            ? `You've approved all ${input.total} pieces from your bulk order. They're yours to publish.`
            : `Your bulk order is finished. You approved ${input.approved} of ${input.total} pieces, and they're yours to publish.`,
      },
      { kind: "p", text: "You can open every final piece from your orders page at any time." },
    ],
    button: { label: "Open my orders", url: input.ordersUrl },
    afterButton: [
      { kind: "p", text: "Ready for the next batch?" },
      { kind: "link", label: "Start a new order", url: input.newOrderUrl },
    ],
    settingsUrl: input.settingsUrl,
  };
}

/* ------------------------------------------------------------------ */
/* Writers                                                             */
/* ------------------------------------------------------------------ */

export function writerWelcome(input: { firstName: string; dashboardUrl: string }): EmailContent {
  return {
    subject: "You're set up as a Penned writer",
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: "Your writer account is ready." },
      { kind: "p", text: "Before you take your first order:" },
      {
        kind: "steps",
        items: [
          "Read and accept the writer terms in your settings.",
          "Fill in your profile, so we can match you to the right work.",
          "Open the marketplace to see the orders available to you.",
        ],
      },
    ],
    button: { label: "Go to my dashboard", url: input.dashboardUrl },
  };
}

export function writerOrderClaimed(input: {
  firstName: string;
  order: OrderSummary;
}): EmailContent {
  const { order } = input;
  return {
    subject: `It's yours: ${order.title}`,
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: `You've claimed "${order.title}".` },
      {
        kind: "list",
        items: [specLine(order), order.dueLabel ? `Your deadline: ${order.dueLabel}` : ""].filter(
          Boolean,
        ),
      },
      {
        kind: "p",
        text: "Read the full brief before you start. Submit your draft from the order page when it's done.",
      },
    ],
    button: { label: "Open the brief", url: order.url },
  };
}

export function writerSentBackByEditor(input: {
  firstName: string;
  orderTitle: string;
  orderUrl: string;
  fixByLabel?: string;
}): EmailContent {
  return {
    subject: `Your editor has sent back: ${input.orderTitle}`,
    greetingName: input.firstName,
    blocks: [
      {
        kind: "p",
        text: `Your editor has reviewed "${input.orderTitle}" and it needs some changes before it goes to the client.`,
      },
      {
        kind: "p",
        text: "Please check the comments on the draft, revise it and resubmit as soon as you can, so the client still gets it on time.",
      },
      ...(input.fixByLabel
        ? [{ kind: "p" as const, text: `Please resubmit by ${input.fixByLabel}.` }]
        : []),
    ],
    button: { label: "Open the order", url: input.orderUrl },
  };
}

export function writerRevisionRequested(input: {
  firstName: string;
  orderTitle: string;
  note: string;
  orderUrl: string;
  fixByLabel?: string;
}): EmailContent {
  return {
    subject: `The client asked for changes: ${input.orderTitle}`,
    greetingName: input.firstName,
    blocks: [
      {
        kind: "p",
        text: input.note.trim()
          ? `The client has read "${input.orderTitle}" and asked for changes. Here's their note:`
          : `The client has read "${input.orderTitle}" and asked for changes.`,
      },
      ...(input.note.trim() ? [{ kind: "quote" as const, text: input.note }] : []),
      {
        kind: "p",
        text: input.fixByLabel
          ? `Please revise and resubmit from the order page by ${input.fixByLabel}.`
          : "Please revise and resubmit from the order page.",
      },
    ],
    button: { label: "Open the order", url: input.orderUrl },
  };
}

export function writerOrderApproved(input: {
  firstName: string;
  orderTitle: string;
  earningsUrl: string;
}): EmailContent {
  return {
    subject: `Approved: ${input.orderTitle}`,
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: `The client has approved "${input.orderTitle}". Nice work.` },
      { kind: "p", text: "Your earnings have been updated." },
    ],
    button: { label: "View my earnings", url: input.earningsUrl },
  };
}

export function writerPayoutApproved(input: {
  firstName: string;
  amountLabel: string;
  earningsUrl: string;
}): EmailContent {
  return {
    subject: `Your payout of ${input.amountLabel} is approved`,
    greetingName: input.firstName,
    blocks: [{ kind: "p", text: `We've approved your payout request for ${input.amountLabel}.` }],
    button: { label: "View my earnings", url: input.earningsUrl },
  };
}

export function writerNewComment(input: {
  firstName: string;
  commenterName: string;
  orderTitle: string;
  comment: string;
  orderUrl: string;
}): EmailContent {
  return {
    subject: `New comment on ${input.orderTitle}`,
    greetingName: input.firstName,
    blocks: [
      {
        kind: "p",
        text: `${input.commenterName} left a comment on your draft of "${input.orderTitle}":`,
      },
      { kind: "quote", text: input.comment },
    ],
    button: { label: "Reply on the order page", url: input.orderUrl },
  };
}

/* ------------------------------------------------------------------ */
/* Editors                                                             */
/* ------------------------------------------------------------------ */

export function editorWelcome(input: { firstName: string; dashboardUrl: string }): EmailContent {
  return {
    subject: "You're set up as a Penned editor",
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: "Your editor account is ready." },
      {
        kind: "p",
        text: "Read and accept the editor terms in your settings first. After that, drafts that need editing will appear in your queue, and we'll email you when one arrives.",
      },
    ],
    button: { label: "Go to my dashboard", url: input.dashboardUrl },
  };
}

export function editorDraftReady(input: {
  firstName: string;
  order: OrderSummary;
  writerName: string;
  resubmitted: boolean;
  queueUrl: string;
}): EmailContent {
  const { order } = input;
  if (input.resubmitted) {
    return {
      subject: `Resubmitted: ${order.title}`,
      greetingName: input.firstName,
      blocks: [
        { kind: "p", text: `${input.writerName} has revised "${order.title}" and sent it back to you.` },
        ...(order.dueLabel
          ? [{ kind: "p" as const, text: `Due to the client: ${order.dueLabel}` }]
          : []),
      ],
      button: { label: "Open the queue", url: input.queueUrl },
    };
  }

  return {
    subject: `Ready to edit: ${order.title}`,
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: "A draft is waiting in the editing queue." },
      {
        kind: "list",
        items: [
          order.title,
          specLine(order),
          order.dueLabel ? `Due to the client: ${order.dueLabel}` : "",
        ].filter(Boolean),
      },
    ],
    button: { label: "Open the queue", url: input.queueUrl },
  };
}

/* ------------------------------------------------------------------ */
/* Team (account managers and admin)                                   */
/* ------------------------------------------------------------------ */

export function teamNewOrders(input: {
  clientName: string;
  clientCompany: string;
  orders: (OrderSummary & { delivery: string })[];
  briefsUrl: string;
}): EmailContent {
  const who = input.clientCompany
    ? `${input.clientName} at ${input.clientCompany}`
    : input.clientName;
  const companyTag = input.clientCompany || input.clientName;

  if (input.orders.length === 1) {
    const order = input.orders[0];
    return {
      subject: `New order to check: ${order.title} (${companyTag})`,
      blocks: [
        { kind: "p", text: `${who} placed an order.` },
        {
          kind: "list",
          items: [
            order.title,
            [specLine(order), order.delivery].filter(Boolean).join(", "),
            order.dueLabel ? `Due to the client: ${order.dueLabel}` : "",
          ].filter(Boolean),
        },
      ],
      button: { label: "Check the brief", url: input.briefsUrl },
    };
  }

  return {
    subject: `New bulk order to check: ${input.orders.length} pieces (${companyTag})`,
    blocks: [
      { kind: "p", text: `${who} placed a bulk order of ${input.orders.length} pieces.` },
      {
        kind: "list",
        items: input.orders.map((order) =>
          [order.title, specLine(order), order.delivery].filter(Boolean).join(", "),
        ),
      },
    ],
    button: { label: "Check the briefs", url: input.briefsUrl },
  };
}

export function teamNewClient(input: {
  clientName: string;
  clientEmail: string;
  clientCompany: string;
  answers: string[];
  clientsUrl: string;
}): EmailContent {
  return {
    subject: input.clientCompany
      ? `New client: ${input.clientName}, ${input.clientCompany}`
      : `New client: ${input.clientName}`,
    blocks: [
      {
        kind: "p",
        text: input.clientCompany
          ? `${input.clientName} (${input.clientEmail}) from ${input.clientCompany} created an account.`
          : `${input.clientName} (${input.clientEmail}) created an account.`,
      },
      ...(input.answers.length
        ? [
            { kind: "p" as const, text: "Their answers at sign-up:" },
            { kind: "list" as const, items: input.answers },
          ]
        : []),
    ],
    button: { label: "View clients", url: input.clientsUrl },
  };
}

export function teamRevisionRequested(input: {
  clientName: string;
  clientCompany: string;
  orderTitle: string;
  note: string;
  writerName: string;
  ordersUrl: string;
}): EmailContent {
  const companyTag = input.clientCompany || input.clientName;
  return {
    subject: `Changes requested: ${input.orderTitle} (${companyTag})`,
    blocks: [
      {
        kind: "p",
        text: input.note.trim()
          ? `${input.clientName} asked for changes to "${input.orderTitle}". Their note:`
          : `${input.clientName} asked for changes to "${input.orderTitle}".`,
      },
      ...(input.note.trim() ? [{ kind: "quote" as const, text: input.note }] : []),
      ...(input.writerName
        ? [{ kind: "p" as const, text: `The writer, ${input.writerName}, has been told.` }]
        : []),
    ],
    button: { label: "View orders", url: input.ordersUrl },
  };
}

/* ------------------------------------------------------------------ */
/* Deadlines, reminders and summaries                                  */
/* ------------------------------------------------------------------ */

export function clientBriefAccepted(input: {
  firstName: string;
  orderTitle: string;
  dueLabel: string;
  orderUrl: string;
  settingsUrl: string;
}): EmailContent {
  return {
    subject: `Your brief is accepted: ${input.orderTitle}`,
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: `We've checked your brief for "${input.orderTitle}" and a writer can start now.` },
      ...(input.dueLabel
        ? [{ kind: "p" as const, text: `Your draft is due by ${input.dueLabel}.` }]
        : []),
      { kind: "p", text: "We'll email you when it's ready to review." },
    ],
    button: { label: "View my order", url: input.orderUrl },
    settingsUrl: input.settingsUrl,
  };
}

export function clientBatchAccepted(input: {
  firstName: string;
  total: number;
  ordersUrl: string;
  settingsUrl: string;
}): EmailContent {
  return {
    subject: `We've started on your ${input.total} orders`,
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: `We've started checking the briefs in your bulk order of ${input.total}.` },
      {
        kind: "p",
        text: "Each piece is due 72 hours after we accept its brief (48 hours for rush). You'll see the exact due time on each order in your dashboard.",
      },
    ],
    button: { label: "View my orders", url: input.ordersUrl },
    settingsUrl: input.settingsUrl,
  };
}

export function writerDeadlineReminder(input: {
  firstName: string;
  orderTitle: string;
  dueLabel: string;
  hoursLeft: number;
  isRevision: boolean;
  orderUrl: string;
}): EmailContent {
  const what = input.isRevision ? "Your revision" : "Your draft";
  const left = input.hoursLeft <= 1 ? "under an hour" : `${input.hoursLeft} hours`;
  return {
    subject: `Due in ${left}: ${input.orderTitle}`,
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: `${what} of "${input.orderTitle}" is due by ${input.dueLabel}.` },
      {
        kind: "p",
        text: "If you can't make it, tell us now from the order page so we can keep the client informed.",
      },
    ],
    button: { label: "Open the order", url: input.orderUrl },
  };
}

export function writerOverdue(input: {
  firstName: string;
  orderTitle: string;
  dueLabel: string;
  orderUrl: string;
}): EmailContent {
  return {
    subject: `Overdue: ${input.orderTitle}`,
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: `"${input.orderTitle}" was due by ${input.dueLabel} and we haven't received it yet.` },
      {
        kind: "p",
        text: "Please submit it as soon as you can, or reply to this email to tell us when it will be ready. Your account manager has been told.",
      },
    ],
    button: { label: "Open the order", url: input.orderUrl },
  };
}

export function editorDraftWaiting(input: {
  firstName: string;
  orderTitle: string;
  waitingHours: number;
  clientDueLabel: string;
  queueUrl: string;
}): EmailContent {
  return {
    subject: `Waiting ${input.waitingHours} hours for an editor: ${input.orderTitle}`,
    greetingName: input.firstName,
    blocks: [
      {
        kind: "p",
        text: `"${input.orderTitle}" has been in the editing queue for ${input.waitingHours} hours.`,
      },
      ...(input.clientDueLabel
        ? [{ kind: "p" as const, text: `It's due to the client by ${input.clientDueLabel}.` }]
        : []),
    ],
    button: { label: "Open the queue", url: input.queueUrl },
  };
}

/** Short internal alert for account managers and admin. */
export function teamAlert(input: {
  subject: string;
  lead: string;
  details: string[];
  button: EmailLink;
}): EmailContent {
  return {
    subject: input.subject,
    blocks: [
      { kind: "p", text: input.lead },
      ...(input.details.length ? [{ kind: "list" as const, items: input.details }] : []),
    ],
    button: input.button,
  };
}

export type SummarySection = { heading: string; items: EmailLink[]; note?: string };

/** The 08:00 UK summary for account managers or admin. Empty sections are left out. */
export function teamMorningSummary(input: {
  audience: "account managers" | "admin";
  dateLabel: string;
  sections: SummarySection[];
  button: EmailLink;
}): EmailContent {
  const sections = input.sections.filter((section) => section.items.length || section.note);
  const blocks: EmailBlock[] = [];
  for (const section of sections) {
    const count = section.items.length;
    blocks.push({ kind: "p", text: count ? `${section.heading} (${count})` : section.heading });
    if (section.note) blocks.push({ kind: "p", text: section.note });
    if (count) blocks.push({ kind: "links", items: section.items.slice(0, 25) });
  }
  return {
    subject: `Penned morning summary: ${input.dateLabel}`,
    blocks: blocks.length ? blocks : [{ kind: "p", text: "Nothing needs attention today." }],
    button: input.button,
  };
}

/* ------------------------------------------------------------------ */
/* Assignments                                                         */
/* ------------------------------------------------------------------ */

export function writerAssigned(input: {
  firstName: string;
  order: OrderSummary;
}): EmailContent {
  const { order } = input;
  return {
    subject: `You've been assigned: ${order.title}`,
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: `Your account manager has assigned "${order.title}" to you.` },
      {
        kind: "list",
        items: [specLine(order), order.dueLabel ? `Your deadline: ${order.dueLabel}` : ""].filter(Boolean),
      },
      {
        kind: "p",
        text: "Read the full brief before you start. If you can't take it on, reply to this email straight away so we can reassign it.",
      },
    ],
    button: { label: "Open the brief", url: order.url },
  };
}

export function editorAssigned(input: {
  firstName: string;
  orderTitle: string;
  clientDueLabel: string;
  draftWaiting: boolean;
  queueUrl: string;
}): EmailContent {
  return {
    subject: `You're editing: ${input.orderTitle}`,
    greetingName: input.firstName,
    blocks: [
      { kind: "p", text: `You've been assigned to edit "${input.orderTitle}".` },
      ...(input.clientDueLabel
        ? [{ kind: "p" as const, text: `It's due to the client by ${input.clientDueLabel}.` }]
        : []),
      {
        kind: "p",
        text: input.draftWaiting
          ? "The draft is already in your queue."
          : "We'll email you when the writer's draft is ready to edit.",
      },
    ],
    button: { label: "Open the queue", url: input.queueUrl },
  };
}

/* ------------------------------------------------------------------ */
/* Writer daily digest                                                 */
/* ------------------------------------------------------------------ */

export function writerDailyDigest(input: {
  firstName: string;
  tierLabel: string;
  jobs: string[];
  otherOpen: number;
  marketplaceUrl: string;
}): EmailContent {
  const count = input.jobs.length;
  return {
    subject:
      count === 1
        ? `1 new ${input.tierLabel} job in the marketplace`
        : `${count} new ${input.tierLabel} jobs in the marketplace`,
    greetingName: input.firstName,
    blocks: [
      {
        kind: "p",
        text:
          count === 1
            ? `This ${input.tierLabel} job arrived in the last 24 hours and nobody has claimed it yet:`
            : `These ${input.tierLabel} jobs arrived in the last 24 hours and nobody has claimed them yet:`,
      },
      { kind: "list", items: input.jobs },
      ...(input.otherOpen > 0
        ? [
            {
              kind: "p" as const,
              text:
                input.otherOpen === 1
                  ? "There's also 1 earlier job still open for you."
                  : `There are also ${input.otherOpen} earlier jobs still open for you.`,
            },
          ]
        : []),
      { kind: "p", text: "Jobs go to whoever claims them first." },
    ],
    button: { label: "Open the marketplace", url: input.marketplaceUrl },
  };
}
