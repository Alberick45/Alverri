import { useEffect, useState, type ReactNode } from "react";
import { GraphicalTool } from "../simplex/GraphicalTool";
import { TableauTool } from "../simplex/TableauTool";
import { loadContent, type Content } from "./content";
import { FillTable, Samples, StepThrough } from "./Demos";
import { QuickChecks } from "./QuickChecks";

type Info = Content & { title: string; topicId: number };
type Tool = { id: string; label: string; suits: (info: Info) => boolean; view: (info: Info) => ReactNode };

const simplexTopic = (title: string) => /simplex|tableau|pivot/i.test(title);
const graphTopic = (title: string) => /graphical|feasible region|corner point|linear programm|\blp\b/i.test(title);
const twoVariables = (model: string | null) => !!model && !/x3|z\b.*\bz\b/i.test(model);

// A new kind of interaction is one more line here. It only shows on topics it suits,
// judged by the title and by what the topic's book pages, lessons and answers contain.
const TOOLS: Tool[] = [
  { id: "samples", label: "Sample questions", suits: (i) => i.samples.length > 0, view: (i) => <Samples samples={i.samples} /> },
  { id: "graph", label: "Draw the graph", suits: (i) => !simplexTopic(i.title) && (graphTopic(i.title) || twoVariables(i.model)), view: (i) => <GraphicalTool found={i.model} /> },
  { id: "tableau", label: "Build the table", suits: (i) => simplexTopic(i.title), view: (i) => <TableauTool found={i.model} /> },
  { id: "steps", label: "Step through", suits: (i) => i.steps.length > 0, view: (i) => <StepThrough lists={i.steps} /> },
  { id: "tables", label: "Fill the table", suits: (i) => i.tables.length > 0, view: (i) => <FillTable tables={i.tables} /> },
  { id: "checks", label: "Quick checks", suits: () => true, view: (i) => <QuickChecks topicId={i.topicId} /> },
];

export function Interact({ topicId, title }: { topicId: number; title: string }) {
  const [content, setContent] = useState<Content | null>(null);
  const [open, setOpen] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    void loadContent(topicId).then((c) => { if (current) setContent(c); });
    return () => { current = false; };
  }, [topicId, version]);

  const info = content && { ...content, title, topicId };
  const tools = info ? TOOLS.filter((t) => t.suits(info)) : [];
  const tool = tools.find((t) => t.id === open) ?? tools[0];

  return (
    <section className="panel">
      <h3 className="panel-title">Interactive practice</h3>
      {!info || !tool ? <p>Reading what this topic has...</p> : (
        <>
          <div className="rate-row" role="tablist" aria-label="Kind of practice">
            {tools.map((t) => <button key={t.id} type="button" role="tab" aria-selected={t.id === tool.id} className={t.id === tool.id ? "btn-secondary" : "btn-ghost"} onClick={() => setOpen(t.id)}>{t.label}</button>)}
            <button type="button" className="btn-ghost" title="Read again after adding lessons or answers" onClick={() => setVersion(version + 1)}>Refresh</button>
          </div>
          <div key={tool.id}>{tool.view(info)}</div>
        </>
      )}
    </section>
  );
}
