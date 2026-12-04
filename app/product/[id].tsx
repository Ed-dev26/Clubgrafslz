import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PRICES_ARE_EXAMPLES, products } from '../../src/data';
import { Button, CartButton, ExampleNotice, ProductImage, styles as ui } from '../../src/ui';
import { colors, money, radius, shadow } from '../../src/theme';
import { openWhatsApp, useStore } from '../../src/store';

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = products.find((x) => x.id === id);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { add } = useStore();
  const [opt, setOpt] = useState(0);
  const [variant, setVariant] = useState(p?.variants?.values[0]);
  const [packs, setPacks] = useState(1);
  const [art, setArt] = useState<'tenho' | 'criar'>('tenho');
  const [added, setAdded] = useState(false);
  if (!p) return null;
  const o = p.options[opt];
  const total = o.price * packs;

  const onAdd = () => {
    add({ productId: p.id, optionIndex: opt, variant, packs, notes: art === 'criar' ? 'Criar arte' : 'Tenho a arte' });
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
        <View style={{ height: Math.min(width, 520), backgroundColor: '#E8ECF6' }}>
          <ProductImage product={p} iconSize={80} />
          <View style={[s.topBar, { top: insets.top + 10 }]}>
            <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={ui.iconBtn} accessibilityRole="button" accessibilityLabel="Voltar">
              <Ionicons name="chevron-back" size={22} color={colors.text} />
            </Pressable>
            <CartButton />
          </View>
        </View>

        <View style={s.sheet}>
          {p.tag && <Text style={s.tag}>{p.tag}</Text>}
          <Text style={s.title} accessibilityRole="header">{p.name}</Text>
          <Text style={s.desc}>{p.description}</Text>

          <View style={s.infoRow}>
            <View style={s.info}><Ionicons name="time-outline" size={18} color={colors.primary} /><Text style={s.infoText}>{p.deadline}*</Text></View>
            <View style={s.info}><Ionicons name="storefront-outline" size={18} color={colors.primary} /><Text style={s.infoText}>Retirada grátis</Text></View>
            <View style={s.info}><Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} /><Text style={s.infoText}>Prova de arte</Text></View>
          </View>

          <Text style={s.foot}>*O prazo conta a partir da aprovação da arte e do pagamento do sinal.</Text>
          {PRICES_ARE_EXAMPLES && <View style={{ marginTop: 12 }}><ExampleNotice /></View>}

          {p.variants && (
            <>
              <Text style={s.label}>{p.variants.label}</Text>
              <View style={s.chips}>
                {p.variants.values.map((v) => (
                  <Pressable key={v} onPress={() => setVariant(v)} accessibilityRole="radio" aria-checked={variant === v} style={[s.chip, variant === v && s.chipOn]}>
                    <Text style={[s.chipText, variant === v && { color: '#fff' }]}>{v}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}

          <Text style={s.label}>Quantidade</Text>
          <View style={{ gap: 10 }}>
            {p.options.map((x, i) => {
              const on = i === opt;
              const unit = x.price / x.qty;
              return (
                <Pressable key={i} onPress={() => setOpt(i)} accessibilityRole="radio" aria-checked={on} style={[s.opt, on && s.optOn]}>
                  <View style={[s.radio, on && { borderColor: colors.primary }]}>{on && <View style={s.radioDot} />}</View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.optTitle}>{x.qty} {p.unitLabel}</Text>
                    <Text style={s.optSub}>{money(unit)} cada</Text>
                  </View>
                  <Text style={s.optPrice}>{money(x.price)}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={s.label}>Arte</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {([['tenho', 'cloud-upload-outline', 'Já tenho a arte', 'Envie depois pelo WhatsApp'], ['criar', 'color-palette-outline', 'Criem pra mim', 'Nossa equipe cria']] as const).map(([k, icon, t, sub]) => (
              <Pressable key={k} onPress={() => setArt(k)} accessibilityRole="radio" aria-checked={art === k} style={[s.art, art === k && s.optOn]}>
                <Ionicons name={icon} size={24} color={art === k ? colors.primary : colors.muted} />
                <Text style={s.optTitle}>{t}</Text>
                <Text style={s.optSub}>{sub}</Text>
              </Pressable>
            ))}
          </View>

          <Pressable style={s.help} accessibilityRole="button" onPress={() => openWhatsApp(`Olá! Tenho uma dúvida sobre: ${p.name}`)}>
            <Ionicons name="logo-whatsapp" size={20} color={colors.whatsapp} />
            <Text style={{ flex: 1, color: colors.text, fontWeight: '600' }}>Dúvidas? Fale com a gente</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        </View>
      </ScrollView>

      <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        <View style={s.stepper}>
          <Pressable onPress={() => setPacks(Math.max(1, packs - 1))} hitSlop={8} accessibilityRole="button" accessibilityLabel="Diminuir quantidade"><Ionicons name="remove" size={20} color={colors.text} /></Pressable>
          <Text style={{ fontWeight: '800', fontSize: 16, minWidth: 18, textAlign: 'center' }}>{packs}</Text>
          <Pressable onPress={() => setPacks(packs + 1)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Aumentar quantidade"><Ionicons name="add" size={20} color={colors.text} /></Pressable>
        </View>
        <Button
          title={added ? 'Adicionado!' : `Adicionar ${money(total)}`}
          icon={added ? 'checkmark-circle' : undefined}
          variant={added ? 'dark' : 'primary'}
          onPress={added ? () => router.push('/cart') : onAdd}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  foot: { fontSize: 12, color: colors.muted, marginTop: 8 },
  topBar: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between' },
  sheet: { marginTop: -28, backgroundColor: colors.bg, borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 20, paddingTop: 24 },
  tag: { alignSelf: 'flex-start', backgroundColor: colors.accent, color: colors.navy, fontWeight: '800', fontSize: 12, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, overflow: 'hidden', marginBottom: 8 },
  title: { fontSize: 25, fontWeight: '900', color: colors.text, letterSpacing: -0.5 },
  desc: { fontSize: 14, color: colors.muted, marginTop: 8, lineHeight: 20 },
  infoRow: { flexDirection: 'row', gap: 8, marginTop: 16 },
  info: { flex: 1, backgroundColor: '#fff', borderRadius: radius.md, padding: 10, alignItems: 'center', gap: 4 },
  infoText: { fontSize: 11.5, fontWeight: '700', color: colors.text, textAlign: 'center' },
  label: { fontSize: 16, fontWeight: '800', color: colors.text, marginTop: 22, marginBottom: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { fontWeight: '700', color: colors.text },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: radius.md, padding: 14, borderWidth: 1.5, borderColor: 'transparent' },
  optOn: { borderColor: colors.primary, backgroundColor: '#F0F4FF' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.primary },
  optTitle: { fontWeight: '800', color: colors.text, fontSize: 14 },
  optSub: { color: colors.muted, fontSize: 12, marginTop: 2 },
  optPrice: { fontWeight: '900', color: colors.primary, fontSize: 16 },
  art: { flex: 1, backgroundColor: '#fff', borderRadius: radius.md, padding: 14, gap: 4, borderWidth: 1.5, borderColor: 'transparent' },
  help: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: radius.md, padding: 14, marginTop: 20 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 14, backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, ...shadow, shadowOpacity: 0.12 },
  stepper: { height: 54, borderRadius: 27, backgroundColor: colors.bg, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 },
});
