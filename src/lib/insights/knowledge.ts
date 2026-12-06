import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";

/** The shared, user-independent reference files the model reads with every assessment. */
const FILES = ["conventional-playbook.md", "high-performers.md", "instrument-mechanics.md", "macro-lenses.md"];
const DIR = path.join(process.cwd(), "src/lib/insights/knowledge");

export type Knowledge = { text: string; version: string };

let cached: Promise<Knowledge> | null = null;

function versionOf(md: string, file: string): string {
  const m = md.match(/^version:\s*(\S+)\s*$/m);
  if (!m) throw new Error(`Knowledge file ${file} has no version in its front matter`);
  return m[1];
}

async function read(): Promise<Knowledge> {
  const docs = await Promise.all(FILES.map(async (f) => ({ f, md: await readFile(path.join(DIR, f), "utf8") })));
  return {
    text: docs.map((d) => d.md.trim()).join("\n\n---\n\n"),
    version: docs.map((d) => versionOf(d.md, d.f)).join("+"),
  };
}

/** File contents are static for the life of a deployment, so read them once. */
export function loadKnowledge(): Promise<Knowledge> {
  cached ??= read().catch((e) => {
    cached = null;
    throw e;
  });
  return cached;
}
