// MathML to TeX, so equations copied from web pages are not lost. Mirrors backend/app/webstudy/mathml.py.
const ESCAPE: Record<string, string> = { "{": "\\{", "}": "\\}", "%": "\\%", "#": "\\#", "&": "\\&", $: "\\$", _: "\\_", "|": "\\vert ", "\\": "\\backslash ", "−": "-" };
const FUNCTIONS = new Set(["sin", "cos", "tan", "log", "ln", "exp", "max", "min", "lim", "det", "sup", "inf", "gcd", "arg", "cot", "sec", "csc", "sinh", "cosh", "tanh"]);
const ACCENTS: Record<string, string> = { "→": "\\vec", "⃗": "\\vec", "¯": "\\overline", "‾": "\\overline", "―": "\\overline", "^": "\\hat", "ˆ": "\\hat", "~": "\\tilde", "˜": "\\tilde", "˙": "\\dot", "¨": "\\ddot" };
const FONTS: Record<string, string> = { bold: "\\mathbf", "bold-italic": "\\boldsymbol", "double-struck": "\\mathbb", script: "\\mathcal", fraktur: "\\mathfrak", normal: "\\mathrm" };
const OPEN: Record<string, string> = { "(": "(", "[": "[", "{": "\\{", "|": "\\vert", "‖": "\\Vert", "⟨": "\\langle" };
const CLOSE: Record<string, string> = { ")": ")", "]": "]", "}": "\\}", "|": "\\vert", "‖": "\\Vert", "⟩": "\\rangle" };

const text = (n: Element) => (n.textContent || "").trim();
const escape = (s: string) => Array.from(s.replace(/[\u2061-\u2064\u200b]/g, "")).map((c) => ESCAPE[c] ?? c).join("");

function group(parts: string[]): string {
  return parts.reduce((out, part) => out + (/\\[a-zA-Z]+$/.test(out) && /^[a-zA-Z]/.test(part) ? " " : "") + part, "");
}

function row(nodes: Element[]): string {
  const name = (n: Element) => n.localName;
  if (nodes.length >= 2 && name(nodes[0]) === "mo" && nodes.slice(1).some((n) => name(n) === "mtable" || n.querySelector("mtable"))) {
    const first = text(nodes[0]), end = nodes[nodes.length - 1], last = name(end) === "mo" ? text(end) : "";
    if (first in OPEN) {
      const closed = last in CLOSE && nodes.length > 2;
      const inner = group(nodes.slice(1, closed ? -1 : undefined).map(mathToTex));
      return `\\left${OPEN[first]} ${inner}\\right${closed ? CLOSE[last] : "."}`;
    }
  }
  return group(nodes.map(mathToTex));
}

export function mathToTex(node: Element): string {
  const tag = node.localName;
  const kids = Array.from(node.children);
  const part = () => kids.map(mathToTex);
  if (tag === "annotation" || tag === "annotation-xml") return "";
  if (["mi", "mn", "mo", "mtext", "ms"].includes(tag)) {
    const value = text(node);
    if (tag === "mtext") return value ? `\\text{${(node.textContent || "").replace(/[{}$\\]/g, "")}}` : "\\ ";
    if (tag === "mi" && FUNCTIONS.has(value)) return `\\${value}`;
    const font = FONTS[node.getAttribute("mathvariant") || ""];
    const out = escape(value);
    if (tag === "mi" && value.length > 1) return `${font || "\\mathrm"}{${out}}`;
    return font && out && !(font === "\\mathrm" && tag !== "mi") ? `${font}{${out}}` : out;
  }
  if (tag === "mspace") return "\\ ";
  if (tag === "semantics") return kids[0] ? mathToTex(kids[0]) : "";
  if (tag === "msub" && kids.length === 2) { const [a, b] = part(); return `{${a}}_{${b}}`; }
  if (tag === "msup" && kids.length === 2) { const [a, b] = part(); return `{${a}}^{${b}}`; }
  if ((tag === "msubsup" || tag === "munderover") && kids.length === 3) {
    const [a, b, c] = part();
    return tag === "msubsup" ? `{${a}}_{${b}}^{${c}}` : `${a}_{${b}}^{${c}}`;
  }
  if (tag === "mfrac" && kids.length === 2) {
    const [a, b] = part();
    return /^0(px|em)?$/.test(node.getAttribute("linethickness") || "") ? `{${a} \\atop ${b}}` : `\\frac{${a}}{${b}}`;
  }
  if (tag === "msqrt") return `\\sqrt{${row(kids)}}`;
  if (tag === "mroot" && kids.length === 2) { const [a, b] = part(); return `\\sqrt[${b}]{${a}}`; }
  if ((tag === "mover" || tag === "munder") && kids.length === 2) {
    const [base, other] = part(), mark = text(kids[1]);
    if (tag === "mover" && mark in ACCENTS) return `${ACCENTS[mark]}{${base}}`;
    if (tag === "munder" && ["_", "̲", "¯", "‾", "―"].includes(mark)) return `\\underline{${base}}`;
    if (mark === "⏞" || mark === "⏟") return `\\${mark === "⏞" ? "over" : "under"}brace{${base}}`;
    if (["∑", "∏", "⋃", "⋂"].includes(text(kids[0])) || ["\\max", "\\min", "\\lim"].includes(base)) return `${base}${tag === "mover" ? "^" : "_"}{${other}}`;
    return `\\${tag === "mover" ? "overset" : "underset"}{${other}}{${base}}`;
  }
  if (tag === "mtable") {
    const rows = kids.map((r) => Array.from(r.children).map((c) => row(Array.from(c.children))).join(" & "));
    return `\\begin{matrix} ${rows.join(" \\\\ ")} \\end{matrix}`;
  }
  if (tag === "mfenced") {
    return `\\left${OPEN[node.getAttribute("open") ?? "("] || "."}${part().join(", ")}\\right${CLOSE[node.getAttribute("close") ?? ")"] || "."}`;
  }
  return row(kids);
}
