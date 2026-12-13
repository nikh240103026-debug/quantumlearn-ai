import type { ReactNode } from "react";

import type { LegalDoc } from "@/data/legal";

import { LegalPage } from "./LegalPage";

// Email addresses become links.
function rich(text: string): ReactNode[] {
  return text.split(/([A-Za-z0-9._-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/).map((part, index) =>
    index % 2 ? <a key={index} href={`mailto:${part}`}>{part}</a> : part,
  );
}

export function LegalDocument({ doc }: { doc: LegalDoc }) {
  return (
    <LegalPage eyebrow="Legal" title={doc.title} updated={doc.updated} summary={doc.summary} sections={doc.sections.map(({ id, title }) => ({ id, title }))}>
      {doc.sections.map((section) => (
        <section key={section.id}>
          <h2 id={section.id}>{section.title}</h2>
          {section.blocks.map((block, index) =>
            block.type === "list" ? (
              <ul key={index}>{block.items.map((item) => <li key={item}>{rich(item)}</li>)}</ul>
            ) : (
              <p key={index}>{block.type === "callout" ? <strong>{rich(block.text)}</strong> : rich(block.text)}</p>
            ),
          )}
        </section>
      ))}
    </LegalPage>
  );
}
