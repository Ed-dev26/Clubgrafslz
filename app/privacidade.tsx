import { useState } from 'react';
import { ScrollView, Share, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, ScreenHeader } from '../src/ui';
import { colors, radius, shadow } from '../src/theme';
import { openWhatsApp, useStore } from '../src/store';
import { fmtDate, MARKETING_TEXT } from '../src/privacy';
import { PRIVACY_VERSION, TERMS_VERSION } from '../src/legal';

// LGPD art. 18: acesso, portabilidade, exclusão e revogação do consentimento, sem custo.
export default function MeusDados() {
  const { privacy, items, setMarketing, wipeAll, accepted } = useStore();
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wiped, setWiped] = useState(false);
  const [changed, setChanged] = useState<null | boolean>(null);
  const optIn = !!privacy.marketing?.optIn;

  const exportData = () => {
    const data = {
      geradoEm: new Date().toISOString(),
      app: 'ClubGraf',
      observacao: 'Dados guardados neste celular pelo app ClubGraf. Pedidos e conversas ficam com a ClubGraf: peça uma cópia pelo botão próprio.',
      conta: privacy.account,
      aceite: privacy.acceptance,
      promocoes: privacy.marketing,
      historico: privacy.log,
      carrinho: items.map(({ productId, optionIndex, variant, packs }) => ({ productId, optionIndex, variant, packs })),
    };
    Share.share({ title: 'Meus dados ClubGraf', message: JSON.stringify(data, null, 2) });
  };

  const toggle = (v: boolean) => {
    setMarketing(v);
    setChanged(v);
  };

  if (wiped) {
    return (
      <View style={{ flex: 1 }}>
        <ScreenHeader back title="Meus dados" />
        <View style={{ padding: 20, gap: 14 }}>
          <View style={s.card}>
            <Text style={s.h}>Pronto, apagamos tudo deste celular.</Text>
            <Text style={s.p}>Conta, aceite, escolhas e carrinho foram apagados. Se você já mandou pedidos pelo WhatsApp, a ClubGraf ainda tem esses dados. Para pedir a exclusão deles, use o botão abaixo.</Text>
          </View>
          <Button title="Pedir exclusão à ClubGraf" icon="logo-whatsapp" variant="whatsapp" onPress={() => openWhatsApp('Olá, ClubGraf! Quero pedir a exclusão dos meus dados pessoais (LGPD, art. 18). Este é o meu número de WhatsApp.')} />
          <Button title="Voltar ao início" variant="light" onPress={() => router.replace('/')} />
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader back title="Meus dados" subtitle="Privacidade, sem custo e quando quiser" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 14, paddingBottom: 60 }}>
        <View style={s.card}>
          <Text style={s.h} accessibilityRole="header">Guardado neste celular</Text>
          <Row k="Nome" v={privacy.account?.name ?? 'Sem conta'} />
          {privacy.account && <Row k="Conta criada" v={fmtDate(privacy.account.createdAt)} />}
          <Row
            k="Termos e privacidade"
            v={privacy.acceptance ? `Versões ${privacy.acceptance.termsVersion} e ${privacy.acceptance.privacyVersion}, aceitas em ${fmtDate(privacy.acceptance.at)}` : 'Ainda não aceitos'}
          />
          {privacy.acceptance && !accepted && <Text style={s.warn}>Os termos mudaram (versão {TERMS_VERSION} / {PRIVACY_VERSION}). Você aceita de novo no próximo pedido.</Text>}
          <Row k="Carrinho" v={items.length ? `${items.length} ${items.length === 1 ? 'item' : 'itens'}` : 'Vazio'} />
          <Text style={s.small}>Nada disso sai do celular até você enviar um pedido pelo WhatsApp.</Text>
        </View>

        <View style={s.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={s.h}>Promoções pelo WhatsApp</Text>
              <Text style={s.small}>{MARKETING_TEXT}</Text>
            </View>
            <Switch
              value={optIn}
              onValueChange={toggle}
              accessibilityLabel="Receber promoções pelo WhatsApp"
              trackColor={{ true: colors.primary, false: '#C9CFE0' }}
              thumbColor="#fff"
            />
          </View>
          {privacy.marketing && <Text style={s.small}>{optIn ? 'Autorizado' : 'Não autorizado'} em {fmtDate(privacy.marketing.at)}</Text>}
          {changed !== null && (
            <>
              <Text style={s.p}>Avise a ClubGraf para a mudança valer também na lista da loja:</Text>
              <Button
                title={changed ? 'Avisar que autorizo promoções' : 'Avisar que não quero promoções'}
                icon="logo-whatsapp"
                variant="whatsapp"
                onPress={() => openWhatsApp(changed ? 'Olá, ClubGraf! Autorizo receber promoções pelo WhatsApp.' : 'SAIR. Não quero mais receber promoções da ClubGraf.')}
              />
            </>
          )}
        </View>

        <View style={s.card}>
          <Text style={s.h}>Seus direitos</Text>
          <Button title="Baixar meus dados" icon="download-outline" variant="light" onPress={exportData} />
          <Button title="Pedir cópia à ClubGraf" icon="document-text-outline" variant="light" onPress={() => openWhatsApp('Olá, ClubGraf! Quero uma cópia dos meus dados pessoais que vocês têm (LGPD, art. 18).')} />
          <Button title="Pedir exclusão à ClubGraf" icon="person-remove-outline" variant="light" onPress={() => openWhatsApp('Olá, ClubGraf! Quero pedir a exclusão dos meus dados pessoais (LGPD, art. 18).')} />
          <Text style={s.small}>A ClubGraf responde em até 15 dias. Dados fiscais de pedidos ficam guardados pelo prazo da lei (5 anos) e depois são apagados.</Text>
        </View>

        <View style={s.card}>
          <Text style={s.h}>Apagar meus dados deste celular</Text>
          {!confirmWipe ? (
            <Button title="Apagar meus dados" icon="trash-outline" variant="light" onPress={() => setConfirmWipe(true)} />
          ) : (
            <>
              <Text style={s.p}>Isto apaga a conta, o aceite, as escolhas e o carrinho deste celular. Não dá para desfazer.</Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button title="Cancelar" variant="light" onPress={() => setConfirmWipe(false)} style={{ flex: 1 }} />
                <Button title="Apagar" icon="trash-outline" variant="danger" onPress={async () => { await wipeAll(); setWiped(true); }} style={{ flex: 1 }} />
              </View>
            </>
          )}
        </View>

        {privacy.log.length > 0 && (
          <View style={s.card}>
            <Text style={s.h}>Histórico das suas escolhas</Text>
            {privacy.log.slice(-10).reverse().map((l, i) => (
              <Text key={i} style={s.small}>{fmtDate(l.at)} · {l.event}</Text>
            ))}
          </View>
        )}

        <Button title="Política de privacidade" icon="shield-outline" variant="light" onPress={() => router.push('/legal/privacidade')} />
      </ScrollView>
    </View>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text style={s.k}>{k}</Text>
      <Text style={s.v}>{v}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: radius.lg, padding: 16, gap: 10, ...shadow },
  h: { fontSize: 16, fontWeight: '800', color: colors.text },
  p: { fontSize: 14, color: colors.text, lineHeight: 20 },
  small: { fontSize: 12.5, color: colors.muted, lineHeight: 18 },
  warn: { fontSize: 12.5, color: '#7A4B00', backgroundColor: '#FFF4D6', padding: 8, borderRadius: 10 },
  k: { fontSize: 12, color: colors.muted, fontWeight: '700' },
  v: { fontSize: 14.5, color: colors.text, fontWeight: '700' },
});
