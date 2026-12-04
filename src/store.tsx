import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Linking } from 'react-native';
import { products, STORE } from './data';
import { money } from './theme';
import { PRIVACY_VERSION, TERMS_VERSION } from './legal';
import {
  acceptanceIsCurrent, EMPTY, fmtDate, loadPrivacy, MARKETING_TEXT_VERSION, nowIso, PrivacyData, savePrivacy, wipePrivacy,
} from './privacy';

export type CartItem = {
  key: string;
  productId: string;
  optionIndex: number;
  variant?: string;
  packs: number;
  notes?: string;
};

type Store = {
  items: CartItem[];
  count: number;
  total: number;
  add: (item: Omit<CartItem, 'key'>) => void;
  setPacks: (key: string, packs: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  user: { name: string } | null;
  privacy: PrivacyData;
  /** O aceite guardado vale para a versão atual dos termos? */
  accepted: boolean;
  createAccount: (name: string, marketing: boolean) => void;
  acceptTerms: (where: 'cadastro' | 'carrinho') => void;
  setMarketing: (optIn: boolean) => void;
  logout: () => void;
  wipeAll: () => Promise<void>;
};

const Ctx = createContext<Store | null>(null);

export const itemPrice = (i: CartItem) => {
  const p = products.find((x) => x.id === i.productId)!;
  return p.options[i.optionIndex].price * i.packs;
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [privacy, setPrivacy] = useState<PrivacyData>(EMPTY);

  useEffect(() => {
    loadPrivacy().then(setPrivacy);
  }, []);

  // Toda mudança fica registrada no histórico (só inclusão) e é salva no aparelho.
  const update = (fn: (d: PrivacyData) => PrivacyData, event: string) =>
    setPrivacy((prev) => {
      const next = fn(prev);
      const withLog = { ...next, log: [...next.log, { at: nowIso(), event }].slice(-200) };
      savePrivacy(withLog);
      return withLog;
    });

  const value = useMemo<Store>(() => {
    const user = privacy.account ? { name: privacy.account.name } : null;
    const total = items.reduce((s, i) => s + itemPrice(i), 0);
    return {
      items,
      total,
      count: items.reduce((s, i) => s + i.packs, 0),
      add: (item) => {
        const key = `${item.productId}-${item.optionIndex}-${item.variant ?? ''}`;
        setItems((prev) => {
          const found = prev.find((p) => p.key === key);
          if (found) return prev.map((p) => (p.key === key ? { ...p, packs: p.packs + item.packs } : p));
          return [...prev, { ...item, key }];
        });
      },
      setPacks: (key, packs) =>
        setItems((prev) => (packs <= 0 ? prev.filter((p) => p.key !== key) : prev.map((p) => (p.key === key ? { ...p, packs } : p)))),
      remove: (key) => setItems((prev) => prev.filter((p) => p.key !== key)),
      clear: () => setItems([]),
      user,
      privacy,
      accepted: acceptanceIsCurrent(privacy.acceptance),
      createAccount: (name, marketing) => {
        const at = nowIso();
        update(
          (d) => ({
            ...d,
            account: { name, createdAt: at, adultConfirmedAt: at },
            acceptance: { termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION, at, where: 'cadastro' },
            marketing: { optIn: marketing, at, textVersion: MARKETING_TEXT_VERSION },
          }),
          `Conta criada; confirmou ter 18 anos ou mais; aceitou Termos v${TERMS_VERSION} e Privacidade v${PRIVACY_VERSION}; promoções: ${marketing ? 'autorizou' : 'não autorizou'}`,
        );
      },
      acceptTerms: (where) =>
        update(
          (d) => ({ ...d, acceptance: { termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION, at: nowIso(), where } }),
          `Aceitou Termos v${TERMS_VERSION} e Privacidade v${PRIVACY_VERSION} (${where})`,
        ),
      setMarketing: (optIn) =>
        update(
          (d) => ({ ...d, marketing: { optIn, at: nowIso(), textVersion: MARKETING_TEXT_VERSION } }),
          optIn ? 'Autorizou promoções' : 'Retirou a autorização de promoções',
        ),
      logout: () => update((d) => ({ ...d, account: null }), 'Saiu da conta'),
      wipeAll: async () => {
        await wipePrivacy();
        setItems([]);
        setPrivacy(EMPTY);
      },
    };
  }, [items, privacy]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStore = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('StoreProvider ausente');
  return c;
};

export const openWhatsApp = (text: string) =>
  Linking.openURL(`https://wa.me/${STORE.whatsapp}?text=${encodeURIComponent(text)}`);

/** Linhas que registram o aceite e a escolha de promoções na conversa do WhatsApp da loja. */
export function consentLines(p: PrivacyData): string[] {
  const out: string[] = [];
  if (p.acceptance) out.push(`Aceite: Termos v${p.acceptance.termsVersion} e Privacidade v${p.acceptance.privacyVersion} em ${fmtDate(p.acceptance.at)}`);
  if (p.account) out.push('Declarou ter 18 anos ou mais');
  if (p.marketing) out.push(`Promoções pelo WhatsApp: ${p.marketing.optIn ? 'autorizou' : 'não autorizou'} em ${fmtDate(p.marketing.at)}`);
  return out;
}

export function orderMessage(items: CartItem[], total: number, delivery: string, name?: string, privacy?: PrivacyData) {
  const lines = items.map((i) => {
    const p = products.find((x) => x.id === i.productId)!;
    const o = p.options[i.optionIndex];
    return `• ${i.packs}x ${p.name} (${o.qty} ${p.unitLabel}${i.variant ? ', ' + i.variant : ''}) = ${money(itemPrice(i))}`;
  });
  return [
    `Olá, ClubGraf! Quero fazer um pedido pelo app${name ? ` (${name})` : ''}:`,
    '',
    ...lines,
    '',
    `Total dos produtos: ${money(total)}`,
    `Recebimento: ${delivery}`,
    ...(privacy ? ['', ...consentLines(privacy)] : []),
  ].join('\n');
}
