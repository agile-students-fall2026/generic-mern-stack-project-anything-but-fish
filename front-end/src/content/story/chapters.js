import coinEntries, { chapterId as coinId, chapterTitle as coinTitle } from "./ancient-gold-coin.js";
import benchEntries, { chapterId as benchId, chapterTitle as benchTitle } from "./the-white-bench.js";

export const storyChapters = [
  { id: coinId, title: coinTitle, path: `/${coinId}`, entries: coinEntries },
  { id: benchId, title: benchTitle, path: `/${benchId}`, entries: benchEntries },
];
