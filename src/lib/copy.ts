import type { Product, Sku } from "@/lib/catalog";
import { aboutDeliveredCents } from "@/lib/pricing";
import { aboutDollars, formatDollars } from "@/lib/money";
import type { Profile } from "@/lib/profiles";
import { pronoun } from "@/lib/profiles";

export type StorySignals = {
  flowers: boolean;
  garden: boolean;
  walks: boolean;
  gold: boolean;
  songworthy: boolean;
};

export function signalsFrom(profile: Profile): StorySignals {
  const text = `${profile.memory} ${profile.loves}`.toLowerCase();
  return {
    flowers: /flower|wildflower|bloom|garden/.test(text),
    garden: /garden|plant/.test(text),
    walks: /walk|hike|mount|tam|trail/.test(text),
    gold: /gold/.test(text),
    songworthy: profile.memory.trim().length > 40,
  };
}

export function isLindaStory(profile: Profile): boolean {
  const text = `${profile.recipientName} ${profile.memory}`.toLowerCase();
  return text.includes("linda") && /wildflower|mount tam/.test(text);
}

export type GiftCardCopy = {
  title: string;
  subtitle: string;
  reason: string;
  cta: string;
  art: Product["art"];
};

export function cardCopy(sku: Sku, profile: Profile, product: Product): GiftCardCopy {
  const signals = signalsFrom(profile);
  const name = profile.recipientName || "them";
  if (sku === "framed-print" && signals.flowers) {
    return {
      title: "Framed wildflower print",
      subtitle: "Your words, set in a 12×16 frame",
      reason: `Because ${pronoun(profile, "subject")} stops to name every wildflower.`,
      cta: "Choose this print",
      art: "frame",
    };
  }
  if (sku === "framed-print") {
    return {
      title: "Framed message print",
      subtitle: "A 12×16 frame for the words you want kept",
      reason: `Because of what you told me about ${name}.`,
      cta: "Choose this print",
      art: "frame",
    };
  }
  if (sku === "candle" && signals.garden) {
    const gardenTitle = profile.pronouns === "she" ? "Her garden candle" : profile.pronouns === "he" ? "His garden candle" : "A garden candle";
    return {
      title: gardenTitle,
      subtitle: "Soy candle, custom label, amber jar",
      reason: `Because ${pronoun(profile, "possessive")} garden is the thing ${pronoun(profile, "subject")} comes back to.`,
      cta: "Choose this candle",
      art: "candle",
    };
  }
  if (sku === "blanket" && signals.walks) {
    return {
      title: "Blanket for the walks",
      subtitle: "Sherpa, 50×60, a photo and a short line",
      reason: `Because the walks are the memory you still smile at.`,
      cta: "Choose this blanket",
      art: "blanket",
    };
  }
  if (sku === "song") {
    const place = /mount tam/i.test(profile.memory) ? "Mount Tam" : name;
    return {
      title: `A song about ${place}`,
      subtitle: "Original song written from your story",
      reason: signals.walks
        ? "Because the wildflower walks deserve a soundtrack."
        : `Because the story you told deserves a soundtrack.`,
      cta: "Choose this song",
      art: "song",
    };
  }
  return {
    title: product.name,
    subtitle: product.variants[0]?.detail ?? "",
    reason: `A smaller gift that still uses ${pronoun(profile, "possessive")} story.`,
    cta: `Choose this ${product.name.split(" ")[0].toLowerCase()}`,
    art: product.art,
  };
}

export function deliveredLabel(retailCents: number, digital: boolean): string {
  if (digital) return "delivered by link, no shipping";
  return `about ${aboutDollars(aboutDeliveredCents(retailCents))} delivered`;
}

export function priceLabel(cents: number): string {
  return formatDollars(cents).replace(/\.00$/, "");
}

export type Draft = { tone: "warm" | "funny" | "short"; label: string; text: string };

export function draftMessages(profile: Profile): { drafts: Draft[]; headline: string; note: string } {
  const name = profile.recipientName || "you";
  const poss = pronoun(profile, "possessive");
  if (isLindaStory(profile)) {
    return {
      note: "Because she made you name every wildflower on Mount Tam, I wrote these from that story.",
      headline: "Stop and name the flowers",
      drafts: [
        {
          tone: "warm",
          label: "Warm",
          text: "For the woman who taught me to slow down and name the wildflowers. Happy birthday, Mom.",
        },
        {
          tone: "funny",
          label: "Funny",
          text: "You made us name every flower on Mount Tam. This one's a narcissus. No quiz, I promise.",
        },
        {
          tone: "short",
          label: "Short, fits the print",
          text: "Name the wildflowers. Love, T.",
        },
      ],
    };
  }
  const memory = profile.memory.trim().replace(/\.$/, "");
  const shortMemory = memory.length > 80 ? `${memory.slice(0, 77).trim()}…` : memory;
  const love = profile.loves.trim().replace(/\.$/, "");
  return {
    note: `I wrote these from what you told me about ${name}.`,
    headline: shortMemory ? shortMemory.slice(0, 40) : `For ${name}`,
    drafts: [
      {
        tone: "warm",
        label: "Warm",
        text: shortMemory
          ? `For ${name}, who ${shortMemory.charAt(0).toLowerCase()}${shortMemory.slice(1)}. Happy ${profile.occasion || "day"}.`
          : `For ${name}, with love.`,
      },
      {
        tone: "funny",
        label: "Funny",
        text: love
          ? `${name} loves ${love.charAt(0).toLowerCase()}${love.slice(1)}. This is the un-flashy version.`
          : `A small thing for ${name}. Nothing flashy.`,
      },
      {
        tone: "short",
        label: "Short, fits the print",
        text: `For ${name}. Love.`,
      },
    ],
  };
}

export function suggestionIntro(profile: Profile, count: number, budgetLabel: string): string {
  const name = profile.recipientName;
  const when = profile.deadlineLabel || "the day";
  const budget = budgetLabel ? `, each ${budgetLabel.toLowerCase()} delivered` : "";
  if (isLindaStory(profile)) {
    return `${count === 1 ? "One idea" : count === 2 ? "Two ideas" : "Three ideas"} for ${name}${budget} and at her door before ${formatDeadlinePhrase(profile)}. I leaned on the wildflowers and her morning walks.`;
  }
  return `${count === 1 ? "One idea" : count === 2 ? "Two ideas" : "Three ideas"} for ${name}${budget}, in time for ${when}. I used ${pronoun(profile, "possessive")} story, not a fixed hero gift.`;
}

function formatDeadlinePhrase(profile: Profile): string {
  if (!profile.deadline) return profile.deadlineLabel;
  const [, month, day] = profile.deadline.split("-");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[Number(month) - 1]} ${Number(day)}`;
}
