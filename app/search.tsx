import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { products } from '../src/data';
import { ProductCard, styles } from '../src/ui';
import { colors } from '../src/theme';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const SUGGESTIONS = ['Camiseta', 'Fotos', 'Plotagem', 'Etiquetas', 'Cartão', 'Banner'];

export default function Search() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [q, setQ] = useState('');
  const list = q ? products.filter((p) => norm(p.name + ' ' + p.description).includes(norm(q))) : products;
  const w = (width - 40 - 14) / 2;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 20, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Pressable onPress={() => router.back()} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Voltar">
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1, height: 48, borderRadius: 24, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 8, borderWidth: 1.5, borderColor: colors.primary }}>
          <Ionicons name="search" size={18} color={colors.primary} />
          <TextInput autoFocus accessibilityLabel="Buscar produtos" value={q} onChangeText={setQ} placeholder="O que você procura?" placeholderTextColor={colors.muted} style={{ flex: 1, fontSize: 15, color: colors.text, outlineStyle: 'none' } as any} />
          {!!q && <Ionicons name="close-circle" size={18} color={colors.muted} onPress={() => setQ('')} />}
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, padding: 20, paddingBottom: 6 }}>
        {SUGGESTIONS.map((t) => (
          <Pressable key={t} onPress={() => setQ(t)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: norm(q) === norm(t) ? colors.navy : '#fff', borderWidth: 1, borderColor: colors.border }}>
            <Text style={{ fontWeight: '700', color: norm(q) === norm(t) ? '#fff' : colors.text, fontSize: 13 }}>{t}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <ScrollView contentContainerStyle={{ padding: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {list.map((p) => <ProductCard key={p.id} product={p} width={w} />)}
        {list.length === 0 && <Text style={{ color: colors.muted }}>Nada encontrado para “{q}”. Fale com a gente no WhatsApp!</Text>}
      </ScrollView>
    </View>
  );
}
