import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const promptShape = z.object({
  id: z.number(), title: z.string(), promptText: z.string(), negative: z.string(),
  tags: z.string(), category: z.string(), model: z.string(), loraName: z.string(),
  loraWeight: z.number(), favorite: z.boolean(), isExample: z.boolean(), createdAt: z.string(),
});
const workShape = z.object({
  id: z.number(), title: z.string(), promptText: z.string(), chineseText: z.string(),
  negative: z.string(), selections: z.string(), model: z.string(), loraName: z.string(),
  loraWeight: z.number(), aspect: z.string(), note: z.string(), isExample: z.boolean(), createdAt: z.string(),
});

const promptInput = {
  title: z.string().trim().min(1, "请填写标题").max(80),
  promptText: z.string().trim().min(1, "请填写提示词").max(3000),
  negative: z.string().trim().max(1000).default(""),
  tags: z.string().trim().max(300).default(""),
  category: z.string().trim().min(1).max(40).default("通用"),
  model: z.string().trim().min(1).max(80),
  loraName: z.string().trim().min(1).max(80),
  loraWeight: z.number().min(0).max(1.5),
};

const EXAMPLE_PROMPTS = [
  { title: "樱花街道少女", promptText: "(anime girl:1.1), school uniform, gentle smile, looking back, cherry blossom street, soft sunlight, anime style, masterpiece", negative: "lowres, bad anatomy, blurry, extra fingers", tags: "动漫,樱花,日常", category: "角色", model: "SDXL 通用", loraName: "清新动漫风", loraWeight: 0.7 },
  { title: "赛博女战士", promptText: "(female warrior:1.2), futuristic armor, determined expression, battle stance, neon cyberpunk city, cinematic lighting, detailed", negative: "lowres, deformed hands, watermark", tags: "赛博,战斗,机甲", category: "角色", model: "Flux 写实", loraName: "赛博霓虹", loraWeight: 0.85 },
  { title: "国风山水人物", promptText: "hanfu girl, flowing sleeves, calm expression, misty mountains, ink wash painting, chinese style illustration, elegant composition", negative: "modern clothes, photo, blurry", tags: "国风,汉服,水墨", category: "插画", model: "SDXL 通用", loraName: "国风水墨", loraWeight: 0.9 },
  { title: "海边黄昏特写", promptText: "close-up portrait, short hair girl, red scarf, seaside at dusk, blue hour, golden rim light, photorealistic, shallow depth of field", negative: "overexposed, deformed, cartoon", tags: "写实,海边,特写", category: "写实", model: "Flux 写实", loraName: "无 LoRA", loraWeight: 0 },
];

export const Actions = {
  getState: defineAction({
    description: "读取创作者资料、提示词库与已保存作品。",
    request: z.object({}),
    response: z.object({
      profile: z.object({ creatorName: z.string(), defaultModel: z.string(), defaultStyle: z.string(), onboarded: z.boolean() }),
      prompts: z.array(promptShape),
      works: z.array(workShape),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [prof] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      const promptRows = await db.select().from(schema.prompts).orderBy(desc(schema.prompts.favorite), desc(schema.prompts.id));
      const workRows = await db.select().from(schema.works).orderBy(desc(schema.works.id));
      return {
        profile: prof
          ? { creatorName: prof.creatorName, defaultModel: prof.defaultModel, defaultStyle: prof.defaultStyle, onboarded: prof.onboarded === 1 }
          : { creatorName: "", defaultModel: "SDXL 通用", defaultStyle: "动漫", onboarded: false },
        prompts: promptRows.map((r) => ({ id: r.id, title: r.title, promptText: r.promptText, negative: r.negative, tags: r.tags, category: r.category, model: r.model, loraName: r.loraName, loraWeight: r.loraWeight, favorite: r.favorite === 1, isExample: r.isExample === 1, createdAt: r.createdAt.toISOString() })),
        works: workRows.map((r) => ({ id: r.id, title: r.title, promptText: r.promptText, chineseText: r.chineseText, negative: r.negative, selections: r.selections, model: r.model, loraName: r.loraName, loraWeight: r.loraWeight, aspect: r.aspect, note: r.note, isExample: r.isExample === 1, createdAt: r.createdAt.toISOString() })),
      };
    },
  }),

  saveProfile: defineAction({
    description: "保存首次填写的创作者资料与默认模型画风。",
    request: z.object({
      creatorName: z.string().trim().max(40).default(""),
      defaultModel: z.string().trim().min(1).max(80),
      defaultStyle: z.string().trim().min(1).max(40),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const values = { id: 1, creatorName: args.creatorName, defaultModel: args.defaultModel, defaultStyle: args.defaultStyle, onboarded: 1, updatedAt: new Date() };
      const [existing] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (existing) await db.update(schema.profile).set(values).where(eq(schema.profile.id, 1));
      else await db.insert(schema.profile).values(values);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createPrompt: defineAction({
    description: "向提示词库新增一条提示词，含标签、模型与 LoRA 权重。",
    request: z.object(promptInput),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.prompts).values({ ...args, isExample: 0 }).returning({ id: schema.prompts.id });
      ctx.invalidateQueries();
      return { id: row?.id ?? 0 };
    },
  }),

  updatePrompt: defineAction({
    description: "编辑提示词库中的一条提示词。",
    request: z.object({ id: z.number().int().positive(), ...promptInput }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const { id, ...rest } = args;
      const db = ctx.db<typeof schema>();
      await db.update(schema.prompts).set({ ...rest, updatedAt: new Date() }).where(eq(schema.prompts.id, id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deletePrompt: defineAction({
    description: "删除提示词库中的一条提示词。",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.prompts).where(eq(schema.prompts.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  toggleFavorite: defineAction({
    description: "收藏或取消收藏一条提示词。",
    request: z.object({ id: z.number().int().positive(), favorite: z.boolean() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.update(schema.prompts).set({ favorite: args.favorite ? 1 : 0 }).where(eq(schema.prompts.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createWork: defineAction({
    description: "把当前拼好的提示词组合保存为一件作品。",
    request: z.object({
      title: z.string().trim().min(1, "请填写作品名").max(80),
      promptText: z.string().trim().min(1).max(3000),
      chineseText: z.string().trim().max(1000).default(""),
      negative: z.string().trim().max(1000).default(""),
      selections: z.string().max(4000).default("{}"),
      model: z.string().trim().min(1).max(80),
      loraName: z.string().trim().min(1).max(80),
      loraWeight: z.number().min(0).max(1.5),
      aspect: z.string().trim().min(1).max(20),
      note: z.string().trim().max(500).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.works).values({ ...args, isExample: 0 }).returning({ id: schema.works.id });
      ctx.invalidateQueries();
      return { id: row?.id ?? 0 };
    },
  }),

  deleteWork: defineAction({
    description: "删除一件已保存作品。",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.works).where(eq(schema.works.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  loadExamples: defineAction({
    description: "载入示例提示词与示例作品，可随时清空。",
    request: z.object({}),
    response: z.object({ added: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.prompts).where(eq(schema.prompts.isExample, 1));
      if (existing.length > 0) return { added: 0 };
      for (const p of EXAMPLE_PROMPTS) {
        await db.insert(schema.prompts).values({ ...p, isExample: 1 });
      }
      await db.insert(schema.works).values({
        title: "示例作品 · 樱花回眸",
        promptText: EXAMPLE_PROMPTS[0]?.promptText ?? "",
        chineseText: "少女 · 校服 · 微笑 · 回眸 · 樱花街道 · 动漫",
        negative: EXAMPLE_PROMPTS[0]?.negative ?? "",
        selections: "{}",
        model: "SDXL 通用", loraName: "清新动漫风", loraWeight: 0.7, aspect: "3:4",
        note: "示例作品，可在设置里一键清空。", isExample: 1,
      });
      ctx.invalidateQueries();
      return { added: EXAMPLE_PROMPTS.length + 1 };
    },
  }),

  clearExamples: defineAction({
    description: "清空全部示例提示词与示例作品，保留用户自己的内容。",
    request: z.object({}),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.prompts).where(eq(schema.prompts.isExample, 1));
      await db.delete(schema.works).where(eq(schema.works.isExample, 1));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
