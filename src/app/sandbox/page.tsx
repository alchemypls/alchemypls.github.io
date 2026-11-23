import { notFound } from "next/navigation";
import SilkSandbox from "@/components/game/sandbox/SilkSandbox";

// Dev-only physics playground — not part of the exported site.
export default function SandboxPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <SilkSandbox />;
}
