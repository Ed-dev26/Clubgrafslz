import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

/**
 * Carrega dados da API com estado de carregando/erro e função para recarregar.
 * Só a resposta do pedido mais recente vale: uma resposta atrasada (ex.: de antes de a pessoa digitar a busca)
 * não sobrescreve a mais nova.
 */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!path);
  const seq = useRef(0);
  const current = useRef(path);
  current.current = path;

  // Recarregar sempre busca o endereço atual (mesmo se quem chamou guardou uma versão antiga da função).
  const load = useCallback(async () => {
    const p = current.current;
    if (!p) return;
    const my = ++seq.current;
    setLoading(true);
    try {
      const d = await api<T>(p);
      if (my !== seq.current) return;
      setData(d);
      setError(null);
    } catch (e) {
      if (my !== seq.current) return;
      setError((e as Error).message);
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [path, load]);

  return { data, error, loading, reload: load };
}
