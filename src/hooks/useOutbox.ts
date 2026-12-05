import { useEffect, useState } from "react";
import { listOutbox, OUTBOX_EVENT, type OutboxItem } from "@/lib/offlineOutbox";

/** The signed-in person's waiting entries, kept up to date as they change. */
export function useOutboxItems(userId: number | undefined): OutboxItem[] {
  const [items, setItems] = useState<OutboxItem[]>(() => (userId === undefined ? [] : listOutbox(userId)));
  useEffect(() => {
    const refresh = () => setItems(userId === undefined ? [] : listOutbox(userId));
    refresh();
    window.addEventListener(OUTBOX_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(OUTBOX_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [userId]);
  return items;
}
