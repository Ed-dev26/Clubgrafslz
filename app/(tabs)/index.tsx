import React, { useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { banners, categories, products, STORE } from '../../src/data';
import { CartButton, CmykDots, LegalLinks, logo, ProductCard, SectionTitle } from '../../src/ui';
import { colors, radius, shadow } from '../../src/theme';
import { openWhatsApp, useStore } from '../../src/store';

export default function Home() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user } = useStore();
  const [slide, setSlide] = useState(0);
  const bannerW = width - 40;
  const cardW = (width - 40 - 14) / 2;

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    setSlide(Math.round(e.nativeEvent.contentOffset.x / (bannerW + 12)));

  const fast = products.filter((p) => p.deadline === 'Na hora' || p.deadline.startsWith('1') || p.deadline.startsWith('2'));
  const best = ['camiseta', 'blocos', 'etiquetas', 'trofeu', 'necessaire', 'cartao'].map((id) => products.find((p) => p.id === id)!);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
      <LinearGradient colors={[colors.navy, colors.primaryDark]} style={[s.hero, { paddingTop: insets.top + 14 }]}>
        <View style={s.topRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Image source={logo} style={s.logo} accessibilityLabel="Logo da ClubGraf" />
            <View>
              <Text style={s.brand}>ClubGraf</Text>
              <Text style={s.brandSub}>Soluções Gráficas</Text>
            </View>
          </View>
          <CartButton dark />
        </View>
        <Text style={s.hello}>Olá, {user?.name ?? 'visitante'} 👋</Text>
        <Text style={s.helloBig}>O que vamos imprimir hoje?</Text>
        <Pressable style={s.search} onPress={() => router.push('/search')} accessibilityRole="search" accessibilityLabel="Buscar produtos">
          <Ionicons name="search" size={20} color={colors.muted} />
          <Text style={s.searchText}>Buscar cartões, camisas, banners...</Text>
          <View style={s.searchIcon}>
            <Ionicons name="options-outline" size={18} color="#fff" />
          </View>
        </Pressable>
      </LinearGradient>

      <ScrollView
        horizontal
        pagingEnabled={false}
        snapToInterval={bannerW + 12}
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
        style={{ marginTop: -46 }}
      >
        {banners.map((b) => (
          <Pressable key={b.id} onPress={() => router.push(b.link as any)} accessibilityRole="button" accessibilityLabel={`${b.title.replace('\n', ' ')}. ${b.subtitle}. ${b.cta}`} style={[s.banner, { width: bannerW }]}>
            <LinearGradient colors={b.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            <View style={{ flex: 1, padding: 18, justifyContent: 'space-between' }}>
              <View>
                <Text style={s.bannerTitle}>{b.title}</Text>
                <Text style={s.bannerSub}>{b.subtitle}</Text>
              </View>
              <View style={s.bannerCta}>
                <Text style={s.bannerCtaText}>{b.cta}</Text>
                <Ionicons name="arrow-forward" size={14} color={colors.navy} />
              </View>
            </View>
            <Image source={b.image} style={s.bannerImg} contentFit="cover" accessible={false} />
          </Pressable>
        ))}
      </ScrollView>
      <View style={s.dots}>
        {banners.map((b, i) => (
          <View key={b.id} style={[s.dot, i === slide && s.dotOn]} />
        ))}
      </View>

      <SectionTitle title="Categorias" action="Ver todas" onAction={() => router.push('/categorias')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}>
        {categories.map((c) => (
          <Pressable key={c.id} style={s.cat} onPress={() => router.push(`/category/${c.id}`)} accessibilityRole="button" accessibilityLabel={`Categoria ${c.name}`}>
            <View style={[s.catIcon, { backgroundColor: c.color + '18' }]}>
              <Ionicons name={c.icon} size={26} color={c.color} />
            </View>
            <Text numberOfLines={2} style={s.catText}>{c.name}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <SectionTitle title="⚡ Prazos curtos" action="Ver mais" onAction={() => router.push('/categorias')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 14, paddingBottom: 6 }}>
        {fast.map((p) => (
          <ProductCard key={p.id} product={p} width={cardW * 0.92} />
        ))}
      </ScrollView>

      <SectionTitle title="Destaques" />
      <View style={s.grid}>
        {best.map((p) => (
          <ProductCard key={p.id} product={p} width={cardW} />
        ))}
      </View>

      <Pressable style={s.wa} accessibilityRole="button" accessibilityLabel="Não achou o que precisa? Peça um orçamento no WhatsApp" onPress={() => openWhatsApp('Olá, ClubGraf! Vim pelo app e quero um orçamento.')}>
        <View style={s.waIcon}>
          <Ionicons name="logo-whatsapp" size={28} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.waTitle}>Não achou o que precisa?</Text>
          <Text style={s.waSub}>Peça um orçamento personalizado no WhatsApp</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.navy} />
      </Pressable>

      <View style={{ flexDirection: 'row', gap: 14, paddingHorizontal: 20, marginTop: 14 }}>
        <Pressable style={s.mini} onPress={() => router.push('/loja')} accessibilityRole="button">
          <Ionicons name="location" size={22} color={colors.primary} />
          <Text style={s.miniTitle}>Retire na loja</Text>
          <Text style={s.miniSub}>{STORE.address}</Text>
        </Pressable>
        <Pressable style={s.mini} onPress={() => router.push(user ? '/pedidos' : '/login')} accessibilityRole="button">
          <Ionicons name={user ? 'cube' : 'person-circle'} size={22} color={colors.magenta} />
          <Text style={s.miniTitle}>{user ? 'Meus pedidos' : 'Crie sua conta'}</Text>
          <Text style={s.miniSub}>{user ? 'Acompanhe pelo WhatsApp' : 'Seu nome já vai nos pedidos'}</Text>
        </Pressable>
      </View>

      <View style={{ alignItems: 'center', marginTop: 26, gap: 8 }}>
        <CmykDots />
        <Text style={{ color: colors.muted, fontSize: 12 }}>ClubGraf · Soluções Gráficas · @{STORE.instagram}</Text>
        <LegalLinks />
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  hero: { paddingHorizontal: 20, paddingBottom: 66, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  logo: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: 'rgba(255,255,255,0.3)' },
  brand: { color: '#fff', fontSize: 18, fontWeight: '900', letterSpacing: -0.3 },
  brandSub: { color: '#9AB0FF', fontSize: 11, fontWeight: '600' },
  hello: { color: '#C7D2FF', fontSize: 14, marginTop: 22 },
  helloBig: { color: '#fff', fontSize: 26, fontWeight: '900', letterSpacing: -0.6, marginTop: 4 },
  search: { marginTop: 18, height: 54, backgroundColor: '#fff', borderRadius: 27, flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 6, gap: 10 },
  searchText: { flex: 1, color: colors.muted, fontSize: 14 },
  searchIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  banner: { height: 176, borderRadius: radius.xl, overflow: 'hidden', flexDirection: 'row', ...shadow, shadowOpacity: 0.18 },
  bannerImg: { width: 150, height: '100%' as any, borderTopLeftRadius: 60 },
  bannerTitle: { color: '#fff', fontSize: 21, fontWeight: '900', letterSpacing: -0.5, lineHeight: 24 },
  bannerSub: { color: 'rgba(255,255,255,0.85)', fontSize: 12, marginTop: 6 },
  bannerCta: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 6, backgroundColor: colors.accent, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  bannerCtaText: { color: colors.navy, fontWeight: '800', fontSize: 13 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 12 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#C9CFE0' },
  dotOn: { width: 20, backgroundColor: colors.primary },
  cat: { width: 76, alignItems: 'center', gap: 8 },
  catIcon: { width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  catText: { fontSize: 11.5, fontWeight: '600', color: colors.text, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingHorizontal: 20 },
  wa: { marginHorizontal: 20, marginTop: 26, backgroundColor: '#DCFCE7', borderRadius: radius.lg, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
  waIcon: { width: 52, height: 52, borderRadius: 18, backgroundColor: colors.whatsapp, alignItems: 'center', justifyContent: 'center' },
  waTitle: { fontSize: 16, fontWeight: '800', color: colors.navy },
  waSub: { fontSize: 13, color: '#305A3F', marginTop: 2 },
  mini: { flex: 1, backgroundColor: '#fff', borderRadius: radius.lg, padding: 16, gap: 6, ...shadow },
  miniTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  miniSub: { fontSize: 12, color: colors.muted },
});
