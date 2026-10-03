import { useEffect, useState } from "react";

/** Превью выбранного снимка помогает заметить обрезанные слова до распознавания. */
export function PhotoImportPreview({ file }: { file: File | null }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return (
    <div className="space-y-3">
      <p className="rounded-2xl bg-paper px-3 py-3 text-[13px] leading-relaxed text-inkSoft">
        Можно загрузить печатный текст с рукописными аккордами. Снимайте лист целиком,
        сверху и при хорошем свете: мелкие знаки ♯, m и 7 должны быть резкими.
        Неясные места проверьте после распознавания.
      </p>
      {url ? (
        <img src={url} alt="Выбранное фото песни" className="max-h-64 w-full rounded-2xl border border-line bg-paper object-contain" />
      ) : null}
    </div>
  );
}
