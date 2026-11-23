import { notFound } from "next/navigation";
import NebulaSandbox from "@/components/game/sandbox/NebulaSandbox";

// Dev-only sky viewer for tuning the nebulae — not part of the exported site.
export default function NebulaSandboxPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <NebulaSandbox />;
}
