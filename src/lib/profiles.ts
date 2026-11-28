import type { Host } from "@/lib/catalog";

export type Pronouns = "she" | "he" | "they";
export type IntakeStep = "who" | "memory" | "loves" | "when" | "budget" | "done";

export type Profile = {
  id: string;
  sessionId: string;
  host: Host;
  recipientName: string;
  relationship: string;
  pronouns: Pronouns;
  giverName: string;
  memory: string;
  loves: string;
  deadline: string | null;
  deadlineLabel: string;
  occasion: string;
  budgetCents: number | null;
  budgetLabel: string;
  saved: boolean;
  intakeStep: IntakeStep;
  createdAt: string;
  updatedAt: string;
};

export function blankProfile(sessionId: string, host: Host): Profile {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    sessionId,
    host,
    recipientName: "",
    relationship: "",
    pronouns: "they",
    giverName: "",
    memory: "",
    loves: "",
    deadline: null,
    deadlineLabel: "the deadline",
    occasion: "",
    budgetCents: null,
    budgetLabel: "",
    saved: false,
    intakeStep: "who",
    createdAt: now,
    updatedAt: now,
  };
}

export function pronoun(profile: Profile, form: "subject" | "object" | "possessive"): string {
  const table: Record<Pronouns, Record<typeof form, string>> = {
    she: { subject: "she", object: "her", possessive: "her" },
    he: { subject: "he", object: "him", possessive: "his" },
    they: { subject: "they", object: "them", possessive: "their" },
  };
  return table[profile.pronouns][form];
}

export function profileReady(profile: Profile): boolean {
  return Boolean(profile.recipientName && profile.deadline && profile.intakeStep === "done");
}
