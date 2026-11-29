export type SupportMessage = { id: string; from_staff: boolean; body: string; created_at: string };

export function Messages({ messages, learner }: { messages: SupportMessage[]; learner: string }) {
  return (
    <ol className="space-y-3">
      {messages.map((message) => (
        <li key={message.id} className={`rounded-2xl p-5 text-white ${message.from_staff ? "bg-blue-600/20" : "bg-white/[.04]"}`}>
          <p className="text-xs text-white/65">{message.from_staff ? "QuantumLearn support" : learner} · {new Date(message.created_at).toLocaleString()}</p>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{message.body}</p>
        </li>
      ))}
    </ol>
  );
}
