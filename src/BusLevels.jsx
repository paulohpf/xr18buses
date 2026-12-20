import { useEffect, useState } from 'react';

export default function BusLevels() {
  const [bus, setBus] = useState(1);
  const [result, setResult] = useState(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    fetch(`/api/buses/${bus}`, { signal: controller.signal, cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error('Não foi possível consultar o bus');
        return response.json();
      })
      .then(setResult)
      .catch((error) => {
        if (error.name !== 'AbortError') setResult({ status: 'error', channels: [] });
      });
    return () => controller.abort();
  }, [bus, refresh]);

  const messages = {
    complete: 'Todos os canais responderam.',
    partial: 'Resposta parcial: alguns canais não responderam.',
    unreachable: 'Nenhum canal respondeu.',
    not_configured: 'Configure o endereço da mesa no servidor.',
    error: 'Não foi possível consultar o servidor.',
  };

  return (
    <section className="card" aria-labelledby="bus-title">
      <h2 id="bus-title">Envios por bus — somente leitura</h2>
      <label htmlFor="bus">Bus</label>{' '}
      <select id="bus" value={bus} onChange={(event) => setBus(Number(event.target.value))}>
        {[1, 2, 3, 4, 5, 6].map((number) => <option key={number} value={number}>Bus {number}</option>)}
      </select>{' '}
      <button type="button" onClick={() => setRefresh((value) => value + 1)} disabled={!result}>
        Atualizar níveis
      </button>
      <p role="status">{result ? messages[result.status] : 'Consultando canais...'}</p>
      {result?.channels.length > 0 && (
        <ul className="channels">
          {result.channels.map((channel) => (
            <li key={channel.number}>
              <span>Canal {channel.number}</span>
              <span>{channel.level === null ? 'Sem resposta' : `${Math.round(channel.level * 100)}%`}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">Valor normalizado informado pela mesa, não uma leitura em decibéis. Mapeamento sujeito a validação na XR18.</p>
    </section>
  );
}
