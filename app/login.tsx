import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, CmykDots, logo } from '../src/ui';
import { colors, radius } from '../src/theme';
import { useStore } from '../src/store';

// Login de demonstração: ainda não há servidor. Na próxima versão, ligar a um backend (ex.: Firebase/Supabase).
export default function Login() {
  const insets = useSafeAreaInsets();
  const { login } = useStore();
  const [mode, setMode] = useState<'entrar' | 'cadastrar'>('entrar');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pass, setPass] = useState('');

  const submit = () => {
    login(name.trim().split(' ')[0] || 'Cliente');
    router.back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <LinearGradient colors={[colors.navy, colors.primaryDark]} style={[s.top, { paddingTop: insets.top + 16 }]}>
        <Pressable onPress={() => router.back()} style={s.close}><Ionicons name="close" size={22} color="#fff" /></Pressable>
        <Image source={logo} style={s.logo} />
        <Text style={s.title}>{mode === 'entrar' ? 'Bem-vindo de volta!' : 'Crie sua conta'}</Text>
        <Text style={s.sub}>Acompanhe pedidos e receba ofertas exclusivas</Text>
        <View style={{ marginTop: 14 }}><CmykDots /></View>
      </LinearGradient>

      <View style={s.form}>
        <View style={s.switch}>
          {(['entrar', 'cadastrar'] as const).map((m) => (
            <Pressable key={m} onPress={() => setMode(m)} style={[s.switchBtn, mode === m && s.switchOn]}>
              <Text style={{ fontWeight: '800', color: mode === m ? colors.text : colors.muted }}>{m === 'entrar' ? 'Entrar' : 'Cadastrar'}</Text>
            </Pressable>
          ))}
        </View>
        {mode === 'cadastrar' && <Field icon="person-outline" placeholder="Seu nome" value={name} onChangeText={setName} />}
        <Field icon="call-outline" placeholder="WhatsApp ou e-mail" value={phone} onChangeText={setPhone} />
        <Field icon="lock-closed-outline" placeholder="Senha" value={pass} onChangeText={setPass} secure />
        {mode === 'entrar' && <Text style={s.forgot}>Esqueci minha senha</Text>}
        <Button title={mode === 'entrar' ? 'Entrar' : 'Criar conta'} onPress={submit} style={{ marginTop: 8 }} />
        <View style={s.or}><View style={s.hr} /><Text style={{ color: colors.muted }}>ou</Text><View style={s.hr} /></View>
        <Button title="Continuar com Google" icon="logo-google" variant="light" onPress={submit} />
      </View>
    </View>
  );
}

function Field({ icon, secure, ...props }: any) {
  return (
    <View style={s.field}>
      <Ionicons name={icon} size={20} color={colors.muted} />
      <TextInput {...props} secureTextEntry={secure} placeholderTextColor={colors.muted} style={{ flex: 1, fontSize: 15, color: colors.text, outlineStyle: 'none' } as any} />
    </View>
  );
}

const s = StyleSheet.create({
  top: { alignItems: 'center', paddingBottom: 48, paddingHorizontal: 24, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  close: { position: 'absolute', left: 20, top: 50, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  logo: { width: 84, height: 84, borderRadius: 42, marginTop: 30, borderWidth: 3, borderColor: 'rgba(255,255,255,0.25)' },
  title: { color: '#fff', fontSize: 24, fontWeight: '900', marginTop: 16 },
  sub: { color: '#C7D2FF', fontSize: 14, marginTop: 4, textAlign: 'center' },
  form: { padding: 20, gap: 12, marginTop: -28 },
  switch: { flexDirection: 'row', backgroundColor: '#E4E8F3', borderRadius: 24, padding: 4 },
  switchBtn: { flex: 1, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  switchOn: { backgroundColor: '#fff' },
  field: { height: 56, borderRadius: radius.md, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  forgot: { alignSelf: 'flex-end', color: colors.primary, fontWeight: '700', fontSize: 13 },
  or: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 4 },
  hr: { flex: 1, height: 1, backgroundColor: colors.border },
});
