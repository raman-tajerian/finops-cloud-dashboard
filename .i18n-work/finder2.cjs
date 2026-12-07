const ts = require("/dev-server/node_modules/typescript"); const fs = require("fs"), path = require("path");
const ROOT = "/dev-server"; const cfg = JSON.parse(fs.readFileSync(ROOT + "/.i18n-work/config.json", "utf8"));
const files = cfg.files.flatMap((g) => { if (!g.endsWith("/*")) return [path.join(ROOT, g)]; const dir = path.join(ROOT, g.slice(0, -2)); return fs.readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !/\.server\.|\.gen\./.test(f)).map((f) => path.join(dir, f)); });
const EX = new Set(cfg.exclude); const out = []; const items = [];
const inFn = (n) => { for (let p = n.parent; p; p = p.parent) if (ts.isFunctionLike(p)) return true; return false; };
for (const f of files) {
  const sf = ts.createSourceFile(f, fs.readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  (function w(n) {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n) || ts.isTypeNode(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) return;
    if (ts.isPropertyAssignment(n) && n.name.getText(sf) === "head") return;
    if (ts.isCallExpression(n) && /^(t|tr|tFor|tLabel|console\.\w+|useSearch|getRouteApi|createFileRoute|import)$/.test(n.expression.getText(sf))) return;
    if (ts.isJsxAttribute(n) && /^(className|class|d|viewBox|style|to|href|transform|points|key|dataKey|id)$/.test(n.name.getText(sf))) return;
    let text = null;
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) text = n.text;
    else if (ts.isTemplateExpression(n)) text = n.getText(sf).slice(1, -1);
    if (text !== null) {
      const v = text.trim(); const p = n.parent;
      const lettersOutside = ts.isTemplateExpression(n) ? [n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join(" ") : v;
      const cmp = ts.isBinaryExpression(p) && /^(===|!==|==|!=)$/.test(p.operatorToken.getText(sf));
      const skip = cmp || ts.isCaseClause(p) || ts.isElementAccessExpression(p) || (ts.isPropertyAssignment(p) && p.name === n) || (ts.isAsExpression(p) && false);
      const cls = /(^| )(flex|grid|text-|bg-|px-|py-|rounded|border|min-|max-|gap-|items-|justify-|font-|h-|w-|p-|m-|mt-|mb-|inline|absolute|relative|hidden|shrink|truncate|transition|size-|fern-|var\()/.test(v);
      if (!skip && !cls && !EX.has(v) && (/[A-Z][a-z]+/.test(lettersOutside) || /[a-z]{2,} [a-z]{2,}/.test(lettersOutside)) && !/^[a-z]+[A-Z]\w*$/.test(v)) {
        const ctx = p.getText(sf).replace(/\s+/g, " "); const at = ctx.indexOf(v.slice(0, 20));
        items.push({ file: path.relative(ROOT, f), line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1, start: n.getStart(sf), end: n.end, text: v, tmpl: ts.isTemplateExpression(n), fn: inFn(n), ctx: ctx.slice(Math.max(0, at - 45), at + v.length + 30) });
      }
      if (!ts.isTemplateExpression(n)) return;
    }
    ts.forEachChild(n, w);
  })(sf);
}
fs.writeFileSync(ROOT + "/.i18n-work/items.json", JSON.stringify(items));
fs.writeFileSync(ROOT + "/.i18n-work/items.txt", items.map((x, i) => `${i}|${path.basename(x.file).replace(/\.tsx?$/, "")}:${x.line}|${x.fn ? "F" : "M"}${x.tmpl ? "T" : ""}|${x.ctx.slice(0, 150)}`).join("\n"));
console.log(items.length);
