import { LibraryView } from "@/components/library/LibraryView";
import { builtRows } from "@/lib/library-built";
export const dynamic = "force-dynamic";

/** Every 2025 Kiroween winner, and hybrids of any 1 to 6 of them. Opening one starts a build in the chat. */
export default function LibraryPage() {
  return <LibraryView built={builtRows()} />;
}
