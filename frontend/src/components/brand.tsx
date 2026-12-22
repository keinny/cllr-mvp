// Council identity in one place: the names and the emblem used by the sign-in
// page, the side panel and the header.

import { Landmark } from "lucide-react";

export const APP_NAME = "CouncilConnect";
export const COUNCIL_NAME = "Mansa Municipal Council";

/** The council emblem. Decorative: the council name is always written next to it or in the link label. */
export function CouncilEmblem({ className = "size-10" }: { className?: string }) {
  return <Landmark aria-hidden strokeWidth={1.5} className={`shrink-0 ${className}`} />;
}
