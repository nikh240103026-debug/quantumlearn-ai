import type { Metadata } from "next";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { ActivitySection } from "@/components/dashboard/ActivitySection";
import { ComingUp } from "@/components/dashboard/ComingUp";
import { CoursesSection } from "@/components/dashboard/CoursesSection";
import { DashboardReveal } from "@/components/dashboard/DashboardReveal";
import { InsightsSection } from "@/components/dashboard/InsightsSection";
import { LibrarySection } from "@/components/dashboard/LibrarySection";
import { SpotlightArea } from "@/components/dashboard/motion";
import { MembershipChip } from "@/components/premium/MembershipChip";
import PersonalizedLearningPath from "@/components/dashboard/PersonalizedLearningPath";
import { SectionNav } from "@/components/dashboard/SectionNav";
import { TodaySection } from "@/components/dashboard/TodaySection";
import { WeekReport } from "@/components/dashboard/WeekReport";
import { getAgeStatus, ageBlocks } from "@/lib/age-gate";
import { loadDashboard } from "@/lib/dashboard/load-dashboard";
import { isValidTimeZone, TIMEZONE_COOKIE } from "@/lib/local-date";
import { needsOnboarding } from "@/lib/onboarding";
import { createSupabaseServerClient } from "@/lib/supabase-server";

import "./dashboard.css";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Your learning progress, insights and what to do next.",
};

export default async function DashboardPage() {
  const supabase = await createSupabaseServerClient();

  // Learner's timezone for calendar days: set by the browser
  // (TimezoneCookie), else Vercel's IP-based guess, else UTC.
  const cookieTimeZone = decodeURIComponent((await cookies()).get(TIMEZONE_COOKIE)?.value ?? "");
  const headerTimeZone = (await headers()).get("x-vercel-ip-timezone") ?? "";
  const timeZone = isValidTimeZone(cookieTimeZone)
    ? cookieTimeZone
    : isValidTimeZone(headerTimeZone)
      ? headerTimeZone
      : "UTC";

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  if (ageBlocks(await getAgeStatus(user.id))) {
    redirect("/age-check");
  }

  if (needsOnboarding(user)) {
    redirect("/welcome");
  }

  const view = await loadDashboard(supabase, user, timeZone);
  const now = new Date();
  const profile = view.profile;

  // ----------------------------------------------------------- hero
  const userName =
    typeof user.user_metadata?.name === "string" && user.user_metadata.name.trim()
      ? user.user_metadata.name.trim()
      : "Learner";

  const profileName =
    typeof profile?.full_name === "string" && profile.full_name.trim() ? profile.full_name.trim() : userName;

  const profileRole =
    typeof profile?.role === "string"
      ? profile.role.replaceAll("_", " ").replace(/\b\w/g, (letter: string) => letter.toUpperCase())
      : "Learner";

  const learningLevel =
    typeof profile?.learning_level === "string"
      ? profile.learning_level
      : typeof profile?.quantum_experience === "string"
        ? profile.quantum_experience
        : "beginner";

  const formattedLearningLevel = learningLevel.replace(/\b\w/g, (letter: string) => letter.toUpperCase());

  const profileInitials = profileName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part: string) => part[0])
    .join("")
    .toUpperCase();

  const currentStreak = view.streak.current;
  const longestStreak = view.streak.longest;
  const completedLessons = view.lessonsDone;
  const practiceAttempts = view.trend.attempts;
  const practiceQuestionsAnswered = view.trend.questions;
  const earnedAchievements = view.achievements.filter((item) => item.earned).length;

  // ------------------------------------------------------- sections
  const pressing = view.alerts.filter((alert) => alert.tone === "urgent" || alert.tone === "attention").length;
  const dateLabel = now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone });

  return (
    <main className="min-h-screen bg-[#05070d] pb-28 text-white">
      <section className="relative overflow-hidden bg-[#090c11] text-white">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute left-[10%] top-[15%] h-72 w-72 rounded-full bg-blue-500/10 blur-3xl" />

          <div className="absolute bottom-[5%] right-[8%] h-80 w-80 rounded-full bg-indigo-500/10 blur-3xl" />

          <div
            className="absolute inset-0 opacity-[0.055]"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.6) 1px, transparent 1px)",
              backgroundSize: "72px 72px",
            }}
          />
        </div>

        <div className="relative mx-auto max-w-[1600px] px-6 py-16 sm:px-10 lg:px-16 lg:py-20">
          <DashboardReveal>
            <div className="grid gap-14 lg:grid-cols-[minmax(0,1fr)_520px] lg:items-center">

              {/* =================================================
                  LEFT — DASHBOARD INTRO
              ================================================= */}

              <div>
                <div className="mb-7 flex items-center gap-3">
                  <span className="h-px w-10 bg-blue-500" />

                  <p className="text-xs font-semibold uppercase tracking-[0.22em] text-blue-400">
                    Learning dashboard
                  </p>
                  <MembershipChip />
                </div>

                <h1 className="max-w-4xl text-5xl font-medium leading-[0.96] tracking-[-0.055em] sm:text-6xl lg:text-7xl">
                  Welcome back, {profileName}.
                  <span className="block text-white/40">
                    Keep building your quantum understanding.
                  </span>
                </h1>

                <p className="mt-8 max-w-2xl text-base leading-7 text-white/55 sm:text-lg">
                  Your learning progress, practice performance,
                  experimentation, and personalized recommendations
                  are connected here in one place.
                </p>
              </div>

              {/* =================================================
                  RIGHT — GITHUB-STYLE PROFILE
              ================================================= */}

              <div className="w-full">
                {/* PROFILE HEADER */}

                <div className="flex items-start gap-5">
                  {profile?.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt={`${profileName} profile`}
                      className="h-20 w-20 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-blue-600 text-2xl font-semibold text-white">
                      {profileInitials || "QL"}
                    </div>
                  )}

                  <div className="min-w-0 pt-1">
                    <h2 className="truncate text-2xl font-medium tracking-[-0.03em]">
                      {profileName}
                    </h2>

                    <p className="mt-1 text-sm text-white/55">
                      {profileRole}
                    </p>

                    <p className="mt-1 truncate text-xs text-white/35">
                      {user.email}
                    </p>
                  </div>
                </div>

                {/* BIO */}

                {profile?.bio && (
                  <p className="mt-5 max-w-lg text-sm leading-6 text-white/55">
                    {profile.bio}
                  </p>
                )}

                {/* EDUCATION / PROFILE INFO */}

                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-white/45">
                  {profile?.branch && (
                    <span>
                      {profile.branch}
                    </span>
                  )}

                  {profile?.institute && (
                    <span>
                      {profile.institute}
                    </span>
                  )}

                  {formattedLearningLevel && (
                    <span>
                      {formattedLearningLevel}
                    </span>
                  )}
                </div>

                {/* =================================================
                    PROFILE STATISTICS
                ================================================= */}

                <div className="mt-8 grid grid-cols-4 gap-5">
                  <ProfileStat
                    value={`${view.mastery.overall}%`}
                    label="Mastery"
                  />

                  <ProfileStat
                    value={String(currentStreak)}
                    label="Day streak"
                  />

                  <ProfileStat
                    value={String(completedLessons)}
                    label="Lessons"
                  />

                  <ProfileStat
                    value={String(practiceAttempts)}
                    label="Practice sessions"
                  />
                </div>

                {/* SECONDARY STATS */}

                <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-white/40">
                  <span>
                    🔥 Longest streak: {longestStreak} day
                    {longestStreak === 1 ? "" : "s"}
                  </span>

                  <span>
                    {practiceQuestionsAnswered} practice questions answered (all time)
                  </span>

                  <span>
                    {earnedAchievements} of {view.achievements.length} achievements
                  </span>
                </div>

                {/* ACTIONS */}

                <div className="mt-7 flex items-center gap-4 text-sm">
                  <Link
                    href="/settings"
                    className="font-semibold text-white transition-colors hover:text-blue-400"
                  >
                    View profile
                  </Link>

                  <span className="text-white/20">
                    /
                  </span>

                  <Link
                    href="/"
                    className="font-semibold text-white/55 transition-colors hover:text-white"
                  >
                    Back to home
                  </Link>
                </div>
              </div>
            </div>
          </DashboardReveal>
        </div>
      </section>

      <SectionNav
        sections={[
          { id: "today", label: "Today", badge: pressing },
          { id: "progress", label: "This week" },
          { id: "insights", label: "Insights" },
          { id: "courses", label: "Courses" },
          { id: "schedule", label: "Coming up" },
          { id: "coach", label: "AI coach" },
          { id: "activity", label: "Activity" },
          { id: "library", label: "Your space", badge: view.unreadCount },
        ]}
      />

      <SpotlightArea className="mx-auto mt-8 max-w-[1500px] space-y-24 px-4 sm:px-6 lg:px-10">
        <TodaySection
          focus={view.focus}
          alerts={view.alerts}
          streak={view.streak}
          todayMinutes={view.rhythm.todayMinutes}
          dailyGoal={view.preferences.daily_goal_minutes}
          dateLabel={dateLabel}
        />

        <WeekReport metrics={view.weeks} days={view.rhythm.weeks.flat()} />

        <InsightsSection
          rhythm={view.rhythm}
          todayKey={view.todayKey}
          mastery={view.mastery}
          trend={view.trend}
          strong={view.topics.strong}
          review={view.topics.review}
          scoredTopics={view.topics.all}
          coding={view.coding}
          lab={view.lab}
        />

        <CoursesSection
          courses={view.courses}
          focus={view.focus}
          curriculumProgress={view.curriculum.progress}
          recommended={view.curriculum.recommended}
          showCompleted={view.preferences.show_completed_lessons}
        />

        <ComingUp
          sessions={view.sessions}
          assignments={view.assignments}
          flashcards={view.flashcards}
          leaderboard={view.leaderboard}
          now={now}
          todayKey={view.todayKey}
          timeZone={timeZone}
        />

        <PersonalizedLearningPath />

        <ActivitySection
          feed={view.feed}
          achievements={view.achievements}
          next={view.nextAchievement}
          now={now}
          timeZone={timeZone}
        />

        <LibrarySection
          notifications={view.notifications}
          unreadCount={view.unreadCount}
          saved={view.saved}
          circuits={view.circuits}
          now={now}
          timeZone={timeZone}
        />
      </SpotlightArea>
    </main>
  );
}

function ProfileStat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="text-2xl font-medium tracking-[-0.04em] text-white">{value}</p>

      <p className="mt-1 text-[10px] uppercase tracking-[0.16em] text-white/35">{label}</p>
    </div>
  );
}
