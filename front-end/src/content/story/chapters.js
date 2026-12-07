import coinEntries, { chapterId as coinId, chapterTitle as coinTitle } from "./ancient-gold-coin.js";
import shoreEntries, { chapterId as shoreId, chapterTitle as shoreTitle } from "./the-quiet-shore.js";

export const storyChapters = [
  { id: coinId, title: coinTitle, path: "/game", entries: coinEntries },
  { id: shoreId, title: shoreTitle, path: `/game/${shoreId}`, entries: shoreEntries },
];
