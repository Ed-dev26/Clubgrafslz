// Registro do aceite e das escolhas de privacidade, guardado só neste aparelho.
// LGPD art. 8º, § 2º: quem precisa provar o aceite é a empresa. Por isso guardamos data, hora e versão,
// e a mesma informação vai junto no pedido do WhatsApp (fica registrada na conversa da loja).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PRIVACY_VERSION, TERMS_VERSION } from './legal';

export const STORAGE_KEY = 'clubgraf:dados:v1';

export type Acceptance = { termsVersion: string; privacyVersion: string; at: string; where: 'cadastro' | 'carrinho' };
export type Marketing = { optIn: boolean; at: string; textVersion: string };
export type LogEntry = { at: string; event: string };
export type PrivacyData = {
  account: { name: string; createdAt: string; adultConfirmedAt: string } | null;
  acceptance: Acceptance | null;
  marketing: Marketing | null;
  log: LogEntry[];
};

export const EMPTY: PrivacyData = { account: null, acceptance: null, marketing: null, log: [] };

/** Texto exato da caixa de promoções. Se mudar, aumente a versão. */
export const MARKETING_TEXT = 'Quero receber promoções e novidades da ClubGraf pelo WhatsApp. Posso cancelar quando quiser.';
export const MARKETING_TEXT_VERSION = '1';

export const nowIso = () => new Date().toISOString();

export const fmtDate = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** O aceite guardado vale para a versão atual dos termos e da política? */
export const acceptanceIsCurrent = (a: Acceptance | null) =>
  !!a && a.termsVersion === TERMS_VERSION && a.privacyVersion === PRIVACY_VERSION;

export async function loadPrivacy(): Promise<PrivacyData> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    const v = JSON.parse(raw);
    return { ...EMPTY, ...v, log: Array.isArray(v.log) ? v.log : [] };
  } catch {
    return EMPTY;
  }
}

export async function savePrivacy(d: PrivacyData) {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(d));
  } catch {
    // Sem espaço ou armazenamento indisponível: o app continua funcionando.
  }
}

export async function wipePrivacy() {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch {}
}
