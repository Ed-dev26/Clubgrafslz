import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { orderSteps } from '../../src/data';
import { Button, ScreenHeader } from '../../src/ui';
import { colors, radius, shadow } from '../../src/theme';
import { openWhatsApp, useStore } from '../../src/store';

// O app ainda não tem servidor, então não mostra pedidos inventados: o acompanhamento é pelo WhatsApp.
// Quando o app for ligado ao CRM, esta tela passa a listar os pedidos reais.
const HELP = [
  'Você envia o pedido pelo WhatsApp.',
  'A equipe confirma a arte, o valor total e o prazo.',
  'Você aprova a prova da arte e paga o sinal.',
  'A ClubGraf avisa quando estiver pronto.',
  'Você retira na loja ou recebe em casa.',
];

export default function Pedidos() {
  const { user } = useStore();
  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Pedidos" subtitle="Acompanhe pelo WhatsApp" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 14, paddingBottom: 130 }}>
        <View style={s.card}>
          <View style={s.emptyIcon}><Ionicons name="cube-outline" size={36} color={colors.primary} /></View>
          <Text style={s.title}>{user ? `${user.name}, seus pedidos ficam no WhatsApp` : 'Seus pedidos ficam no WhatsApp'}</Text>
          <Text style={s.sub}>A cada etapa a ClubGraf te avisa por lá. Para saber de um pedido, é só chamar.</Text>
          <Button title="Perguntar sobre meu pedido" icon="logo-whatsapp" variant="whatsapp" onPress={() => openWhatsApp('Olá, ClubGraf! Quero saber do meu pedido.')} style={{ alignSelf: 'stretch', marginTop: 6 }} />
        </View>
        <View style={s.card}>
          <Text style={[s.title, { textAlign: 'left', alignSelf: 'stretch' }]}>Como funciona</Text>
          {HELP.map((h, i) => (
            <View key={h} style={s.step}>
              <View style={s.node}><Text style={s.nodeText}>{i + 1}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={s.stepTitle}>{orderSteps[i]}</Text>
                <Text style={s.sub2}>{h}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#E5EBFF', alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: '#fff', borderRadius: radius.lg, padding: 18, gap: 10, alignItems: 'center', ...shadow },
  title: { fontSize: 18, fontWeight: '900', color: colors.text, textAlign: 'center' },
  sub: { color: colors.muted, textAlign: 'center', fontSize: 14 },
  step: { flexDirection: 'row', gap: 12, alignSelf: 'stretch', alignItems: 'flex-start' },
  node: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  nodeText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  stepTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  sub2: { color: colors.muted, fontSize: 13, marginTop: 1 },
});
