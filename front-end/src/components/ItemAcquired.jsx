import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useGameData } from "../hooks/useGameData";
import { useSoundEffects } from "./SoundEffects";
import ItemIcon, { itemIconImages } from "./ItemIcon";
import bannerAsset from "../assets/inventory/item-acquired-banner.png";
import "./ItemAcquired.css";

export const itemAcquiredImages = [bannerAsset, ...itemIconImages];

function AcquiredBanner({ label, onDismiss, children }) {
  const play = useSoundEffects();
  return (
    <div className="item-acquired" role="status" aria-live="polite" aria-atomic="true"
      aria-label={label}
      onAnimationStart={(event) => { if (event.target === event.currentTarget) play("unlock"); }}
      onAnimationEnd={(event) => { if (event.target === event.currentTarget) onDismiss?.(); }}>
      <img className="item-acquired__banner" src={bannerAsset} alt="" draggable={false} />
      {children}
    </div>
  );
}

export default function ItemAcquired({ name, icon, count = 1, onDismiss }) {
  return (
    <AcquiredBanner label={`Received ${name}, quantity ${count}`} onDismiss={onDismiss}>
      <ItemIcon icon={icon} className="item-acquired__icon" />
      <p className="item-acquired__text" aria-hidden="true">
        <span className="item-acquired__name">{name}</span>
        <span className="item-acquired__amount">+ <span>{count}</span></span>
      </p>
    </AcquiredBanner>
  );
}

export function CharacterUnlocked({ characterId, name, avatar, onDismiss }) {
  return (
    <AcquiredBanner label={`${name} unlocked`} onDismiss={onDismiss}>
      <Link className="item-acquired__character" data-character={characterId} to="/chat" aria-label={`${name} unlocked. View all characters`}>
        {avatar && <img className="item-acquired__icon" src={avatar} alt="" draggable={false} />}
        <p className="item-acquired__text item-acquired__text--character" aria-hidden="true">
          <span className="item-acquired__name">{name}</span>
          <span className="item-acquired__hint">Character unlocked</span>
        </p>
      </Link>
    </AcquiredBanner>
  );
}

// Reward responses provide IDs and newly awarded counts; item details come from inventory.
export function ItemRewardNotifications({ rewards, onComplete }) {
  const { data, loading } = useGameData("inventory");
  const [index, setIndex] = useState(0);
  const availableRewards = rewards.filter((reward) => data?.items.some((item) => item.id === reward.itemId));
  const reward = availableRewards[index];
  const item = data?.items.find((entry) => entry.id === reward?.itemId);

  useEffect(() => {
    if (!loading && !reward) onComplete();
  }, [loading, reward, onComplete]);

  if (!item) return null;

  return (
    <ItemAcquired key={`${index}-${item.id}`} name={item.name} icon={item.icon} count={reward.count ?? 1}
      onDismiss={() => {
        if (index + 1 < availableRewards.length) setIndex(index + 1);
        else onComplete();
      }} />
  );
}
