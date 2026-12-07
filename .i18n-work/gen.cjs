const fs = require("fs"); const W = "/dev-server/.i18n-work";
const d = JSON.parse(fs.readFileSync(W + "/dict.json", "utf8"));
const keys = Object.keys(d).sort();
const body = keys.map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(d[k])},`).join("\n");
fs.writeFileSync("/dev-server/src/i18n/en.ts", `// English dictionary: the source of truth for translation keys (see docs/I18N.md).\n// Plural entries are objects keyed by Intl.PluralRules categories and take a \`count\` param.\nexport const en = {\n${body}\n} as const;\n`);
if (fs.existsSync(W + "/sv.json")) {
  const s = JSON.parse(fs.readFileSync(W + "/sv.json", "utf8"));
  const missing = keys.filter((k) => s[k] === undefined); if (missing.length) console.log("sv missing", missing.length, missing.slice(0, 5));
  fs.writeFileSync("/dev-server/src/i18n/sv.ts", `// Swedish dictionary. Loaded lazily; must mirror the keys and placeholders of en.ts (tested).\nimport type { Dictionary } from "@/lib/i18n";\n\nexport const sv: Dictionary = {\n${keys.filter((k) => s[k] !== undefined).map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(s[k])},`).join("\n")}\n};\n`);
}
console.log("keys", keys.length);
