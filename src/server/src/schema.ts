import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(),
  creatorName: text("creator_name").notNull().default(""),
  defaultModel: text("default_model").notNull().default("SDXL 通用"),
  defaultStyle: text("default_style").notNull().default("动漫"),
  onboarded: integer("onboarded").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const prompts = sqliteTable("prompts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  promptText: text("prompt_text").notNull(),
  negative: text("negative").notNull().default(""),
  tags: text("tags").notNull().default(""),
  category: text("category").notNull().default("通用"),
  model: text("model").notNull().default("SDXL 通用"),
  loraName: text("lora_name").notNull().default("无 LoRA"),
  loraWeight: real("lora_weight").notNull().default(0.8),
  favorite: integer("favorite").notNull().default(0),
  isExample: integer("is_example").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const works = sqliteTable("works", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  promptText: text("prompt_text").notNull(),
  chineseText: text("chinese_text").notNull().default(""),
  negative: text("negative").notNull().default(""),
  selections: text("selections").notNull().default("{}"),
  model: text("model").notNull().default("SDXL 通用"),
  loraName: text("lora_name").notNull().default("无 LoRA"),
  loraWeight: real("lora_weight").notNull().default(0.8),
  aspect: text("aspect").notNull().default("3:4"),
  note: text("note").notNull().default(""),
  isExample: integer("is_example").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
