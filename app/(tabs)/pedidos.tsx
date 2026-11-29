import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { orders, orderSteps } from '../../src/data';
import { Button, ScreenHeader } from '../../src/ui';
import { colors, money, radius, shadow } from '../../src/theme';
import { openWhatsApp, useStore } from '../../src/store';

export default function Pedidos() {
  const { user } = useStore();
  if (!user) {
    return (
      <View style={{ flex: 1 }}>
        <ScreenHeader title="Pedidos" />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 12, paddingBottom: 120 }}>
          <View style={s.emptyIcon}><Ionicons name="cube-outline" size={44} color={colors.primary} /></View>
          <Text style={{ fontSize: 20, fontWeight: '900', color: colors.text }}>Acompanhe seus pedidos</Text>
          <Text style={{ color: colors.muted, textAlign: 'center' }}>Entre na sua conta para ver o status da produção em tempo real.</Text>
          <Button title="Entrar ou cadastrar" icon="person-outline" onPress={() => router.push('/login')} style={{ alignSelf: 'stretch', marginTop: 8 }} />
        </View>
      </View>
    );
  }
  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Pedidos" subtitle="Acompanhe a produção" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 14, paddingBottom: 130 }}>
        {orders.map((o) => {
          const done = o.status >= orderSteps.length - 1;
          return (
            <View key={o.id} style={s.card}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={s.id}>Pedido #{o.id}</Text>
                <View style={[s.status, { backgroundColor: done ? '#DCFCE7' : '#E5EBFF' }]}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: done ? '#067647' : colors.primary }}>{orderSteps[o.status]}</Text>
                </View>
              </View>
              <Text style={s.title}>{o.title}</Text>
              <Text style={s.sub}>{o.qty} · {o.date} · {money(o.total)}</Text>
              <View style={s.track}>
                {orderSteps.map((st, i) => (
                  <View key={st} style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
                    <View style={[s.node, i <= o.status && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
                      {i <= o.status && <Ionicons name="checkmark" size={10} color="#fff" />}
                    </View>
                    {i < orderSteps.length - 1 && <View style={[s.line, i < o.status && { backgroundColor: colors.primary }]} />}
                  </View>
                ))}
              </View>
              {!done && (
                <Text style={{ color: colors.muted, fontSize: 12, marginTop: 8 }}>
                  Próxima etapa: <Text style={{ fontWeight: '800', color: colors.text }}>{orderSteps[o.status + 1]}</Text>
                </Text>
              )}
              <Text onPress={() => openWhatsApp(`Olá! Quero saber do meu pedido #${o.id}`)} style={s.link}>Falar sobre este pedido</Text>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  emptyIcon: { width: 96, height: 96, borderRadius: 48, backgroundColor: '#E5EBFF', alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: '#fff', borderRadius: radius.lg, padding: 16, ...shadow },
  id: { fontSize: 13, fontWeight: '700', color: colors.muted },
  status: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  title: { fontSize: 17, fontWeight: '800', color: colors.text, marginTop: 8 },
  sub: { color: colors.muted, fontSize: 13, marginTop: 2 },
  track: { flexDirection: 'row', marginTop: 16 },
  node: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  line: { flex: 1, height: 3, backgroundColor: colors.border, marginHorizontal: 2, borderRadius: 2 },
  link: { color: colors.primary, fontWeight: '800', marginTop: 12, fontSize: 13 },
});
