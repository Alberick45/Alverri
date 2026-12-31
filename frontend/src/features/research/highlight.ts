import { useEffect, type RefObject } from "react";

/** Mark the searched words inside an element without changing its text. Returns nothing on browsers that cannot. */
export function useHighlight(box: RefObject<HTMLElement | null>, words: string[], key: unknown, scroll = false) {
  const wanted = words.join(" ");
  useEffect(() => {
    const root = box.current;
    const marks = (window as any).CSS?.highlights;
    if (!root || !marks || !wanted) return;
    const ranges: Range[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node && ranges.length < 500; node = walker.nextNode()) {
      const text = node.textContent!.toLowerCase();
      for (const word of wanted.split(" ")) {
        for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + word.length)) {
          if (at > 0 && /[a-z]/.test(text[at - 1])) continue; // not the middle of another word
          const range = new Range();
          range.setStart(node, at);
          range.setEnd(node, at + word.length);
          ranges.push(range);
        }
      }
    }
    marks.set("found", new (window as any).Highlight(...ranges));
    if (scroll) ranges[0]?.startContainer.parentElement?.scrollIntoView({ block: "center" });
    return () => { marks.delete("found"); };
  }, [box, wanted, key, scroll]);
}
