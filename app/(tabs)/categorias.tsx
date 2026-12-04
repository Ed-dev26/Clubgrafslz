import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { categories, products } from '../../src/data';
import { CartButton, ScreenHeader } from '../../src/ui';
import { colors, radius, shadow } from '../../src/theme';

export default function Categorias() {
  const { width } = useWindowDimensions();
  const w = (width - 40 - 14) / 2;
  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Produtos" subtitle="Escolha uma categoria" right={<CartButton />} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 130, gap: 14 }}>
        <Pressable style={s.search} onPress={() => router.push('/search')} accessibilityRole="search" accessibilityLabel="Buscar produtos">
          <Ionicons name="search" size={20} color={colors.muted} />
          <Text style={{ color: colors.muted }}>Buscar produto</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          {categories.map((c) => {
            const n = products.filter((p) => p.category === c.id).length;
            return (
              <Pressable key={c.id} onPress={() => router.push(`/category/${c.id}`)} accessibilityRole="button" accessibilityLabel={`Categoria ${c.name}`} style={[s.tile, { width: w }]}>
                <View style={[s.icon, { backgroundColor: c.color }]}>
                  <Ionicons name={c.icon} size={24} color="#fff" />
                </View>
                <Text style={s.name}>{c.name}</Text>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={s.count}>{n} {n === 1 ? 'produto' : 'produtos'}</Text>
                  <Ionicons name="arrow-forward-circle" size={22} color={c.color} />
                </View>
                <View style={[s.blob, { backgroundColor: c.color + '14' }]} />
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  search: { height: 50, borderRadius: 25, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, borderWidth: 1, borderColor: colors.border },
  tile: { backgroundColor: '#fff', borderRadius: radius.lg, padding: 16, gap: 10, overflow: 'hidden', ...shadow },
  icon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15, fontWeight: '800', color: colors.text, minHeight: 38 },
  count: { fontSize: 12, color: colors.muted },
  blob: { position: 'absolute', width: 120, height: 120, borderRadius: 60, right: -40, top: -40 },
});
