export type GiftCard = {
  sku?: string;
  title?: string;
  subtitle?: string;
  priceLabel?: string;
  deliveredLabel?: string;
  arrivalLabel?: string;
  reason?: string;
  cta?: string;
  mirror?: string;
  art?: string;
  badge?: string;
  handoff?: boolean;
};

export type VariantChoice = { id: string; label: string; detail: string; price: string; selected?: boolean };
export type Draft = { tone: string; label: string; text: string };
export type AddressFields = { name?: string; line1?: string; city?: string; state?: string; postalCode?: string; phone?: string };
export type MoneyLine = { label: string; amount: string };
export type PersonalizationFields = { headline?: string; cardMessage?: string; fromName?: string; lettering?: string; cardTone?: string };

export type GiftData = {
  view?: string;
  sku?: string;
  orderId?: string;
  cards?: GiftCard[];
  title?: string;
  subtitle?: string;
  groupLabel?: string;
  variants?: VariantChoice[];
  arrivalLabel?: string;
  shippingLabel?: string;
  cta?: string;
  note?: string;
  drafts?: Draft[];
  personalization?: PersonalizationFields;
  headlineLimit?: number;
  previewUrl?: string;
  nothingCharged?: string;
  totalLabel?: string;
  variantLabel?: string;
  productName?: string;
  address?: AddressFields | null;
  addressError?: { reason?: string; late?: boolean };
  addressNote?: string;
  lines?: MoneyLine[];
  revealChannel?: "email" | "text" | "share";
  revealContact?: string;
  revealWhen?: string;
  stripe?: boolean;
  shippingMethod?: string;
  cancelCopy?: string;
  publicNumber?: string;
  recipientName?: string;
  city?: string;
  steps?: string[];
  timeline?: Array<{ label: string; state: string; at?: string | null }>;
  revealUrl?: string;
  savePrompt?: string;
  status?: string;
  payment?: { mode?: string; clientSecret?: string; paymentIntentId?: string };
  error?: string;
};

export function summaryFor(data: GiftData): string {
  if (data.view === "carousel") return "Three ideas";
  if (data.view === "options") return data.title || "Options";
  if (data.view === "personalize" || data.view === "studio") return "The message";
  if (data.view === "preview") return "The proof";
  if (data.view === "checkout" || data.view === "address") return "Checkout";
  if (data.view === "confirmation") return data.publicNumber ? `Order ${data.publicNumber}` : "Order confirmed";
  if (data.view === "tracker") return data.publicNumber || "Tracking";
  if (data.view === "cancelled") return "Cancelled";
  return "Gift";
}
