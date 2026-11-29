import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { images, STORE } from '../src/data';
import { Button, ScreenHeader } from '../src/ui';
import { colors, radius, shadow } from '../src/theme';
import { openWhatsApp } from '../src/store';

export default function Loja() {
  const rows = [
    { icon: 'location-outline', title: 'Endereço', text: STORE.address },
    { icon: 'time-outline', title: 'Horário', text: STORE.hours },
    { icon: 'logo-whatsapp', title: 'WhatsApp', text: STORE.whatsappLabel },
  ] as const;
  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader back title="Nossa loja" subtitle="Retire seu pedido sem custo" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 14, paddingBottom: 40 }}>
        <Image source={images.grafica} style={s.hero} contentFit="cover" />
        <View style={s.card}>
          {rows.map((r, i) => (
            <View key={r.title} style={[s.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
              <View style={s.icon}><Ionicons name={r.icon} size={20} color={colors.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.title}>{r.title}</Text>
                <Text style={s.text}>{r.text}</Text>
              </View>
            </View>
          ))}
        </View>
        <Button title="Como chegar" icon="navigate-outline" onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(STORE.address)}`)} />
        <Button title="Chamar no WhatsApp" icon="logo-whatsapp" variant="whatsapp" onPress={() => openWhatsApp('Olá, ClubGraf! Vim pelo app.')} />
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  hero: { width: '100%', aspectRatio: 1.4, borderRadius: radius.xl },
  card: { backgroundColor: '#fff', borderRadius: radius.lg, paddingHorizontal: 16, ...shadow },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 14, alignItems: 'center' },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#E5EBFF', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 12, color: colors.muted, fontWeight: '700' },
  text: { fontSize: 15, color: colors.text, fontWeight: '700', marginTop: 2 },
});
