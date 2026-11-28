import type { Sku } from "@/lib/catalog";
import type { ToolContext } from "@/lib/context";
import { giftsForSession, loadProfile, optionsView, orderForSession, saveProfile, statusView, studioView, chooseGift } from "@/lib/flow";
import { blankProfile, pronoun, type IntakeStep, type Profile, type Pronouns } from "@/lib/profiles";
import { CAROUSEL_URI, OPTIONS_URI, STUDIO_URI, TRACKER_URI } from "@/mcp/html";

export type ChatTurn = {
  text: string;
  choices?: string[];
  tool?: { name: string; input: Record<string, unknown>; output: unknown; resourceUri: string };
};

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

export async function scriptedTurn(history: string[], ctx: ToolContext): Promise<ChatTurn> {
  const text = history.at(-1)?.trim() ?? "";
  const profile = await loadProfile(ctx);
  const lower = text.toLowerCase();

  if (/^paid\b/i.test(text) || lower.startsWith("paid ")) {
    const order = await orderForSession(ctx);
    if (!order) return { text: "I don't have a payment yet." };
    return {
      text: `Order ${order.publicNumber} is confirmed.`,
      tool: { name: "get_order_status", input: { orderId: order.id }, output: statusView(order, profile, ctx.origin), resourceUri: TRACKER_URI },
    };
  }
  if (lower.includes("track")) {
    const order = await orderForSession(ctx);
    if (!order) return { text: "Nothing has been ordered yet." };
    const view = statusView(order, profile, ctx.origin);
    view.view = "tracker";
    return { text: `${order.publicNumber} is ${order.status.replaceAll("_", " ")}.`, tool: { name: "get_order_status", input: { orderId: order.id }, output: view, resourceUri: TRACKER_URI } };
  }
  if (lower.includes("save the story") || lower.includes("save linda")) {
    await saveProfile(ctx, { saved: true });
    return { text: `Saved. Next time we can start from ${profile.recipientName}. You can delete it in Settings.` };
  }
  if (lower === "not now") return { text: "Okay. The order still stands, and the story stays in this chat only." };
  if (lower.includes("cancel")) return { text: "If printing hasn't started, the order is cancelled and a paid charge is refunded." };
  if (lower.includes("show me the preview") || lower === "preview") {
    return { text: "This is the proof. Nothing is charged yet." };
  }
  if (lower.startsWith("approved")) {
    const name = profile.recipientName || "them";
    return { text: `Here's the order for ${name}. Nothing is charged until you tap Pay.` };
  }
  if (lower.startsWith("choose")) {
    const sku = skuFrom(text);
    if (!sku) return { text: "Tell me which of the three you want." };
    const order = await chooseGift(ctx, sku);
    const fresh = await loadProfile(ctx);
    return {
      text: sku === "framed-print" ? "Black, red oak, or white. The price stays $69." : `Here are the options for the ${order.variantLabel}.`,
      tool: { name: "get_product_options", input: { sku }, output: optionsView(order, fresh), resourceUri: OPTIONS_URI },
    };
  }
  if (lower.includes("personalize") || lower.includes("write this song")) {
    const order = await orderForSession(ctx);
    if (!order) return { text: "Choose a gift first." };
    return {
      text: `I wrote three notes from what you told me about ${profile.recipientName}.`,
      tool: { name: "draft_messages", input: { orderId: order.id }, output: studioView(order, profile, "personalize"), resourceUri: STUDIO_URI },
    };
  }
  if (profile.intakeStep !== "done") return answerIntake(profile, text, ctx);
  return { text: "You can pick a gift in the cards, change the words, or ask me to track an order." };
}

async function answerIntake(profile: Profile, text: string, ctx: ToolContext): Promise<ChatTurn> {
  if (!text) return ask(profile, "who");
  if (profile.intakeStep === "who") {
    const parsed = parseWho(text);
    if (!parsed) return ask(profile, "who");
    await saveProfile(ctx, { ...parsed, intakeStep: "memory" });
    return ask({ ...profile, ...parsed, intakeStep: "memory" }, "memory");
  }
  if (profile.intakeStep === "memory") {
    await saveProfile(ctx, { memory: text, intakeStep: "loves" });
    return ask(profile, "loves");
  }
  if (profile.intakeStep === "loves") {
    await saveProfile(ctx, { loves: text, intakeStep: "when" });
    return ask(profile, "when");
  }
  if (profile.intakeStep === "when") {
    const deadline = parseDeadline(text, ctx.now);
    if (!deadline) return { text: "I need a date, like Dec 20.", choices: ["Dec 20, her birthday", "Dec 24", "Dec 15"] };
    await saveProfile(ctx, { deadline: deadline.ymd, deadlineLabel: deadline.label, occasion: deadline.occasion, intakeStep: "budget" });
    return ask(profile, "budget");
  }
  const budget = parseBudget(text);
  if (!budget) return ask(profile, "budget");
  await saveProfile(ctx, { ...budget, intakeStep: "done" as IntakeStep });
  const suggestion = await giftsForSession({ ...ctx, now: ctx.now });
  return {
    text: suggestion.intro,
    tool: {
      name: "suggest_gifts",
      input: {},
      output: { view: "carousel", intro: suggestion.intro, cards: suggestion.cards, ledWithSong: suggestion.ledWithSong },
      resourceUri: CAROUSEL_URI,
    },
  };
}

function ask(profile: Profile, step: IntakeStep): ChatTurn {
  const object = profile.recipientName ? pronoun({ ...profile, pronouns: profile.pronouns }, "object") : "them";
  if (step === "who") {
    return { text: "Who is this gift for?\n1 of 5", choices: ["A gift for my mom, Linda", "A gift for my dad"] };
  }
  if (step === "memory") {
    return { text: `What's a memory with ${object} that still makes you smile?\n2 of 5` };
  }
  if (step === "loves") {
    const subject = pronoun(profile, "subject");
    const line = subject === "they" ? "What do they love these days?" : `What does ${subject} love these days?`;
    return { text: `${line}\n3 of 5` };
  }
  if (step === "when") {
    return { text: "When does it need to arrive?\n4 of 5", choices: ["Dec 20, her birthday", "Dec 24", "Dec 15"] };
  }
  return {
    text: "Last one. Roughly what would you like to spend, shipping included?\n5 of 5",
    choices: ["Under $50", "Under $80", "Under $150", "Not sure"],
  };
}

function parseWho(text: string): Partial<Profile> | null {
  const match = text.match(/\b(?:my\s+)?(mom|mother|dad|father|sister|brother|wife|husband|friend|partner)\b(?:,|\s)+([A-Za-z][a-z]+)/i);
  if (!match) {
    const nameOnly = text.match(/\bfor\s+([A-Z][a-z]+)\b/);
    if (!nameOnly) return null;
    return { recipientName: nameOnly[1], pronouns: "they", relationship: "" };
  }
  const relationship = match[1].toLowerCase();
  const pronouns: Pronouns = /mom|mother|sister|wife/.test(relationship) ? "she" : /dad|father|brother|husband/.test(relationship) ? "he" : "they";
  return { recipientName: match[2], relationship, pronouns };
}

function parseDeadline(text: string, now: Date): { ymd: string; label: string; occasion: string } | null {
  const match = text.toLowerCase().match(/(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})/);
  if (!match) return null;
  const month = MONTHS[match[1]];
  const day = Number(match[2]);
  if (!month || day < 1 || day > 31) return null;
  let year = now.getFullYear();
  const candidate = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (candidate < now.toISOString().slice(0, 10)) year += 1;
  const ymd = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const birthday = /birthday/.test(text.toLowerCase());
  return { ymd, label: birthday ? "her birthday" : `the ${match[1]} ${day} deadline`, occasion: birthday ? "birthday" : "day" };
}

function parseBudget(text: string): { budgetCents: number | null; budgetLabel: string } | null {
  const lower = text.toLowerCase();
  if (lower.includes("50")) return { budgetCents: 5000, budgetLabel: "Under $50" };
  if (lower.includes("80")) return { budgetCents: 8000, budgetLabel: "Under $80" };
  if (lower.includes("150")) return { budgetCents: 15000, budgetLabel: "Under $150" };
  if (lower.includes("not sure") || lower.includes("skip")) return { budgetCents: null, budgetLabel: "Not sure" };
  return null;
}

function skuFrom(text: string): Sku | null {
  const lower = text.toLowerCase();
  if (lower.includes("song")) return "song";
  if (lower.includes("candle")) return "candle";
  if (lower.includes("blanket")) return "blanket";
  if (lower.includes("mug")) return "mug";
  if (lower.includes("ornament")) return "ornament";
  if (lower.includes("print") || lower.includes("frame") || lower.includes("wildflower")) return "framed-print";
  return null;
}

export { blankProfile };
