import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, shadow } from '../../src/theme';
import { notifications } from '../../src/data';

const TABS: Record<string, { label: string; icon: any; iconActive: any }> = {
  index: { label: 'Início', icon: 'home-outline', iconActive: 'home' },
  categorias: { label: 'Produtos', icon: 'grid-outline', iconActive: 'grid' },
  pedidos: { label: 'Pedidos', icon: 'cube-outline', iconActive: 'cube' },
  avisos: { label: 'Avisos', icon: 'notifications-outline', iconActive: 'notifications' },
  mais: { label: 'Mais', icon: 'menu-outline', iconActive: 'menu' },
};

function TabBar({ state }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ position: 'absolute', left: 14, right: 14, bottom: Math.max(insets.bottom, 12) }}>
      <View style={{ flexDirection: 'row', backgroundColor: colors.navy, borderRadius: 30, padding: 6, ...shadow, shadowOpacity: 0.25 }}>
        {state.routes.map((route: any, i: number) => {
          const focused = state.index === i;
          const t = TABS[route.name];
          if (!t) return null;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              aria-selected={focused}
              accessibilityLabel={t.label}
              // Navega pelo endereço da aba: funciona mesmo para abas ainda não abertas no Android
              onPress={() => !focused && router.navigate((route.name === 'index' ? '/' : `/${route.name}`) as any)}
              style={{ flex: 1, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? colors.primary : 'transparent' }}
            >
              <View>
                <Ionicons name={focused ? t.iconActive : t.icon} size={21} color={focused ? '#fff' : '#9AA3C7'} />
                {route.name === 'avisos' && !focused && (
                  <View style={{ position: 'absolute', top: -4, right: -8, backgroundColor: colors.magenta, borderRadius: 8, minWidth: 16, height: 16, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: '#fff', fontSize: 9, fontWeight: '800' }}>{notifications.length}</Text>
                  </View>
                )}
              </View>
              <Text style={{ color: focused ? '#fff' : '#9AA3C7', fontSize: 10.5, fontWeight: focused ? '800' : '600', marginTop: 2 }}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export { AppErrorBoundary as ErrorBoundary } from '../../src/ErrorBoundary';

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(p) => <TabBar {...p} />}
      detachInactiveScreens={false}
      screenOptions={{ headerShown: false, animation: 'none', lazy: true, sceneStyle: { backgroundColor: colors.bg } }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="categorias" />
      <Tabs.Screen name="pedidos" />
      <Tabs.Screen name="avisos" />
      <Tabs.Screen name="mais" />
    </Tabs>
  );
}
