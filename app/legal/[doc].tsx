import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, ScreenHeader } from '../../src/ui';
import { colors, radius, shadow } from '../../src/theme';
import { DocId, DOCS, fill } from '../../src/legal';

const LINKS: { id: DocId; label: string }[] = [
  { id: 'termos', label: 'Termos de uso' },
  { id: 'privacidade', label: 'Política de privacidade' },
  { id: 'trocas', label: 'Trocas e arrependimento' },
  { id: 'empresa', label: 'Dados da empresa' },
];

export default function LegalDoc() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const id = (doc && doc in DOCS ? doc : 'privacidade') as DocId;
  const d = DOCS[id];
  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader back title={d.titulo} subtitle={`Versão ${d.versao} · atualizada em ${d.atualizado}`} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 14, paddingBottom: 60 }}>
        <Text style={s.lead}>{d.resumo}</Text>
        {d.secoes.map((sec) => (
          <View key={sec.t} style={s.card}>
            <Text style={s.h} accessibilityRole="header">{sec.t}</Text>
            {sec.p?.map((p, i) => <Text key={'p' + i} style={s.p} selectable>{fill(p)}</Text>)}
            {sec.l?.map((p, i) => (
              <View key={'l' + i} style={{ flexDirection: 'row', gap: 8 }}>
                <Text style={[s.p, { color: colors.primary }]}>•</Text>
                <Text style={[s.p, { flex: 1 }]} selectable>{fill(p)}</Text>
              </View>
            ))}
            {sec.p2?.map((p, i) => <Text key={'q' + i} style={s.p} selectable>{fill(p)}</Text>)}
          </View>
        ))}
        <Text style={s.more}>Outros documentos</Text>
        {LINKS.filter((l) => l.id !== id).map((l) => (
          <Button key={l.id} title={l.label} variant="light" icon="document-text-outline" onPress={() => router.replace(`/legal/${l.id}`)} />
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  lead: { fontSize: 15, color: colors.text, lineHeight: 22 },
  card: { backgroundColor: '#fff', borderRadius: radius.lg, padding: 16, gap: 8, ...shadow },
  h: { fontSize: 16, fontWeight: '800', color: colors.text },
  p: { fontSize: 14, color: colors.text, lineHeight: 21 },
  more: { fontSize: 13, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 10 },
});
