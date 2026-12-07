// Lists remaining string literals that look like UI text and are not inside t()/tr() calls.
const ts = require("/dev-server/node_modules/typescript"); const fs = require("fs"), path = require("path");
const ROOT = "/dev-server"; const cfg = JSON.parse(fs.readFileSync(ROOT + "/.i18n-work/config.json", "utf8"));
const files = cfg.files.flatMap((g) => { if (!g.endsWith("/*")) return [path.join(ROOT, g)]; const dir = path.join(ROOT, g.slice(0, -2)); return fs.readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !/\.server\.|\.gen\./.test(f)).map((f) => path.join(dir, f)); });
const EX = new Set(cfg.exclude); const out = [];
for (const f of files) {
  const sf = ts.createSourceFile(f, fs.readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  (function w(n) {
    if (ts.isImportDeclaration(n) || ts.isTypeNode(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) return;
    if (ts.isCallExpression(n) && /^(t|tr|tFor|tv|console\.\w+|useSearch|getRouteApi|createFileRoute)$/.test(n.expression.getText(sf))) return;
    if (ts.isJsxAttribute(n) && /^(className|class|d|viewBox|style|to|href|transform|points)$/.test(n.name.getText(sf))) return;
    let text = null;
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) text = n.text;
    else if (ts.isTemplateExpression(n)) text = n.getText(sf).slice(1, -1);
    else if (ts.isJsxText(n)) text = n.text.trim();
    if (text !== null) {
      const v = text.trim();
      const cls = v.split(/\s+/).every((x) => /^[a-z0-9:\-\[\]\/().%_!#,*+>&=@'|]+$/.test(x) || /^\$\{/.test(x));
      if (/[A-Z][a-z]+/.test(v) || (/[a-z]{2,} [a-z]{2,}/.test(v) && !cls)) { if (!EX.has(v) && !/^(var\(|[MmLlHhVvCcZz] ?[-\d]|https?:)/.test(v) && !/(^| )(flex|grid|text-|bg-|px-|py-|rounded|border|min-|max-|gap-|items-|justify-|font-|h-|w-|p-|m-|mt-|mb-|inline|absolute|relative|hidden|shrink|truncate|transition|size-)/.test(v)) out.push(`${path.relative(ROOT, f)}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}\t${JSON.stringify(v.slice(0, 150))}`); }
      if (!ts.isTemplateExpression(n)) return;
    }
    ts.forEachChild(n, w);
  })(sf);
}
fs.writeFileSync(ROOT + "/.i18n-work/remaining.tsv", out.join("\n")); console.log("remaining", out.length);
