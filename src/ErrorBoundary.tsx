import { useEffect } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { ErrorBoundaryProps } from 'expo-router';
import { Button } from './ui';
import { colors } from './theme';
import { registrarErro } from './sentry';

// Em vez de fechar o app, mostra o erro na tela (ajuda a corrigir problemas).
export function AppErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => registrarErro(error), [error]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 24, paddingTop: 80, gap: 14 }}>
      <Text style={{ fontSize: 22, fontWeight: '900', color: colors.text }}>Ops, algo deu errado</Text>
      <Text style={{ color: colors.muted }}>Tire um print desta tela e envie para o suporte.</Text>
      <ScrollView style={{ maxHeight: 260, backgroundColor: '#fff', borderRadius: 12, padding: 12 }}>
        <Text selectable style={{ fontSize: 12, color: colors.danger }}>{String(error?.message ?? error)}</Text>
        <Text selectable style={{ fontSize: 10, color: colors.muted, marginTop: 8 }}>{String(error?.stack ?? '').slice(0, 1500)}</Text>
      </ScrollView>
      <Button title="Tentar de novo" icon="refresh" onPress={retry} />
    </View>
  );
}
