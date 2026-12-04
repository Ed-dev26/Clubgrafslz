import React from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { categories, Product } from './data';
import { colors, money, radius, shadow } from './theme';
import { useStore } from './store';

export const logo = require('../assets/images/logo-ig.png');

export function CmykDots({ size = 6 }: { size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: size / 2 }}>
      {[colors.cyan, colors.magenta, colors.yellow, colors.navy].map((c) => (
        <View key={c} style={{ width: size, height: size, borderRadius: size, backgroundColor: c }} />
      ))}
    </View>
  );
}

export function ProductImage({ product, style, iconSize = 44 }: { product: Product; style?: ViewStyle; iconSize?: number }) {
  if (product.image) {
    return <Image source={product.image} accessibilityLabel={`Foto: ${product.name}`} style={[{ width: '100%', height: '100%' }, style as any]} contentFit="cover" transition={200} />;
  }
  const cat = categories.find((c) => c.id === product.category);
  const c = cat?.color ?? colors.primary;
  return (
    <LinearGradient colors={[c, colors.navy]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.ph, style]} accessible={false} importantForAccessibility="no-hide-descendants">
      <View style={styles.phRing}>
        <Ionicons name={product.icon} size={iconSize} color="#fff" />
      </View>
      <View style={{ position: 'absolute', bottom: 10, left: 10 }}>
        <CmykDots size={5} />
      </View>
    </LinearGradient>
  );
}

export function ProductCard({ product, width }: { product: Product; width: number }) {
  const o = product.options[0];
  return (
    <Pressable
      onPress={() => router.push(`/product/${product.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${product.name}, a partir de ${o.qty} ${product.unitLabel} por ${money(o.price)}`}
      style={({ pressed }) => [styles.card, { width, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <View style={{ height: width, backgroundColor: '#EEF1F8' }}>
        <ProductImage product={product} />
        {product.tag && (
          <View style={styles.tag}>
            <Text style={styles.tagText}>{product.tag}</Text>
          </View>
        )}
      </View>
      <View style={{ padding: 12, gap: 4 }}>
        <Text numberOfLines={2} style={styles.cardTitle}>{product.name}</Text>
        <Text style={styles.cardSub}>a partir de {o.qty} {product.unitLabel}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 }}>
          <Text style={styles.price}>{money(o.price)}</Text>
          <View style={styles.plus}>
            <Ionicons name="add" size={18} color="#fff" />
          </View>
        </View>
      </View>
    </Pressable>
  );
}

export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action && (
        <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button">
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function CartButton({ dark }: { dark?: boolean }) {
  const { count } = useStore();
  return (
    <Pressable onPress={() => router.push('/cart')} accessibilityRole="button" accessibilityLabel={count > 0 ? `Carrinho, ${count} ${count === 1 ? 'item' : 'itens'}` : 'Carrinho vazio'} style={[styles.iconBtn, dark && { backgroundColor: 'rgba(255,255,255,0.14)' }]}>
      <Ionicons name="bag-handle-outline" size={22} color={dark ? '#fff' : colors.text} />
      {count > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function ScreenHeader({ title, subtitle, back, right }: { title: string; subtitle?: string; back?: boolean; right?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
        {back && (
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel="Voltar" style={styles.iconBtn}>
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </Pressable>
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} accessibilityRole="header">{title}</Text>
          {subtitle && <Text style={styles.headerSub}>{subtitle}</Text>}
        </View>
      </View>
      {right}
    </View>
  );
}

export function Button({ title, onPress, icon, variant = 'primary', style, disabled }: {
  title: string; onPress?: () => void; icon?: React.ComponentProps<typeof Ionicons>['name'];
  variant?: 'primary' | 'dark' | 'light' | 'whatsapp' | 'danger'; style?: ViewStyle; disabled?: boolean;
}) {
  // Verde do WhatsApp com texto escuro: o branco sobre #25D366 não tem contraste suficiente.
  const bg = { primary: colors.primary, dark: colors.navy, light: '#fff', whatsapp: colors.whatsapp, danger: '#B42318' }[variant];
  const fg = disabled ? '#4A5170' : variant === 'light' ? colors.text : variant === 'whatsapp' ? colors.navy : '#fff';
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      aria-disabled={!!disabled}
      style={({ pressed }) => [styles.btn, { backgroundColor: disabled ? '#C9CFE0' : bg, opacity: pressed ? 0.85 : 1 }, variant === 'light' && { borderWidth: 1, borderColor: colors.border }, style]}
    >
      {icon && <Ionicons name={icon} size={20} color={fg} />}
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.btnText, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

/** Caixa de marcar acessível. Começa desmarcada: quem marca é sempre a pessoa. */
export function CheckRow({ checked, onToggle, children, label }: { checked: boolean; onToggle: () => void; children: React.ReactNode; label: string }) {
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      aria-checked={checked}
      accessibilityLabel={label}
      style={styles.check}
    >
      <View style={[styles.box, checked && styles.boxOn]}>{checked && <Ionicons name="checkmark" size={16} color="#fff" />}</View>
      <View style={{ flex: 1 }}>{children}</View>
    </Pressable>
  );
}

/** Links para os documentos legais (rodapé das telas). */
export function LegalLinks() {
  const links = [['termos', 'Termos'], ['privacidade', 'Privacidade'], ['trocas', 'Trocas'], ['empresa', 'Empresa']] as const;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 4 }}>
      {links.map(([id, label], i) => (
        <Text key={id} style={{ fontSize: 12, color: colors.muted }}>
          {i > 0 && '·  '}
          <Text onPress={() => router.push(`/legal/${id}`)} accessibilityRole="link" style={{ color: colors.primary, fontWeight: '700', textDecorationLine: 'underline' }}>{label}</Text>
        </Text>
      ))}
    </View>
  );
}

/** Aviso enquanto os preços e prazos do app forem de exemplo (CDC art. 30: o preço anunciado obriga). */
export function ExampleNotice() {
  return (
    <View style={styles.notice} accessibilityRole="text">
      <Ionicons name="information-circle-outline" size={18} color="#7A4B00" />
      <Text style={styles.noticeText}>Preços e prazos de exemplo. A ClubGraf confirma o valor total e o prazo no WhatsApp antes de você pagar.</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  check: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 6 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center', marginTop: 1, backgroundColor: '#fff' },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  notice: { flexDirection: 'row', gap: 8, backgroundColor: '#FFF4D6', borderRadius: 14, padding: 12, alignItems: 'flex-start' },
  noticeText: { flex: 1, color: '#7A4B00', fontSize: 12.5, lineHeight: 17 },
  ph: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  phRing: { width: 92, height: 92, borderRadius: 46, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, overflow: 'hidden', ...shadow },
  tag: { position: 'absolute', top: 10, left: 10, backgroundColor: colors.accent, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 20 },
  tagText: { fontSize: 11, fontWeight: '800', color: colors.navy },
  cardTitle: { fontSize: 14, fontWeight: '700', color: colors.text, minHeight: 36 },
  cardSub: { fontSize: 12, color: colors.muted },
  price: { fontSize: 16, fontWeight: '800', color: colors.primary },
  plus: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  section: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingHorizontal: 20, marginTop: 26, marginBottom: 12 },
  sectionTitle: { fontSize: 19, fontWeight: '800', color: colors.text, letterSpacing: -0.3 },
  sectionAction: { fontSize: 13, fontWeight: '700', color: colors.primary },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', ...shadow, shadowOpacity: 0.05 },
  badge: { position: 'absolute', top: 4, right: 4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.magenta, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 14, backgroundColor: colors.bg },
  headerTitle: { fontSize: 26, fontWeight: '800', color: colors.text, letterSpacing: -0.5 },
  headerSub: { fontSize: 13, color: colors.muted, marginTop: 2 },
  btn: { height: 54, borderRadius: 27, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 22 },
  btnText: { fontSize: 15.5, fontWeight: '800', flexShrink: 1 },
});
