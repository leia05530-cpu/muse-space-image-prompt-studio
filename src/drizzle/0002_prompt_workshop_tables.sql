DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE profile (
  id INTEGER PRIMARY KEY,
  creator_name TEXT NOT NULL DEFAULT '',
  default_model TEXT NOT NULL DEFAULT 'SDXL 通用',
  default_style TEXT NOT NULL DEFAULT '动漫',
  onboarded INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE prompts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  prompt_text TEXT NOT NULL,
  negative TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '通用',
  model TEXT NOT NULL DEFAULT 'SDXL 通用',
  lora_name TEXT NOT NULL DEFAULT '无 LoRA',
  lora_weight REAL NOT NULL DEFAULT 0.8,
  favorite INTEGER NOT NULL DEFAULT 0,
  is_example INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE works (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  prompt_text TEXT NOT NULL,
  chinese_text TEXT NOT NULL DEFAULT '',
  negative TEXT NOT NULL DEFAULT '',
  selections TEXT NOT NULL DEFAULT '{}',
  model TEXT NOT NULL DEFAULT 'SDXL 通用',
  lora_name TEXT NOT NULL DEFAULT '无 LoRA',
  lora_weight REAL NOT NULL DEFAULT 0.8,
  aspect TEXT NOT NULL DEFAULT '3:4',
  note TEXT NOT NULL DEFAULT '',
  is_example INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
