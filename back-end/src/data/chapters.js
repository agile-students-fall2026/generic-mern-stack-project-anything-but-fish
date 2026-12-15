"use strict";

const { storyFacts } = require("./storyFacts");

const chapters = [
  {
    id: "ancient-gold-coin",
    title: "An Ancient Gold Coin",
    // Reading order is explicit. New entries get new IDs, never a renumbering.
    entryIds: [
      1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008, 1009, 1010,
      1011, 1012, 1013, 1014, 1015, 1016, 1017, 1018, 1019, 1020,
      1021, 1022, 1023, 1024, 1025, 1026, 1027, 1028, 1029, 1030,
      1031, 1032, 1033, 1034, 1035, 1036, 1037, 1038, 1039, 1040,
      1041, 1042, 1043, 1044, 1045, 1046, 1047, 1048,
    ],
    characterUnlocks: [
      { entryId: 1002, characterId: "ivan" },
      { entryId: 1003, characterId: "ona" },
    ],
    itemRewards: [],
    collectionIds: ["photo-1"],
    rewards: [{ itemId: "ancient-coin", count: 1 }],
    factIds: storyFacts.filter((fact) => fact.chapterId === "ancient-gold-coin").map((fact) => fact.id),
  },
  {
    id: "the-white-bench",
    title: "The White Bench",
    prerequisiteId: "ancient-gold-coin",
    entryIds: [
      2001, 2041, 2002, 2003, 2042, 2004, 2043, 2005, 2006, 2007,
      2044, 2008, 2045, 2009, 2046, 2010, 2011, 2047, 2012, 2013,
      2014, 2048, 2015, 2049, 2016, 2050, 2017, 2018, 2051, 2019,
      2052, 2020, 2021, 2053, 2022, 2054, 2023, 2024, 2055, 2025,
      2056, 2026, 2057, 2027, 2058, 2028, 2029, 2059, 2030, 2031,
      2060, 2032, 2061, 2033, 2034, 2062, 2035, 2063, 2036, 2064,
      2037, 2038, 2065, 2039, 2040, 2066,
    ],
    characterUnlocks: [],
    // Reuse the original completion claim so existing owners keep one copy.
    itemRewards: [{ entryId: 2066, itemId: "butterfly-specimen", count: 1, rewardId: "chapter-the-white-bench" }],
    collectionIds: ["photo-2"],
    rewards: [],
    factIds: [],
  },
];

function getChapter(chapterId) {
  return chapters.find((chapter) => chapter.id === chapterId) || null;
}

module.exports = { chapters, getChapter };
