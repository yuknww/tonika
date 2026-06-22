import { useState } from "react";

import type { SetlistItemRead, SongRead } from "@/features/events/types";
import type { MemberRead } from "@/features/events/types";
import { SetlistEditorItem } from "@/features/setlist/SetlistEditorItem";
import { useMoveSetlistItemToIndex } from "@/features/setlist/hooks";

interface SetlistEditorListProps {
  teamId: string;
  eventId: string;
  items: SetlistItemRead[];
  songById: Map<string, SongRead>;
  members: MemberRead[];
}

/** Список позиций с drag&drop reorder. */
export function SetlistEditorList({
  teamId,
  eventId,
  items,
  songById,
  members,
}: SetlistEditorListProps) {
  const moveToIndex = useMoveSetlistItemToIndex(teamId, eventId);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  const handleDrop = (toIndex: number) => {
    if (dragIndex === null || dragIndex === toIndex) {
      setDragIndex(null);
      setOverIndex(null);
      return;
    }
    const itemId = items[dragIndex]?.id;
    if (!itemId) return;
    moveToIndex.mutate({ itemId, fromIndex: dragIndex, toIndex });
    setDragIndex(null);
    setOverIndex(null);
  };

  return (
    <ol className="mt-5 space-y-3">
      {items.map((item, index) => (
        <li
          key={item.id}
          draggable={!moveToIndex.isPending}
          onDragStart={() => setDragIndex(index)}
          onDragOver={(event) => {
            event.preventDefault();
            setOverIndex(index);
          }}
          onDragLeave={() => setOverIndex((prev) => (prev === index ? null : prev))}
          onDrop={(event) => {
            event.preventDefault();
            handleDrop(index);
          }}
          onDragEnd={() => {
            setDragIndex(null);
            setOverIndex(null);
          }}
          className={`transition ${
            dragIndex === index ? "opacity-50" : ""
          } ${overIndex === index && dragIndex !== index ? "ring-2 ring-ember/40 rounded-3xl" : ""}`}
        >
          <SetlistEditorItem
            teamId={teamId}
            eventId={eventId}
            item={item}
            song={songById.get(item.song_id)}
            members={members}
            isFirst={index === 0}
            isLast={index === items.length - 1}
          />
        </li>
      ))}
    </ol>
  );
}
