import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import {
BookOpen, Check, Copy, Dices, Download, Images, Pencil, Plus, RotateCcw,
Save, Search, Settings, SlidersHorizontal, Sparkles, Star, Trash2, X,
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Prompt = State["prompts"][number];
type Work = State["works"][number];
type Tab = "workshop" | "library" | "works" | "settings";

const MODELS = ["SDXL 通用", "Flux 写实", "SD 1.5 动漫", "Midjourney", "即梦", "可灵", "自定义模型"];
const LORAS = ["无 LoRA", "清新动漫风", "国风水墨", "赛博霓虹", "写实人像", "像素游戏", "自定义 LoRA"];
const CATEGORIES = ["通用", "角色", "插画", "写实", "场景", "产品", "海报"];
const ASPECTS = ["1:1", "3:4", "4:3", "9:16", "16:9", "2:3"];
const NEGATIVES: Record<string, string> = {
  "通用负面": "lowres, bad anatomy, bad hands, blurry, watermark, text",
  "写实负面": "cartoon, illustration, deformed, overexposed, plastic skin",
  "动漫负面": "photo, realistic, 3d render, deformed hands, extra fingers",
  "无负面": "",
};

type Opt = { zh: string; en: string };
type Dim = { key: string; label: string; hint: string; options: Opt[] };
const DIMS: Dim[] = [
  { key: "character", label: "角色", hint: "画面主角是谁", options: [
    { zh: "少女", en: "anime girl" }, { zh: "少年", en: "anime boy" }, { zh: "女战士", en: "female warrior" },
    { zh: "魔法师", en: "young mage" }, { zh: "机器人伙伴", en: "cute robot companion" }, { zh: "猫耳少女", en: "cat-eared girl" },
    { zh: "古风公子", en: "elegant ancient scholar" }, { zh: "机甲驾驶员", en: "mecha pilot" } ] },
  { key: "outfit", label: "服装", hint: "穿什么、什么材质", options: [
    { zh: "校服", en: "school uniform" }, { zh: "汉服", en: "flowing hanfu" }, { zh: "机甲装", en: "futuristic armor" },
    { zh: "晚礼服", en: "elegant evening gown" }, { zh: "街头潮服", en: "streetwear hoodie" }, { zh: "女仆装", en: "maid outfit" },
    { zh: "探险装", en: "explorer outfit with backpack" }, { zh: "和服", en: "colorful kimono" } ] },
  { key: "expression", label: "表情", hint: "情绪与眼神", options: [
    { zh: "微笑", en: "gentle smile" }, { zh: "冷峻", en: "cool serious expression" }, { zh: "惊讶", en: "surprised expression" },
    { zh: "害羞", en: "shy blushing" }, { zh: "自信", en: "confident grin" }, { zh: "忧郁", en: "melancholic gaze" },
    { zh: "大笑", en: "joyful laughing" }, { zh: "wink 眨眼", en: "playful wink" } ] },
  { key: "pose", label: "姿势", hint: "动作与构图", options: [
    { zh: "站立全身", en: "full body standing" }, { zh: "回眸", en: "looking back over shoulder" }, { zh: "奔跑", en: "running dynamic pose" },
    { zh: "窗边坐姿", en: "sitting by the window" }, { zh: "战斗姿态", en: "battle stance" }, { zh: "托腮特写", en: "close-up, chin resting on hand" },
    { zh: "张开双臂", en: "arms wide open" }, { zh: "低头看书", en: "reading a book" } ] },
  { key: "background", label: "背景", hint: "场景与氛围", options: [
    { zh: "樱花街道", en: "cherry blossom street" }, { zh: "赛博城市", en: "neon cyberpunk city" }, { zh: "海边黄昏", en: "seaside at dusk, blue hour" },
    { zh: "幽深森林", en: "misty forest, sunbeams" }, { zh: "室内窗边", en: "cozy room by window" }, { zh: "星空草原", en: "starry night meadow" },
    { zh: "古镇雨巷", en: "rainy ancient town alley" }, { zh: "纯色影棚", en: "plain studio background" } ] },
  { key: "style", label: "画风", hint: "整体渲染风格", options: [
    { zh: "动漫", en: "anime style" }, { zh: "写实", en: "photorealistic" }, { zh: "水彩", en: "watercolor painting" },
    { zh: "像素", en: "pixel art" }, { zh: "国风插画", en: "chinese style illustration" }, { zh: "3D 渲染", en: "3d render, octane" },
    { zh: "油画", en: "oil painting" }, { zh: "扁平插画", en: "flat vector illustration" } ] },
];

type DimState = { sel: string; weight: number; enabled: boolean; custom: string };
function defaultDims(): Record<string, DimState> {
  const out: Record<string, DimState> = {};
  for (const d of DIMS) out[d.key] = { sel: d.options[0]?.zh ?? "", weight: 1, enabled: true, custom: "" };
  return out;
}

async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove(); return ok;
  }
}

const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface2)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]";
const labelCls = "mb-1 block text-xs font-semibold text-[var(--dim)]";

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const [tab, setTab] = useState<Tab>("workshop");
  const [notice, setNotice] = useState("");
  const flash = (msg: string) => { setNotice(msg); window.setTimeout(() => setNotice(""), 2600); };

  // ---- builder state ----
  const [dims, setDims] = useState<Record<string, DimState>>(defaultDims);
  const [modelSel, setModelSel] = useState("SDXL 通用");
  const [modelCustom, setModelCustom] = useState("");
  const [loraSel, setLoraSel] = useState("无 LoRA");
  const [loraCustom, setLoraCustom] = useState("");
  const [loraWeight, setLoraWeight] = useState(0.8);
  const [aspect, setAspect] = useState("3:4");
  const [negPreset, setNegPreset] = useState("通用负面");
  const [detail, setDetail] = useState(70);
  const [workTitle, setWorkTitle] = useState("");
  const [titleError, setTitleError] = useState("");

  const model = modelSel === "自定义模型" ? (modelCustom.trim() || "自定义模型") : modelSel;
  const lora = loraSel === "自定义 LoRA" ? (loraCustom.trim() || "自定义 LoRA") : loraSel;
  const negative = NEGATIVES[negPreset] ?? "";

  const assembled = useMemo(() => {
    const enParts: string[] = [];
    const zhParts: string[] = [];
    for (const d of DIMS) {
      const s = dims[d.key];
      if (!s || !s.enabled) continue;
      const opt = d.options.find((o) => o.zh === s.sel);
      if (opt) {
        enParts.push(s.weight === 1 ? opt.en : `(${opt.en}:${s.weight.toFixed(2).replace(/0$/, "")})`);
        zhParts.push(opt.zh);
      }
      if (s.custom.trim()) { enParts.push(s.custom.trim()); zhParts.push(s.custom.trim()); }
    }
    if (detail >= 40) enParts.push("detailed");
    if (detail >= 70) enParts.push("masterpiece, best quality");
    if (detail >= 90) enParts.push("ultra-detailed, sharp focus, cinematic lighting");
    if (lora !== "无 LoRA") enParts.push(`<lora:${lora}:${loraWeight.toFixed(2)}>`);
    return { en: enParts.join(", "), zh: zhParts.join(" · ") };
  }, [dims, detail, lora, loraWeight]);

  const fullParams = `提示词：${assembled.en}\n负面：${negative || "（无）"}\n模型：${model}\nLoRA：${lora}${lora !== "无 LoRA" ? `（权重 ${loraWeight.toFixed(2)}）` : ""}\n画幅：${aspect}`;

  // apply saved defaults once on first load
  const appliedRef = useRef(false);
  useEffect(() => {
    const p = state.data?.profile;
    if (!p || appliedRef.current) return;
    appliedRef.current = true;
    if (p.onboarded) {
      if (MODELS.includes(p.defaultModel)) setModelSel(p.defaultModel);
      setDims((prev) => {
        const styleDim = DIMS.find((d) => d.key === "style");
        if (styleDim?.options.some((o) => o.zh === p.defaultStyle) && prev["style"]) {
          return { ...prev, style: { ...prev["style"], sel: p.defaultStyle } };
        }
        return prev;
      });
    }
  }, [state.data]);

  const saveWork = useMutation({
    mutationFn: (title: string) => api.createWork({
      title, promptText: assembled.en, chineseText: assembled.zh, negative,
      selections: JSON.stringify({ dims, modelSel, modelCustom, loraSel, loraCustom, loraWeight, aspect, negPreset, detail }),
      model, loraName: lora, loraWeight, aspect, note: "",
    }),
    onSuccess: () => { flash("作品已保存到「作品」页"); setWorkTitle(""); },
    onError: (e) => flash(`保存失败：${e instanceof Error ? e.message : "请重试"}`),
    onSettled: invalidate,
  });
  const saveToLibrary = useMutation({
    mutationFn: (title: string) => api.createPrompt({
      title, promptText: assembled.en, negative,
      tags: assembled.zh.split(" · ").slice(0, 4).join(","),
      category: "通用", model, loraName: lora, loraWeight,
    }),
    onSuccess: () => flash("已存入提示词库"),
    onError: (e) => flash(`保存失败：${e instanceof Error ? e.message : "请重试"}`),
    onSettled: invalidate,
  });

  const doCopy = async (text: string, label: string) => {
    flash((await copyText(text)) ? `${label}已复制` : "复制失败，请长按文本手动复制");
  };

  const shuffle = () => {
    setDims((prev) => {
      const next = { ...prev };
      for (const d of DIMS) {
        const opt = d.options[Math.floor(Math.random() * d.options.length)];
        const cur = prev[d.key];
        if (opt && cur) next[d.key] = { ...cur, sel: opt.zh, enabled: true, weight: Math.round((0.8 + Math.random() * 0.5) * 10) / 10 };
      }
      return next;
    });
    flash("已随机搭配一套");
  };

  const restoreWork = (w: Work) => {
    try {
      const s = JSON.parse(w.selections) as Record<string, unknown>;
      if (s["dims"] && typeof s["dims"] === "object") setDims({ ...defaultDims(), ...(s["dims"] as Record<string, DimState>) });
      if (typeof s["modelSel"] === "string") setModelSel(s["modelSel"]);
      if (typeof s["modelCustom"] === "string") setModelCustom(s["modelCustom"]);
      if (typeof s["loraSel"] === "string") setLoraSel(s["loraSel"]);
      if (typeof s["loraCustom"] === "string") setLoraCustom(s["loraCustom"]);
      if (typeof s["loraWeight"] === "number") setLoraWeight(s["loraWeight"]);
      if (typeof s["aspect"] === "string") setAspect(s["aspect"]);
      if (typeof s["negPreset"] === "string") setNegPreset(s["negPreset"]);
      if (typeof s["detail"] === "number") setDetail(s["detail"]);
    } catch { /* selections may be empty for examples */ }
    setWorkTitle(w.title.replace(/^示例作品 · /, ""));
    setTab("workshop");
    flash("已载入工房，可继续调整");
  };

  const data = state.data;
  const prompts = data?.prompts ?? [];
  const works = data?.works ?? [];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-32 pt-4">
        <header className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black tracking-tight">生图工房</h1>
            <p className="mt-0.5 text-sm text-[var(--dim)]">
              {data?.profile.creatorName ? `${data.profile.creatorName} 的` : ""}提示词拼装台 · 拨滑块，拼一句好图
            </p>
          </div>
          <div className="shrink-0 rounded-2xl bg-[var(--surface)] px-3 py-2 text-center">
            <div className="text-base font-black leading-none">{prompts.length}<span className="text-[var(--dim)]"> / </span>{works.length}</div>
            <div className="mt-1 text-[11px] text-[var(--dim)]">提示词 / 作品</div>
          </div>
        </header>

        {state.isPending && <p className="py-16 text-center text-sm text-[var(--dim)]">工房开门中…</p>}
        {state.error && (
          <div className="rounded-2xl bg-[var(--surface)] p-4 text-sm">
            读取失败：{state.error instanceof Error ? state.error.message : "未知错误"}
            <button type="button" onClick={() => state.refetch()} className="ml-3 font-bold text-[var(--accent)]">重试</button>
          </div>
        )}

        {data && tab === "workshop" && (
          <Workshop
            data={data} dims={dims} setDims={setDims}
            modelSel={modelSel} setModelSel={setModelSel} modelCustom={modelCustom} setModelCustom={setModelCustom}
            loraSel={loraSel} setLoraSel={setLoraSel} loraCustom={loraCustom} setLoraCustom={setLoraCustom}
            loraWeight={loraWeight} setLoraWeight={setLoraWeight}
            aspect={aspect} setAspect={setAspect} negPreset={negPreset} setNegPreset={setNegPreset}
            detail={detail} setDetail={setDetail}
            assembled={assembled} fullParams={fullParams} negative={negative}
            workTitle={workTitle} setWorkTitle={setWorkTitle} titleError={titleError} setTitleError={setTitleError}
            onCopy={doCopy} onShuffle={shuffle}
            onSaveWork={() => {
              const t = workTitle.trim() || assembled.zh.split(" · ").slice(0, 3).join("");
              if (!assembled.en) { setTitleError("先至少启用一个维度再保存"); return; }
              setTitleError(""); saveWork.mutate(t);
            }}
            onSaveLibrary={() => {
              const t = workTitle.trim() || assembled.zh.split(" · ").slice(0, 3).join("");
              if (!assembled.en) { setTitleError("先至少启用一个维度再保存"); return; }
              setTitleError(""); saveToLibrary.mutate(t);
            }}
            saving={saveWork.isPending || saveToLibrary.isPending}
            flash={flash} invalidate={invalidate}
          />
        )}
        {data && tab === "library" && (
          <Library prompts={prompts} onCopy={doCopy} flash={flash} invalidate={invalidate}
            onUse={(p) => { void doCopy(p.promptText, "提示词"); }} />
        )}
        {data && tab === "works" && (
          <Works works={works} onCopy={doCopy} flash={flash} invalidate={invalidate} onRestore={restoreWork} goWorkshop={() => setTab("workshop")} />
        )}
        {data && tab === "settings" && (
          <SettingsPage data={data} flash={flash} invalidate={invalidate}
            applyDefaults={(m, s) => {
              if (MODELS.includes(m)) setModelSel(m);
              setDims((prev) => prev["style"] ? { ...prev, style: { ...prev["style"], sel: s } } : prev);
            }} />
        )}
      </main>

      {notice && (
        <div role="status" className="fixed inset-x-0 bottom-24 z-40 flex justify-center px-4">
          <span className="flex items-center gap-1.5 rounded-full bg-[var(--text)] px-4 py-2 text-sm font-semibold text-[var(--bg)] shadow-lg">
            <Check size={15} />{notice}
          </span>
        </div>
      )}

      <nav aria-label="主导航" className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)] pb-safe">
        <div className="mx-auto grid max-w-3xl grid-cols-4">
          {([
            ["workshop", "工房", SlidersHorizontal],
            ["library", "提示词库", BookOpen],
            ["works", "作品", Images],
            ["settings", "设置", Settings],
          ] as [Tab, string, typeof Settings][]).map(([key, label, Icon]) => (
            <button key={key} type="button" onClick={() => setTab(key)} aria-pressed={tab === key}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${tab === key ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}>
              <Icon size={21} />{label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

type WorkshopProps = {
  data: State;
  dims: Record<string, DimState>;
  setDims: React.Dispatch<React.SetStateAction<Record<string, DimState>>>;
  modelSel: string; setModelSel: (v: string) => void;
  modelCustom: string; setModelCustom: (v: string) => void;
  loraSel: string; setLoraSel: (v: string) => void;
  loraCustom: string; setLoraCustom: (v: string) => void;
  loraWeight: number; setLoraWeight: (v: number) => void;
  aspect: string; setAspect: (v: string) => void;
  negPreset: string; setNegPreset: (v: string) => void;
  detail: number; setDetail: (v: number) => void;
  assembled: { en: string; zh: string };
  fullParams: string; negative: string;
  workTitle: string; setWorkTitle: (v: string) => void;
  titleError: string; setTitleError: (v: string) => void;
  onCopy: (text: string, label: string) => void;
  onShuffle: () => void;
  onSaveWork: () => void; onSaveLibrary: () => void; saving: boolean;
  flash: (m: string) => void; invalidate: () => void;
};

function Workshop(p: WorkshopProps) {
  const [dismissed, setDismissed] = useState(false);
  const [name, setName] = useState("");
  const [defModel, setDefModel] = useState("SDXL 通用");
  const [defStyle, setDefStyle] = useState("动漫");
  const saveProfile = useMutation({
    mutationFn: () => api.saveProfile({ creatorName: name.trim(), defaultModel: defModel, defaultStyle: defStyle }),
    onSuccess: () => {
      p.setModelSel(defModel);
      p.setDims((prev) => prev["style"] ? { ...prev, style: { ...prev["style"], sel: defStyle } } : prev);
      p.flash("资料已保存，开始拼图吧");
    },
    onError: (e) => p.flash(`保存失败：${e instanceof Error ? e.message : "请重试"}`),
    onSettled: p.invalidate,
  });
  const loadExamples = useMutation({
    mutationFn: () => api.loadExamples({}),
    onSuccess: (r) => p.flash(r.added > 0 ? "示例已载入提示词库与作品" : "示例已经在了"),
    onError: (e) => p.flash(`载入失败：${e instanceof Error ? e.message : "请重试"}`),
    onSettled: p.invalidate,
  });

  const patchDim = (key: string, patch: Partial<DimState>) =>
    p.setDims((prev) => prev[key] ? { ...prev, [key]: { ...prev[key], ...patch } } : prev);

  return (
    <div className="space-y-4">
      {!p.data.profile.onboarded && !dismissed && (
        <section aria-label="首次设置" className="rounded-3xl bg-[var(--surface)] p-4">
          <h2 className="flex items-center gap-2 text-base font-black"><Sparkles size={18} className="text-[var(--accent)]" />第一次来？先填你的工房资料</h2>
          <p className="mt-1 text-sm text-[var(--dim)]">填完会作为默认模型与画风，之后随时能在设置里改。</p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="ob-name" className={labelCls}>创作者昵称（可空）</label>
              <input id="ob-name" {...FIELDS.saveProfile.creatorName} className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：小画家" />
            </div>
            <div>
              <label htmlFor="ob-model" className={labelCls}>常用模型</label>
              <select id="ob-model" className={inputCls} value={defModel} onChange={(e) => setDefModel(e.target.value)}>
                {MODELS.filter((m) => m !== "自定义模型").map((m) => <option key={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="ob-style" className={labelCls}>常用画风</label>
              <select id="ob-style" className={inputCls} value={defStyle} onChange={(e) => setDefStyle(e.target.value)}>
                {(DIMS.find((d) => d.key === "style")?.options ?? []).map((o) => <option key={o.zh}>{o.zh}</option>)}
              </select>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={saveProfile.isPending} onClick={() => saveProfile.mutate()}
              className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50">保存并开始</button>
            <button type="button" disabled={loadExamples.isPending} onClick={() => loadExamples.mutate()}
              className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-semibold">载入示例看看</button>
            <button type="button" onClick={() => setDismissed(true)}
              className="rounded-full px-3 py-2 text-sm font-semibold text-[var(--dim)]">先逛逛</button>
          </div>
        </section>
      )}

      {/* live ticket */}
      <section aria-label="拼好的提示词" className="ticket rounded-3xl bg-[var(--surface)] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-black">拼好的提示词</h2>
          <span className="rounded-full bg-[var(--surface2)] px-2.5 py-1 text-[11px] font-semibold text-[var(--dim)]">{p.aspect} · {p.modelSel === "自定义模型" ? (p.modelCustom || "自定义模型") : p.modelSel}</span>
        </div>
        <p className="mono mt-2 break-words rounded-2xl bg-[var(--surface2)] p-3 text-sm leading-relaxed">
          {p.assembled.en || "（还没有启用任何维度，在下方打开开关开始拼）"}
        </p>
        {p.assembled.zh && <p className="mt-2 text-sm text-[var(--dim)]">{p.assembled.zh}</p>}
        {p.negative && <p className="mono mt-1 break-words text-xs text-[var(--dim)]">负面：{p.negative}</p>}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <button type="button" onClick={() => p.onCopy(p.assembled.en, "英文提示词")} disabled={!p.assembled.en}
            className="flex items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-2 py-2.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-40">
            <Copy size={15} />复制提示词
          </button>
          <button type="button" onClick={() => p.onCopy(p.fullParams, "完整参数")} disabled={!p.assembled.en}
            className="rounded-full border border-[var(--border)] px-2 py-2.5 text-sm font-semibold disabled:opacity-40">复制完整参数</button>
          <button type="button" onClick={() => p.onCopy(p.assembled.zh, "中文描述")} disabled={!p.assembled.zh}
            className="rounded-full border border-[var(--border)] px-2 py-2.5 text-sm font-semibold disabled:opacity-40">复制中文</button>
        </div>
        <div className="mt-3 flex gap-2">
          <div className="flex-1">
            <label htmlFor="work-title" className="sr-only">作品名</label>
            <input id="work-title" {...FIELDS.createWork.title} className={inputCls} value={p.workTitle}
              onChange={(e) => { p.setWorkTitle(e.target.value); p.setTitleError(""); }}
              placeholder="给这套搭配起个名（可空，自动生成）" />
          </div>
        </div>
        {p.titleError && <p role="alert" className="mt-1 text-sm font-semibold text-[var(--accent)]">{p.titleError}</p>}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button type="button" onClick={p.onSaveWork} disabled={p.saving}
            className="flex items-center justify-center gap-1.5 rounded-full bg-[var(--violet)] px-3 py-2.5 text-sm font-bold text-white disabled:opacity-50">
            <Save size={15} />保存为作品
          </button>
          <button type="button" onClick={p.onSaveLibrary} disabled={p.saving}
            className="flex items-center justify-center gap-1.5 rounded-full border border-[var(--border)] px-3 py-2.5 text-sm font-semibold disabled:opacity-50">
            <BookOpen size={15} />存入提示词库
          </button>
        </div>
      </section>

      <div className="flex gap-2">
        <button type="button" onClick={p.onShuffle}
          className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[var(--surface)] px-4 py-3 text-sm font-bold">
          <Dices size={17} className="text-[var(--accent)]" />随机搭配一套
        </button>
        <button type="button" onClick={() => { p.setDims(defaultDims()); p.setDetail(70); p.flash("已重置为默认搭配"); }}
          className="flex items-center justify-center gap-2 rounded-full bg-[var(--surface)] px-4 py-3 text-sm font-semibold text-[var(--dim)]">
          <RotateCcw size={16} />重置
        </button>
      </div>

      {DIMS.map((dim) => {
        const s = p.dims[dim.key];
        if (!s) return null;
        return (
          <section key={dim.key} aria-label={`${dim.label}选择`} className={`rounded-3xl bg-[var(--surface)] p-4 ${s.enabled ? "" : "opacity-55"}`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-black">{dim.label}<span className="ml-2 text-xs font-medium text-[var(--dim)]">{dim.hint}</span></h3>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--dim)]">
                启用
                <input type="checkbox" aria-label={`启用${dim.label}`} checked={s.enabled}
                  onChange={(e) => patchDim(dim.key, { enabled: e.target.checked })}
                  className="h-5 w-5 accent-[var(--accent)]" />
              </label>
            </div>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={`${dim.label}选项`}>
              {dim.options.map((o) => (
                <button key={o.zh} type="button" aria-pressed={s.sel === o.zh} disabled={!s.enabled}
                  onClick={() => patchDim(dim.key, { sel: o.zh })}
                  className={`rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${s.sel === o.zh ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface2)] text-[var(--text)]"}`}>
                  {o.zh}
                </button>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-3">
              <label htmlFor={`w-${dim.key}`} className="shrink-0 text-xs font-semibold text-[var(--dim)]">强调权重 {s.weight.toFixed(1)}</label>
              <input id={`w-${dim.key}`} type="range" min={0.5} max={1.5} step={0.1} value={s.weight} disabled={!s.enabled}
                aria-label={`${dim.label}强调权重`}
                onChange={(e) => patchDim(dim.key, { weight: Number(e.target.value) })} className="flex-1" />
            </div>
            <label htmlFor={`c-${dim.key}`} className="sr-only">{dim.label}自定义补充（英文标签）</label>
            <input id={`c-${dim.key}`} className={inputCls} value={s.custom} disabled={!s.enabled}
              onChange={(e) => patchDim(dim.key, { custom: e.target.value })}
              placeholder={`${dim.label}补充标签（英文，可空，如 long silver hair）`} />
          </section>
        );
      })}

      <section aria-label="模型与参数" className="rounded-3xl bg-[var(--surface)] p-4">
        <h3 className="text-base font-black">模型与参数</h3>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="model-sel" className={labelCls}>模型</label>
            <select id="model-sel" className={inputCls} value={p.modelSel} onChange={(e) => p.setModelSel(e.target.value)}>
              {MODELS.map((m) => <option key={m}>{m}</option>)}
            </select>
            {p.modelSel === "自定义模型" && (
              <input aria-label="自定义模型名" {...FIELDS.createWork.model} className={`${inputCls} mt-2`} value={p.modelCustom}
                onChange={(e) => p.setModelCustom(e.target.value)} placeholder="模型名" />
            )}
          </div>
          <div>
            <label htmlFor="aspect-sel" className={labelCls}>画幅</label>
            <select id="aspect-sel" className={inputCls} value={p.aspect} onChange={(e) => p.setAspect(e.target.value)}>
              {ASPECTS.map((a) => <option key={a}>{a}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="lora-sel" className={labelCls}>LoRA</label>
            <select id="lora-sel" className={inputCls} value={p.loraSel} onChange={(e) => p.setLoraSel(e.target.value)}>
              {LORAS.map((m) => <option key={m}>{m}</option>)}
            </select>
            {p.loraSel === "自定义 LoRA" && (
              <input aria-label="自定义 LoRA 名" {...FIELDS.createWork.loraName} className={`${inputCls} mt-2`} value={p.loraCustom}
                onChange={(e) => p.setLoraCustom(e.target.value)} placeholder="LoRA 名" />
            )}
          </div>
          <div>
            <label htmlFor="neg-sel" className={labelCls}>负面提示词预设</label>
            <select id="neg-sel" className={inputCls} value={p.negPreset} onChange={(e) => p.setNegPreset(e.target.value)}>
              {Object.keys(NEGATIVES).map((n) => <option key={n}>{n}</option>)}
            </select>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <label htmlFor="lora-w" className="shrink-0 text-xs font-semibold text-[var(--dim)]">LoRA 权重 {p.loraWeight.toFixed(2)}</label>
          <input id="lora-w" type="range" min={0} max={1.5} step={0.05} value={p.loraWeight}
            aria-label="LoRA 权重" disabled={p.loraSel === "无 LoRA"}
            onChange={(e) => p.setLoraWeight(Number(e.target.value))} className="flex-1" />
        </div>
        <div className="flex items-center gap-3">
          <label htmlFor="detail" className="shrink-0 text-xs font-semibold text-[var(--dim)]">细节强度 {p.detail}</label>
          <input id="detail" type="range" min={0} max={100} step={5} value={p.detail}
            aria-label="细节强度" onChange={(e) => p.setDetail(Number(e.target.value))} className="flex-1" />
        </div>
        <p className="mt-1 text-xs text-[var(--dim)]">细节强度会追加 detailed / masterpiece 等画质标签；权重 1.0 时不写括号语法。</p>
      </section>
    </div>
  );
}

function Library({ prompts, onCopy, flash, invalidate}: {
prompts: Prompt[];
onCopy: (text: string, label: string) => void;
onUse: (p: Prompt) => void;
flash: (m: string) => void;
invalidate: () => void;
}) {
const [query, setQuery] = useState("");
const [tagFilter, setTagFilter] = useState("");
const [modelFilter, setModelFilter] = useState("全部模型");
const [favOnly, setFavOnly] = useState(false);
const [showForm, setShowForm] = useState(false);
const [editing, setEditing] = useState<Prompt | null>(null);
const [confirmDelete, setConfirmDelete] = useState<number | null>(null);

// form state
const [fTitle, setFTitle] = useState("");
const [fPrompt, setFPrompt] = useState("");
const [fNegative, setFNegative] = useState("");
const [fTags, setFTags] = useState("");
const [fCategory, setFCategory] = useState("通用");
const [fModel, setFModel] = useState("SDXL 通用");
const [fModelCustom, setFModelCustom] = useState("");
const [fLora, setFLora] = useState("无 LoRA");
const [fLoraCustom, setFLoraCustom] = useState("");
const [fLoraWeight, setFLoraWeight] = useState(0.8);
const [formError, setFormError] = useState("");

const allTags = useMemo(() => {
const set = new Set<string>();
for (const p of prompts) p.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean).forEach((t) => set.add(t));
return [...set].slice(0, 24);
}, [prompts]);

const filtered = prompts.filter((p) => {
if (favOnly &&!p.favorite) return false;
if (modelFilter!== "全部模型" && p.model!== modelFilter) return false;
if (tagFilter &&!p.tags.split(/[,，]/).map((t) => t.trim()).includes(tagFilter)) return false;
const q = query.trim().toLowerCase();
if (q &&!`${p.title} ${p.promptText} ${p.tags} ${p.category} ${p.model} ${p.loraName}`.toLowerCase().includes(q)) return false;
return true;
});

const openNew = () => {
setEditing(null); setFTitle(""); setFPrompt(""); setFNegative(""); setFTags("");
setFCategory("通用"); setFModel("SDXL 通用"); setFModelCustom("");
setFLora("无 LoRA"); setFLoraCustom(""); setFLoraWeight(0.8); setFormError("");
setShowForm(true);
};
const openEdit = (p: Prompt) => {
setEditing(p); setFTitle(p.title); setFPrompt(p.promptText); setFNegative(p.negative);
setFTags(p.tags); setFCategory(p.category);
if (MODELS.includes(p.model)) { setFModel(p.model); setFModelCustom("");}
else { setFModel("自定义模型"); setFModelCustom(p.model);}
if (LORAS.includes(p.loraName)) { setFLora(p.loraName); setFLoraCustom("");}
else { setFLora("自定义 LoRA"); setFLoraCustom(p.loraName);}
setFLoraWeight(p.loraWeight); setFormError(""); setShowForm(true);
};

const save = useMutation({
mutationFn: async () => {
const payload = {
title: fTitle.trim(), promptText: fPrompt.trim(), negative: fNegative.trim(),
tags: fTags.trim(), category: fCategory,
model: fModel === "自定义模型"? (fModelCustom.trim() || "自定义模型"): fModel,
loraName: fLora === "自定义 LoRA"? (fLoraCustom.trim() || "自定义 LoRA"): fLora,
loraWeight: fLoraWeight,
};
return editing? await api.updatePrompt({ id: editing.id,...payload}): await api.createPrompt(payload);
},
onSuccess: () => { flash(editing? "提示词已更新": "提示词已加入库"); setShowForm(false);},
onError: (e) => setFormError(e instanceof Error? e.message: "保存失败，请重试"),
onSettled: invalidate,
});
const del = useMutation({
mutationFn: (id: number) => api.deletePrompt({ id}),
onSuccess: () => { flash("已删除"); setConfirmDelete(null);},
onError: (e) => flash(`删除失败：${e instanceof Error? e.message: "请重试"}`),
onSettled: invalidate,
});
const fav = useMutation({
mutationFn: (p: Prompt) => api.toggleFavorite({ id: p.id, favorite:!p.favorite}),
onError: (e) => flash(`操作失败：${e instanceof Error? e.message: "请重试"}`),
onSettled: invalidate,
});

const submit = () => {
if (!fTitle.trim()) { setFormError("请填写标题"); return;}
if (!fPrompt.trim()) { setFormError("请填写提示词"); return;}
setFormError(""); save.mutate();
};

return (
<div className="space-y-4">
<div className="flex items-center gap-2">
<div className="relative flex-1">
<Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
<input aria-label="快速检索提示词" className={`${inputCls} pl-9`} value={query}
onChange={(e) => setQuery(e.target.value)} placeholder="搜标题、标签、模型、LoRA…" />
</div>
<button type="button" onClick={openNew}
className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)]">
<Plus size={16} />新增
</button>
</div>

<div className="flex flex-wrap items-center gap-2">
<label htmlFor="model-filter" className="sr-only">按模型筛选</label>
<select id="model-filter" className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-semibold"
value={modelFilter} onChange={(e) => setModelFilter(e.target.value)}>
<option>全部模型</option>
{[...new Set(prompts.map((p) => p.model))].map((m) => <option key={m}>{m}</option>)}
</select>
<button type="button" aria-pressed={favOnly} onClick={() => setFavOnly(!favOnly)}
className={`flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-semibold ${favOnly? "bg-[var(--accent)] text-[var(--on-accent)]": "bg-[var(--surface)]"}`}>
<Star size={14} />只看收藏
</button>
{allTags.map((t) => (
<button key={t} type="button" aria-pressed={tagFilter === t}
onClick={() => setTagFilter(tagFilter === t? "": t)}
className={`rounded-full px-3 py-2 text-xs font-semibold ${tagFilter === t? "bg-[var(--violet)] text-white": "bg-[var(--surface)] text-[var(--dim)]"}`}>
#{t}
</button>
))}
</div>

{showForm && (
<section aria-label={editing? "编辑提示词": "新增提示词"} className="rounded-3xl bg-[var(--surface)] p-4">
<div className="flex items-center justify-between">
<h2 className="text-base font-black">{editing? "编辑提示词": "新增提示词"}</h2>
<button type="button" aria-label="关闭表单" onClick={() => setShowForm(false)} className="rounded-full p-1.5 text-[var(--dim)]"><X size={18} /></button>
</div>
<div className="mt-3 space-y-3">
<div>
<label htmlFor="f-title" className={labelCls}>标题 *</label>
<input id="f-title" {...FIELDS.createPrompt.title} className={inputCls} value={fTitle} onChange={(e) => setFTitle(e.target.value)} placeholder="例如：樱花街道少女" />
</div>
<div>
<label htmlFor="f-prompt" className={labelCls}>提示词 *</label>
<textarea id="f-prompt" {...FIELDS.createPrompt.promptText} className={`${inputCls} mono`} rows={3} value={fPrompt}
onChange={(e) => setFPrompt(e.target.value)} placeholder="anime girl, school uniform, cherry blossom street…" />
</div>
<div>
<label htmlFor="f-negative" className={labelCls}>负面提示词</label>
<input id="f-negative" {...FIELDS.createPrompt.negative} className={`${inputCls} mono`} value={fNegative}
onChange={(e) => setFNegative(e.target.value)} placeholder="lowres, blurry, watermark" />
</div>
<div className="grid grid-cols-2 gap-3">
<div>
<label htmlFor="f-tags" className={labelCls}>标签（逗号分隔）</label>
<input id="f-tags" {...FIELDS.createPrompt.tags} className={inputCls} value={fTags}
onChange={(e) => setFTags(e.target.value)} placeholder="动漫,樱花,日常" />
</div>
<div>
<label htmlFor="f-cat" className={labelCls}>分类</label>
<select id="f-cat" className={inputCls} value={fCategory} onChange={(e) => setFCategory(e.target.value)}>
{CATEGORIES.map((c) => <option key={c}>{c}</option>)}
</select>
</div>
<div>
<label htmlFor="f-model" className={labelCls}>模型</label>
<select id="f-model" className={inputCls} value={fModel} onChange={(e) => setFModel(e.target.value)}>
{MODELS.map((m) => <option key={m}>{m}</option>)}
</select>
{fModel === "自定义模型" && (
<input aria-label="自定义模型名" {...FIELDS.createPrompt.model} className={`${inputCls} mt-2`} value={fModelCustom}
onChange={(e) => setFModelCustom(e.target.value)} placeholder="模型名" />
)}
</div>
<div>
<label htmlFor="f-lora" className={labelCls}>LoRA</label>
<select id="f-lora" className={inputCls} value={fLora} onChange={(e) => setFLora(e.target.value)}>
{LORAS.map((m) => <option key={m}>{m}</option>)}
</select>
{fLora === "自定义 LoRA" && (
<input aria-label="自定义 LoRA 名" {...FIELDS.createPrompt.loraName} className={`${inputCls} mt-2`} value={fLoraCustom}
onChange={(e) => setFLoraCustom(e.target.value)} placeholder="LoRA 名" />
)}
</div>
</div>
<div className="flex items-center gap-3">
<label htmlFor="f-lora-w" className="shrink-0 text-xs font-semibold text-[var(--dim)]">LoRA 权重 {fLoraWeight.toFixed(2)}</label>
<input id="f-lora-w" type="range" min={0} max={1.5} step={0.05} value={fLoraWeight} aria-label="LoRA 权重"
disabled={fLora === "无 LoRA"} onChange={(e) => setFLoraWeight(Number(e.target.value))} className="flex-1" />
</div>
{formError && <p role="alert" className="text-sm font-semibold text-[var(--accent)]">{formError}</p>}
<button type="button" onClick={submit} disabled={save.isPending}
className="w-full rounded-full bg-[var(--accent)] py-3 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50">
{editing? "保存修改": "加入提示词库"}
</button>
</div>
</section>
)}

{prompts.length === 0 &&!showForm && (
<div className="rounded-3xl bg-[var(--surface)] p-6 text-center">
<p className="font-bold">提示词库还是空的</p>
<p className="mt-1 text-sm text-[var(--dim)]">在工房拼好一套存进来，或点「新增」手动录入；设置页还能载入示例。</p>
</div>
)}
{prompts.length > 0 && filtered.length === 0 && (
<p className="rounded-3xl bg-[var(--surface)] p-6 text-center text-sm text-[var(--dim)]">没有符合当前检索的提示词，换个关键词或清掉筛选试试。</p>
)}

<ul className="space-y-3">
{filtered.map((p) => (
<li key={p.id} className="rounded-3xl bg-[var(--surface)] p-4">
<div className="flex items-start justify-between gap-2">
<h3 className="font-black leading-snug">{p.title}
{p.isExample && <span className="ml-2 rounded-full bg-[var(--surface2)] px-2 py-0.5 align-middle text-[11px] font-semibold text-[var(--dim)]">示例</span>}
</h3>
<button type="button" aria-label={p.favorite? `取消收藏 ${p.title}`: `收藏 ${p.title}`} aria-pressed={p.favorite}
onClick={() => fav.mutate(p)} className="shrink-0 rounded-full p-1.5">
<Star size={19} className={p.favorite? "fill-[var(--accent)] text-[var(--accent)]": "text-[var(--dim)]"} />
</button>
</div>
<p className="mono mt-1.5 break-words text-sm leading-relaxed text-[var(--dim)]">{p.promptText}</p>
<div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
<span className="rounded-full bg-[var(--surface2)] px-2 py-1">{p.category}</span>
<span className="rounded-full bg-[var(--surface2)] px-2 py-1">{p.model}</span>
{p.loraName!== "无 LoRA" && <span className="rounded-full bg-[var(--surface2)] px-2 py-1">LoRA {p.loraName} · {p.loraWeight.toFixed(2)}</span>}
{p.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean).map((t) => (
<button key={t} type="button" onClick={() => setTagFilter(t)}
className="rounded-full bg-[var(--surface2)] px-2 py-1 text-[var(--violet)]">#{t}</button>
))}
</div>
<div className="mt-3 flex flex-wrap gap-2">
<button type="button" onClick={() => onCopy(p.promptText, "提示词")}
className="flex items-center gap-1 rounded-full bg-[var(--accent)] px-3.5 py-2 text-xs font-bold text-[var(--on-accent)]">
<Copy size={13} />复制
</button>
<button type="button" onClick={() => onCopy(`提示词：${p.promptText}\n负面：${p.negative || "（无）"}\n模型：${p.model}\nLoRA：${p.loraName}${p.loraName!== "无 LoRA"? `（权重 ${p.loraWeight.toFixed(2)}）`: ""}`, "完整参数")}
className="rounded-full border border-[var(--border)] px-3.5 py-2 text-xs font-semibold">复制完整参数</button>
<button type="button" onClick={() => openEdit(p)}
className="flex items-center gap-1 rounded-full border border-[var(--border)] px-3.5 py-2 text-xs font-semibold">
<Pencil size={13} />编辑
</button>
{confirmDelete === p.id? (
<>
<button type="button" onClick={() => del.mutate(p.id)} disabled={del.isPending}
className="rounded-full bg-[var(--accent)] px-3.5 py-2 text-xs font-bold text-[var(--on-accent)]">确认删除</button>
<button type="button" onClick={() => setConfirmDelete(null)}
className="rounded-full border border-[var(--border)] px-3.5 py-2 text-xs font-semibold">取消</button>
</>
): (
<button type="button" aria-label={`删除 ${p.title}`} onClick={() => setConfirmDelete(p.id)}
className="flex items-center gap-1 rounded-full border border-[var(--border)] px-3.5 py-2 text-xs font-semibold text-[var(--dim)]">
<Trash2 size={13} />删除
</button>
)}
</div>
</li>
))}
</ul>
</div>
);
}

function Works({ works, onCopy, flash, invalidate, onRestore, goWorkshop}: {
works: Work[];
onCopy: (text: string, label: string) => void;
flash: (m: string) => void;
invalidate: () => void;
onRestore: (w: Work) => void;
goWorkshop: () => void;
}) {
const [expanded, setExpanded] = useState<number | null>(null);
const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
const del = useMutation({
mutationFn: (id: number) => api.deleteWork({ id}),
onSuccess: () => { flash("作品已删除"); setConfirmDelete(null);},
onError: (e) => flash(`删除失败：${e instanceof Error? e.message: "请重试"}`),
onSettled: invalidate,
});

if (works.length === 0) {
return (
<div className="rounded-3xl bg-[var(--surface)] p-6 text-center">
<p className="font-bold">还没有保存的作品</p>
<p className="mt-1 text-sm text-[var(--dim)]">在工房拨好滑块，点「保存为作品」，搭配就会收在这里。</p>
<button type="button" onClick={goWorkshop}
className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-[var(--on-accent)]">去工房拼一套</button>
</div>
);
}
return (
<ul className="space-y-3">
{works.map((w) => (
<li key={w.id} className="rounded-3xl bg-[var(--surface)] p-4">
<div className="flex items-start justify-between gap-2">
<h3 className="font-black leading-snug">{w.title}
{w.isExample && <span className="ml-2 rounded-full bg-[var(--surface2)] px-2 py-0.5 align-middle text-[11px] font-semibold text-[var(--dim)]">示例</span>}
</h3>
<span className="shrink-0 text-xs text-[var(--dim)]">{new Date(w.createdAt).toLocaleDateString("zh-CN")}</span>
</div>
{w.chineseText && <p className="mt-1 text-sm text-[var(--dim)]">{w.chineseText}</p>}
<div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
<span className="rounded-full bg-[var(--surface2)] px-2 py-1">{w.model}</span>
<span className="rounded-full bg-[var(--surface2)] px-2 py-1">{w.aspect}</span>
{w.loraName!== "无 LoRA" && <span className="rounded-full bg-[var(--surface2)] px-2 py-1">LoRA {w.loraName} · {w.loraWeight.toFixed(2)}</span>}
</div>
{expanded === w.id && (
<div className="mt-3 space-y-2">
<p className="mono break-words rounded-2xl bg-[var(--surface2)] p-3 text-sm leading-relaxed">{w.promptText}</p>
{w.negative && <p className="mono break-words text-xs text-[var(--dim)]">负面：{w.negative}</p>}
{w.note && <p className="text-sm text-[var(--dim)]">{w.note}</p>}
</div>
)}
<div className="mt-3 flex flex-wrap gap-2">
<button type="button" onClick={() => onCopy(w.promptText, "提示词")}
className="flex items-center gap-1 rounded-full bg-[var(--accent)] px-3.5 py-2 text-xs font-bold text-[var(--on-accent)]">
<Copy size={13} />复制提示词
</button>
<button type="button" onClick={() => onRestore(w)}
className="rounded-full border border-[var(--border)] px-3.5 py-2 text-xs font-semibold">载入工房调整</button>
<button type="button" aria-expanded={expanded === w.id}
onClick={() => setExpanded(expanded === w.id? null: w.id)}
className="rounded-full border border-[var(--border)] px-3.5 py-2 text-xs font-semibold">
{expanded === w.id? "收起详情": "查看详情"}
</button>
{confirmDelete === w.id? (
<>
<button type="button" onClick={() => del.mutate(w.id)} disabled={del.isPending}
className="rounded-full bg-[var(--accent)] px-3.5 py-2 text-xs font-bold text-[var(--on-accent)]">确认删除</button>
<button type="button" onClick={() => setConfirmDelete(null)}
className="rounded-full border border-[var(--border)] px-3.5 py-2 text-xs font-semibold">取消</button>
</>
): (
<button type="button" aria-label={`删除作品 ${w.title}`} onClick={() => setConfirmDelete(w.id)}
className="flex items-center gap-1 rounded-full border border-[var(--border)] px-3.5 py-2 text-xs font-semibold text-[var(--dim)]">
<Trash2 size={13} />删除
</button>
)}
</div>
</li>
))}
</ul>
);
}

function SettingsPage({ data, flash, invalidate, applyDefaults}: {
data: State;
flash: (m: string) => void;
invalidate: () => void;
applyDefaults: (model: string, style: string) => void;
}) {
const [name, setName] = useState(data.profile.creatorName);
const [defModel, setDefModel] = useState(data.profile.defaultModel);
const [defStyle, setDefStyle] = useState(data.profile.defaultStyle);
const [confirmClear, setConfirmClear] = useState(false);
const exampleCount = data.prompts.filter((p) => p.isExample).length + data.works.filter((w) => w.isExample).length;

const save = useMutation({
mutationFn: () => api.saveProfile({ creatorName: name.trim(), defaultModel: defModel, defaultStyle: defStyle}),
onSuccess: () => { applyDefaults(defModel, defStyle); flash("资料已保存");},
onError: (e) => flash(`保存失败：${e instanceof Error? e.message: "请重试"}`),
onSettled: invalidate,
});
const loadExamples = useMutation({
mutationFn: () => api.loadExamples({}),
onSuccess: (r) => flash(r.added > 0? "示例已载入": "示例已经在了"),
onError: (e) => flash(`载入失败：${e instanceof Error? e.message: "请重试"}`),
onSettled: invalidate,
});
const clearExamples = useMutation({
mutationFn: () => api.clearExamples({}),
onSuccess: () => { flash("示例已清空，你自己的内容都保留着"); setConfirmClear(false);},
onError: (e) => flash(`清空失败：${e instanceof Error? e.message: "请重试"}`),
onSettled: invalidate,
});

const exportLibrary = () => {
const lines = data.prompts.map((p) =>
`${p.category} · ${p.model}${p.loraName!== "无 LoRA"? ` · LoRA ${p.loraName} ${p.loraWeight.toFixed(2)}`: ""}\n标签：${p.tags || "无"}\n提示词：${p.promptText}\n负面：${p.negative || "无"}\n`);
const blob = new Blob([lines.join("\n") || "提示词库是空的"], { type: "text/plain;charset=utf-8"});
const url = URL.createObjectURL(blob);
const a = document.createElement("a");
a.href = url; a.download = "提示词库.txt"; a.click();
URL.revokeObjectURL(url);
flash("提示词库已导出");
};

return (
<div className="space-y-4">
<section aria-label="创作者资料" className="rounded-3xl bg-[var(--surface)] p-4">
<h2 className="text-base font-black">创作者资料</h2>
<div className="mt-3 space-y-3">
<div>
<label htmlFor="s-name" className={labelCls}>创作者昵称</label>
<input id="s-name" {...FIELDS.saveProfile.creatorName} className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：小画家" />
</div>
<div className="grid grid-cols-2 gap-3">
<div>
<label htmlFor="s-model" className={labelCls}>默认模型</label>
<select id="s-model" className={inputCls} value={defModel} onChange={(e) => setDefModel(e.target.value)}>
{MODELS.filter((m) => m!== "自定义模型").map((m) => <option key={m}>{m}</option>)}
</select>
</div>
<div>
<label htmlFor="s-style" className={labelCls}>默认画风</label>
<select id="s-style" className={inputCls} value={defStyle} onChange={(e) => setDefStyle(e.target.value)}>
{(DIMS.find((d) => d.key === "style")?.options?? []).map((o) => <option key={o.zh}>{o.zh}</option>)}
</select>
</div>
</div>
<button type="button" onClick={() => save.mutate()} disabled={save.isPending}
className="w-full rounded-full bg-[var(--accent)] py-3 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50">保存资料</button>
</div>
</section>

<section aria-label="示例与导出" className="rounded-3xl bg-[var(--surface)] p-4">
<h2 className="text-base font-black">示例与导出</h2>
<p className="mt-1 text-sm text-[var(--dim)]">
当前有 {data.prompts.length} 条提示词、{data.works.length} 件作品，其中示例 {exampleCount} 条。
</p>
<div className="mt-3 flex flex-wrap gap-2">
<button type="button" onClick={() => loadExamples.mutate()} disabled={loadExamples.isPending}
className="rounded-full border border-[var(--border)] px-4 py-2.5 text-sm font-semibold disabled:opacity-50">载入示例</button>
{confirmClear? (
<>
<button type="button" onClick={() => clearExamples.mutate()} disabled={clearExamples.isPending}
className="rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)]">确认清空示例</button>
<button type="button" onClick={() => setConfirmClear(false)}
className="rounded-full border border-[var(--border)] px-4 py-2.5 text-sm font-semibold">取消</button>
</>
): (
<button type="button" onClick={() => setConfirmClear(true)} disabled={exampleCount === 0}
className="rounded-full border border-[var(--border)] px-4 py-2.5 text-sm font-semibold disabled:opacity-40">清空示例</button>
)}
<button type="button" onClick={exportLibrary}
className="flex items-center gap-1.5 rounded-full border border-[var(--border)] px-4 py-2.5 text-sm font-semibold">
<Download size={15} />导出提示词库
</button>
</div>
<p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
这里只拼装与管理提示词，不实际生图、不消耗任何额度。复制提示词后，粘贴到你常用的生图工具里即可。
</p>
</section>
</div>
);
}
