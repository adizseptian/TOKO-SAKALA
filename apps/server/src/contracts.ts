import { z } from "zod";

export const EVENT_KINDS = [
  "opening_stock", "purchase", "stock_check", "loss", "expense",
  "other_income", "deposit", "cash_adjustment", "price_change",
  "no_sales_statement", "discount", "correction", "product_upsert",
  "product_removed", "record_removed", "stock_movement", "sale",
  "owner_withdrawal", "period_closed", "settings_updated", "duplicate_marked",
] as const;

export const EventInputSchema = z.object({
  id: z.string().min(1).max(128),
  kind: z.enum(EVENT_KINDS),
  occurredAt: z.string().datetime({ offset: true }).nullable(),
  occurredPrecision: z.enum(["INSTANT", "DATE_ONLY", "KNOWN_INTERVAL", "NOT_APPLICABLE"]),
  idempotencyKey: z.string().min(8).max(128),
  payload: z.record(z.string(), z.unknown()),
  supersedesEventId: z.string().max(128).nullable().optional(),
}).superRefine((event, ctx) => {
  if (event.occurredAt === null && event.occurredPrecision !== "NOT_APPLICABLE") {
    ctx.addIssue({ code: "custom", path: ["occurredPrecision"], message: "Null occurredAt requires NOT_APPLICABLE" });
  }
  if (event.occurredAt !== null && event.occurredPrecision === "NOT_APPLICABLE") {
    ctx.addIssue({ code: "custom", path: ["occurredPrecision"], message: "NOT_APPLICABLE requires null occurredAt" });
  }
  if (event.kind === "correction") {
    const sourceEventId = event.payload.sourceEventId;
    if (typeof sourceEventId !== "string" || sourceEventId.length === 0 ||
        event.supersedesEventId !== sourceEventId) {
      ctx.addIssue({
        code: "custom",
        path: ["supersedesEventId"],
        message: "Correction must link supersedesEventId to payload.sourceEventId.",
      });
    }
  }
});

export const BatchInputSchema = z.object({
  expectedLastSeq: z.number().int().nonnegative().safe(),
  events: z.array(EventInputSchema).min(1).max(200),
});

const ReceiptTileSchema = z.object({
  mimeType: z.enum(["image/webp", "image/jpeg", "image/png"]),
  imageBase64: z.string().min(32).max(1_000_000),
});

const CatalogNamesSchema = z.array(z.string().trim().min(1).max(80)).max(200).optional();

export const ReceiptOcrRequestSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("image"),
    mimeType: z.enum(["image/webp", "image/jpeg", "image/png"]),
    imageBase64: z.string().min(32).max(1_500_000),
    tiles: z.array(ReceiptTileSchema).max(3).optional(),
    catalogNames: CatalogNamesSchema,
  }),
  z.object({
    mode: z.literal("text"),
    text: z.string().trim().min(3).max(20_000),
    catalogNames: CatalogNamesSchema,
  }),
]);

export type EventInput = z.infer<typeof EventInputSchema>;
export type BatchInput = z.infer<typeof BatchInputSchema>;
export type ReceiptOcrRequestInput = z.infer<typeof ReceiptOcrRequestSchema>;

