import type { CheckResult } from './core/rules';
import type { SimulationResult } from './core/chain';
import { describeIntent, fromBaseUnits, type Intent } from './core/intent';

interface Props {
  result: CheckResult;
  sim: SimulationResult | null;
  intent: Intent | null;
  canSign: boolean;
  busy: boolean;
  onSign: () => void;
  onReject: () => void;
}

function headline(r: CheckResult): string {
  if (r.intentMatches === true && r.level === 'LOW') return 'This does exactly what you asked.';
  if (r.intentMatches === true) return 'This matches your request, but read the warnings.';
  if (r.intentMatches === false) return 'This does NOT match what you asked. Do not sign.';
  return r.level === 'LOW' ? 'No risks found by the rules.' : 'Risks found. Read before signing.';
}

export function CheckCard({ result, sim, intent, canSign, busy, onSign, onReject }: Props) {
  const lvl = result.level.toLowerCase();
  return (
    <section className={`card check level-${lvl}`} aria-live="polite">
      <div className="check-head">
        <span className={`badge badge-${lvl}`}>{result.level} RISK</span>
        <strong>{headline(result)}</strong>
      </div>

      {intent && (
        <p className="asked">
          <span className="muted">You asked to:</span> {describeIntent(intent)}
        </p>
      )}

      <h3>This transaction will</h3>
      <ol className="lines">
        {result.lines.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ol>

      <h3>Rule results</h3>
      <ul className="findings">
        {result.findings.length === 0 && <li className="sev-low">No rules fired.</li>}
        {result.findings.map((f, i) => (
          <li key={i} className={`sev-${f.severity}`}>
            <code>{f.code}</code> {f.message}
          </li>
        ))}
      </ul>

      {sim && (
        <>
          <h3>Simulation on devnet {sim.ok ? '✓' : '✗'}</h3>
          {sim.changes.length > 0 ? (
            <ul className="changes">
              {sim.changes.map((c, i) => {
                const d = c.after - c.before;
                return (
                  <li key={i}>
                    {c.asset} ({c.address.slice(0, 4)}…{c.address.slice(-4)}):{' '}
                    <strong className={d < 0n ? 'neg' : 'pos'}>
                      {d > 0n ? '+' : ''}
                      {fromBaseUnits(d, c.decimals)}
                    </strong>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted">{sim.ok ? 'No balance changes on watched accounts.' : sim.error}</p>
          )}
          <p className="muted small">The network fee (about 0.000005 SOL) is not included.</p>
          {sim.logs.length > 0 && (
            <details>
              <summary>Program logs</summary>
              <pre>{sim.logs.join('\n')}</pre>
            </details>
          )}
        </>
      )}

      <div className="actions">
        {canSign ? (
          <>
            <button className={`btn sign ${lvl === 'high' ? 'danger' : ''}`} disabled={busy} onClick={onSign}>
              {lvl === 'high' ? 'Sign anyway' : 'Sign & send'}
            </button>
            <button className="btn reject" disabled={busy} onClick={onReject}>
              Reject & tell the agent
            </button>
          </>
        ) : (
          <button className="btn reject" onClick={onReject}>
            Dismiss
          </button>
        )}
      </div>
    </section>
  );
}
