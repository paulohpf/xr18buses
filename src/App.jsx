import { useEffect, useState } from 'react';

export default function App() {
  const [server, setServer] = useState('checking');
  const [mixer, setMixer] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    fetch('/api/mixer/status', { signal: controller.signal, cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error('Estado da mesa indisponível');
        return response.json();
      })
      .then((data) => setMixer(data.status))
      .catch((error) => {
        if (error.name !== 'AbortError') setMixer('unknown');
      });

    fetch('/api/health', { signal: controller.signal, cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error('Servidor indisponível');
        setServer('online');
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setServer('offline');
      });

    return () => controller.abort();
  }, []);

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
      </section>
      <section className="card" aria-labelledby="next-title">
        <h2 id="next-title">Em desenvolvimento</h2>
        <p>Os controles de retorno estarão disponíveis após a implementação da autenticação e da conexão com a mesa.</p>
      </section>
    </main>
  );
}
