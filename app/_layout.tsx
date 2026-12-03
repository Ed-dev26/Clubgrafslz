import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { AppErrorBoundary } from '../src/ErrorBoundary';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StoreProvider } from '../src/store';
import { colors } from '../src/theme';
import { envolverApp, registrarErro } from '../src/sentry';

export { AppErrorBoundary as ErrorBoundary } from '../src/ErrorBoundary';

function RootLayout() {
  const [fatal, setFatal] = useState<Error | null>(null);
  useEffect(() => {
    // Erros fora da renderização (ex.: ao tocar num botão) também aparecem na tela em vez de fechar o app.
    const EU = (globalThis as any).ErrorUtils;
    if (!EU?.setGlobalHandler) return;
    const prev = EU.getGlobalHandler?.();
    EU.setGlobalHandler((e: Error, isFatal?: boolean) => {
      if (isFatal) registrarErro(e); // os não fatais o Sentry já captura sozinho
      setFatal(e);
      if (!isFatal && prev) prev(e, isFatal);
    });
    return () => prev && EU.setGlobalHandler(prev);
  }, []);
  if (fatal) return <AppErrorBoundary error={fatal} retry={async () => setFatal(null)} />;
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="login" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        </Stack>
      </StoreProvider>
    </SafeAreaProvider>
  );
}

export default envolverApp(RootLayout);
