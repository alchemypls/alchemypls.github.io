import type { Entry } from "@/components/home/pages/types";
import { Button } from "@/components/shared/ui/Button";
import { ProjectTiles } from "./ProjectTiles";
import { Body, Chip, EntryTitle, Eyebrow, Meta } from "./Text";

/**
 * An Entry in full (Content Blocks): eyebrow, title, meta, body, tags, then
 * 0–3 links as quiet sm Buttons with ↗ (each opens in a new tab).
 * `inRow`: opened under its Menu list row, which already shows the title and meta.
 * An entry with `tiles` (Projects) puts body, tags and links in its About tile.
 */
export function EntryDetail({ entry, inRow = false, titleAs = "h2" }: { entry: Entry; inRow?: boolean; titleAs?: "h2" | "h3" }) {
  const showTitle = !inRow;
  const links = entry.links?.slice(0, 3) ?? [];
  const head = (
    <>
      {entry.eyebrow && <Eyebrow>{entry.eyebrow}</Eyebrow>}
      {showTitle && <EntryTitle as={titleAs} className={entry.eyebrow ? "mt-1" : undefined}>{entry.title}</EntryTitle>}
      {entry.meta && !inRow && <Meta className="mt-1">{entry.meta}</Meta>}
    </>
  );
  if (entry.tiles) {
    return (
      <div className="flex flex-col items-start">
        {/* Under its row, the row's second line carries the eyebrow (MenuList) */}
        {!inRow && head}
        <div className={inRow ? "w-full" : "mt-3 w-full"}>
          <ProjectTiles entry={entry} about={<EntryText entry={entry} links={links} inRow oneRow />} />
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-start">
      {head}
      <EntryText entry={entry} links={links} inRow={inRow} />
    </div>
  );
}

/** Body, tags and links. */
function EntryText({ entry, links, inRow, oneRow = false }: { entry: Entry; links: { label: string; href: string }[]; inRow: boolean; oneRow?: boolean }) {
  const tags = !!entry.tags?.length && (
    <ul className="flex flex-wrap gap-2" aria-label="Tech">
      {entry.tags!.map((t) => (
        <li key={t}>
          <Chip>{t}</Chip>
        </li>
      ))}
    </ul>
  );
  const buttons = links.length > 0 && (
    <div className="flex flex-wrap gap-2">
      {links.map((l) => (
        <Button key={l.href} href={l.href} size="sm" variant="quiet" aria-label={`${l.label} (opens in a new tab)`}>
          {l.label} <span aria-hidden="true">↗</span>
        </Button>
      ))}
    </div>
  );
  return (
    <>
      {entry.body && (
        <Body className={inRow ? undefined : "mt-3"}>
          <p>{entry.body}</p>
        </Body>
      )}
      {oneRow ? (
        // The About tile: tags, and the links at the right on the same row (phones: centred under them)
        (tags || buttons) && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            {tags}
            {/* phones: on a row of their own, in the middle */}
            <div className="flex w-full justify-center tablet:ml-auto tablet:w-auto">{buttons}</div>
          </div>
        )
      ) : (
        <>
          {tags && <div className="mt-4">{tags}</div>}
          {buttons && <div className="mt-4">{buttons}</div>}
        </>
      )}
    </>
  );
}
