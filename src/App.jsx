import { useEffect, useState } from 'react';
import BusLevels from './BusLevels.jsx';

export default function App() {
  const [server, setServer] = useState('checking');
  const [mixer, setMixer] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    let active = true;

    async function checkStatus() {
      setChecking(true);
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const response = await fetch('/api/mixer/status', {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('Servidor indisponível');
        const data = await response.json();
        if (!active) return;
        setServer('online');
        setMixer(data.status);
      } catch {
        if (!active) return;
        setServer('offline');
        setMixer('unknown');
      } finally {
        clearTimeout(timeout);
        if (active) setChecking(false);
      }
    }

    checkStatus();
    timer = setTimeout(() => setRefresh((value) => value + 1), 10000);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [refresh]);

  const status = {
    checking: 'Verificando servidor',
    online: 'Servidor disponível',
    offline: 'Servidor indisponível',
  }[server];

  return (
    <main className="container">
      <header>
        <p className="eyebrow">Controle de retorno</p>
        <h1>XR18 Buses</h1>
        <p>Ajuste os retornos de palco de forma simples e compartilhada.</p>
      </header>
      <section className="card" aria-labelledby="status-title">
        <h2 id="status-title">Estado da aplicação</h2>
        <p role="status"><span className={`dot ${server}`} />{status}</p>
        <p>Mesa XR18: {{
          online: 'respondeu à consulta OSC',
          unreachable: 'sem resposta à consulta OSC',
          not_configured: 'endereço não configurado',
          unknown: 'estado indisponível',
        }[mixer] || 'verificando'}</p>
        <button type="button" onClick={() => setRefresh((value) => value + 1)} disabled={checking}>
          {checking ? 'Verificando...' : 'Verificar novamente'}
        </button>
      </section>
      <BusLevels />
      <section className="card" aria-labelledby="next-title">
        <h2 id="next-title">Em desenvolvimento</h2>
        <p>Os controles de retorno estarão disponíveis após a implementação da autenticação e da conexão com a mesa.</p>
      </section>
    </main>
  );
}
