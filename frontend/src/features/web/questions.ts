// Checks made from the lesson's own words, so every answer can be found in the text above it.
export type Question =
  | { type: "blank"; prompt: string; answer: string; options: string[] }
  | { type: "order"; items: string[]; shuffled: string[] }
  | { type: "recall"; heading: string };

export type Step = { title: string; text: string; questions: Question[] };

const shuffle = <T,>(list: T[]) => list.map((v) => [Math.random(), v] as const).sort((a, b) => a[0] - b[0]).map((p) => p[1]);

/** Words the writer put in bold, or "X is a ..." definitions. */
function terms(text: string): string[] {
  const bold = [...text.matchAll(/\*\*([^*$]{3,50})\*\*/g)].map((m) => m[1]);
  const defined = [...text.matchAll(/(?:^|\. )(?:A|An|The) ([a-z][\w -]{3,40}?) (?:is (?:a|an|the)|are|refers to|means) /gm)].map((m) => m[1]);
  return [...new Set([...bold, ...defined].map((t) => t.trim()))].filter((t) => t.length > 3 && !/^(other|this|that|these|those|note|example|name of .*)$/i.test(t));
}

function blank(text: string, pool: string[]): Question | null {
  const sentences = text.replace(/\*\*/g, "").split(/(?<=[.!?])(?<!\b[A-Z]\.)\s+|\n+/).filter((s) => s.length > 40 && s.length < 260 && !/^[|#-]/.test(s));
  for (const answer of shuffle(terms(text))) {
    const at = sentences.find((s) => s.toLowerCase().includes(answer.toLowerCase()));
    const others = shuffle(pool.filter((t) => t.toLowerCase() !== answer.toLowerCase())).slice(0, 3);
    if (!at || !others.length) continue;
    const safe = answer.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return { type: "blank", prompt: at.replace(new RegExp(safe, "gi"), "_____"), answer, options: shuffle([answer, ...others]) };
  }
  return null;
}

function order(text: string): Question | null {
  const list = text.match(/(?:^\d+\. .+\n?){3,}/m)?.[0];
  if (!list) return null;
  const items = list.trim().split("\n").map((l) => l.replace(/^\d+\. /, "")).slice(0, 6);
  return { type: "order", items, shuffled: shuffle(items) };
}

export function steps(body: string): Step[] {
  const pool = terms(body);
  return body.split(/\n(?=#{2,4} )/).filter((s) => s.replace(/^#.*$/m, "").trim().length > 80).map((text, i) => {
    const heading = text.match(/^#{2,4} (.+)/)?.[1];
    const found = [blank(text, pool), order(text)].filter((q): q is Question => q !== null);
    return { title: heading ?? (i === 0 ? "The idea" : `Part ${i + 1}`), text, questions: found.length ? found : [{ type: "recall", heading: heading ?? "this part" }] };
  });
}
