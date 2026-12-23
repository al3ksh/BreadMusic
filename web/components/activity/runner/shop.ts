// The bread shop as the game's shelf sees it. The bot knows the prices, the balance and who owns
// what; this only asks, and passes on which breads the account has.

export type ShopState = { balance: number; /** Today's price of every bread for sale. */ prices: Record<string, number> };

export type BreadShop = {
  /** What the bot last said, for showing at once. Null before it has, or when it sells nothing. */
  latest: () => ShopState | null;
  load: () => Promise<ShopState | null>;
  /** Never costs more than the price asked for. Buying one that is owned already costs nothing. */
  buy: (bread: string, price: number) => Promise<ShopState | null>;
};

type Fetch = <T>(path: string, options?: RequestInit) => Promise<T>;

function stateFrom(value: unknown): ShopState | null {
  const shop = value as Partial<ShopState> | null | undefined;
  if (!shop || typeof shop.balance !== 'number' || !shop.prices || typeof shop.prices !== 'object') return null;
  return { balance: shop.balance, prices: shop.prices };
}

export function createBreadShop(fetchJson: Fetch, keep: (breads: string[]) => void): BreadShop {
  let owned: string[] = [];
  let state: ShopState | null = null;
  let purchases = 0;

  return {
    latest: () => state,
    async load() {
      const before = purchases;
      const answer = await fetchJson<{ breads: string[]; shop?: unknown }>('/api/activity/breads');
      // A list asked for before a purchase would take the new bread away again.
      if (before !== purchases) return state;
      if (Array.isArray(answer.breads)) {
        owned = answer.breads;
        keep(owned);
      }
      state = stateFrom(answer.shop);
      return state;
    },
    async buy(bread, price) {
      const answer = await fetchJson<{ shop?: unknown }>('/api/activity/breads/buy', { method: 'POST', body: JSON.stringify({ bread, price }) });
      purchases += 1;
      owned = [...owned.filter((id) => id !== bread), bread];
      keep(owned);
      state = stateFrom(answer.shop) ?? state;
      return state;
    },
  };
}
