// Usage: node codemod.cjs [--apply]
const ts = require("/dev-server/node_modules/typescript");
const fs = require("fs"), path = require("path");
const ROOT = "/dev-server", WORK = ROOT + "/.i18n-work";
const APPLY = process.argv.includes("--apply");
const cfg = JSON.parse(fs.readFileSync(WORK + "/config.json", "utf8"));
const EXCLUDE = new Set(cfg.exclude), LABEL_MAPS = new Set(cfg.labelMaps), SKIP_FN = new Set(cfg.skipFunctions || []);
const files = cfg.files.flatMap((g) => {
  if (!g.endsWith("/*")) return [path.join(ROOT, g)];
  const dir = path.join(ROOT, g.slice(0, -2));
  return fs.readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !/\.server\.|\.gen\./.test(f)).map((f) => path.join(dir, f));
}).filter((f) => !cfg.skipFiles.some((s) => f.endsWith(s)));
const tsconfig = ts.getParsedCommandLineOfConfigFile(path.join(ROOT, "tsconfig.json"), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
const program = ts.createProgram(files, { ...tsconfig.options, noEmit: true });
const checker = program.getTypeChecker();

const ATTR_BLACK = new Set(["className","class","to","href","id","key","type","role","variant","size","side","align","value","defaultValue","name","htmlFor","dataKey","stroke","fill","d","viewBox","src","rel","target","method","strokeLinecap","strokeLinejoin","layout","layoutId","mode","initial","animate","exit","stackId","tone","color","kind","as","anchor","tab","from","orientation","dir","lang","autoComplete","inputMode","accept","xmlns","fillRule","clipRule","textAnchor","dominantBaseline","preserveAspectRatio","transform","points","pattern","nameKey","tickLine","axisLine","scale","interval","position","strokeDasharray","cursor","icon","testId","sideOffset","height","width","h","w","gap","pad","rounded","tag","status","severity","provider","env","team","range","group","chart","currency","cur","unit","format","step","min","max","x","y","cx","cy","r","rx","ry","offset","stopColor","gradientUnits","style","wrapperStyle","contentStyle","labelStyle","itemStyle","formatter","origin","easing","ease","loading","decoding","fetchPriority","crossOrigin","media","sizes","charSet","property","collapsible","defaultTab","yAxisId","xAxisId","legendType","iconType","verticalAlign","labelPosition","trigger","asChild","delay","ringColor","trackColor","section","query","search","hash","params","state","page","path","motionKey","checked"]);
const PROP_WHITE = new Set(cfg.propWhite);
const hasWords = (s) => /[A-Za-zÅÄÖåäö]{2,}/.test(s);
function looksLikeText(s, loose) {
  const v = s.trim();
  if (!hasWords(v) || EXCLUDE.has(v)) return false;
  if (/^(var\(|#[0-9a-f]{3,8}$|rgb|hsl|oklch|https?:|\/|\.\/|@\/|M\d|data:|\$ )/i.test(v)) return false;
  const toks = v.split(/\s+/);
  if (toks.every((x) => /^[a-z0-9:\-\[\]\/().%_!#,*+>&=@]+$/.test(x)) && toks.some((x) => /[-:\[_]/.test(x) || /\d/.test(x))) return false;
  if (toks.length === 1) {
    if (/^[a-z0-9_\-.:]+$/.test(v) && !loose) return false;
    if (/^[A-Za-z0-9]+[._][A-Za-z0-9._]+$/.test(v)) return false;
    if (/^[A-Z0-9_]+$/.test(v) && v.length <= 5) return false;
    if (/[a-z][A-Z]/.test(v)) return false;
  }
  return true;
}
const records = [], leftovers = [];
const isStr = (n) => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n);
function typeOk(expr) {
  const ok = (t) => (t.isUnion() ? t.types.every(ok) : !!(t.flags & (ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike)));
  try { return ok(checker.getTypeAtLocation(expr)); } catch { return false; }
}
function containsJsx(n) { let f = false; (function w(x) { if (ts.isJsxElement(x) || ts.isJsxSelfClosingElement(x) || ts.isJsxFragment(x)) f = true; else ts.forEachChild(x, w); })(n); return f; }
function containsDisplayLiteral(n) { let f = false; (function w(x) { if ((isStr(x) && looksLikeText(x.text, false)) || ts.isTemplateExpression(x)) f = true; else ts.forEachChild(x, w); })(n); return f; }
function uniq(b, used) { let n = b, i = 2; while (used.has(n)) n = b + i++; used.add(n); return n; }
function paramName(expr, used) {
  let base = "value";
  let e = expr; while (ts.isParenthesizedExpression(e) || ts.isNonNullExpression(e)) e = e.expression;
  if (ts.isIdentifier(e)) base = e.text;
  else if (ts.isPropertyAccessExpression(e)) base = e.name.text === "length" ? "count" : e.name.text;
  else if (ts.isCallExpression(e)) {
    const c = e.expression.getText();
    if (ts.isPropertyAccessExpression(e.expression) && /^(toLowerCase|toUpperCase|trim|replaceAll|replace|slice|join|toFixed|toLocaleString|toString)$/.test(e.expression.name.text)) return paramName(e.expression.expression, used);
    if (/money|fmt\b|fmtCompact|usd/i.test(c)) base = "amount";
    else if (/pct|percent/i.test(c)) base = "pct";
    else if (/date|day|time/i.test(c)) base = "date";
    else if (/round|String|Number/.test(c)) { const a = e.arguments[0]; return a ? paramName(a, used) : uniq("value", used); }
    else if (ts.isPropertyAccessExpression(e.expression)) base = e.expression.name.text.replace(/^(get|fmt|format)/, "") || "value";
    else if (ts.isIdentifier(e.expression)) base = e.expression.text.replace(/^(get|fmt|format)/, "") || "value";
  }
  base = base.replace(/[^A-Za-z0-9]/g, ""); base = base ? base[0].toLowerCase() + base.slice(1) : "value";
  if (/^[a-z]$/.test(base)) base = base === "n" ? "count" : "value";
  return uniq(base, used);
}
function inFunction(node) { for (let p = node.parent; p; p = p.parent) { if (ts.isFunctionLike(p)) return true; } return false; }
function skipNode(node) { for (let p = node.parent; p; p = p.parent) { if ((ts.isFunctionDeclaration(p) || ts.isVariableDeclaration(p)) && p.name && SKIP_FN.has(p.name.getText())) return true; if (ts.isPropertyAssignment(p) && p.name.getText() === "head") return true; } return false; }
function tShadowed(node) { return checker.getSymbolsInScope(node, ts.SymbolFlags.Value).some((s) => s.name === "t" && s.declarations && s.declarations.some((d) => !ts.isImportSpecifier(d))); }
const jsxTrim = (s) => s.replace(/\s*\n\s*/g, (m, off, str) => (off === 0 || off + m.length === str.length ? "" : " "));
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&nbsp;/g, "\u00a0").replace(/&apos;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&middot;/g, "·").replace(/&mdash;/g, "—").replace(/&ndash;/g, "–").replace(/&rarr;/g, "→").replace(/&larr;/g, "←").replace(/&times;/g, "×").replace(/&hellip;/g, "…");
const rel = (sf) => path.relative(ROOT, sf.fileName);
const line = (sf, pos) => sf.getLineAndCharacterOfPosition(pos).line + 1;
function add(sf, node, start, end, text, params, wrap, kind) {
  if (skipNode(node)) return;
  if (/[{}]/.test(text.replace(/\{\w+\}/g, ""))) { leftovers.push({ file: rel(sf), line: line(sf, start), why: "braces", text }); return; }
  records.push({ file: sf.fileName, sf, node, start, end, text, params, wrap, kind, shadow: tShadowed(node) });
}
function tmplParts(sf, node) {
  const used = new Set(); let text = node.head.text; const params = [];
  for (const span of node.templateSpans) {
    if (!typeOk(span.expression) || containsDisplayLiteral(span.expression)) return null;
    const name = paramName(span.expression, used); params.push({ name, code: span.expression.getText(sf) });
    text += `{${name}}` + span.literal.text;
  }
  return { text, params };
}
function visitDisplay(sf, e, wrap, loose, kind) {
  if (!e) return;
  if (ts.isParenthesizedExpression(e)) return visitDisplay(sf, e.expression, wrap, loose, kind);
  if (isStr(e)) { if (looksLikeText(e.text, loose)) add(sf, e, e.getStart(sf), e.end, e.text, [], wrap, kind); return; }
  if (ts.isTemplateExpression(e)) {
    const lit = [e.head.text, ...e.templateSpans.map((s) => s.literal.text)].join(" ");
    if (!/[A-Za-z]{2,}/.test(lit) || !looksLikeText(lit, true)) return;
    const p = tmplParts(sf, e);
    if (!p) { leftovers.push({ file: rel(sf), line: line(sf, e.pos), why: "template", text: e.getText(sf).slice(0, 200) }); return; }
    add(sf, e, e.getStart(sf), e.end, p.text, p.params, wrap, kind); return;
  }
  if (ts.isConditionalExpression(e)) { visitDisplay(sf, e.whenTrue, wrap, loose, kind); visitDisplay(sf, e.whenFalse, wrap, loose, kind); return; }
  if (ts.isBinaryExpression(e)) {
    const op = e.operatorToken.kind;
    if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) { visitDisplay(sf, e.left, wrap, loose, kind); visitDisplay(sf, e.right, wrap, loose, kind); }
    else if (op === ts.SyntaxKind.AmpersandAmpersandToken) visitDisplay(sf, e.right, wrap, loose, kind);
    else if (op === ts.SyntaxKind.PlusToken && containsDisplayLiteral(e)) leftovers.push({ file: rel(sf), line: line(sf, e.pos), why: "concat", text: e.getText(sf).slice(0, 200) });
  }
}
const W = { expr: (c) => c, attr: (c) => `{${c}}` };
function handleJsxChildren(sf, parent) {
  const kids = parent.children;
  const meaningful = kids.filter((k) => !(ts.isJsxText(k) && !k.text.trim()));
  const texts = meaningful.filter((k) => ts.isJsxText(k) && hasWords(k.text));
  if (!texts.length) return;
  const exprs = meaningful.filter((k) => ts.isJsxExpression(k) && k.expression);
  const onlyTextExpr = meaningful.every((k) => ts.isJsxText(k) || (ts.isJsxExpression(k) && k.expression));
  if (onlyTextExpr && exprs.length && exprs.every((k) => typeOk(k.expression) && !containsJsx(k.expression) && !containsDisplayLiteral(k.expression))) {
    const used = new Set(); let text = ""; const params = [];
    const first = meaningful[0], last = meaningful[meaningful.length - 1];
    for (const k of meaningful) {
      if (ts.isJsxText(k)) text += decode(jsxTrim(k.text));
      else { const name = paramName(k.expression, used); params.push({ name, code: k.expression.getText(sf) }); text += `{${name}}`; }
    }
    const core = text.trim();
    if (!looksLikeText(core.replace(/\{\w+\}/g, " "), true)) return "skip";
    const s = ts.isJsxText(first) ? first.pos : first.getStart(sf), en = last.end;
    add(sf, first, s, en, core, params, (c) => `{${c}}`, "jsx+params");
    return "combined";
  }
  for (const k of texts) {
    const raw = decode(jsxTrim(k.text)); const core = raw.trim();
    if (!looksLikeText(core, true)) continue;
    const lead = raw.match(/^\s*/)[0] ? '{" "}' : "", trail = raw.match(/\s*$/)[0] ? '{" "}' : "";
    add(sf, k, k.pos, k.end, core.replace(/\s+/g, " "), [], (c) => `${lead}{${c}}${trail}`, "jsx");
  }
}
function visit(sf, node) {
  if (ts.isImportDeclaration(node) || ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) return;
  let combined = null;
  if (ts.isJsxElement(node) || ts.isJsxFragment(node)) combined = handleJsxChildren(sf, node);
  if (ts.isJsxAttribute(node)) {
    const name = node.name.getText(sf);
    if (ATTR_BLACK.has(name) || name.startsWith("data-") || /^on[A-Z]/.test(name) || (name.startsWith("aria-") && !/^aria-(label|description|valuetext|roledescription|placeholder)$/.test(name))) { if (node.initializer && ts.isJsxExpression(node.initializer)) ts.forEachChild(node.initializer, (c) => visit(sf, c)); return; }
    const init = node.initializer;
    if (init && ts.isStringLiteral(init)) { if (looksLikeText(init.text, /label|title|placeholder|alt|description|text|heading|hint|message|caption|sub|note|action/i.test(name))) add(sf, init, init.getStart(sf), init.end, decode(init.text), [], W.attr, "attr:" + name); return; }
    if (init && ts.isJsxExpression(init) && init.expression) visitDisplay(sf, init.expression, W.expr, true, "attrexpr:" + name);
  } else if (ts.isJsxExpression(node) && node.expression && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))) {
    if (combined !== "combined") visitDisplay(sf, node.expression, W.expr, true, "childexpr");
  } else if (ts.isCallExpression(node) && /^toast(\.\w+)?$/.test(node.expression.getText(sf))) {
    if (node.arguments[0]) visitDisplay(sf, node.arguments[0], W.expr, true, "toast");
  } else if (ts.isPropertyAssignment(node) && ts.isObjectLiteralExpression(node.parent)) {
    const name = ts.isIdentifier(node.name) || ts.isStringLiteral(node.name) ? node.name.text : "";
    let mapName = null; { let p = node.parent; while (p && !ts.isVariableDeclaration(p)) p = p.parent; if (p && ts.isIdentifier(p.name)) mapName = p.name.text; }
    if (PROP_WHITE.has(name) || (mapName && LABEL_MAPS.has(mapName))) {
      if (inFunction(node)) visitDisplay(sf, node.initializer, W.expr, true, "prop:" + name);
      else if (isStr(node.initializer)) { if (looksLikeText(node.initializer.text, true)) { const key = node.name.getText(sf); add(sf, node, node.getStart(sf), node.end, node.initializer.text, [], (c) => `get ${key}() { return ${c}; }`, "getter:" + name); } }
      else if (containsDisplayLiteral(node.initializer) && !ts.isObjectLiteralExpression(node.initializer) && !ts.isArrayLiteralExpression(node.initializer) && !ts.isArrowFunction(node.initializer)) leftovers.push({ file: rel(sf), line: line(sf, node.pos), why: "module-prop-expr", text: node.getText(sf).slice(0, 200) });
    }
  }
  if (combined === "combined") { ts.forEachChild(node, (c) => { if (!ts.isJsxText(c) && !ts.isJsxExpression(c)) visit(sf, c); }); return; }
  ts.forEachChild(node, (c) => visit(sf, c));
}
for (const f of files) { const sf = program.getSourceFile(f); if (sf) visit(sf, sf); }
records.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.start - b.start || b.end - a.end));
const kept = []; let lastFile = "", lastEnd = -1;
for (const r of records) { if (r.file === lastFile && r.start < lastEnd) continue; kept.push(r); lastFile = r.file; lastEnd = r.end; }
const ns = (f) => { const r = path.relative(ROOT + "/src", f).replace(/\.tsx?$/, ""); const b = path.basename(r).replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : "")); const base = b[0].toLowerCase() + b.slice(1); return r.startsWith("routes/") ? "routes." + (base === "index" ? "overview" : base) : base; };
const slug = (t) => { const w = t.replace(/\{(\w+)\}/g, " $1 ").replace(/[’']/g, "").split(/[^A-Za-z0-9]+/).filter(Boolean).slice(0, 5); let s = w.map((x, i) => (i ? x[0].toUpperCase() + x.slice(1).toLowerCase() : x.toLowerCase())).join(""); if (!s) s = "text"; if (/^\d/.test(s)) s = "n" + s; return s.slice(0, 32); };
const byText = new Map();
for (const r of kept) { const n = ns(r.file); const k = r.text + "\u0000" + r.params.map((p) => p.name).join(","); if (!byText.has(k)) byText.set(k, new Set()); byText.get(k).add(n); r.tk = k; r.ns = n; }
const dictPath = WORK + "/dict.json";
const existing = fs.existsSync(dictPath) ? JSON.parse(fs.readFileSync(dictPath, "utf8")) : {};
const dict = { ...existing }; const textToKey = new Map(); const valToKey = new Map(Object.entries(existing).filter(([, v]) => typeof v === "string").map(([k, v]) => [v, k]));
for (const r of kept) {
  const n = byText.get(r.tk).size > 1 ? "common" : r.ns; const id = n + "\u0000" + r.tk;
  if (!textToKey.has(id)) {
    let key = valToKey.get(r.text) || null;
    if (!key) { const base = `${n}.${slug(r.text)}`; key = base; let i = 2; while (dict[key] !== undefined && dict[key] !== r.text) key = base + i++; }
    dict[key] = r.text; textToKey.set(id, key); valToKey.set(r.text, key);
  }
  r.key = textToKey.get(id);
}
const q = (s) => JSON.stringify(s);
if (APPLY) {
  const byFile = new Map(); for (const r of kept) { if (!byFile.has(r.file)) byFile.set(r.file, []); byFile.get(r.file).push(r); }
  for (const [f, rs] of byFile) {
    let src = fs.readFileSync(f, "utf8"); let needTr = false;
    for (const r of rs.sort((a, b) => b.start - a.start)) {
      if (r.shadow) needTr = true;
      const call = `${r.shadow ? "tr" : "t"}(${q(r.key)}${r.params.length ? `, { ${r.params.map((p) => (p.name === p.code ? p.name : `${p.name}: ${p.code}`)).join(", ")} }` : ""})`;
      src = src.slice(0, r.start) + r.wrap(call) + src.slice(r.end);
    }
    const hasT = /import \{[^}]*\bt\b[^}]*\} from "@\/lib\/i18n"/.test(src), hasTr = /\bt as tr\b/.test(src);
    if (!hasT || (needTr && !hasTr)) {
      src = src.replace(/^import \{[^}]*\} from "@\/lib\/i18n";\n/m, "");
      const m = src.match(/^(?:\/\/.*\n|\/\*[\s\S]*?\*\/\n|\s*\n)*/); const at = m ? m[0].length : 0;
      src = src.slice(0, at) + `import { t${needTr || hasTr ? ", t as tr" : ""} } from "@/lib/i18n";\n` + src.slice(at);
    }
    fs.writeFileSync(f, src);
  }
  fs.writeFileSync(dictPath, JSON.stringify(dict, null, 1));
}
fs.writeFileSync(WORK + "/report.tsv", kept.map((r) => `${rel(r.sf)}:${line(r.sf, r.start)}\t${r.kind}${r.shadow ? " SHADOW" : ""}\t${r.key}\t${q(r.text)}`).join("\n"));
fs.writeFileSync(WORK + "/leftovers.tsv", leftovers.map((l) => `${l.file}:${l.line}\t${l.why}\t${l.text.replace(/\n/g, " ")}`).join("\n"));
console.log("records", kept.length, "keys", Object.keys(dict).length, "leftovers", leftovers.length, "shadow", kept.filter((r) => r.shadow).length);
