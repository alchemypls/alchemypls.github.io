import { Chip, Eyebrow } from "./Text";

/** Readout (Content Blocks): a signal eyebrow label over a row of chips. Skills use it. */
export function Readout({ label, items }: { label: string; items: string[] }) {
  return (
    <div className="flex flex-col items-start gap-2">
      <Eyebrow>{label}</Eyebrow>
      <ul className="flex flex-wrap gap-1.5" aria-label={label}>
        {items.map((item) => (
          <li key={item}>
            <Chip>{item}</Chip>
          </li>
        ))}
      </ul>
    </div>
  );
}
