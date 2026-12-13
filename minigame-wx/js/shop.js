/** Purchasable battle items. Default: once per level; some allow more. */
export const ITEMS = {
  lightning: {
    id: "lightning",
    name: "闪电",
    desc: "清掉场上全部色带，并计入进度",
    price: 120,
    icon: "icon-lightning.svg",
    tag: "清场",
  },
  magnet: {
    id: "magnet",
    name: "磁力",
    desc: "自动填入下一格正确颜色",
    price: 60,
    icon: "icon-magnet.svg",
    tag: "辅助",
  },
  slow: {
    id: "slow",
    name: "慢动作",
    desc: "全场减速 5 秒，方便救急",
    price: 80,
    icon: "icon-slow.svg",
    tag: "控制",
  },
  heart: {
    id: "heart",
    name: "续命糖",
    desc: "立刻恢复 1 颗心（最多 3 颗）",
    price: 100,
    icon: "icon-heart-item.svg",
    tag: "续命",
  },
  rewind: {
    id: "rewind",
    name: "时光推",
    desc: "把场上所有色带往上推一截",
    price: 90,
    icon: "icon-rewind.svg",
    tag: "救急",
  },
  blast: {
    id: "blast",
    name: "定点爆破",
    desc: "炸掉最靠近底线的色带，进度 +1",
    price: 110,
    icon: "icon-blast.svg",
    tag: "进攻",
  },
  mixer: {
    id: "mixer",
    name: "调色壶",
    desc: "本关每种间色立刻 +2（有上限）",
    price: 85,
    icon: "icon-mixer.svg",
    tag: "补给",
  },
  expand: {
    id: "expand",
    name: "扩容瓶",
    desc: "本关间色上限 +1（默认 4）。每局最多提升 3 次，最高到 7",
    price: 95,
    icon: "icon-expand.svg",
    tag: "扩容",
    maxUsesPerRound: 3,
  },
  tide: {
    id: "tide",
    name: "单色潮",
    desc: "手动开启后，接下来几条色带大量出现同一种间色",
    price: 88,
    icon: "icon-tide.svg",
    tag: "浪潮",
  },
};

export const ITEM_KEYS = Object.keys(ITEMS);

/** Items granted once per day for free. */
export const DAILY_GIFT = ["magnet", "slow", "expand"];

export function itemStock(meta, key) {
  return Math.max(0, meta?.[key] || 0);
}

export function canAfford(meta, key) {
  const item = ITEMS[key];
  if (!item) return false;
  return (meta.coins || 0) >= item.price;
}

export function maxUsesPerRound(key) {
  return ITEMS[key]?.maxUsesPerRound || 1;
}
