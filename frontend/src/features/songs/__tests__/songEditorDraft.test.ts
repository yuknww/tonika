import { afterEach, describe, expect, it } from "vitest";

import {
  emptySongEditorSnapshot,
  parseSongDraft,
  sameSongEditorSnapshot,
  SongEditorDraftSession,
  songDraftStorageKey,
  songEditorSnapshot,
  type SongDraftIdentity,
  type SongDraftStorage,
} from "@/features/songs/songEditorDraft";
import type { SongDetailRead } from "@/features/songs/types";

const identity: SongDraftIdentity = { userId: "user-1", teamId: "team-1", songId: "song-1" };
const baseline = { ...emptySongEditorSnapshot(), title: "Песня", content: "[G]Слова", versionKey: "G" };
afterEach(() => new SongEditorDraftSession(identity, baseline, memoryStorage()).complete());

function memoryStorage(): SongDraftStorage {
  const records = new Map<string, string>();
  return {
    getItem: (key) => records.get(key) ?? null,
    setItem: (key, value) => { records.set(key, value); },
    removeItem: (key) => { records.delete(key); },
  };
}

function songWithoutVersions(): SongDetailRead {
  return {
    id: "song-1", team_id: "team-1", title: "Песня", artist: null, language: null,
    original_key: null, default_key: "G", bpm: null, meter: null, tags: [],
    created_at: "2026-10-03T10:00:00Z", versions: [], sources: [],
  };
}

describe("локальный черновик песни", () => {
  it("восстанавливает последние слова, тональность, все поля и удалённые/новые источники", () => {
    const storage = memoryStorage();
    const initial = { ...baseline, sources: [{ id: "old", type: "youtube", url: "https://old", title: "", artist: "", originalKey: "" }] };
    const session = new SongEditorDraftSession(identity, initial, storage);
    const edited = {
      ...initial, title: "Новое название", artist: "Хор", defaultKey: "D", originalKey: "C",
      bpm: "120", meter: "4/4", tags: "утро, пасха", content: "[D]Последняя буква Я", versionKey: "D",
      sources: [{ type: "other", url: "https://new", title: "Оригинал", artist: "Автор", originalKey: "C" }],
    };
    session.update(edited);

    const reopened = new SongEditorDraftSession(identity, initial, storage);
    expect(reopened.values).toEqual(edited);
    expect(reopened.baseline).toEqual(initial);
    expect(reopened.restored).toBe(true);
    expect(reopened.dirty).toBe(true);
  });

  it("пишет последнюю правку сразу, а не ждёт таймер или эффект после рендера", () => {
    const storage = memoryStorage();
    const session = new SongEditorDraftSession(identity, baseline, storage);
    session.update({ ...baseline, content: "Слов" });
    session.update({ ...baseline, content: "Слова" });
    expect(parseSongDraft(storage.getItem(songDraftStorageKey(identity)), identity)?.values.content).toBe("Слова");
    session.flush();
    expect(new SongEditorDraftSession(identity, baseline, storage).values.content).toBe("Слова");
  });

  it("изменение данных сервера не меняет форму или исходную версию для сравнения при save", () => {
    const session = new SongEditorDraftSession(identity, baseline, memoryStorage());
    session.update({ ...baseline, content: "[D]Моя правка" });
    expect(session.serverChanged({ ...baseline, content: "[C]Правка коллеги" })).toBe(true);
    expect(session.values.content).toBe("[D]Моя правка");
    expect(session.baseline.content).toBe("[G]Слова");
  });

  it("предупреждает при восстановлении черновика поверх изменённой песни на сервере", () => {
    const storage = memoryStorage();
    const session = new SongEditorDraftSession(identity, baseline, storage);
    session.update({ ...baseline, title: "Моя правка" });
    const changed = { ...baseline, title: "Правка коллеги" };
    const reopened = new SongEditorDraftSession(identity, changed, storage);
    expect(reopened.serverChanged(changed)).toBe(true);
    expect(reopened.values.title).toBe("Моя правка");
    reopened.update({ ...reopened.values, content: "Ещё правка" });
    expect(new SongEditorDraftSession(identity, changed, storage).serverChanged(changed)).toBe(true);
  });

  it("возврат к исходной форме удаляет черновик", () => {
    const storage = memoryStorage();
    const session = new SongEditorDraftSession(identity, baseline, storage);
    session.update({ ...baseline, content: "Новые слова" });
    session.update(baseline);
    expect(session.dirty).toBe(false);
    expect(storage.getItem(songDraftStorageKey(identity))).toBeNull();
  });

  it("после полного успеха flush, фон и новые события не создают удалённый черновик заново", () => {
    const storage = memoryStorage();
    const session = new SongEditorDraftSession(identity, baseline, storage);
    session.update({ ...baseline, content: "Сохранённые слова" });
    session.complete();
    session.flush();
    session.update({ ...baseline, content: "Запоздалый render" });
    expect(session.dirty).toBe(false);
    expect(storage.getItem(songDraftStorageKey(identity))).toBeNull();
  });

  it("ошибка сохранения на сервере оставляет локальные изменения доступными при возвращении", () => {
    const storage = memoryStorage();
    const session = new SongEditorDraftSession(identity, baseline, storage);
    session.update({ ...baseline, content: "Не отправилось" });
    // При ошибке API complete не вызывается: обычный уход со страницы только повторяет запись.
    session.flush();
    const reopened = new SongEditorDraftSession(identity, baseline, storage);
    expect(reopened.restored).toBe(true);
    expect(reopened.values.content).toBe("Не отправилось");
  });

  it("недоступное хранилище не мешает правке и честно включает fallback для несохранённых данных", () => {
    const broken: SongDraftStorage = {
      getItem: () => { throw new Error("Нет доступа"); },
      setItem: () => { throw new Error("QuotaExceededError"); },
      removeItem: () => { throw new Error("Нет доступа"); },
    };
    const session = new SongEditorDraftSession(identity, baseline, broken);
    expect(session.storageAvailable).toBe(false);
    session.update({ ...baseline, content: "Остаётся в форме" });
    expect(session.values.content).toBe("Остаётся в форме");
    expect(session.dirty && !session.storageAvailable).toBe(true);
    const noStorage = new SongEditorDraftSession(identity, baseline, null);
    expect(noStorage.storageAvailable).toBe(false);
  });

  it("при QuotaExceededError переход на другую страницу и обратно восстанавливает последнюю правку", () => {
    const disk = memoryStorage();
    new SongEditorDraftSession(identity, baseline, disk).update({ ...baseline, content: "Старая запись на диске" });
    const quotaStorage: SongDraftStorage = {
      getItem: disk.getItem,
      setItem: () => { throw new Error("QuotaExceededError"); },
      removeItem: disk.removeItem,
    };
    const session = new SongEditorDraftSession(identity, baseline, quotaStorage);
    session.update({ ...baseline, content: "Самая последняя буква Я", title: "Исправлено" });
    session.flush();
    // Новый экземпляр соответствует размонтированию редактора и возвращению через SPA-роутер.
    const reopened = new SongEditorDraftSession(identity, baseline, quotaStorage);
    expect(reopened.values).toMatchObject({ content: "Самая последняя буква Я", title: "Исправлено" });
    expect(reopened.restored).toBe(true);
    expect(reopened.storageAvailable).toBe(false);
    expect(parseSongDraft(disk.getItem(songDraftStorageKey(identity)), identity)?.values.content).toBe("Старая запись на диске");
    expect(new SongEditorDraftSession({ ...identity, userId: "other" }, baseline, quotaStorage).restored).toBe(false);
    reopened.complete();
    expect(new SongEditorDraftSession(identity, baseline, quotaStorage).restored).toBe(false);
  });

  it("при полном отсутствии localStorage резерв переживает переход и очищается при сохранении", () => {
    const session = new SongEditorDraftSession(identity, baseline, null);
    session.update({ ...baseline, content: "Локальные слова" });
    const reopened = new SongEditorDraftSession(identity, baseline, null);
    expect(reopened.values.content).toBe("Локальные слова");
    expect(reopened.storageAvailable).toBe(false);
    reopened.complete();
    reopened.flush();
    expect(new SongEditorDraftSession(identity, baseline, null).restored).toBe(false);
  });

  it("после восстановления доступа переносит резерв в localStorage и снимает сообщение об ошибке", () => {
    const session = new SongEditorDraftSession(identity, baseline, null);
    session.update({ ...baseline, content: "Резервные слова" });
    const recoveredStorage = memoryStorage();
    const reopened = new SongEditorDraftSession(identity, baseline, recoveredStorage);
    expect(reopened.storageAvailable).toBe(false);
    reopened.flush();
    expect(reopened.storageAvailable).toBe(true);
    expect(parseSongDraft(recoveredStorage.getItem(songDraftStorageKey(identity)), identity)?.values.content).toBe("Резервные слова");
  });

  it("не восстанавливает устаревший диск в SPA-сессии, даже если его очистка после save не удалась", () => {
    const disk = memoryStorage();
    new SongEditorDraftSession(identity, baseline, disk).update({ ...baseline, content: "Устаревший черновик" });
    const blocked: SongDraftStorage = {
      getItem: disk.getItem,
      setItem: () => { throw new Error("Нет доступа"); },
      removeItem: () => { throw new Error("Нет доступа"); },
    };
    const session = new SongEditorDraftSession(identity, baseline, blocked);
    session.update({ ...baseline, content: "Отправленные слова" });
    session.complete();
    expect(new SongEditorDraftSession(identity, baseline, blocked).restored).toBe(false);
  });

  it("пустой уход после ошибки чтения не стирает неизвестный черновик, когда доступ восстановится", () => {
    const disk = memoryStorage();
    new SongEditorDraftSession(identity, baseline, disk).update({ ...baseline, content: "Существующий черновик" });
    const unreadable: SongDraftStorage = {
      ...disk,
      getItem: () => { throw new Error("Нет доступа"); },
    };
    const session = new SongEditorDraftSession(identity, baseline, unreadable);
    session.flush();
    expect(new SongEditorDraftSession(identity, baseline, disk).values.content).toBe("Существующий черновик");
  });

  it.each(["userId", "teamId", "songId"] as const)("не восстанавливает черновик другого %s", (field) => {
    const storage = memoryStorage();
    new SongEditorDraftSession(identity, baseline, storage).update({ ...baseline, title: "Чужая правка" });
    const otherIdentity = { ...identity, [field]: "other" };
    expect(songDraftStorageKey(identity)).not.toBe(songDraftStorageKey(otherIdentity));
    expect(parseSongDraft(storage.getItem(songDraftStorageKey(identity)), otherIdentity)).toBeNull();
    expect(new SongEditorDraftSession(otherIdentity, baseline, storage).restored).toBe(false);
  });

  it("ключи с разделителями не совпадают", () => {
    expect(songDraftStorageKey({ ...identity, userId: "a:b", teamId: "c" }))
      .not.toBe(songDraftStorageKey({ ...identity, userId: "a", teamId: "b:c" }));
  });

  it("схема отклоняет испорченный JSON, версии и вложенные поля неизвестного типа", () => {
    const valid = { version: 1, identity, baseline, values: baseline };
    for (const raw of [
      "{broken", "null", "[]", JSON.stringify({ ...valid, version: 2 }),
      JSON.stringify({ ...valid, values: { ...baseline, content: 5 } }),
      JSON.stringify({ ...valid, values: { ...baseline, sources: null } }),
      JSON.stringify({ ...valid, values: { ...baseline, sources: [{ id: {}, type: "other", url: "", title: "", artist: "", originalKey: "" }] } }),
    ]) expect(parseSongDraft(raw, identity)).toBeNull();
    expect(parseSongDraft(JSON.stringify(valid), identity)?.values).toEqual(baseline);
  });

  it("песня без версий получает пустой текст и тональность команды", () => {
    expect(songEditorSnapshot(songWithoutVersions())).toMatchObject({ content: "", versionKey: "G", sources: [] });
  });

  it("порядок свойств источника не делает форму изменённой", () => {
    const source = { type: "other", url: "link", title: "", artist: "", originalKey: "", id: "1" };
    const reordered = { id: "1", originalKey: "", artist: "", title: "", url: "link", type: "other" };
    expect(sameSongEditorSnapshot({ ...baseline, sources: [source] }, { ...baseline, sources: [reordered] })).toBe(true);
  });
});
