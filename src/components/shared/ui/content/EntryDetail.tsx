import type { Entry } from "@/components/home/pages/types";
import { Button } from "@/components/shared/ui/Button";
import { Body, Chip, EntryTitle, Eyebrow, Meta } from "./Text";

/**
 * An Entry in full (Content Blocks): eyebrow, title, meta, body, tags, then
 * 0–3 links as quiet sm Buttons with ↗ (each opens in a new tab).
 * `showTitle` false when the frame around it already carries the title.
 */
export function EntryDetail({ entry, showTitle = true, titleAs = "h2" }: { entry: Entry; showTitle?: boolean; titleAs?: "h2" | "h3" }) {
  const links = entry.links?.slice(0, 3) ?? [];
  return (
    <div className="flex flex-col items-start">
      {entry.eyebrow && <Eyebrow>{entry.eyebrow}</Eyebrow>}
      {showTitle && <EntryTitle as={titleAs} className={entry.eyebrow ? "mt-1" : undefined}>{entry.title}</EntryTitle>}
      {entry.meta && <Meta className="mt-1">{entry.meta}</Meta>}
      {entry.body && (
        <Body className="mt-3">
          <p>{entry.body}</p>
        </Body>
      )}
      {!!entry.tags?.length && (
        <ul className="mt-4 flex flex-wrap gap-2" aria-label="Tech">
          {entry.tags.map((t) => (
            <li key={t}>
              <Chip>{t}</Chip>
            </li>
          ))}
        </ul>
      )}
      {links.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {links.map((l) => (
            <Button key={l.href} href={l.href} size="sm" variant="quiet" aria-label={`${l.label} (opens in a new tab)`}>
              {l.label} <span aria-hidden="true">↗</span>
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
