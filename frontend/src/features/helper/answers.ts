/** What the helper knows. Add a question here and it can be asked; [Name](/path) makes a link. */
export type Answer = {
  id: string;
  question: string;
  words: string;       // other words people might use
  lines: string[];
  page: string;        // where its chip shows first
};

export const answers: Answer[] = [
  { id: "start", page: "/", question: "How do I start?", words: "begin first new setup use app", lines: [
    "1. Add your notes folder in [Library](/library).", "2. Check your courses and topics in the [Knowledge tree](/tree).", "3. On [Today](/), follow the plan or pick your own topic.", "4. Press Start to study it in the [Study room](/study)."] },
  { id: "add-topic", page: "/tree", question: "How do I add a topic or course?", words: "create new subject subtopic module", lines: [
    "Press \"+ Add\" at the top and choose Topic, or use the button below.", "Courses and topics are all kept in the [Knowledge tree](/tree).", "If your PDF has a contents page, the tree can read the topics from it."] },
  { id: "add-files", page: "/library", question: "How do I add my notes or PDFs?", words: "file folder upload document slides pdf library import book", lines: [
    "Open [Library](/library) and add the folder your notes are in.", "Everything in it is copied into Alverri; your own folder is never changed. Press Reindex for new files.", "Then link topics to them from the [Knowledge tree](/tree)."] },
  { id: "plan", page: "/", question: "How is today's plan chosen?", words: "today why order schedule reshuffle review due weak", lines: [
    "A day has at least three things: your courses, something from your research, and your interest.", "Courses with a test come first, then weak and due topics.", "On [Today](/), press Suggest again for something else, or Accept to keep it."] },
  { id: "shortcuts", page: "/", question: "Are there shortcuts, a timer or a dark theme?", words: "keyboard ctrl k search command focus timer pomodoro countdown night light theme colour animation creature calendar streak", lines: [
    "Press Ctrl+K to jump anywhere or open a topic.", "On [Today](/), press Focus to start a timer. The study calendar below shows the days you finished something.", "The sun or moon button at the top changes the theme."] },
  { id: "maths", page: "/study", question: "Are equations and code kept when I paste?", words: "math maths equation formula latex tex code programming markdown blank missing wikipedia copy paste", lines: [
    "Yes. Paste into Saved answers in the [Study room](/study); equations, tables and code blocks are kept.", "If a web lesson shows blanks, open it under Lessons and press Get them again."] },
  { id: "find", page: "/", question: "Can you find things in my own notes?", words: "search find where stuck understand confused train know everything", lines: [
    "Yes. Type what you're stuck on, such as \"I don't understand simplex\", and I'll list your topics, notes, lessons, research and files about it.", "It searches by words on your computer. It does not use AI or send anything anywhere."] },
  { id: "research", page: "/research", question: "What is the Research board for?", words: "research source finding draft image picture link attach upload", lines: [
    "[Research board](/research) lists every research topic. Open one to keep its sources, findings and draft.", "Drop or paste pictures and files there, or paste a link."] },
  { id: "own", page: "/", question: "Can I choose what to learn today?", words: "pick own choice select want myself custom", lines: [
    "Yes. On [Today](/), open Change today and pick a topic.", "Your choice stays when you ask for a new suggestion."] },
  { id: "study", page: "/study", question: "How do I study a topic?", words: "learn recall practice revise quiz cards questions mastery score", lines: [
    "Open the [Study room](/study) and choose the topic.", "Write what you remember, compare it with your sources, then rate yourself so the next review is scheduled."] },
  { id: "practice", page: "/study", question: "Where are the interactive tools and sample questions?", words: "interactive graph tableau simplex table walkthrough step example animation", lines: [
    "In the [Study room](/study), below the topic. Only tools that suit the topic are shown.", "Sample questions come from your own PDF pages."] },
  { id: "lessons", page: "/study", question: "How do I get lessons from the web?", words: "internet online scraper scrape wikipedia lesson background explanation", lines: [
    "Switch on \"Lessons in the background\" on [Today](/). Only topic and course names are sent.", "Read them in the [Study room](/study)."] },
  { id: "paste", page: "/study", question: "How do I paste an answer from another AI?", words: "claude chatgpt gemini notebooklm paste save copy answer html page 3d", lines: [
    "Open the topic in the [Study room](/study) and paste into Saved answers.", "Tables, maths and single-file HTML pages work. Pages run without internet."] },
  { id: "other-ai", page: "/study", question: "How do I get prompts for NotebookLM or ChatGPT?", words: "prompt tool video podcast slides pdf powerpoint quiz upload", lines: [
    "Use \"Learn it with other tools\" in the [Study room](/study): pick a topic, then the tab \"Learn with other tools\".", "It gives you the prompt and the files to upload."] },
  { id: "chats", page: "/import", question: "How do I bring in old AI conversations?", words: "import conversation chat history", lines: [
    "Open [Import conversations](/import), copy the prompt into the chat, paste the answer back and check it before saving."] },
  { id: "research", page: "/research", question: "How do I do research here?", words: "paper source finding draft citation bib tex latex thesis project idea vault json old app", lines: [
    "Open the [Research board](/research), one board per question.", "Keep sources, findings and a draft, then export .tex and .bib.", "Old research app? Press Import from Research Vault there and choose its .json backup."] },
  { id: "remind", page: "/reminders", question: "How do I get reminders?", words: "notification alert alarm morning evening time remind schedule", lines: [
    "Open [Reminders](/reminders), choose a time and days, then press Add reminder.", "Windows reminds you even when Alverri is closed."] },
  { id: "settings", page: "/settings", question: "Where are the settings?", words: "setting change class grade level programme university courses subjects goals interests edit preferences", lines: [
    "Open [Settings](/settings): your school, goals, interests, timetable, notes folder and browser history are all there.", "Press Ctrl+K and type Settings from anywhere."] },
  { id: "school", page: "/quiz", question: "How do I set my class and courses?", words: "school grade class level programme shs university subject course add remove break semester credit", lines: [
    "Open My school in [Settings](/settings) or [My courses](/quiz).", "Untick a course and its topics move to research. Nothing is deleted."] },
  { id: "goals", page: "/settings", question: "How do I set goals or interests?", words: "goal interest target hobby learn react extra project finish", lines: [
    "Both are in [Settings](/settings), and in [My plan](/timetable).", "One interest is worked on at a time. Say it works, or park it, and pick the next."] },
  { id: "timetable", page: "/timetable", question: "How do I add my school timetable?", words: "timetable class picture pdf word import term semester free time", lines: [
    "Open [My plan](/timetable). Open a picture, PDF or Word file, or paste one class a line.", "Pictures of tables often read badly: use the prompt there with an AI.", "Your own free times are under Custom at the bottom."] },
  { id: "waiting", page: "/", question: "Where do things that did not fit today go?", words: "waiting missed behind later overflow not done reshuffle suggest", lines: [
    "Under Waiting for your time, on [Today](/) and the [Research board](/research).", "Today shows one next thing; the rest is folded under Later today."] },
  { id: "profiles", page: "/settings", question: "How do I add another person or switch profile?", words: "profile user child sibling switch account name picture", lines: [
    "Press the person button at the top, then Add profile.", "Each profile has its own data. There are no passwords."] },
  { id: "files", page: "/study", question: "How do I attach a file to a topic or course?", words: "attach link file slide pdf topic course", lines: [
    "In the [Study room](/study) or [My courses](/quiz), open My files.", "It suggests likely files; press Attach, or search for one."] },
  { id: "desktop", page: "/reminders", question: "How do I put Alverri on my desktop?", words: "shortcut icon desktop open launch start bat", lines: [
    "Open [Reminders](/reminders) and press Add to desktop."] },
  { id: "backup", page: "/backup", question: "How do I back up or move my data?", words: "export restore save zip transfer computer upgrade lose", lines: [
    "Open [Backup & restore](/backup) and press Export. Restore that zip on the other copy."] },
  { id: "private", page: "/backup", question: "Is my data private? Does it work offline?", words: "privacy internet offline safe secure send stored where", lines: [
    "Your data stays in backend/data on this computer and the app works offline.", "It goes online only for web lessons if you switch them on, links you click, or an online model you set up."] },
  { id: "broken", page: "/help", question: "Something is wrong", words: "error problem broken offline backend not working fail stuck running", lines: [
    "\"Backend offline\": close the Alverri window and start it again.", "Export a copy in [Backup & restore](/backup) before moving or upgrading.", "More is on the [Help](/help) page."] },
];

const SKIP = new Set("a an and app are alverri at be can do does for from get have how i in is it me my of on or put the this to use what where with you your".split(" "));
const words = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !SKIP.has(w)).map((w) => (w.length > 3 ? w.replace(/s$/, "") : w));

/** Best matches first. Words from the question itself count double. */
export function find(asked: string): Answer[] {
  const wanted = words(asked);
  return answers
    .map((a) => {
      const own = new Set(words(a.question));
      const also = new Set(words(a.words));
      return { a, score: wanted.reduce((sum, w) => sum + (own.has(w) ? 2 : also.has(w) ? 1 : 0), 0) };
    })
    .filter((m) => m.score > 0)
    .sort((x, y) => y.score - x.score)
    .map((m) => m.a);
}
