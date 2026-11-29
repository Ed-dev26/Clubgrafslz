import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { STORE } from '../../src/data';
import { CmykDots, logo, ScreenHeader } from '../../src/ui';
import { colors, radius, shadow } from '../../src/theme';
import { openWhatsApp, useStore } from '../../src/store';

type Item = { icon: any; label: string; onPress: () => void; color?: string };

export default function Mais() {
  const { user, logout } = useStore();
  const groups: { title: string; items: Item[] }[] = [
    {
      title: 'Minha conta',
      items: [
        { icon: 'cube-outline', label: 'Meus pedidos', onPress: () => router.push('/pedidos') },
        { icon: 'notifications-outline', label: 'Avisos', onPress: () => router.push('/avisos') },
        { icon: 'bag-handle-outline', label: 'Carrinho', onPress: () => router.push('/cart') },
      ],
    },
    {
      title: 'ClubGraf',
      items: [
        { icon: 'storefront-outline', label: 'Loja e horários', onPress: () => router.push('/loja') },
        { icon: 'logo-whatsapp', label: 'WhatsApp ' + STORE.whatsappLabel, onPress: () => openWhatsApp('Olá, ClubGraf!'), color: colors.whatsapp },
        { icon: 'logo-instagram', label: '@' + STORE.instagram, onPress: () => Linking.openURL(`https://instagram.com/${STORE.instagram}`), color: colors.magenta },
        { icon: 'star-outline', label: 'Avalie-nos na Google Play', onPress: () => {} },
        { icon: 'help-circle-outline', label: 'Central de ajuda', onPress: () => openWhatsApp('Olá! Preciso de ajuda com o app.') },
      ],
    },
  ];

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Mais" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 130 }}>
        <LinearGradient colors={[colors.navy, colors.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.profile}>
          <View style={s.avatar}>
            {user ? <Text style={{ color: '#fff', fontSize: 22, fontWeight: '900' }}>{user.name[0]}</Text> : <Ionicons name="person" size={26} color="#fff" />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#fff', fontSize: 18, fontWeight: '900' }}>Olá, {user?.name ?? 'visitante'}</Text>
            <Text style={{ color: '#C7D2FF', fontSize: 13 }}>{user ? 'Cliente ClubGraf' : 'Entre para acompanhar pedidos'}</Text>
          </View>
          <Pressable onPress={() => (user ? logout() : router.push('/login'))} style={s.enter}>
            <Text style={{ color: colors.navy, fontWeight: '800' }}>{user ? 'Sair' : 'Entrar'}</Text>
          </Pressable>
        </LinearGradient>

        {groups.map((g) => (
          <View key={g.title}>
            <Text style={s.group}>{g.title}</Text>
            <View style={s.list}>
              {g.items.map((it, i) => (
                <Pressable key={it.label} onPress={it.onPress} style={[s.row, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
                  <View style={[s.rowIcon, { backgroundColor: (it.color ?? colors.primary) + '14' }]}>
                    <Ionicons name={it.icon} size={20} color={it.color ?? colors.primary} />
                  </View>
                  <Text style={s.rowText}>{it.label}</Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                </Pressable>
              ))}
            </View>
          </View>
        ))}

        <View style={{ alignItems: 'center', marginTop: 28, gap: 8 }}>
          <Image source={logo} style={{ width: 54, height: 54, borderRadius: 27 }} />
          <CmykDots />
          <Text style={{ color: colors.muted, fontSize: 12 }}>Versão 1.0.0</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  profile: { borderRadius: radius.xl, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 54, height: 54, borderRadius: 27, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  enter: { backgroundColor: colors.accent, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20 },
  group: { fontSize: 13, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 24, marginBottom: 10, marginLeft: 4 },
  list: { backgroundColor: '#fff', borderRadius: radius.lg, paddingHorizontal: 14, ...shadow },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  rowIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
});
