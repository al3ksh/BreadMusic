'use client';

import { useEffect, useRef, useState } from 'react';
import { Coins } from 'lucide-react';
import type { ActivityRequestError } from '@/lib/activity/transport';
import { ActivityBreadIcon } from './ActivityBreadIcon';
import { BREADS, owns, type Bread, type RunnerRecord } from './runner/breads';
import type { BreadShop, ShopState } from './runner/shop';
import { SHOP_BREADS, type ShopBread } from './runner/shopBreads';

const amount = (value: number) => value.toLocaleString('en-US');

const FOR_SALE = new Set<string>(SHOP_BREADS.map((entry) => entry.id));

/** Why a purchase did not go through. */
function readProblem(error: unknown) {
  switch ((error as ActivityRequestError | null)?.status) {
    case 402: return 'You do not have enough BREAD for this one.';
    case 409: return 'The price just changed. Have another look.';
    case 429: return 'That was a lot at once. Try again in a minute.';
    default: return 'The shop did not answer. Try again.';
  }
}

type ShelfProps = {
  bread: Bread;
  record: RunnerRecord;
  gifts: string[];
  /** Without it only the breads that are owned or can be won are shown. */
  shop?: BreadShop;
  onChoose: (bread: Bread) => void;
  /** The bot may have said something new about which breads the account has. */
  onOwned: () => void;
  onClose: () => void;
};

/** Every bread there is to run as, over the game's picture, and the counter where more are sold. */
export function ActivityBreadShelf({ bread, record, gifts, shop, onChoose, onOwned, onClose }: ShelfProps) {
  const shelfRef = useRef<HTMLDivElement | null>(null);
  const backRef = useRef<HTMLButtonElement | null>(null);
  const [counter, setCounter] = useState<ShopState | null>(() => shop?.latest() ?? null);
  /** The bread that is about to be bought. */
  const [asking, setAsking] = useState<ShopBread | null>(null);
  const [buying, setBuying] = useState(false);
  const [problem, setProblem] = useState('');
  const askedRef = useRef<string | null>(null);
  const goneRef = useRef(false);
  const onOwnedRef = useRef(onOwned);

  useEffect(() => { onOwnedRef.current = onOwned; }, [onOwned]);

  useEffect(() => {
    goneRef.current = false;
    // Prices change at midnight and a run may just have paid.
    shop?.load().then((state) => {
      if (goneRef.current) return;
      setCounter(state);
      onOwnedRef.current();
    }).catch(() => undefined);
    return () => { goneRef.current = true; };
  }, [shop]);

  useEffect(() => {
    if (asking) {
      // Not on Buy, so a key held a moment too long does not spend anything.
      backRef.current?.focus({ preventScroll: true });
      return;
    }
    const from = askedRef.current ? `[data-bread="${askedRef.current}"]` : '[aria-pressed="true"]';
    shelfRef.current?.querySelector<HTMLElement>(from)?.focus({ preventScroll: !askedRef.current });
    askedRef.current = null;
  }, [asking]);

  useEffect(() => {
    // Escape steps back once and does nothing else: not to the game, nor a dialog it sits in.
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (asking) setAsking(null);
      else onClose();
    };
    window.addEventListener('keydown', handleEscape, true);
    return () => window.removeEventListener('keydown', handleEscape, true);
  }, [asking, onClose]);

  const ask = (entry: ShopBread) => {
    askedRef.current = entry.id;
    setProblem('');
    setAsking(entry);
  };

  const buy = async (entry: ShopBread, price: number) => {
    if (!shop || buying) return;
    setBuying(true);
    setProblem('');
    try {
      const state = await shop.buy(entry.id, price);
      onOwnedRef.current();
      if (goneRef.current) return;
      setCounter(state);
      onChoose(entry);
    } catch (error) {
      const now = await shop.load().catch(() => shop.latest());
      if (goneRef.current) return;
      setCounter(now);
      setProblem(readProblem(error));
    } finally {
      if (!goneRef.current) setBuying(false);
    }
  };

  const mine = BREADS.filter((entry) => owns(entry, record, gifts) || (!entry.gift && !FOR_SALE.has(entry.id)));
  const forSale = counter ? SHOP_BREADS.filter((entry) => !gifts.includes(entry.id) && Number.isFinite(counter.prices[entry.id])) : [];

  if (asking && counter) {
    const price = counter.prices[asking.id];
    const short = price - counter.balance;
    return (
      <div ref={shelfRef} className="activity-runner-shelf" onPointerDown={(event) => event.stopPropagation()}>
        <div className="activity-runner-buy" role="group" aria-label={`Buy ${asking.name}`}>
          <ActivityBreadIcon bread={asking} />
          <div>
            <b>{asking.name}</b>
            <p className="activity-runner-price"><Coins aria-hidden="true" />{amount(price)} BREAD{price < asking.price && <s>{amount(asking.price)}</s>}</p>
            <p>{short > 0 ? `You are ${amount(short)} BREAD short. Runs and listening earn more.` : `You have ${amount(counter.balance)}, so ${amount(-short)} stays.`}</p>
            <p>It changes your look, not the game.</p>
            <p role="alert">{problem}</p>
            <div>
              {short <= 0 && <button type="button" data-buy disabled={buying} onClick={() => void buy(asking, price)}>{buying ? 'Buying...' : `Buy for ${amount(price)}`}</button>}
              <button ref={backRef} type="button" onClick={() => setAsking(null)}>Back</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={shelfRef} className="activity-runner-shelf" onPointerDown={(event) => event.stopPropagation()}>
      <div>
        <div className="activity-runner-breads" role="group" aria-label="Your bread">
          {mine.map((entry) => {
            const locked = !owns(entry, record, gifts);
            return (
              <button
                key={entry.id}
                type="button"
                aria-pressed={entry.id === bread.id}
                aria-disabled={locked || undefined}
                onClick={() => { if (!locked) onChoose(entry); }}
              >
                <ActivityBreadIcon bread={entry} look={locked ? 'shadow' : 'calm'} />
                <b>{locked && entry.secret ? '???' : entry.name}</b>
                <small>{locked ? entry.goal : ''}</small>
              </button>
            );
          })}
        </div>
        {counter && forSale.length > 0 && (
          <>
            <p className="activity-runner-counter"><span>In the shop</span><span><Coins aria-hidden="true" />You have {amount(counter.balance)} BREAD</span></p>
            <div className="activity-runner-breads" role="group" aria-label="In the shop">
              {forSale.map((entry) => {
                const price = counter.prices[entry.id];
                return (
                  <button
                    key={entry.id}
                    type="button"
                    data-bread={entry.id}
                    data-short={price > counter.balance || undefined}
                    aria-label={`${entry.name}, ${amount(price)} BREAD${price < entry.price ? ', 15% off today' : ''}`}
                    onClick={() => ask(entry)}
                  >
                    <ActivityBreadIcon bread={entry} />
                    <b>{entry.name}</b>
                    <small>{price < entry.price && <s>{amount(entry.price)}</s>}{amount(price)}</small>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
