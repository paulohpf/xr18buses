import { useEffect, useRef, useState } from 'react';

const colors = ['#6b7280', '#e65050', '#54b875', '#e4c34f', '#6394ed', '#cd70d5', '#57c2c6', '#e5e7eb'];
function mixerColor(value) {
  return Number.isInteger(value) && value >= 0 && value <= 15 ? colors[value % 8] : undefined;
}
function displayName(item, kind) {
  const label = item.name === null ? 'nome sem resposta' : item.name.trim() || 'sem nome na mesa';
  return `${kind} ${item.number} — ${label}`;
}

export default function BusLevels() {
  const [bus, setBus] = useState(null);
  const [layout, setLayout] = useState(null);
  const [layoutError, setLayoutError] = useState(false);
  const [result, setResult] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [writesEnabled, setWritesEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/layout', { signal: controller.signal, cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error('Configuração indisponível');
        return response.json();
      })
      .then((data) => {
        setLayout(data);
        setLayoutError(false);
        setBus((current) => data.buses.some((item) => item.enabled && item.number === current)
          ? current : data.buses.find((item) => item.enabled)?.number ?? null);
      })
      .catch((error) => {
        if (error.name !== 'AbortError') {
          setLayout(null);
          setLayoutError(true);
        }
      });
    fetch('/api/control', { signal: controller.signal, cache: 'no-store' })
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then((data) => setWritesEnabled(data.writesEnabled === true))
      .catch(() => {});
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if (bus === null) return undefined;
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

  async function applyLevel(channel, level) {
    setBusy(true);
    setNotice('');
    try {
      const response = await fetch(`/api/buses/${bus}/channels/${channel}/level`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ level }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Falha ao enviar ajuste');
      setResult((current) => ({
        ...current,
        channels: current.channels.map((item) => item.number === channel
          ? { ...item, level: data.status === 'observed' ? data.level : null } : item),
      }));
      setNotice(data.status === 'observed'
        ? `Canal ${channel}: leitura após o envio: ${Math.round(data.level * 100)}%. Confira o valor na mesa.`
        : `Canal ${channel}: ajuste não confirmado. O comando pode ter sido aplicado; consulte a mesa antes de tentar novamente.`);
    } catch {
      setResult((current) => ({
        ...current,
        channels: current.channels.map((item) => item.number === channel ? { ...item, level: null } : item),
      }));
      setNotice(`Canal ${channel}: resultado incerto. O comando pode ter sido aplicado; consulte a mesa antes de tentar novamente.`);
    } finally {
      setBusy(false);
    }
  }

  const messages = {
    complete: 'Todos os canais responderam.',
    partial: 'Resposta parcial: alguns canais não responderam.',
    unreachable: 'Nenhum canal respondeu.',
    not_configured: 'Configure o endereço da mesa no servidor.',
    error: 'Não foi possível consultar o servidor.',
  };

  return (
    <section className="card" aria-labelledby="bus-title">
      <h2 id="bus-title">Envios por bus</h2>
      {layoutError && <p role="alert">Não foi possível consultar nomes e cores da mesa. <button type="button" onClick={() => setRefresh((value) => value + 1)}>Tentar novamente</button></p>}
      {!layout && !layoutError && <p>Consultando nomes e cores da mesa...</p>}
      {layout && bus === null && <p>Nenhum bus habilitado.</p>}
      {layout && bus !== null && <>
      <label htmlFor="bus">Bus</label>{' '}
      <select id="bus" value={bus} disabled={busy} onChange={(event) => { setNotice(''); setBus(Number(event.target.value)); }}>
        {layout.buses.filter((item) => item.enabled).map((item) => <option key={item.number} value={item.number}>{displayName(item, 'Bus')}</option>)}
      </select>{' '}
      <span className="color-marker" style={{ backgroundColor: mixerColor(layout.buses.find((item) => item.number === bus)?.color) }}
        aria-label="Cor do bus" />
      <button type="button" onClick={() => { setNotice(''); setRefresh((value) => value + 1); }} disabled={!result || busy}>
        Atualizar dados
      </button>
      {layout.status !== 'complete' && <p role="status">Nomes ou cores sem resposta são indicados como indisponíveis. Verifique a conexão e atualize os dados.</p>}
      <p role="status">{result ? messages[result.status] : 'Consultando canais...'}</p>
      {!writesEnabled && <p>Ajustes desativados no servidor; consulta somente leitura.</p>}
      {notice && <p role="alert">{notice}</p>}
      {result?.channels.length > 0 && (
        <ul className="channels">
          {result.channels.map((channel) => (
            <ChannelControl key={`${bus}-${channel.number}-${channel.level}`} channel={channel}
              label={layout.channels.find((item) => item.number === channel.number)}
              disabled={!writesEnabled || busy} onApply={applyLevel} />
          ))}
        </ul>
      )}
      <p className="hint">Valores normalizados, não decibéis. A leitura após o envio não garante que o ajuste permaneça aplicado. Valide o mapeamento na XR18.</p>
      </>}
    </section>
  );
}

function ChannelControl({ channel, label, disabled, onApply }) {
  const [draft, setDraft] = useState(channel.level === null ? 0 : Math.round(channel.level * 100));
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (disabled) {
      clearTimeout(timer.current);
      setDraft(channel.level === null ? 0 : Math.round(channel.level * 100));
    }
  }, [disabled, channel.level]);

  function changeLevel(event) {
    const next = Number(event.target.value);
    setDraft(next);
    clearTimeout(timer.current);
    if (next !== Math.round(channel.level * 100)) {
      timer.current = setTimeout(() => onApply(channel.number, next / 100), 300);
    }
  }

  return (
    <li className="channel">
      <div className="channel-heading">
        <label htmlFor={`channel-${channel.number}`}>
          <span className="color-marker" style={{ backgroundColor: mixerColor(label?.color) }} aria-hidden="true" />
          {label ? displayName(label, 'Canal') : `Canal ${channel.number} — nome sem resposta`}
        </label>
        <span>{channel.level === null ? 'Sem resposta' : `Mesa: ${Math.round(channel.level * 100)}%`}</span>
      </div>
      <div className="channel-controls">
        <input id={`channel-${channel.number}`} type="range" min="0" max="100" value={draft}
          disabled={disabled || channel.level === null} onChange={changeLevel}
          aria-valuetext={`${draft}%`} />
        <span>{draft}%</span>
      </div>
    </li>
  );
}
