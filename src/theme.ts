export const colors = {
  primary: '#1F4BFF',
  primaryDark: '#0A2A8F',
  navy: '#0B1433',
  accent: '#FFC21A',
  cyan: '#00B8F0',
  magenta: '#EC1C8C',
  yellow: '#FFE100',
  bg: '#F3F5FA',
  card: '#FFFFFF',
  text: '#0B1433',
  muted: '#5E6684', // escurecido para contraste 4,5:1 (WCAG AA),
  border: '#E6E9F2',
  success: '#12B76A',
  danger: '#F04438',
  whatsapp: '#25D366',
};

export const radius = { sm: 10, md: 16, lg: 22, xl: 28 };

export const shadow = {
  shadowColor: '#0B1433',
  shadowOpacity: 0.08,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 3,
};

export const money = (v: number) =>
  'R$ ' + v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
