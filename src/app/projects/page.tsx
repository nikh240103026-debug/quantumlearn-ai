"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";

import { card, Empty, input, PlainPage, primary, Problem, secondary } from "@/components/ui/Plain";
import { useApi } from "@/components/ui/useApi";

type Project = {
  id: string;
  course_id: string;
  title: string;
  url: string;
  description: string;
  status: "submitted" | "approved" | "changes";
  feedback: string | null;
  learner?: string;
};
type Mine = { canReview: boolean; courses: { id: string; title: string }[]; projects: Project[] };
type Change = (url: string, method: string, body?: unknown) => Promise<boolean>;

const STATUS = { submitted: "Waiting for review", approved: "Approved", changes: "Changes needed" };

export default function ProjectsPage() {
  const { data, problem, busy, change } = useApi<Mine>("/api/projects");

  return (
    <PlainPage title="Projects" intro="Build something with what you learned and get feedback from a teacher.">
      <Problem>{problem}</Problem>
      {!data && !problem && <p className="text-sm text-white/60">Loading…</p>}
      {data?.courses.length === 0 && <Empty>No courses yet.</Empty>}
      {data?.courses.map((course) => {
        const project = data.projects.find((item) => item.course_id === course.id);
        return (
          <section key={course.id} className={card}>
            <h2 className="text-lg font-semibold">{course.title}</h2>
            {project && <p className="mt-1 text-sm text-blue-300">{STATUS[project.status]}</p>}
            {project?.feedback && <p className="mt-3 whitespace-pre-wrap break-words rounded-xl bg-white/[.05] p-4 text-sm text-white/75">{project.feedback}</p>}
            {project?.status === "approved" ? (
              <ProjectLink project={project} />
            ) : (
              <ProjectForm key={project?.id ?? "new"} courseId={course.id} project={project} busy={busy} change={change} />
            )}
          </section>
        );
      })}
      {data?.canReview && <ReviewQueue />}
    </PlainPage>
  );
}

function ProjectLink({ project }: { project: Project }) {
  return (
    <a href={project.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-3 inline-flex items-center gap-2 break-all text-sm text-blue-300 hover:text-blue-200">
      {project.title} <ExternalLink size={14} className="shrink-0" />
    </a>
  );
}

function ProjectForm({ courseId, project, busy, change }: { courseId: string; project?: Project; busy: boolean; change: Change }) {
  const [title, setTitle] = useState(project?.title ?? "");
  const [url, setUrl] = useState(project?.url ?? "");
  const [description, setDescription] = useState(project?.description ?? "");

  return (
    <form
      className="mt-4 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void change("/api/projects", "POST", { courseId, title, url, description });
      }}
    >
      <input aria-label="Project title" className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Project title" maxLength={160} required />
      <input aria-label="Project link" type="url" className={input} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Link to your work, such as a GitHub repository" maxLength={500} required />
      <textarea aria-label="Project description" className={`${input} min-h-28`} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What did you build, and how does it work?" maxLength={3000} required />
      <button className={primary} disabled={busy}>{project ? "Submit again" : "Submit project"}</button>
    </form>
  );
}

function ReviewQueue() {
  const { data, problem, busy, change } = useApi<{ projects: Project[] }>("/api/projects?review=1");

  return (
    <section>
      <h2 className="mb-4 text-xl font-semibold">Waiting for your review</h2>
      <Problem>{problem}</Problem>
      {data?.projects.length === 0 && <Empty>Nothing to review.</Empty>}
      <div className="space-y-4">
        {data?.projects.map((project) => <ReviewCard key={project.id} project={project} busy={busy} change={change} />)}
      </div>
    </section>
  );
}

function ReviewCard({ project, busy, change }: { project: Project; busy: boolean; change: Change }) {
  const [feedback, setFeedback] = useState("");
  const send = (status: string) => void change("/api/projects", "PATCH", { id: project.id, status, feedback });

  return (
    <div className={card}>
      <p className="text-xs text-white/60">{project.learner}</p>
      <ProjectLink project={project} />
      <p className="mt-3 whitespace-pre-wrap break-words text-sm text-white/75">{project.description}</p>
      <textarea aria-label="Feedback" className={`${input} mt-4 min-h-24`} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Feedback for the learner" maxLength={3000} />
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" className={primary} disabled={busy || !feedback.trim()} onClick={() => send("approved")}>Approve</button>
        <button type="button" className={secondary} disabled={busy || !feedback.trim()} onClick={() => send("changes")}>Ask for changes</button>
      </div>
    </div>
  );
}
