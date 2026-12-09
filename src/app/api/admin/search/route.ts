import { displayName } from "@/components/admin/users/types";
import { UUID, withAdmin } from "@/lib/api-route";

export const dynamic = "force-dynamic";

/*
 * GET /api/admin/search?q=
 * One search box for the admin app: people (name, username, email or
 * id), courses, lessons, support requests, certificates, community
 * questions, colleges and practice questions. Up to 6 of each.
 */

type Hit = { kind: string; id: string; title: string; subtitle: string | null };

const LIMIT = 6;

export async function GET(request: Request) {
  return withAdmin("ADMIN_SEARCH", async ({ adminSupabase: db }) => {
    const raw = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 100);
    if (raw.length < 2) return { query: raw, groups: [] };
    const q = raw.replace(/[%_,()*\\:"]/g, " ").trim();
    const like = `%${q}%`;
    const isId = UUID.test(raw);

    // Settled one by one: a table that doesn't exist only empties its group.
    const run = async <T,>(promise: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> => {
      try {
        const { data, error } = await promise;
        return error ? [] : data ?? [];
      } catch {
        return [];
      }
    };

    const emailMatches = async (): Promise<Hit[]> => {
      if (!raw.includes("@") && !/^[a-z0-9._-]{4,}$/i.test(raw)) return [];
      const hits: Hit[] = [];
      const needle = raw.toLowerCase();
      for (let page = 1; page <= 20 && hits.length < LIMIT; page++) {
        const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
        if (error) break;
        for (const u of data.users) {
          if (u.email?.toLowerCase().includes(needle)) hits.push({ kind: "user", id: u.id, title: u.email, subtitle: "Email match" });
          if (hits.length >= LIMIT) break;
        }
        if (data.users.length < 1000) break;
      }
      return hits;
    };

    type P = { id: string; full_name: string | null; username: string | null; role: string | null };
    const [people, byEmail, courses, lessons, tickets, certificates, questions, orgs, practice] = await Promise.all([
      run<P>(
        isId
          ? db.from("profiles").select("id, full_name, username, role").eq("id", raw).limit(1)
          : db.from("profiles").select("id, full_name, username, role").or(`full_name.ilike.${like},username.ilike.${like}`).limit(LIMIT),
      ),
      isId ? Promise.resolve([]) : emailMatches(),
      run<{ id: string; title: string; is_published: boolean | null }>(
        isId ? db.from("courses").select("id, title, is_published").eq("id", raw) : db.from("courses").select("id, title, is_published").ilike("title", like).limit(LIMIT),
      ),
      run<{ id: string; title: string; slug: string | null; is_published: boolean | null }>(
        isId ? db.from("lessons").select("id, title, slug, is_published").eq("id", raw) : db.from("lessons").select("id, title, slug, is_published").ilike("title", like).limit(LIMIT),
      ),
      run<{ id: string; subject: string; status: string }>(
        isId ? db.from("support_tickets").select("id, subject, status").eq("id", raw) : db.from("support_tickets").select("id, subject, status").ilike("subject", like).limit(LIMIT),
      ),
      run<{ id: string; certificate_number: string | null; recipient_name: string | null; title: string | null }>(
        db.from("certificates").select("id, certificate_number, recipient_name, title").or(`certificate_number.ilike.${like},recipient_name.ilike.${like}`).limit(LIMIT),
      ),
      run<{ id: string; title: string | null; status: string | null }>(
        db.from("community_questions").select("id, title, status").ilike("title", like).limit(LIMIT),
      ),
      run<{ id: string; name: string }>(db.from("organizations").select("id, name").ilike("name", like).limit(LIMIT)),
      run<{ id: string; question: string; chapter_title: string | null }>(
        db.from("practice_questions").select("id, question, chapter_title").ilike("question", like).limit(LIMIT),
      ),
    ]);

    const users: Hit[] = people.map((p) => ({ kind: "user", id: p.id, title: displayName(p), subtitle: p.role }));
    for (const hit of byEmail) if (!users.some((u) => u.id === hit.id) && users.length < LIMIT * 2) users.push(hit);

    const groups = [
      { key: "users", label: "People", hits: users },
      { key: "support", label: "Support requests", hits: tickets.map((t) => ({ kind: "support", id: t.id, title: t.subject, subtitle: t.status })) },
      { key: "courses", label: "Courses", hits: courses.map((c) => ({ kind: "course", id: c.id, title: c.title, subtitle: c.is_published ? "Published" : "Draft" })) },
      { key: "lessons", label: "Lessons", hits: lessons.map((l) => ({ kind: "lesson", id: l.id, title: l.title, subtitle: l.is_published ? "Published" : "Draft" })) },
      {
        key: "certificates",
        label: "Certificates",
        hits: certificates.map((c) => ({ kind: "certificate", id: c.id, title: c.recipient_name ?? c.certificate_number ?? "Certificate", subtitle: [c.certificate_number, c.title].filter(Boolean).join(" · ") || null })),
      },
      { key: "community", label: "Community questions", hits: questions.map((c) => ({ kind: "communityQuestion", id: c.id, title: c.title ?? "Untitled", subtitle: c.status })) },
      { key: "organizations", label: "Colleges", hits: orgs.map((o) => ({ kind: "organization", id: o.id, title: o.name, subtitle: null })) },
      { key: "practice", label: "Practice questions", hits: practice.map((p) => ({ kind: "practiceQuestion", id: p.id, title: p.question.slice(0, 120), subtitle: p.chapter_title })) },
    ].filter((g) => g.hits.length);

    return { query: raw, groups };
  });
}
