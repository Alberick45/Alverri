import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { BackupPage } from "./features/backup/BackupPage";
import { HelpPage } from "./features/help/HelpPage";
import { RemindersPage } from "./features/reminders/RemindersPage";
import { TimetablePage } from "./features/timetable/TimetablePage";
import { TodayPage } from "./features/today/TodayPage";
import { QuizPage } from "./features/quiz/QuizPage";
import { TreePage } from "./features/tree/TreePage";
import { StudyPage } from "./features/study/StudyPage";
import { BrainPage } from "./features/brain/BrainPage";
import { LibraryPage } from "./features/library/LibraryPage";
import { ImportPage } from "./features/imports/ImportPage";
import { ResearchPage } from "./features/research/ResearchPage";
import { SettingsPage } from "./features/settings/SettingsPage";
import { Welcome } from "./features/welcome/Welcome";

export function App() {
  return (
    <Welcome>
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<TodayPage />} />
        <Route path="/timetable" element={<TimetablePage />} />
        <Route path="/quiz" element={<QuizPage />} />
        <Route path="/tree" element={<TreePage />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/import" element={<ImportPage />} />
        <Route path="/study" element={<StudyPage />} />
        <Route path="/research" element={<ResearchPage />} />
        <Route path="/brain" element={<BrainPage />} />
        <Route path="/reminders" element={<RemindersPage />} />
        <Route path="/backup" element={<BackupPage />} />
        <Route path="/help" element={<HelpPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
    </Welcome>
  );
}
