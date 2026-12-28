import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { TodayPage } from "./features/today/TodayPage";
import { TreePage } from "./features/tree/TreePage";
import { StudyPage } from "./features/study/StudyPage";
import { BrainPage } from "./features/brain/BrainPage";
import { LibraryPage } from "./features/library/LibraryPage";
import { ImportPage } from "./features/imports/ImportPage";

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<TodayPage />} />
        <Route path="/tree" element={<TreePage />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/import" element={<ImportPage />} />
        <Route path="/study" element={<StudyPage />} />
        <Route path="/brain" element={<BrainPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
