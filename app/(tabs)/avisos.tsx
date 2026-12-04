import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { notifications, products } from '../../src/data';
import { ProductImage, ScreenHeader } from '../../src/ui';
import { colors, radius, shadow } from '../../src/theme';

export default function Avisos() {
  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Avisos" subtitle="Novidades da ClubGraf" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 12, paddingBottom: 130 }}>
        {notifications.map((n, idx) => {
          const p = products.find((x) => x.id === n.product)!;
          return (
            <Pressable key={n.id} onPress={() => router.push(`/product/${p.id}`)} accessibilityRole="button" accessibilityLabel={`${n.title}. ${n.body}`} style={s.card}>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={[s.icon, { backgroundColor: n.color + '1A' }]}>
                  <Ionicons name={n.icon} size={22} color={n.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={s.title} numberOfLines={2}>{n.title}</Text>
                    {idx < 2 && <View style={s.unread} />}
                  </View>
                  <Text style={s.time}>{n.time}</Text>
                </View>
              </View>
              <Text style={s.body}>{n.body}</Text>
              {p.image && (
                <View style={s.img}>
                  <ProductImage product={p} />
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: radius.lg, padding: 16, gap: 10, ...shadow },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '800', color: colors.text, flexShrink: 1 },
  unread: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.magenta },
  time: { fontSize: 12, color: colors.muted, marginTop: 2 },
  body: { fontSize: 14, color: '#3A4260', lineHeight: 20 },
  img: { height: 140, borderRadius: radius.md, overflow: 'hidden' },
});
