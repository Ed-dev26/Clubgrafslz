import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { categories, products } from '../../src/data';
import { CartButton, ProductCard, ScreenHeader } from '../../src/ui';
import { colors } from '../../src/theme';

export default function CategoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const cat = categories.find((c) => c.id === id);
  const list = products.filter((p) => p.category === id);
  const w = (width - 40 - 14) / 2;
  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader back title={cat?.name ?? 'Categoria'} subtitle={`${list.length} produtos`} right={<CartButton />} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {list.map((p) => (
          <ProductCard key={p.id} product={p} width={w} />
        ))}
        {list.length === 0 && <Text style={{ color: colors.muted }}>Em breve novos produtos aqui.</Text>}
      </ScrollView>
    </View>
  );
}
