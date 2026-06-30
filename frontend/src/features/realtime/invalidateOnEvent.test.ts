import { describe, expect, it } from "vitest";

import {
  queryKeysForRealtimeEvent,
  shouldShowRealtimeToast,
  toastMessageForEvent,
} from "@/features/realtime/invalidateOnEvent";
import type { RealtimeEvent } from "@/features/realtime/types";

const baseEvent: RealtimeEvent = {
  type: "assignment.status_changed",
  team_id: "team-1",
  title: "Ответ по участию",
  message: "Иван: Буду",
  payload: {
    event_id: "event-1",
    user_id: "user-2",
  },
  actor_user_id: "user-2",
};

describe("queryKeysForRealtimeEvent", () => {
  it("включает ключи home, teams и event detail", () => {
    const keys = queryKeysForRealtimeEvent(baseEvent);
    expect(keys).toContainEqual(["me", "home"]);
    expect(keys).toContainEqual(["teams", "team-1", "events", "event-1", "coverage"]);
  });
});

describe("shouldShowRealtimeToast", () => {
  it("не показывает тост автору действия", () => {
    expect(shouldShowRealtimeToast(baseEvent, "user-2")).toBe(false);
  });

  it("показывает тост лидеру", () => {
    expect(shouldShowRealtimeToast(baseEvent, "leader-1")).toBe(true);
  });

  it("показывает тост целевому пользователю при смене access", () => {
    const event: RealtimeEvent = {
      ...baseEvent,
      type: "membership.access_changed",
      actor_user_id: "owner-1",
      payload: { user_id: "user-2" },
    };
    expect(shouldShowRealtimeToast(event, "user-2")).toBe(true);
    expect(shouldShowRealtimeToast(event, "owner-1")).toBe(false);
  });
});

describe("toastMessageForEvent", () => {
  it("формирует русский текст смены access_level для участника", () => {
    const event: RealtimeEvent = {
      type: "membership.access_changed",
      team_id: "team-1",
      title: "Обновлён уровень доступа",
      message: "Со-Звучие · member",
      payload: {
        user_id: "user-2",
        team_name: "Со-Звучие",
        new_level: "member",
        old_level: "guest",
      },
      actor_user_id: "owner-1",
    };
    expect(toastMessageForEvent(event)).toBe(
      "Ваш уровень доступа в «Со-Звучие»: участник",
    );
  });

  it("берёт команду и уровень из message, если payload без team_name (legacy)", () => {
    const event: RealtimeEvent = {
      type: "membership.access_changed",
      team_id: "team-1",
      title: "Обновлён уровень доступа",
      message: "Со-Звучие · member",
      payload: {
        user_id: "user-2",
        new_level: "member",
      },
      actor_user_id: "owner-1",
    };
    expect(toastMessageForEvent(event)).toBe(
      "Ваш уровень доступа в «Со-Звучие»: участник",
    );
  });
});
