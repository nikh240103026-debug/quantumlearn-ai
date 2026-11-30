"use client";

import { ReportAiReply } from "@/components/ai/ReportAiReply";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

import { LESSON_OPENED_EVENT } from "@/components/learning/LessonCompleteButton";
import { callApi } from "@/components/ui/useApi";
import { LANGUAGES } from "@/lib/languages";

type Part = { body: string; part: number; parts: number };

export function LessonTranslation({ slug, lessonId }: { slug: string; lessonId: string }) {
  const [language, setLanguage] = useState("");
  const [bodies, setBodies] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState("");
  // Changes when the language does, so a late reply for the old one is ignored.
  const run = useRef(0);

  useEffect(
    () => () => {
      run.current++;
    },
    [],
  );

  async function load(code: string, from: string[]) {
    const id = ++run.current;
    const list = [...from];
    setLoading(true);
    setProblem("");
    try {
      let parts = list.length + 1;
      while (list.length < parts) {
        const next = await callApi<Part>(`/api/lessons/${encodeURIComponent(slug)}/translation?language=${code}&part=${list.length}`);
        if (run.current !== id) return;
        list.push(next.body);
        parts = next.parts;
        setBodies([...list]);
        setTotal(parts);
      }
    } catch (error) {
      if (run.current === id) setProblem(error instanceof Error ? error.message : "The translation stopped.");
    } finally {
      if (run.current === id) setLoading(false);
    }
  }

  function choose(code: string) {
    run.current++;
    setLanguage(code);
    setBodies([]);
    setTotal(0);
    setProblem("");
    setLoading(false);
    if (!code) return;
    // Reading the translation counts as opening the lesson.
    window.dispatchEvent(new CustomEvent(LESSON_OPENED_EVENT, { detail: { lessonId } }));
    void load(code, []);
  }

  return (
    <section className="mb-10 max-w-5xl">
      <label className="flex flex-wrap items-center gap-3 text-sm font-semibold text-[#111318]/80">
        Read in
        <select value={language} onChange={(event) => choose(event.target.value)} className="rounded-lg bg-white px-3 py-2 text-sm text-[#111318] outline-none focus:bg-blue-50">
          <option value="">English</option>
          {LANGUAGES.map((item) => <option key={item.code} value={item.code}>{item.label}</option>)}
        </select>
      </label>

      {language && (
        <div className="mt-5 rounded-2xl bg-white p-6 sm:p-8">
          <p className="rounded-xl bg-amber-100 p-4 text-sm leading-6 text-amber-950">
            Translated by AI and may contain mistakes. The English lesson below is the official version.
          </p>
          <div lang={language} className="lesson-content mt-6 max-w-none space-y-4 overflow-x-auto text-[16px] leading-8 text-[#111318]/85 [&_h1]:text-3xl [&_h1]:font-bold [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:text-xl [&_h3]:font-bold [&_li]:ml-5 [&_ol]:list-decimal [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-[#090c11] [&_pre]:p-4 [&_pre]:text-slate-100 [&_ul]:list-disc">
            {bodies.map((body, index) => (
              <ReactMarkdown key={index} remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>{body}</ReactMarkdown>
            ))}
          </div>
          {bodies.length > 0 && <ReportAiReply content={bodies[bodies.length - 1]} page="AI translation" />}
          {loading && <p role="status" className="mt-5 text-sm text-[#111318]/75">Translating{total ? ` (${bodies.length} of ${total} sections)` : ""}…</p>}
          {problem && (
            <p role="alert" className="mt-5 text-sm text-red-700">
              {problem}{" "}
              <button type="button" className="font-semibold underline" onClick={() => void load(language, bodies)}>Continue</button>
            </p>
          )}
        </div>
      )}
    </section>
  );
}
