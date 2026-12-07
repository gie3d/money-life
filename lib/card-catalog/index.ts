// Researched Thai card products and time-boxed promotions, brought over from the credit-card-manager app.
// Each card is one JSON file with sources and a confidence level per fact. To add one, put the file in `cards/`,
// import it below, and run `node scripts/test-cards.mjs`: the schema rejects a malformed file at load.
// Promotions expire: add a new file in `promotions/` and import it; past ones are ignored by date.
import { cardProduct, promotion, type CardProduct, type Promotion } from "./schema.ts";
import bblAirasia from "./cards/bbl-airasia.json" with { type: "json" };
import bblMLive from "./cards/bbl-m-live-platinum.json" with { type: "json" };
import kbankOnesiam from "./cards/kbank-onesiam-signature.json" with { type: "json" };
import kbankPlatinum from "./cards/kbank-platinum.json" with { type: "json" };
import ktcRopVisa from "./cards/ktc-rop-visa-platinum.json" with { type: "json" };
import thaiAmex from "./cards/thai-amex-platinum.json" with { type: "json" };
import ttbSoSmart from "./cards/ttb-so-smart.json" with { type: "json" };
import uobGrab from "./cards/uob-grab.json" with { type: "json" };
import uobOne from "./cards/uob-one.json" with { type: "json" };
import uobRopSelect from "./cards/uob-rop-select.json" with { type: "json" };
import promotions202612 from "./promotions/promotions-2026-12.json" with { type: "json" };

const RAW: unknown[] = [uobRopSelect, uobGrab, uobOne, kbankOnesiam, kbankPlatinum, bblAirasia, bblMLive, ktcRopVisa, thaiAmex, ttbSoSmart];

export const CATALOG: readonly CardProduct[] = RAW.map((raw) => cardProduct.parse(raw));

const byId = new Map(CATALOG.map((p) => [p.id, p]));

export const getProduct = (id: string | null | undefined): CardProduct | undefined => (id ? byId.get(id) : undefined);

export const PROMOTIONS: readonly Promotion[] = [...(promotions202612 as unknown[])].map((raw) => promotion.parse(raw));

export * from "./schema.ts";
