import {
  Atom,
  Award,
  BadgeIndianRupee,
  Blocks,
  BookOpen,
  Bot,
  Brain,
  ClipboardCheck,
  Code2,
  Cpu,
  FileText,
  FlaskConical,
  GraduationCap,
  History,
  Info,
  Layers,
  Library,
  LifeBuoy,
  Map,
  NotebookPen,
  PlaySquare,
  Target,
  TerminalSquare,
  Trophy,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  name: string;
  href: string;
  description?: string;
  icon?: LucideIcon;
  premium?: boolean;
  /** Too many links for the desktop bar below 1600px: there it is only in search and the phone menu. */
  wideOnly?: boolean;
};

export type NavGroup = {
  name: string;
  icon: LucideIcon;
  /** One line under the section name in the phone menu. */
  blurb: string;
  /** Desktop panel width in px. */
  width: number;
  items: NavItem[];
};

export type NavNotification = {
  id: string;
  title: string;
  message: string;
  type: string;
  href: string | null;
  read: boolean;
  createdAt: string;
  readAt: string | null;
};

export const navGroups: NavGroup[] = [
  {
    name: "Learn",
    icon: BookOpen,
    blurb: "Roadmap, courses, lectures",
    width: 820,
    items: [
      { name: "Learning Roadmap", href: "/roadmap", description: "Follow your quantum learning journey", icon: Map },
      { name: "Courses", href: "/courses", description: "Browse courses and enroll", icon: GraduationCap },
      {
        name: "Quantum Lab Masterclass",
        href: "/masterclass",
        premium: true,
        description: "150 video lectures, beginner to advanced",
        icon: PlaySquare,
      },
      { name: "Your Topics", href: "/progress", description: "See what to study next", icon: Target },
      { name: "Classes", href: "/classes", description: "Join a class and see assignments", icon: GraduationCap },
      { name: "For Teachers", href: "/teachers", description: "Create classes and assign work", icon: GraduationCap },
      { name: "Projects", href: "/projects", description: "Submit work for feedback", icon: NotebookPen },
      { name: "Flashcards", href: "/flashcards", description: "Revise what you learned", icon: Layers },
      { name: "My Learning", href: "/dashboard", description: "Continue where you left off", icon: PlaySquare },
      { name: "AI Tutor", href: "/ai-tutor", description: "Get help while studying", icon: Brain },
      { name: "Certificates", href: "/certificates", description: "Earn, download and share your certificates", icon: Award },
    ],
  },
  {
    name: "Quantum Lab",
    icon: FlaskConical,
    blurb: "Build and simulate circuits",
    width: 640,
    items: [
      { name: "Circuit Builder", href: "/quantum-lab", description: "Build quantum circuits visually", icon: Blocks },
      { name: "Quantum Simulator", href: "/quantum-lab", description: "Execute and simulate circuits", icon: Cpu },
      {
        name: "Multi-SDK Execution",
        href: "/quantum-lab",
        description: "Work with Qiskit, Cirq, PennyLane and qBraid",
        icon: FlaskConical,
      },
      { name: "Quantum Tutor", href: "/ai-tutor", description: "Understand circuits and algorithms with AI", icon: Bot },
    ],
  },
  {
    name: "Coding",
    icon: Code2,
    blurb: "Write and run quantum code",
    width: 640,
    items: [
      { name: "Coding Playground", href: "/coding", description: "Write and execute quantum code", icon: TerminalSquare },
      { name: "Tutorials", href: "/coding/tutorials", description: "Learn quantum programming step by step", icon: BookOpen },
      { name: "Challenges", href: "/coding/challenges", description: "Practice with coding challenges", icon: Trophy },
      { name: "AI Coding Assistant", href: "/coding/assistant", description: "Get intelligent coding guidance", icon: Bot },
      { name: "Code History", href: "/coding/history", description: "View your previous code", icon: History },
    ],
  },
  {
    name: "Practice",
    icon: Target,
    blurb: "Questions, tests, results",
    width: 600,
    items: [
      { name: "Practice Questions", href: "/practice", description: "Test and strengthen your knowledge", icon: FileText },
      {
        name: "Assessments",
        href: "/practice/assessment",
        description: "Take structured quantum assessments",
        icon: ClipboardCheck,
      },
      {
        name: "My Results",
        href: "/practice/assessment/result",
        description: "Review your assessment performance",
        icon: Trophy,
      },
    ],
  },
];

export const standaloneNavigation: NavItem[] = [
  { name: "About", href: "/about", icon: Info },
  { name: "Resources", href: "/resources", icon: Library },
  { name: "Pricing", href: "/pricing", icon: BadgeIndianRupee },
  { name: "Quantum Computer", href: "/quantum-computer", icon: Atom, wideOnly: true },
  { name: "Help Center", href: "/help", icon: LifeBuoy },
];

export function isRouteActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function isGroupActive(pathname: string, group: NavGroup) {
  return group.items.some((item) => isRouteActive(pathname, item.href));
}

export function formatRelativeTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";

  const difference = Date.now() - date.getTime();
  if (difference < 0) return "Just now";

  const seconds = Math.floor(difference / 1000);
  if (seconds < 60) return "Just now";

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;

  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
