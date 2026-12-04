import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PRICES_ARE_EXAMPLES, products, STORE } from '../src/data';
import { Button, CheckRow, ExampleNotice, ProductImage, ScreenHeader } from '../src/ui';
import { colors, money, radius, shadow } from '../src/theme';
import { itemPrice, openWhatsApp, orderMessage, useStore } from '../src/store';
import { PRIVACY_VERSION, TERMS_VERSION } from '../src/legal';

export default function Cart() {
  const insets = useSafeAreaInsets();
  const { items, total, setPacks, user, accepted, acceptTerms, privacy } = useStore();
  const [delivery, setDelivery] = useState<'retirada' | 'entrega'>('retirada');
  const [agree, setAgree] = useState(false);
  const [tried, setTried] = useState(false);
  const canSend = accepted || agree;

  if (items.length === 0) {
    return (
      <View style={{ flex: 1 }}>
        <ScreenHeader back title="Carrinho" />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 12 }}>
          <View style={s.emptyIcon}><Ionicons name="bag-handle-outline" size={44} color={colors.primary} /></View>
          <Text style={{ fontSize: 20, fontWeight: '900', color: colors.text }}>Seu carrinho está vazio</Text>
          <Text style={{ color: colors.muted, textAlign: 'center' }}>Explore nossos produtos e comece a personalizar.</Text>
          <Button title="Ver produtos" icon="grid-outline" onPress={() => router.replace('/categorias')} style={{ marginTop: 8, alignSelf: 'stretch' }} />
        </View>
      </View>
    );
  }

  const label = delivery === 'retirada' ? `Retirada na loja (${STORE.address})` : 'Entrega (combinar endereço e frete)';

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader back title="Carrinho" subtitle={`${items.length} ${items.length === 1 ? 'item' : 'itens'}`} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 12, paddingBottom: 230 }}>
        {items.map((i) => {
          const p = products.find((x) => x.id === i.productId)!;
          const o = p.options[i.optionIndex];
          return (
            <View key={i.key} style={s.item}>
              <View style={s.thumb}><ProductImage product={p} iconSize={26} /></View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text numberOfLines={2} style={s.name}>{p.name}</Text>
                <Text style={s.sub}>{o.qty} {p.unitLabel}{i.variant ? ` · ${i.variant}` : ''}</Text>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                  <Text style={s.price}>{money(itemPrice(i))}</Text>
                  <View style={s.stepper}>
                    <Pressable onPress={() => setPacks(i.key, i.packs - 1)} hitSlop={8} accessibilityRole="button" accessibilityLabel={i.packs === 1 ? `Remover ${p.name}` : `Diminuir ${p.name}`}>
                      <Ionicons name={i.packs === 1 ? 'trash-outline' : 'remove'} size={16} color={i.packs === 1 ? colors.danger : colors.text} />
                    </Pressable>
                    <Text style={{ fontWeight: '800' }}>{i.packs}</Text>
                    <Pressable onPress={() => setPacks(i.key, i.packs + 1)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Aumentar ${p.name}`}><Ionicons name="add" size={16} color={colors.text} /></Pressable>
                  </View>
                </View>
              </View>
            </View>
          );
        })}

        <Text style={s.label}>Como quer receber?</Text>
        {([['retirada', 'storefront-outline', 'Retirar na loja', STORE.address + ' · grátis'], ['entrega', 'bicycle-outline', 'Receber em casa', 'Frete combinado no WhatsApp']] as const).map(([k, icon, t, sub]) => (
          <Pressable key={k} onPress={() => setDelivery(k)} accessibilityRole="radio" aria-checked={delivery === k} accessibilityLabel={`${t}. ${sub}`} style={[s.opt, delivery === k && s.optOn]}>
            <Ionicons name={icon} size={22} color={delivery === k ? colors.primary : colors.muted} />
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{t}</Text>
              <Text style={s.sub}>{sub}</Text>
            </View>
            <Ionicons name={delivery === k ? 'radio-button-on' : 'radio-button-off'} size={22} color={delivery === k ? colors.primary : colors.border} />
          </Pressable>
        ))}

        <Text style={s.label}>Pagamento</Text>
        <View style={s.info}>
          <Text style={s.infoText}>Nada é cobrado no app. A ClubGraf confirma a arte, o valor total (com frete, se houver) e o prazo no WhatsApp antes de você pagar.</Text>
          <Text style={s.infoText}>{total < 150 ? 'Pedidos abaixo de R$ 150,00 são pagos 100% antes da produção.' : '50% para começar a produção e 50% na retirada.'}</Text>
          <Text style={s.infoText}>Você pode desistir em até 7 dias depois de receber.{' '}
            <Text style={s.link} onPress={() => router.push('/legal/trocas')} accessibilityRole="link">Ver trocas e arrependimento</Text>
          </Text>
        </View>
        {PRICES_ARE_EXAMPLES && <ExampleNotice />}

        {!accepted && (
          <View style={s.agree}>
            <CheckRow checked={agree} onToggle={() => setAgree(!agree)} label="Li e aceito os Termos de uso e a Política de privacidade">
              <Text style={{ fontSize: 14, color: colors.text, lineHeight: 20 }}>
                Li e aceito os{' '}
                <Text style={s.link} onPress={() => router.push('/legal/termos')} accessibilityRole="link">Termos de uso</Text>
                {' '}e a{' '}
                <Text style={s.link} onPress={() => router.push('/legal/privacidade')} accessibilityRole="link">Política de privacidade</Text>
              </Text>
            </CheckRow>
            {tried && !agree && <Text style={s.err}>Marque a caixa para enviar o pedido.</Text>}
          </View>
        )}
      </ScrollView>

      <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 12 }}>
          <View>
            <Text style={{ color: colors.muted, fontSize: 15 }}>Total dos produtos</Text>
            <Text style={{ color: colors.muted, fontSize: 12 }}>{delivery === 'retirada' ? 'Retirada grátis · sem outras taxas' : 'Frete informado antes de pagar'}</Text>
          </View>
          <Text style={{ fontSize: 22, fontWeight: '900', color: colors.text }}>{money(total)}</Text>
        </View>
        <Button
          title="Enviar pedido no WhatsApp"
          icon="logo-whatsapp"
          variant="whatsapp"
          disabled={tried && !canSend}
          onPress={() => {
            setTried(true);
            if (!canSend) return;
            // Registra o aceite antes de montar a mensagem, para ele ir junto no pedido.
            let p = privacy;
            if (!accepted) {
              acceptTerms('carrinho');
              p = { ...privacy, acceptance: { termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION, at: new Date().toISOString(), where: 'carrinho' } };
            }
            openWhatsApp(orderMessage(items, total, label, user?.name, p));
          }}
        />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  emptyIcon: { width: 96, height: 96, borderRadius: 48, backgroundColor: '#E5EBFF', alignItems: 'center', justifyContent: 'center' },
  item: { flexDirection: 'row', gap: 12, backgroundColor: '#fff', borderRadius: radius.lg, padding: 12, ...shadow },
  thumb: { width: 84, height: 84, borderRadius: radius.md, overflow: 'hidden', backgroundColor: '#EEF1F8' },
  name: { fontWeight: '800', color: colors.text, fontSize: 14 },
  sub: { color: colors.muted, fontSize: 12 },
  price: { fontWeight: '900', color: colors.primary, fontSize: 16 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.bg, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 },
  info: { backgroundColor: '#fff', borderRadius: radius.md, padding: 14, gap: 8 },
  infoText: { color: colors.text, fontSize: 13, lineHeight: 19 },
  link: { color: colors.primary, fontWeight: '800', textDecorationLine: 'underline' },
  agree: { backgroundColor: '#fff', borderRadius: radius.md, padding: 12, borderWidth: 1.5, borderColor: colors.primary },
  err: { color: '#B42318', fontSize: 12.5, marginLeft: 36 },
  label: { fontSize: 16, fontWeight: '800', color: colors.text, marginTop: 14 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: radius.md, padding: 14, borderWidth: 1.5, borderColor: 'transparent' },
  optOn: { borderColor: colors.primary, backgroundColor: '#F0F4FF' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', padding: 20, borderTopLeftRadius: 26, borderTopRightRadius: 26, ...shadow, shadowOpacity: 0.12 },
});
