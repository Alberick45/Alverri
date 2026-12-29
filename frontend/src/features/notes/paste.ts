// Turns what is on the clipboard into Markdown, keeping tables and maths. No AI involved.
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";

const MATH = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;

function converter() {
  const service = new TurndownService({ headingStyle: "atx", codeBlockStyle: "fenced", bulletListMarker: "-" });
  service.use(gfm);
  // Markdown escaping would break TeX such as $C_j$, so maths is passed through untouched.
  const escape = service.escape.bind(service);
  service.escape = (text: string) => text.split(MATH).map((part, i) => (i % 2 ? part : escape(part))).join("");
  return service;
}

/** Remove citation buttons and icon names, and put rendered maths back into TeX. */
function tidy(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll(".katex-display, .katex").forEach((node) => {
    const tex = node.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
    if (tex && node.isConnected) node.replaceWith(node.classList.contains("katex-display") ? `$$${tex}$$` : `$${tex}$`);
  });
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

export function clean(text: string): string {
  return text
    .replace(/more_horiz\.?/g, "")
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) => `$$${tex}$$`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, tex) => `$${tex}$`);
}

export const fromHtml = (html: string) => clean(converter().turndown(tidy(html))).trim();

/** A whole interactive page, pasted as code (with or without ``` fences). */
export function asPage(text: string): string | null {
  const body = text.trim().replace(/^```(?:html)?\s*/i, "").replace(/```$/, "").trim();
  return /^<(!doctype html|html|head|body|div|style|script|canvas|svg)[\s>]/i.test(body) && /<\/\w+>/.test(body) ? body : null;
}
