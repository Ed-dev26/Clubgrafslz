// Dados de exemplo. Preços e prazos são fictícios: substitua pelos valores reais da ClubGraf.
import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';

type IconName = ComponentProps<typeof Ionicons>['name'];

export const STORE = {
  name: 'ClubGraf',
  tagline: 'Soluções Gráficas',
  whatsapp: '5598981572897',
  whatsappLabel: '(98) 98157-2897',
  instagram: 'clubgrafslz',
  address: 'Av. 01, Pirâmide, Raposa - MA',
  hours: 'Seg a Sex 8h às 18h · Sáb 8h às 12h', // confirmar horário real
};

export type Category = { id: string; name: string; icon: IconName; color: string };

export const categories: Category[] = [
  { id: 'impressao', name: 'Impressão e Fotos', icon: 'print-outline', color: '#1F4BFF' },
  { id: 'cartoes', name: 'Cartão de Visita', icon: 'card-outline', color: '#7A5AF8' },
  { id: 'adesivos', name: 'Adesivos e Etiquetas', icon: 'pricetags-outline', color: '#EC1C8C' },
  { id: 'banners', name: 'Banners e Placas', icon: 'flag-outline', color: '#F79009' },
  { id: 'textil', name: 'Camisas e Bonés', icon: 'shirt-outline', color: '#12B76A' },
  { id: 'papelaria', name: 'Blocos e Cardápios', icon: 'document-text-outline', color: '#00B8F0' },
  { id: 'plotagem', name: 'Plotagem', icon: 'map-outline', color: '#0A2A8F' },
  { id: 'brindes', name: 'Brindes e Troféus', icon: 'trophy-outline', color: '#E9A800' },
  { id: 'embalagens', name: 'Caixas e Embalagens', icon: 'cube-outline', color: '#B54708' },
];

export type Product = {
  id: string;
  name: string;
  category: string;
  description: string;
  image?: any;
  icon: IconName;
  unitLabel: string;
  options: { qty: number; price: number }[];
  variants?: { label: string; values: string[] };
  deadline: string;
  tag?: string;
};

const img = {
  camiseta: require('../assets/images/camiseta.jpg'),
  clube: require('../assets/images/clube.jpg'),
  fotos: require('../assets/images/fotos.jpg'),
  plotagem: require('../assets/images/plotagem.jpg'),
  quadro: require('../assets/images/quadro.jpg'),
  blocos: require('../assets/images/blocos.jpg'),
  necessaire: require('../assets/images/necessaire.jpg'),
  etiquetas: require('../assets/images/etiquetas.jpg'),
  trofeu: require('../assets/images/trofeu.jpg'),
  fotografias: require('../assets/images/fotografias.jpg'),
  grafica: require('../assets/images/grafica.jpg'),
};
export const images = img;

export const products: Product[] = [
  {
    id: 'camiseta', name: 'Camiseta Personalizada', category: 'textil', image: img.camiseta, icon: 'shirt-outline',
    description: 'Sua ideia em forma de camiseta. Estampas exclusivas, tecido de qualidade e diversos modelos e cores.',
    unitLabel: 'unidade', options: [{ qty: 1, price: 49.9 }, { qty: 5, price: 229.9 }, { qty: 10, price: 429.9 }],
    variants: { label: 'Tamanho', values: ['P', 'M', 'G', 'GG', 'XG'] }, deadline: '3 dias úteis', tag: 'Mais vendido',
  },
  {
    id: 'clube', name: 'Nome e Número em Camisa de Clube', category: 'textil', image: img.clube, icon: 'football-outline',
    description: 'Aplicamos nome e número na sua camisa de clube com fontes no design oficial.',
    unitLabel: 'aplicação', options: [{ qty: 1, price: 35 }, { qty: 3, price: 99 }],
    deadline: '2 dias úteis',
  },
  {
    id: 'fotos', name: 'Impressão de Fotos A4 até A1', category: 'impressao', image: img.fotos, icon: 'image-outline',
    description: 'Suas memórias merecem o melhor. Impressão fotográfica em alta qualidade do A4 ao A1.',
    unitLabel: 'foto', options: [{ qty: 1, price: 9.9 }, { qty: 5, price: 44.9 }, { qty: 10, price: 84.9 }],
    variants: { label: 'Tamanho', values: ['A4', 'A3', 'A2', 'A1'] }, deadline: 'Na hora',
    tag: 'Pronto na hora',
  },
  {
    id: 'fotografias', name: 'Revelação de Fotografias', category: 'impressao', image: img.fotografias, icon: 'camera-outline',
    description: 'Qualidade profissional, fotos duráveis e diversos tamanhos.',
    unitLabel: 'fotos', options: [{ qty: 20, price: 24.9 }, { qty: 50, price: 54.9 }, { qty: 100, price: 99.9 }],
    variants: { label: 'Tamanho', values: ['10x15', '13x18', '15x21', '20x30'] }, deadline: '1 dia útil',
  },
  {
    id: 'plotagem', name: 'Plotagem de Projetos', category: 'plotagem', image: img.plotagem, icon: 'map-outline',
    description: 'Imprima seus projetos com qualidade profissional. Impressão na hora nos formatos A3, A2, A1 e A0.',
    unitLabel: 'folha', options: [{ qty: 1, price: 12 }, { qty: 5, price: 55 }, { qty: 10, price: 100 }],
    variants: { label: 'Formato', values: ['A3', 'A2', 'A1', 'A0'] }, deadline: 'Na hora', tag: 'Pronto na hora',
  },
  {
    id: 'blocos', name: 'Bloco de Pedidos e Comandas', category: 'papelaria', image: img.blocos, icon: 'receipt-outline',
    description: 'Feitos para facilitar o seu atendimento. Blocos com 100 folhas em diversos formatos.',
    unitLabel: 'blocos', options: [{ qty: 5, price: 69.9 }, { qty: 10, price: 119.9 }, { qty: 20, price: 219.9 }],
    variants: { label: 'Vias', values: ['1 via', '2 vias', '3 vias'] }, deadline: '4 dias úteis',
  },
  {
    id: 'etiquetas', name: 'Etiquetas Escolares', category: 'adesivos', image: img.etiquetas, icon: 'pricetag-outline',
    description: 'Etiquetas com nome, turma e o tema favorito da criança. Resistentes à água.',
    unitLabel: 'cartela', options: [{ qty: 1, price: 24.9 }, { qty: 3, price: 64.9 }], deadline: '2 dias úteis',
    tag: 'Volta às aulas',
  },
  {
    id: 'necessaire', name: 'Necessaire com Nome', category: 'brindes', image: img.necessaire, icon: 'bag-handle-outline',
    description: 'Necessaire personalizada com nome em dourado. Presente perfeito para lembrancinhas.',
    unitLabel: 'unidade', options: [{ qty: 1, price: 39.9 }, { qty: 10, price: 349 }], deadline: '5 dias úteis',
  },
  {
    id: 'trofeu', name: 'Troféu em Acrílico', category: 'brindes', image: img.trofeu, icon: 'trophy-outline',
    description: 'Troféus e placas de reconhecimento em acrílico, totalmente personalizados.',
    unitLabel: 'unidade', options: [{ qty: 1, price: 59.9 }, { qty: 10, price: 549 }], deadline: '5 dias úteis',
  },
  {
    id: 'quadro', name: 'Placa de Homenagem', category: 'brindes', image: img.quadro, icon: 'ribbon-outline',
    description: 'Placa de homenagem com caixa de presente. Ideal para formaturas e eventos.',
    unitLabel: 'unidade', options: [{ qty: 1, price: 89.9 }], deadline: '5 dias úteis',
  },
  {
    id: 'cartao', name: 'Cartão de Visita', category: 'cartoes', icon: 'card-outline',
    description: 'Couché 300g, 4x4 cores, com ou sem laminação fosca.',
    unitLabel: 'unidades', options: [{ qty: 500, price: 69.9 }, { qty: 1000, price: 99.9 }, { qty: 2000, price: 179.9 }],
    variants: { label: 'Acabamento', values: ['Sem laminação', 'Laminação fosca', 'Verniz localizado'] }, deadline: '3 dias úteis',
  },
  {
    id: 'adesivo', name: 'Adesivos Personalizados', category: 'adesivos', icon: 'pricetags-outline',
    description: 'Adesivos em vinil com corte especial no formato que você quiser.',
    unitLabel: 'unidades', options: [{ qty: 100, price: 39.9 }, { qty: 500, price: 149.9 }], deadline: '3 dias úteis',
  },
  {
    id: 'panfleto', name: 'Panfletos e Folders', category: 'papelaria', icon: 'newspaper-outline',
    description: 'Panfletos A5 ou A6 em couché brilho, ótimos para divulgar seu negócio.',
    unitLabel: 'unidades', options: [{ qty: 1000, price: 149.9 }, { qty: 2500, price: 299.9 }], deadline: '4 dias úteis',
  },
  {
    id: 'banner', name: 'Banner em Lona', category: 'banners', icon: 'flag-outline',
    description: 'Banner em lona com acabamento em bastão e cordão. Pronto para pendurar.',
    unitLabel: 'unidade', options: [{ qty: 1, price: 59.9 }, { qty: 3, price: 159.9 }],
    variants: { label: 'Tamanho', values: ['60x90cm', '80x120cm', '100x150cm'] }, deadline: '2 dias úteis',
  },
  {
    id: 'cardapio', name: 'Cardápio', category: 'papelaria', icon: 'restaurant-outline',
    description: 'Cardápios plastificados ou em PS, resistentes e fáceis de limpar.',
    unitLabel: 'unidades', options: [{ qty: 5, price: 79.9 }, { qty: 10, price: 139.9 }], deadline: '3 dias úteis',
  },
  {
    id: 'agenda', name: 'Agenda Capa Dura', category: 'papelaria', icon: 'book-outline',
    description: 'Agenda personalizada com capa dura e a sua marca o ano inteiro.',
    unitLabel: 'unidade', options: [{ qty: 1, price: 69.9 }, { qty: 10, price: 599 }], deadline: '7 dias úteis',
  },
  {
    id: 'bone', name: 'Boné Personalizado', category: 'textil', icon: 'happy-outline',
    description: 'Bonés com a sua logo em sublimação ou bordado.',
    unitLabel: 'unidade', options: [{ qty: 1, price: 39.9 }, { qty: 10, price: 349 }], deadline: '5 dias úteis',
  },
  {
    id: 'caixa', name: 'Caixas Cartonadas', category: 'embalagens', icon: 'cube-outline',
    description: 'Caixas personalizadas para delivery, presentes e produtos.',
    unitLabel: 'unidades', options: [{ qty: 50, price: 189.9 }, { qty: 100, price: 329.9 }], deadline: '7 dias úteis',
  },
  {
    id: 'placa', name: 'Placa em PVC/ACM', category: 'banners', icon: 'easel-outline',
    description: 'Placas para fachada, sinalização e eventos.',
    unitLabel: 'unidade', options: [{ qty: 1, price: 89.9 }], deadline: '4 dias úteis',
  },
];

export const banners = [
  { id: 'b1', title: 'Tem uma gráfica\nperto de você', subtitle: 'Impressão, placas, cartões, camisas e muito mais', cta: 'Ver produtos', image: img.grafica, colors: ['#0A2A8F', '#1F4BFF'] as const, link: '/categorias' },
  { id: 'b2', title: 'Sua ideia em\nforma de camiseta', subtitle: 'Estampas exclusivas a partir de R$ 49,90', cta: 'Personalizar', image: img.camiseta, colors: ['#B42318', '#F04438'] as const, link: '/product/camiseta' },
  { id: 'b3', title: 'Plotagem\nna hora', subtitle: 'Projetos A3 até A0 com qualidade profissional', cta: 'Imprimir agora', image: img.plotagem, colors: ['#0B1433', '#1F4BFF'] as const, link: '/product/plotagem' },
];

export const orders = [
  { id: '1042', date: '27/11', title: 'Camiseta Personalizada', qty: '5 unidades', total: 229.9, status: 2 },
  { id: '1031', date: '20/11', title: 'Bloco de Pedidos e Comandas', qty: '10 blocos', total: 119.9, status: 4 },
  { id: '1017', date: '05/11', title: 'Impressão de Fotos A3', qty: '5 fotos', total: 44.9, status: 4 },
];
export const orderSteps = ['Recebido', 'Arte aprovada', 'Em produção', 'Pronto p/ retirada', 'Entregue'];

export const notifications = [
  { id: 'n1', title: 'Seu pedido #1042 entrou em produção', body: 'Camiseta Personalizada · 5 unidades. Avisaremos quando estiver pronto.', time: 'Hoje, 10:12', icon: 'construct-outline' as IconName, color: '#1F4BFF', product: 'camiseta' },
  { id: 'n2', title: 'Volta às aulas chegando 📚', body: 'Etiquetas escolares personalizadas com o tema favorito da criança.', time: 'Ontem, 18:00', icon: 'pricetag-outline' as IconName, color: '#EC1C8C', product: 'etiquetas' },
  { id: 'n3', title: 'Plotagem na hora ⚡', body: 'Traga seu projeto em PDF e imprima A3 até A0 enquanto espera.', time: '26/11, 09:30', icon: 'flash-outline' as IconName, color: '#F79009', product: 'plotagem' },
  { id: 'n4', title: 'Homenageie quem merece 🏆', body: 'Troféus em acrílico e placas para formaturas e eventos de fim de ano.', time: '24/11, 15:00', icon: 'trophy-outline' as IconName, color: '#E9A800', product: 'trofeu' },
];
