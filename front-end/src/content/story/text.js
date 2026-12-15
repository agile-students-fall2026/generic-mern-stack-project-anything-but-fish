import coinChinese from "./ancient-gold-coin.zh.js";
import benchChinese from "./the-white-bench.zh.js";

const chineseText = { "ancient-gold-coin": coinChinese, "the-white-bench": benchChinese };

export function getStoryText(chapterId, entry, language) {
  return language === "zh" ? chineseText[chapterId]?.[entry.id] ?? entry.dialogue : entry.dialogue;
}
