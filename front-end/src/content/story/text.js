import coinChinese from "./ancient-gold-coin.zh.js";

const chineseText = { "ancient-gold-coin": coinChinese };

export function getStoryText(chapterId, entry, language) {
  return language === "zh" ? chineseText[chapterId]?.[entry.id] ?? entry.dialogue : entry.dialogue;
}
