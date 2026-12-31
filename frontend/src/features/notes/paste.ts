// Turns what is on the clipboard into Markdown, keeping tables, maths and code. No AI involved.
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";
import type { ClipboardEvent } from "react";
import { mathToTex } from "./mathml";

const MATH = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;

/** The language a code block says it is in, if it says. */
function language(pre: Element): string {
  const marked = [pre.querySelector("code"), pre, pre.parentElement].map((n) => n?.getAttribute("class") || "").join(" ");
  return marked.match(/(?:language|lang|mw-highlight-lang|highlight-source)-([\w+#-]+)/)?.[1] ?? "";
}

export const fence = (code: string, lang = "") => `\n\n\`\`\`${lang}\n${code.replace(/^\n+|\s+$/g, "")}\n\`\`\`\n\n`;

function converter() {
  const service = new TurndownService({ headingStyle: "atx", codeBlockStyle: "fenced", bulletListMarker: "-" });
  service.use(gfm);
  service.addRule("code-block", {
    filter: "pre",
    replacement: (_, node) => {
      const pre = node as Element;
      pre.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
      return fence((pre.querySelector("code") ?? pre).textContent || "", language(pre));
    },
  });
  // Markdown escaping would break TeX such as $C_j$, so maths is passed through untouched.
  const escape = service.escape.bind(service);
  service.escape = (text: string) => text.split(MATH).map((part, i) => (i % 2 ? part : escape(part))).join("");
  return service;
}

const wrap = (tex: string, display: boolean) => (display ? `$$${tex.trim()}$$` : `$${tex.trim()}$`);
const unstyle = (tex: string) => tex.trim().replace(/^\{\\(?:display|text)style\s*([\s\S]*)\}$/, "$1");

/** Every way a page draws an equation, turned back into TeX. */
function maths(doc: Document) {
  // MathJax 2 keeps the source in a script, next to the drawing it made
  doc.querySelectorAll('script[type^="math/tex"]').forEach((s) => s.replaceWith(wrap(s.textContent || "", s.getAttribute("type")!.includes("display"))));
  doc.querySelectorAll(".MathJax, .MathJax_Preview, .MathJax_Display").forEach((n) => n.remove());
  // Gemini
  doc.querySelectorAll("[data-math]").forEach((n) => n.replaceWith(wrap(n.getAttribute("data-math")!, !!n.closest(".math-block"))));
  // KaTeX
  doc.querySelectorAll(".katex-display, .katex").forEach((node) => {
    const tex = node.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
    if (tex && node.isConnected) node.replaceWith(wrap(tex, node.classList.contains("katex-display")));
  });
  // MathML: Wikipedia, MathJax 3 and KaTeX without its source
  doc.querySelectorAll("math").forEach((node) => {
    if (!node.isConnected) return;
    const source = node.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
    const tex = source ? unstyle(source) : mathToTex(node);
    const holder = node.closest("mjx-container, .katex-display, .katex, .mwe-math-element") ?? node;
    const display = node.getAttribute("display") === "block" || holder.getAttribute("display") === "true" || !!holder.closest(".katex-display");
    holder.replaceWith(tex ? wrap(tex, display) : "");
  });
  // equations drawn as pictures, with the TeX as their description
  doc.querySelectorAll("img[alt]").forEach((img) => {
    const alt = img.getAttribute("alt")!;
    if (/\\[a-zA-Z]+|[_^]\{/.test(alt)) img.replaceWith(wrap(unstyle(alt.replace(/^\$+|\$+$/g, "")), false));
  });
}

/** Remove citation buttons and icon names, and put rendered maths back into TeX. */
function tidy(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  maths(doc);
  doc.querySelectorAll("button, mat-icon, script, style, img, svg").forEach((node) => node.remove());
  // GitHub-style tables need a heading row; without one the table is kept as loose text.
  doc.querySelectorAll("table").forEach((table) => {
    const first = table.rows[0];
    if (!first || table.tHead) return;
    Array.from(first.cells).forEach((cell) => {
      if (cell.tagName === "TH") return;
      const heading = doc.createElement("th");
      heading.innerHTML = cell.innerHTML;
      cell.replaceWith(heading);
    });
  });
  // a paragraph inside a cell would split the table row
  doc.querySelectorAll("td p, th p, td div, th div").forEach((node) => node.replaceWith(...Array.from(node.childNodes), " "));
  return doc.body.innerHTML;
}

/** Display maths only shows on its own line when the $$ sit on their own lines. */
const ownLine = (text: string) => text.replace(/^([ \t]*)\$\$([^$\n]+)\$\$[ \t]*([.,;]?)[ \t]*$/gm, (_, indent, tex, stop) => `${indent}$$\n${indent}${tex}${stop}\n${indent}$$`);

export function clean(text: string): string {
  return ownLine(text
    .replace(/more_horiz\.?/g, "")
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) => `$$${tex}$$`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, tex) => `$${tex}$`));
}

export const fromHtml = (html: string) => clean(converter().turndown(tidy(html))).trim();

/** Several lines that end like statements or start like declarations. */
export function looksLikeCode(text: string): boolean {
  const lines = text.split("\n").filter((l) => l.trim());
  if (lines.length < 3 || text.includes("```")) return false;
  const code = lines.filter((l) => /[;{}]\s*$|^\s*(def |class |import |from \S+ import |#include|public |private |function |const |let |var |SELECT |CREATE |return\b|for\s*\(|if\s*\()|^\s*(for|if|while|def|else|elif)\b.*:\s*$|^\s{2,}\w+\s*=/.test(l));
  return code.length / lines.length >= 0.5;
}

/** An editor copies colours in a fixed-width font; the plain text is the real code. */
const fromEditor = (html: string) => /font-family:[^;"]*(monospace|Consolas|Courier|Menlo|Monaco)/i.test(html) && !/<(p|h[1-6]|ul|ol|table)[\s>]/i.test(html);

export function convert(html: string, plain: string): string {
  if (html && !fromEditor(html)) return fromHtml(html);
  return looksLikeCode(plain) ? fence(plain).trim() : clean(plain);
}

/** A whole interactive page, pasted as code (with or without ``` fences). */
export function asPage(text: string): string | null {
  const body = text.trim().replace(/^```(?:html)?\s*/i, "").replace(/```$/, "").trim();
  return /^<(!doctype html|html|head|body|div|style|script|canvas|svg)[\s>]/i.test(body) && /<\/\w+>/.test(body) ? body : null;
}

function insert(e: ClipboardEvent<HTMLTextAreaElement>, value: string, text: string, set: (v: string) => void) {
  e.preventDefault();
  const box = e.currentTarget;
  set(value.slice(0, box.selectionStart) + text + value.slice(box.selectionEnd));
}

/** For an answer box: everything is converted. */
export function pasteRich(e: ClipboardEvent<HTMLTextAreaElement>, value: string, set: (v: string) => void) {
  const plain = e.clipboardData.getData("text/plain");
  // code pasted as a whole page is kept exactly as copied
  insert(e, value, asPage(plain) ? plain : convert(e.clipboardData.getData("text/html"), plain), set);
}

/** For boxes read line by line: converted only when plain text would lose an equation, a table or code. */
export function pasteKeeping(e: ClipboardEvent<HTMLTextAreaElement>, value: string, set: (v: string) => void) {
  const html = e.clipboardData.getData("text/html");
  if (/<(math|pre|table)[\s>]|katex|mjx-container|data-math|math\/tex|mwe-math/i.test(html)) insert(e, value, fromHtml(html), set);
}
