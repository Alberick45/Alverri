import { Link } from "react-router-dom";
import { Linked } from "../../components/Linked";

const guides: { title: string; to: string; lines: string[] }[] = [
  { title: "Ask the helper", to: "/help", lines: ["Press the little creature at the bottom right of any page and type your question.", "Say what you are stuck on and it searches your topics, notes, lessons, research and files, then takes you there."] },
  { title: "Start here", to: "/", lines: ["1. Add your notes folder in [Library](/library).", "2. Add or check your courses and topics in the [Knowledge tree](/tree).", "3. On [Today](/), follow the plan or pick your own topic.", "4. Press Start to study it in the [Study room](/study)."] },
  { title: "Today", to: "/", lines: ["The plan puts weak topics, due reviews, then new topics first.", "\"What do you want to learn today?\" adds your own choice. Reshuffle keeps it.", "Switch on \"Lessons in the background\" on [Today](/) to have lessons collected while the app is open."] },
  { title: "Shortcuts and focus", to: "/", lines: ["Press Ctrl+K anywhere to jump to a page, add something or open a topic.", "\"Focus\" on a [Today](/) item starts a countdown that follows you between pages.", "The sun and moon button at the top switches between light and night.", "Click the logo and the little creature takes a flight. \"Reduced motion\" in Scene settings stops all of it."] },
  { title: "Study room", to: "/study", lines: ["Recall: write what you remember, then compare with your sources.", "Lessons from the web: read step by step and answer the checks. Save the score to schedule a review.", "Lessons are matched by words. Press \"Not useful, remove\" on any that miss.", "Saved answers: paste what another AI or a web page gave you, or a single-file HTML page. Equations, tables and code are kept.", "A lesson showing blanks where equations should be has a \"Get them again\" button.", "Interactive practice: only tools that suit the topic show. Sample questions come from your own PDF pages.", "In the table walkthrough, tick \"Let me fill in the new cells\" to try the values yourself.", "Press Refresh there after adding lessons or answers."] },
  { title: "Knowledge tree", to: "/tree", lines: ["Click a course to see everything under it.", "\"3D map\" shows your courses as planets and their topics circling them.", "Topics can be read from a PDF's contents page and sorted into courses."] },
  { title: "Library", to: "/library", lines: ["Adding a folder copies all of it into Alverri. Your own folders are only read, never changed.", "Press Reindex to bring in files you add later. Adding a folder inside or around another simply merges them.", "Hide folders you do not want to see."] },
  { title: "Import conversations", to: "/import", lines: ["Copy the prompt into an AI chat, paste its answer back, then check it before saving."] },
  { title: "Research board", to: "/research", lines: ["The first screen shows every research topic. Open one for its tabs: Findings, Sources, Pictures, Write and Get help.", "Click a finding card to read it. Keyword chips and the search box filter the cards.", "Press Edit to change a finding or a source, and Rename to change the topic name.", "On My plan, add your school timetable and test dates; free times are optional, under Custom. Today then suggests your subjects, and accepts them for you at the time you choose. Add assignments, projects and goals there too (just say how big they feel), and press Replan on Today when your time changes. Today also shows what is slipping and what to do about it. What did not fit waits under Waiting for your time, also on the Research board. In the Study room and My courses, open My files to attach or remove files right there. On My plan you can list your interests, paste your class timetable and set term dates.", "The Knowledge tree lists possible duplicate courses and topics. Merge them or say they are not the same.", "A new profile is asked a few questions first. Everything can be changed later under Settings.", "Each person picks a profile when Alverri opens, and only sees their own data. Use the person button at the top to switch.", "In My courses, open My school to set your class, tick the courses you take and say if you are on break. On My plan you can open a picture, PDF or Word timetable.", "My courses shows what each course involves and finds your weak topics. Press Get more questions, paste the prompt into an AI chat and bring the reply back.", "On the Import page, Browser history sorts your bookmarks, history and YouTube history into topics. Only what you tick is saved.", "Get titles and pictures, on the Sources tab, visits your saved links once and keeps what it finds.", "Drop, choose or paste pictures and files there (up to 50 MB each), or paste a link.", "\"Import from Research Vault\" reads your old app's .json backup or zip. You tick what to add first."] },
  { title: "Reminders", to: "/reminders", lines: ["\"Add to desktop\" on [Reminders](/reminders) puts an Alverri icon on your desktop.", "Add the times you want to learn, such as morning and evening. Windows reminds you even when Alverri is closed.", "Press \"Start learning\" on the notification to open the app.", "Moved the Alverri folder? Open the app once with start.bat and add the desktop icon again."] },
  { title: "Backup & restore", to: "/backup", lines: ["Export on [Backup & restore](/backup) makes one zip of your data. Restore replaces the app's data with that zip."] },
  { title: "If something is wrong", to: "/backup", lines: ["\"Backend offline\": close the window and run start.bat again.", "\"Something is already running\": Alverri is already open in another window.", "Export a [backup](/backup) before moving or upgrading."] },
  { title: "Offline and privacy", to: "/", lines: ["Your data stays in backend/data on this computer.", "Internet is used only for background lessons (if on), \"Look for lessons now\", links you click, and an online model if you set one up."] },
];

export function HelpPage() {
  return (
    <div className="page">
      <header className="page-header"><div><h1 className="page-title">Help</h1><p className="page-sub">How each screen works. The little creature can answer too.</p></div></header>
      <div className="help-grid">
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
