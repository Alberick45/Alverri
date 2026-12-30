import { Link } from "react-router-dom";
import { Linked } from "../../components/Linked";

const guides: { title: string; to: string; lines: string[] }[] = [
  { title: "Ask the helper", to: "/help", lines: ["Press the little creature at the bottom right of any page and type your question.", "Type one of your topic names to jump to studying it."] },
  { title: "Start here", to: "/", lines: ["1. Add your notes folder in [Library](/library).", "2. Add or check your courses and topics in the [Knowledge tree](/tree).", "3. On [Today](/), follow the plan or pick your own topic.", "4. Press Start to study it in the [Study room](/study)."] },
  { title: "Today", to: "/", lines: ["The plan puts weak topics, due reviews, then new topics first.", "\"What do you want to learn today?\" adds your own choice. Reshuffle keeps it.", "Switch on \"Lessons in the background\" on [Today](/) to have lessons collected while the app is open."] },
  { title: "Study room", to: "/study", lines: ["Recall: write what you remember, then compare with your sources.", "Lessons from the web: read step by step and answer the checks. Save the score to schedule a review.", "Lessons are matched by words. Press \"Not useful, remove\" on any that miss.", "Saved answers: paste what another AI gave you, or a single-file HTML page.", "Interactive practice: only tools that suit the topic show. Sample questions come from your own PDF pages.", "In the table walkthrough, tick \"Let me fill in the new cells\" to try the values yourself.", "Press Refresh there after adding lessons or answers."] },
  { title: "Knowledge tree", to: "/tree", lines: ["Click a course to see everything under it.", "Topics can be read from a PDF's contents page and sorted into courses."] },
  { title: "Library", to: "/library", lines: ["Your folders are only read, never changed.", "Hide folders you do not want to see."] },
  { title: "Import conversations", to: "/import", lines: ["Copy the prompt into an AI chat, paste its answer back, then check it before saving."] },
  { title: "Research board", to: "/research", lines: ["Keep sources, findings and a draft for one question, and export .tex and .bib."] },
  { title: "Reminders", to: "/reminders", lines: ["\"Add to desktop\" on [Reminders](/reminders) puts an Alverri icon on your desktop.", "Add the times you want to learn, such as morning and evening. Windows reminds you even when Alverri is closed.", "Press \"Start learning\" on the notification to open the app.", "Moved the Alverri folder? Open the app once with start.bat and add the desktop icon again."] },
  { title: "Backup & restore", to: "/backup", lines: ["Export on [Backup & restore](/backup) makes one zip of your data. Restore replaces the app's data with that zip."] },
  { title: "If something is wrong", to: "/backup", lines: ["\"Backend offline\": close the window and run start.bat again.", "\"Something is already running\": Alverri is already open in another window.", "Export a [backup](/backup) before moving or upgrading."] },
  { title: "Offline and privacy", to: "/", lines: ["Your data stays in backend/data on this computer.", "Internet is used only for background lessons (if on), \"Look for lessons now\", links you click, and an online model if you set one up."] },
];

export function HelpPage() {
  return (
    <div className="page">
      <h1 className="page-title">Help</h1>
      <div className="stack wide-tools">
        {guides.map((g) => (
          <section key={g.title} className="panel">
            <h3 className="panel-title"><Link to={g.to}>{g.title}</Link></h3>
            <ul className="note-list">{g.lines.map((l) => <li key={l}><Linked text={l} /></li>)}</ul>
          </section>
        ))}
      </div>
    </div>
  );
}
