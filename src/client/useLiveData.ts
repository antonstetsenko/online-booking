import { useEffect, useState } from 'react';

/** Данные страницы, которые сами обновляются, пока она открыта. Сбой связи оставляет прежние. */
export function useLiveData<T>(initial: T, load: () => Promise<T>) {
  const [data, setData] = useState(initial);
  useEffect(() => {
    const timer = setInterval(() => {
      // Забытая в фоне вкладка не должна держать сервер и базу включёнными.
      if (!document.hidden) void load().then(setData, () => {});
    }, 3000);
    return () => clearInterval(timer);
  }, [load]);
  return data;
}
