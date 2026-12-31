import { BackupIcon, BrainIcon, ImportIcon, LibraryIcon, ReminderIcon, ResearchIcon, StudyIcon, TodayIcon, TreeIcon } from "./Icons";

export const navGroups = [
  { label: "Learn", items: [
    { to: "/", label: "Today", icon: TodayIcon },
    { to: "/timetable", label: "My plan", icon: ReminderIcon },
    { to: "/study", label: "Study room", icon: StudyIcon },
    { to: "/quiz", label: "My courses", icon: BrainIcon },
    { to: "/tree", label: "Knowledge tree", icon: TreeIcon },
    { to: "/brain", label: "My brain", icon: BrainIcon },
  ] },
  { label: "Collect", items: [
    { to: "/library", label: "Library", icon: LibraryIcon },
    { to: "/research", label: "Research board", icon: ResearchIcon },
    { to: "/import", label: "Import conversations", icon: ImportIcon },
  ] },
  { label: "Setup", items: [
    { to: "/settings", label: "Settings", icon: BackupIcon },
    { to: "/reminders", label: "Reminders", icon: ReminderIcon },
    { to: "/backup", label: "Backup & restore", icon: BackupIcon },
  ] },
];

export const navItems = navGroups.flatMap((g) => g.items);
