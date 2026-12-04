import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, CheckRow, CmykDots, logo } from '../src/ui';
import { colors, radius } from '../src/theme';
import { useStore } from '../src/store';
import { MARKETING_TEXT } from '../src/privacy';

// Ainda não há servidor: a conta fica só neste celular e os pedidos seguem pelo WhatsApp.
// Por isso o cadastro pede só o nome (LGPD art. 6º, III: coletar só o necessário).
export default function Login() {
  const insets = useSafeAreaInsets();
  const { createAccount } = useStore();
  const [name, setName] = useState('');
  const [adult, setAdult] = useState(false);
  const [terms, setTerms] = useState(false);
  const [marketing, setMarketing] = useState(false); // desmarcado por padrão (LGPD art. 8º, § 4º)
  const [tried, setTried] = useState(false);

  const ok = name.trim().length >= 2 && adult && terms;
  const submit = () => {
    setTried(true);
    if (!ok) return;
    createAccount(name.trim().split(' ')[0], marketing);
    router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }} keyboardShouldPersistTaps="handled">
        <LinearGradient colors={[colors.navy, colors.primaryDark]} style={[s.top, { paddingTop: insets.top + 16 }]}>
          <Pressable onPress={() => router.back()} style={[s.close, { top: insets.top + 12 }]} accessibilityRole="button" accessibilityLabel="Fechar">
            <Ionicons name="close" size={22} color="#fff" />
          </Pressable>
          <Image source={logo} style={s.logo} accessibilityLabel="Logo da ClubGraf" />
          <Text style={s.title} accessibilityRole="header">Crie sua conta</Text>
          <Text style={s.sub}>Seu cadastro fica só neste celular. Os pedidos continuam pelo WhatsApp.</Text>
          <View style={{ marginTop: 14 }}><CmykDots /></View>
        </LinearGradient>

        <View style={s.form}>
          <Text style={s.label} nativeID="nomeLabel">Como podemos te chamar?</Text>
          <View style={s.field}>
            <Ionicons name="person-outline" size={20} color={colors.muted} />
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Seu nome"
              accessibilityLabel="Seu nome"
              accessibilityLabelledBy="nomeLabel"
              autoComplete="given-name"
              maxLength={60}
              placeholderTextColor={colors.muted}
              style={{ flex: 1, fontSize: 15, color: colors.text, outlineStyle: 'none' } as any}
            />
          </View>
          {tried && name.trim().length < 2 && <Text style={s.err}>Digite seu nome.</Text>}

          <View style={s.box}>
            <CheckRow checked={adult} onToggle={() => setAdult(!adult)} label="Tenho 18 anos ou mais">
              <Text style={s.checkText}>Tenho 18 anos ou mais</Text>
            </CheckRow>
            {tried && !adult && (
              <Text style={s.err}>O app é para maiores de 18 anos. Se você tem menos, peça para um dos pais ou responsável fazer o pedido.</Text>
            )}

            <CheckRow checked={terms} onToggle={() => setTerms(!terms)} label="Li e aceito os Termos de uso e a Política de privacidade">
              <Text style={s.checkText}>
                Li e aceito os{' '}
                <Text style={s.link} onPress={() => router.push('/legal/termos')} accessibilityRole="link">Termos de uso</Text>
                {' '}e a{' '}
                <Text style={s.link} onPress={() => router.push('/legal/privacidade')} accessibilityRole="link">Política de privacidade</Text>
              </Text>
            </CheckRow>
            {tried && !terms && <Text style={s.err}>Para criar a conta, aceite os termos e a política.</Text>}

            <View style={s.hr} />
            <CheckRow checked={marketing} onToggle={() => setMarketing(!marketing)} label={MARKETING_TEXT}>
              <Text style={s.checkText}>{MARKETING_TEXT}</Text>
              <Text style={s.optional}>Opcional. Você pode criar a conta sem marcar.</Text>
            </CheckRow>
          </View>

          <Button title="Criar conta" onPress={submit} disabled={tried && !ok} style={{ marginTop: 6 }} />
          <Text style={s.foot}>Você pode ver, baixar ou apagar seus dados em Mais › Meus dados e privacidade.</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  top: { alignItems: 'center', paddingBottom: 48, paddingHorizontal: 24, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  close: { position: 'absolute', left: 20, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  logo: { width: 84, height: 84, borderRadius: 42, marginTop: 30, borderWidth: 3, borderColor: 'rgba(255,255,255,0.25)' },
  title: { color: '#fff', fontSize: 24, fontWeight: '900', marginTop: 16 },
  sub: { color: '#C7D2FF', fontSize: 14, marginTop: 4, textAlign: 'center' },
  form: { padding: 20, gap: 12, marginTop: -28 },
  label: { fontSize: 14, fontWeight: '800', color: colors.text, marginLeft: 4, marginTop: 30 },
  field: { height: 56, borderRadius: radius.md, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  box: { backgroundColor: '#fff', borderRadius: radius.lg, padding: 14, gap: 4, borderWidth: 1, borderColor: colors.border },
  checkText: { fontSize: 14, color: colors.text, lineHeight: 20 },
  link: { color: colors.primary, fontWeight: '800', textDecorationLine: 'underline' },
  optional: { fontSize: 12, color: colors.muted, marginTop: 2 },
  err: { color: '#B42318', fontSize: 12.5, marginLeft: 36, marginBottom: 4 },
  hr: { height: 1, backgroundColor: colors.border, marginVertical: 6 },
  foot: { fontSize: 12, color: colors.muted, textAlign: 'center', marginTop: 4 },
});
