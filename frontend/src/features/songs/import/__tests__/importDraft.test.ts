import { describe, expect, it } from "vitest";

import { parseImportDraft } from "@/features/songs/import/importDraft";

const draft = {
  title: "Правка", artist: "", defaultKey: "E", originalKey: "E", bpm: "", meter: "", tags: "",
  content: "[E]Ручная правка", versionKey: "E",
  preview: { provider: "ai", title: "Исходник", artist: null, default_key: "E", original_key: "E", bpm: null, meter: null,
    chordpro_content: "[E]Исходник", source_url: null, warnings: ["Проверьте B7"], confidence: "low" },
};

describe("восстановление черновика импорта", () => {
  it("сохраняет ручные правки отдельно от результата ИИ", () => {
    expect(parseImportDraft(JSON.stringify({ version: 1, draft }))).toEqual(draft);
  });
  it("отвергает повреждённые и неизвестные версии", () => {
    for (const raw of [null, "{", "null", JSON.stringify({ version: 2, draft }), JSON.stringify({ version: 1, draft: { ...draft, content: null } })]) {
      expect(parseImportDraft(raw)).toBeNull();
    }
  });
  it("отвергает предупреждения, которые нельзя отобразить", () => {
    expect(parseImportDraft(JSON.stringify({ version: 1, draft: { ...draft, preview: { ...draft.preview, warnings: [{}] } } }))).toBeNull();
  });
});
