const ts = require("/dev-server/node_modules/typescript"); const fs = require("fs"), path = require("path");
const W = "/dev-server/.i18n-work"; const items = require(W + "/items.json"); const dict = JSON.parse(fs.readFileSync(W + "/dict.json", "utf8"));
const spec = process.argv[2]; const idx = new Set();
for (const part of spec.split(",")) { const [a, b] = part.split("-").map(Number); for (let i = a; i <= (b ?? a); i++) idx.add(i); }
const valToKey = new Map(Object.entries(dict).filter(([, v]) => typeof v === "string").map(([k, v]) => [v, k]));
const slug = (t) => { const w = t.replace(/[’']/g, "").split(/[^A-Za-z0-9]+/).filter(Boolean).slice(0, 5); let s = w.map((x, i) => (i ? x[0].toUpperCase() + x.slice(1).toLowerCase() : x.toLowerCase())).join("") || "text"; if (/^\d/.test(s)) s = "n" + s; return s.slice(0, 32); };
const keyFor = (text) => { let k = valToKey.get(text); if (k) return k; const base = "label." + slug(text); k = base; let i = 2; while (dict[k] !== undefined) k = base + i++; dict[k] = text; valToKey.set(text, k); return k; };
const byFile = new Map(); for (const i of idx) { const it = items[i]; if (!it || it.tmpl) { console.log("skip", i); continue; } if (!byFile.has(it.file)) byFile.set(it.file, []); byFile.get(it.file).push(it); }
for (const [file, list] of byFile) {
  const full = "/dev-server/" + file; let src = fs.readFileSync(full, "utf8");
  const sf = ts.createSourceFile(full, src, ts.ScriptTarget.Latest, true, full.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const nodes = new Map(); (function w(n) { if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) nodes.set(n.getStart(sf), n); ts.forEachChild(n, w); })(sf);
  for (const it of list.sort((a, b) => b.start - a.start)) {
    const n = nodes.get(it.start); if (!n || n.text.trim() !== it.text) { console.log("stale", file, it.line, it.text); continue; }
    const call = `t(${JSON.stringify(keyFor(n.text))})`; const p = n.parent;
    if (ts.isJsxAttribute(p)) src = src.slice(0, it.start) + `{${call}}` + src.slice(it.end);
    else if (!it.fn && ts.isPropertyAssignment(p) && p.initializer === n) src = src.slice(0, p.getStart(sf)) + `get ${p.name.getText(sf)}() { return ${call}; }` + src.slice(p.end);
    else if (!it.fn) { console.log("module-scope skipped", file, it.line, it.text); continue; }
    else src = src.slice(0, it.start) + call + src.slice(it.end);
  }
  if (!/import \{[^}]*\bt\b[^}]*\} from "@\/lib\/i18n"/.test(src)) { const m = src.match(/^(?:\/\/.*\n|\/\*[\s\S]*?\*\/\n|\s*\n)*/); const at = m ? m[0].length : 0; src = src.slice(0, at) + `import { t } from "@/lib/i18n";\n` + src.slice(at); }
  fs.writeFileSync(full, src);
}
fs.writeFileSync(W + "/dict.json", JSON.stringify(dict, null, 1)); console.log("keys", Object.keys(dict).length);
