import { useEffect, useState } from 'react';
import { catalogApi } from '../../services/store';

let cache: string | null = null;

export function AnnouncementBar() {
  const [text, setText] = useState<string | null>(cache);
  useEffect(() => {
    if (cache !== null) return;
    catalogApi.home().then((h) => {
      cache = h.banners.find((b) => b.placement === 'announcement')?.title ?? '';
      setText(cache);
    }).catch(() => setText(''));
  }, []);
  if (!text) return null;
  return <div className="bg-ink px-4 py-2 text-center text-[13px] text-rice">{text}</div>;
}
