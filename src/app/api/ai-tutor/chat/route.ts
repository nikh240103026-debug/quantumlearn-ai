import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { buildSystemInstruction, type TutorLesson } from "@/lib/tutor-prompt";
import { chatTitleFrom, isPlaceholderTitle, lessonExcerpt, lessonSlugOf } from "@/lib/tutor-context";
import {
  aiPreferencesInstruction,
  getAiTutorPreferences,
} from "@/lib/user-preferences";
import {
  AI_MAX_OUTPUT_TOKENS,
  enforceAiRateLimit,
  markIfTruncated,
  sanitizeAiContext,
} from "@/lib/ai-guards";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL =
  process.env.GEMINI_TUTOR_MODEL ?? "gemini-3.5-flash-lite";

/*
 * ============================================================
 * GEMINI TIMEOUT / RETRY CONFIGURATION
 * ============================================================
 *
 * The rest of the route is intentionally unchanged.
 */

const GEMINI_TIMEOUT_MS = 60_000;
const GEMINI_MAX_RETRIES = 3;
const GEMINI_INITIAL_RETRY_DELAY_MS = 1_500;
const GEMINI_MAX_RETRY_DELAY_MS = 8_000;

type ChatRequestBody = {
  conversationId?: string;
  message?: string;
  contextType?: string | null;
  context?: Record<string, unknown>;
};

type GeminiPart = {
  text: string;
};

type GeminiContent = {
  role?: "user" | "model";
  parts: GeminiPart[];
};

type GeminiResponse = {
  candidates?: Array<{
    content?: {
      parts?: GeminiPart[];
    };
    finishReason?: string;
  }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
};

function cleanMessage(value: unknown): string {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim();
}

// Objects only, and size-capped: context is re-sent to the model on
// every message, so oversized context multiplies token cost.
function normalizeContext(
  value: unknown,
): Record<string, unknown> {
  return sanitizeAiContext(value);
}


/*
 * ============================================================
 * GEMINI HELPERS
 * ============================================================
 */

function getErrorStatus(error: unknown): number | null {
  if (
    typeof error === "object" &&
    error !== null &&
    "status" in error
  ) {
    const status = Number(
      (error as { status?: unknown }).status,
    );

    if (Number.isFinite(status)) {
      return status;
    }
  }

  return null;
}

function isRetryableGeminiStatus(status: number): boolean {
  return (
    status === 408 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  );
}

function calculateRetryDelay(
  attempt: number,
): number {
  const exponentialDelay = Math.min(
    GEMINI_INITIAL_RETRY_DELAY_MS *
      Math.pow(2, attempt),
    GEMINI_MAX_RETRY_DELAY_MS,
  );

  /*
   * Small jitter prevents several simultaneous requests
   * from retrying at exactly the same time.
   */
  const jitter = Math.floor(
    Math.random() * 500,
  );

  return exponentialDelay + jitter;
}

async function sleep(
  milliseconds: number,
): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

async function callGemini(
  contents: GeminiContent[],
  systemInstruction: string,
) {
  if (!GEMINI_API_KEY) {
    const error = new Error(
      "GEMINI_API_KEY is not configured on the server.",
    );

    (
      error as Error & {
        status?: number;
      }
    ).status = 500;

    throw error;
  }

  /*
   * IMPORTANT:
   *
   * Keep this URL as a normal URL string.
   * Do NOT use Markdown-link syntax inside it.
   */
  const endpoint =
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;

  let lastError: unknown = null;

  for (
    let attempt = 0;
    attempt <= GEMINI_MAX_RETRIES;
    attempt++
  ) {
    const controller = new AbortController();

    let timeoutTriggered = false;

    const timeout = setTimeout(() => {
      timeoutTriggered = true;
      controller.abort();
    }, GEMINI_TIMEOUT_MS);

    try {
      if (attempt > 0) {
        console.log(
          `Gemini Tutor retry attempt ${attempt}/${GEMINI_MAX_RETRIES}`,
        );
      }

      const response = await fetch(endpoint, {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: systemInstruction,
              },
            ],
          },

          contents,

          generationConfig: {
            temperature: 0.35,
            topP: 0.9,
            maxOutputTokens: AI_MAX_OUTPUT_TOKENS,
          },
        }),

        cache: "no-store",

        signal: controller.signal,
      });

      clearTimeout(timeout);

      /*
       * Read the response body safely.
       */
      const responseText = await response.text();

      let data: GeminiResponse = {};

      if (responseText.trim()) {
        try {
          data = JSON.parse(
            responseText,
          ) as GeminiResponse;
        } catch {
          /*
           * Keep data empty if Gemini returned a
           * non-JSON response.
           */
          data = {};
        }
      }

      /*
       * ======================================================
       * GEMINI ERROR
       * ======================================================
       */

      if (!response.ok) {
        const status = response.status;

        const message =
          data.error?.message ??
          `Gemini request failed with status ${status}.`;

        const error = new Error(message);

        (
          error as Error & {
            status?: number;
          }
        ).status = status;

        lastError = error;

        /*
         * Retry only transient errors.
         *
         * Do NOT retry:
         * 400
         * 401
         * 403
         * 404
         * etc.
         */
        if (
          isRetryableGeminiStatus(status) &&
          attempt < GEMINI_MAX_RETRIES
        ) {
          const retryAfterHeader =
            response.headers.get(
              "retry-after",
            );

          let delay =
            calculateRetryDelay(attempt);

          if (retryAfterHeader) {
            const retryAfterSeconds =
              Number(retryAfterHeader);

            if (
              Number.isFinite(
                retryAfterSeconds,
              ) &&
              retryAfterSeconds >= 0
            ) {
              delay = Math.min(
                retryAfterSeconds * 1000,
                GEMINI_MAX_RETRY_DELAY_MS,
              );
            }
          }

          console.warn(
            `Gemini Tutor returned ${status}. Retrying in ${delay}ms.`,
          );

          await sleep(delay);

          continue;
        }

        throw error;
      }

      /*
       * ======================================================
       * EXTRACT GEMINI RESPONSE
       * ======================================================
       */

      const text =
        data.candidates?.[0]?.content?.parts
          ?.map((part) => part.text)
          .filter(Boolean)
          .join("\n")
          .trim() ?? "";

      if (!text) {
        const error = new Error(
          "Gemini returned an empty response.",
        );

        /*
         * Treat an empty response as transient only if
         * we still have retries available.
         */
        lastError = error;

        if (
          attempt < GEMINI_MAX_RETRIES
        ) {
          const delay =
            calculateRetryDelay(attempt);

          console.warn(
            `Gemini Tutor returned an empty response. Retrying in ${delay}ms.`,
          );

          await sleep(delay);

          continue;
        }

        (
          error as Error & {
            status?: number;
          }
        ).status = 502;

        throw error;
      }

      /*
       * SUCCESS
       */
      return {
        text: markIfTruncated(
          text,
          data.candidates?.[0]?.finishReason,
        ),

        tokensUsed:
          data.usageMetadata
            ?.totalTokenCount ?? null,
      };
    } catch (error) {
      clearTimeout(timeout);

      /*
       * ======================================================
       * TIMEOUT
       * ======================================================
       */

      if (
        timeoutTriggered ||
        (error instanceof DOMException &&
          error.name === "AbortError")
      ) {
        const timeoutError = new Error(
          "Gemini Tutor timed out while generating a response. Please try again.",
        );

        (
          timeoutError as Error & {
            status?: number;
          }
        ).status = 504;

        lastError = timeoutError;

        /*
         * A timeout is transient, so retry it.
         */
        if (
          attempt < GEMINI_MAX_RETRIES
        ) {
          const delay =
            calculateRetryDelay(attempt);

          console.warn(
            `Gemini Tutor timed out. Retrying in ${delay}ms.`,
          );

          await sleep(delay);

          continue;
        }

        throw timeoutError;
      }

      /*
       * ======================================================
       * NETWORK / FETCH ERRORS
       * ======================================================
       */

      const status =
        getErrorStatus(error);

      /*
       * If the error already has a Gemini HTTP status,
       * retry only when it is transient.
       */
      if (
        status !== null &&
        isRetryableGeminiStatus(status) &&
        attempt < GEMINI_MAX_RETRIES
      ) {
        lastError = error;

        const delay =
          calculateRetryDelay(attempt);

        console.warn(
          `Gemini Tutor request failed with status ${status}. Retrying in ${delay}ms.`,
        );

        await sleep(delay);

        continue;
      }

      /*
       * Fetch/network errors generally do not have a
       * numeric HTTP status. Retry those as transient
       * connection failures.
       */
      if (
        status === null &&
        attempt < GEMINI_MAX_RETRIES
      ) {
        lastError = error;

        const delay =
          calculateRetryDelay(attempt);

        console.warn(
          `Gemini Tutor network error. Retrying in ${delay}ms.`,
        );

        await sleep(delay);

        continue;
      }

      throw error;
    }
  }

  /*
   * This should only be reached if every retry was exhausted.
   */
  if (lastError instanceof Error) {
    throw lastError;
  }

  const fallbackError = new Error(
    "Gemini Tutor could not generate a response.",
  );

  (
    fallbackError as Error & {
      status?: number;
    }
  ).status = 503;

  throw fallbackError;
}

function getGeminiHistory(
  messages: Array<{
    role: string;
    content: string;
  }>,
): GeminiContent[] {
  return messages
    .filter(
      (message) =>
        message.role === "user" ||
        message.role === "assistant",
    )
    .slice(-20)
    .map((message) => ({
      role:
        message.role === "assistant"
          ? "model"
          : "user",
      parts: [
        {
          text: message.content,
        },
      ],
    }));
}

/**
 * The lesson the chat was opened from, so the tutor really has it. Read
 * with the learner's own client: RLS hides lessons they can't open.
 */
async function tutorLesson(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  slug: string | null,
): Promise<TutorLesson | null> {
  if (!slug) return null;
  try {
    const { data, error } = await supabase
      .from("lessons")
      .select("title, slug, description, content")
      .eq("slug", slug)
      .eq("is_published", true)
      .maybeSingle();
    if (error || !data) return null;
    return {
      title: String(data.title),
      slug: String(data.slug),
      description: typeof data.description === "string" ? data.description : null,
      excerpt: lessonExcerpt(typeof data.content === "string" ? data.content : ""),
    };
  } catch {
    return null;
  }
}

/** The learner's real lesson progress, so recommendations name real next steps. */
async function learnerProgress(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
): Promise<string> {
  try {
    const [lessons, done] = await Promise.all([
      supabase.from("lessons").select("id, slug, title, order_index").eq("is_published", true).order("order_index"),
      supabase.from("user_progress").select("lesson_id").eq("user_id", userId).eq("completed", true),
    ]);
    if (lessons.error || done.error || !lessons.data?.length) return "";
    const finished = new Set((done.data ?? []).map((row) => String(row.lesson_id)));
    const next = lessons.data.find((lesson) => !finished.has(String(lesson.id)));
    return [
      `Completed ${lessons.data.filter((lesson) => finished.has(String(lesson.id))).length} of ${lessons.data.length} lessons.`,
      ...lessons.data.map((lesson) => `- ${finished.has(String(lesson.id)) ? "done" : "not done"}: ${lesson.title} (/learn/${lesson.slug})`),
      next ? `Next lesson: ${next.title} (/learn/${next.slug}).` : "All lessons are complete.",
    ].join("\n");
  } catch {
    return "";
  }
}

export async function POST(
  request: NextRequest,
) {
  try {
    const supabase =
      await createSupabaseServerClient();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json(
        {
          error:
            "You must be logged in to use AI Tutor.",
        },
        { status: 401 },
      );
    }

    const rateLimited = await enforceAiRateLimit(
      supabase,
      user.id,
      "tutor_chat",
    );

    if (rateLimited) {
      return rateLimited;
    }

    let body: ChatRequestBody;

    try {
      body = (await request.json()) as ChatRequestBody;
    } catch {
      return NextResponse.json(
        {
          error: "Invalid request body.",
        },
        { status: 400 },
      );
    }

    const message = cleanMessage(body.message);

    if (!message) {
      return NextResponse.json(
        {
          error:
            "Please enter a message before sending.",
        },
        { status: 400 },
      );
    }

    if (message.length > 8000) {
      return NextResponse.json(
        {
          error:
            "Your message is too long. Please keep it under 8000 characters.",
        },
        { status: 400 },
      );
    }

    const requestedContextType =
      typeof body.contextType === "string"
        ? body.contextType.trim().slice(0, 100)
        : null;

    const requestedContext =
      normalizeContext(body.context);

    let conversationId =
      typeof body.conversationId === "string" &&
      body.conversationId.trim().length > 0
        ? body.conversationId.trim()
        : null;

    let conversation:
      | {
          id: string;
          title: string;
          context_type: string | null;
          context: Record<string, unknown>;
        }
      | null = null;

    if (conversationId) {
      const { data, error } = await supabase
        .from("ai_conversations")
        .select(
          `
            id,
            title,
            context_type,
            context
          `,
        )
        .eq("id", conversationId)
        .eq("user_id", user.id)
        .eq("is_archived", false)
        .single();

      if (error || !data) {
        return NextResponse.json(
          {
            error:
              "The requested conversation was not found.",
          },
          { status: 404 },
        );
      }

      conversation = {
        id: data.id,
        title: data.title,
        context_type: data.context_type,
        context:
          normalizeContext(data.context),
      };
    } else {
      const initialTitle =
        chatTitleFrom(message);

      const { data, error } = await supabase
        .from("ai_conversations")
        .insert({
          user_id: user.id,
          title: initialTitle,
          context_type: requestedContextType,
          context: requestedContext,
        })
        .select(
          `
            id,
            title,
            context_type,
            context
          `,
        )
        .single();

      if (error || !data) {
        console.error(
          "AI conversation creation error:",
          error,
        );

        return NextResponse.json(
          {
            error:
              "Unable to create the AI Tutor conversation.",
            details:
              process.env.NODE_ENV ===
              "development"
                ? error?.message
                : undefined,
          },
          { status: 500 },
        );
      }

      conversationId = data.id;

      conversation = {
        id: data.id,
        title: data.title,
        context_type: data.context_type,
        context:
          normalizeContext(data.context),
      };
    }

    if (!conversationId || !conversation) {
      return NextResponse.json(
        {
          error:
            "Unable to establish an AI Tutor conversation.",
        },
        { status: 500 },
      );
    }

    const mergedContext = {
      ...conversation.context,
      ...requestedContext,
    };

    if (
      requestedContextType &&
      requestedContextType !==
        conversation.context_type
    ) {
      const { error: contextUpdateError } =
        await supabase
          .from("ai_conversations")
          .update({
            context_type: requestedContextType,
            context: mergedContext,
            updated_at:
              new Date().toISOString(),
          })
          .eq("id", conversationId)
          .eq("user_id", user.id);

      if (contextUpdateError) {
        console.warn(
          "Unable to update conversation context:",
          contextUpdateError,
        );
      }

      conversation.context_type =
        requestedContextType;
      conversation.context = mergedContext;
    }

    // Chats made with a placeholder name (the phone app creates them
    // first) are named after their first question, like web chats.
    if (isPlaceholderTitle(conversation.title)) {
      const title = chatTitleFrom(message);
      const { error: titleError } = await supabase
        .from("ai_conversations")
        .update({ title })
        .eq("id", conversationId)
        .eq("user_id", user.id);

      if (titleError) {
        console.warn("Unable to name AI conversation:", titleError);
      } else {
        conversation.title = title;
      }
    }

    const {
      data: previousMessages,
      error: historyError,
    } = await supabase
      .from("ai_messages")
      .select(
        `
          role,
          content
        `,
      )
      .eq("conversation_id", conversationId)
      .eq("user_id", user.id)
      .order("created_at", {
        ascending: false,
      })
      .limit(20);

    if (historyError) {
      console.error(
        "AI message history error:",
        historyError,
      );

      return NextResponse.json(
        {
          error:
            "Unable to load the conversation history.",
        },
        { status: 500 },
      );
    }

    const history = [...(previousMessages ?? [])]
      .reverse()
      .map((item) => ({
        role: item.role,
        content: item.content,
      }));

    const userMessage = {
      role: "user" as const,
      content: message,
    };

    const geminiContents = [
      ...getGeminiHistory(history),
      {
        role: "user" as const,
        parts: [
          {
            text: message,
          },
        ],
      },
    ];

    // Settings > AI Tutor (response style, follow-up suggestions).
    const systemInstruction =
      buildSystemInstruction(
        conversation.context_type,
        conversation.context,
        await learnerProgress(supabase, user.id),
        await tutorLesson(supabase, lessonSlugOf(conversation.context)),
      ) +
      "\n\n" +
      aiPreferencesInstruction(
        await getAiTutorPreferences(supabase, user.id),
      );

    const {
      data: savedUserMessage,
      error: userMessageError,
    } = await supabase
      .from("ai_messages")
      .insert({
        conversation_id: conversationId,
        user_id: user.id,
        role: "user",
        content: message,
        context: conversation.context,
      })
      .select(
        `
          id,
          conversation_id,
          user_id,
          role,
          content,
          context,
          model,
          tokens_used,
          created_at
        `,
      )
      .single();

    if (userMessageError || !savedUserMessage) {
      console.error(
        "AI user message save error:",
        userMessageError,
      );

      return NextResponse.json(
        {
          error:
            "Unable to save your message.",
        },
        { status: 500 },
      );
    }

    let geminiResult;

    try {
      geminiResult = await callGemini(
        geminiContents,
        systemInstruction,
      );
    } catch (error) {
      // No answer was produced: remove the saved question so the
      // client's retry doesn't leave a duplicate, unanswered turn in
      // the history sent to the model.
      const { error: cleanupError } = await supabase
        .from("ai_messages")
        .delete()
        .eq("id", savedUserMessage.id)
        .eq("user_id", user.id);

      if (cleanupError) {
        console.error(
          "AI user message cleanup error:",
          cleanupError,
        );
      }

      const status =
        typeof error === "object" &&
        error !== null &&
        "status" in error
          ? Number(
              (error as { status?: number }).status,
            )
          : 500;

      console.error(
        "Gemini AI Tutor error:",
        error,
      );

      if (status === 429) {
        return NextResponse.json(
          {
            error:
              "AI Tutor is temporarily busy because the AI service rate limit was reached. Please try again shortly.",
          },
          { status: 429 },
        );
      }

      if (status === 504) {
        return NextResponse.json(
          {
            error:
              "Gemini Tutor timed out while generating a response. Please try again.",
          },
          { status: 504 },
        );
      }

      if (status === 401 || status === 403) {
        return NextResponse.json(
          {
            error:
              "AI Tutor authentication with the AI provider failed. Please check the server configuration.",
          },
          { status: 502 },
        );
      }

      if (
        status === 500 ||
        status === 502 ||
        status === 503
      ) {
        return NextResponse.json(
          {
            error:
              "AI Tutor is temporarily unavailable. Please try again in a moment.",
          },
          { status: 503 },
        );
      }

      return NextResponse.json(
        {
          error:
            "AI Tutor could not generate a response. Please try again.",
        },
        { status: 500 },
      );
    }

    const {
      data: savedAssistantMessage,
      error: assistantMessageError,
    } = await supabase
      .from("ai_messages")
      .insert({
        conversation_id: conversationId,
        user_id: user.id,
        role: "assistant",
        content: geminiResult.text,
        context: conversation.context,
        model: GEMINI_MODEL,
        tokens_used: geminiResult.tokensUsed,
      })
      .select(
        `
          id,
          conversation_id,
          user_id,
          role,
          content,
          context,
          model,
          tokens_used,
          created_at
        `,
      )
      .single();

    if (
      assistantMessageError ||
      !savedAssistantMessage
    ) {
      console.error(
        "AI assistant message save error:",
        assistantMessageError,
      );

      return NextResponse.json(
        {
          error:
            "The AI response was generated but could not be saved.",
        },
        { status: 500 },
      );
    }

    const { error: conversationUpdateError } =
      await supabase
        .from("ai_conversations")
        .update({
          updated_at:
            new Date().toISOString(),
        })
        .eq("id", conversationId)
        .eq("user_id", user.id);

    if (conversationUpdateError) {
      console.warn(
        "Unable to update AI conversation timestamp:",
        conversationUpdateError,
      );
    }

    return NextResponse.json(
      {
        conversation,
        userMessage: savedUserMessage,
        assistantMessage:
          savedAssistantMessage,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error(
      "AI Tutor unexpected error:",
      error,
    );

    return NextResponse.json(
      {
        error:
          "Something went wrong while processing your AI Tutor request.",
      },
      { status: 500 },
    );
  }
}