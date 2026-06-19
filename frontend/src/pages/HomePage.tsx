import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";

interface HealthResponse {
  status: string;
}

// Главный экран-заглушка. Проверяет связь с backend, чтобы показать, что каркас живой.
export function HomePage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["health"],
    queryFn: () => api.get<HealthResponse>("/health"),
    retry: false,
  });

  return (
    <section>
      <h1 className="text-2xl font-bold text-coffee">Tonika</h1>
      <p className="mt-1 text-sm text-muted">Собирайте служение без хаоса в чатах</p>

      <div className="mt-6 rounded-2xl border border-line bg-paper2 p-4">
        <h2 className="text-sm font-semibold text-ink">Статус backend</h2>
        <p className="mt-1 text-sm">
          {isLoading && <span className="text-muted">Проверяем…</span>}
          {isError && <span className="text-clay">Нет связи с API</span>}
          {data && <span className="text-sage">Подключено: {data.status}</span>}
        </p>
      </div>

      <div className="mt-4 rounded-2xl border border-line bg-caramelSoft p-4 text-sm text-cocoa">
        Это каркас приложения. Экраны добавляются по этапам из
        <span className="font-mono"> docs/product/mvp-scope.md</span>.
      </div>
    </section>
  );
}
