export type Address = {
  name: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
  phone: string;
  country: "US";
};

export type AddressResult =
  | { ok: true; address: Address; note: string }
  | { ok: false; reason: string; poBox: boolean };

const PO_BOX = /\b(?:p\.?\s*o\.?|post\s+office)\s*box\b/i;

export function normalizeAddress(input: Partial<Address>): AddressResult {
  const address: Address = {
    name: (input.name ?? "").trim(),
    line1: (input.line1 ?? "").trim(),
    line2: (input.line2 ?? "").trim(),
    city: (input.city ?? "").trim(),
    state: (input.state ?? "").trim().toUpperCase(),
    postalCode: (input.postalCode ?? "").trim(),
    phone: (input.phone ?? "").trim(),
    country: "US",
  };
  if (!address.name || !address.line1 || !address.city || !address.state || !address.postalCode) {
    return { ok: false, reason: "Name, street, city, state, and ZIP are required.", poBox: false };
  }
  if (!/^[A-Z]{2}$/.test(address.state)) {
    return { ok: false, reason: "Use a two-letter US state.", poBox: false };
  }
  if (!/^\d{5}(?:-\d{4})?$/.test(address.postalCode)) {
    return { ok: false, reason: "Use a 5-digit US ZIP code.", poBox: false };
  }
  if (PO_BOX.test(address.line1) || PO_BOX.test(address.line2)) {
    return { ok: false, reason: "Printful cannot ship to a PO box.", poBox: true };
  }
  if (address.phone && address.phone.replace(/\D/g, "").length < 10) {
    return { ok: false, reason: "Express shipping needs a 10-digit phone number.", poBox: false };
  }
  return { ok: true, address, note: "Address checked" };
}
