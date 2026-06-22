import { useParams } from "react-router-dom";

import { PublicSetlistContent } from "@/features/public/PublicSetlistContent";

/** Гостевая страница публичного сет-листа. */
export function PublicSetlistPage() {
  const { token } = useParams<{ token: string }>();
  if (!token) return null;
  return (
    <div data-theme="wax" className="day-bg min-h-screen">
      <PublicSetlistContent token={token} />
    </div>
  );
}
