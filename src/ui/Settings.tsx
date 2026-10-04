import type { Direction, FillMode, PathMode } from '../core/index.ts'
import type { Settings as SettingsData } from '../app/project.ts'
import { NumberField } from './NumberField.tsx'

const DIRECTIONS: Direction[] = ['normal', 'reverse', 'alternate', 'alternate-reverse']
const FILLS: [FillMode, string][] = [
  ['none', 'Volta ao início'],
  ['forwards', 'Fica no último quadro'],
  ['backwards', 'Mostra o primeiro no atraso'],
  ['both', 'Os dois'],
]

const PATH_MODES: { value: PathMode; label: string; hint: string }[] = [
  { value: 'native', label: 'CSS nativo', hint: 'Suave, arquivo pequeno. O Safari (WebKit) não anima a forma do path em CSS: lá ela troca de uma vez.' },
  { value: 'flipbook', label: 'Flipbook', hint: 'Funciona em todos os navegadores, só com CSS. O arquivo cresce e o movimento da forma é em degraus.' },
  { value: 'fallback', label: 'CSS com reserva', hint: 'Um arquivo para todos: suave onde o navegador anima o path, em degraus no Safari. Carrega os dois, então pesa mais.' },
]

interface Props {
  settings: SettingsData
  onChange: (patch: Partial<SettingsData>, coalesce?: boolean) => void
}

export function Settings({ settings, onChange }: Props) {
  const pingPong = settings.direction === 'alternate' || settings.direction === 'alternate-reverse'
  const togglePingPong = (on: boolean) => {
    const backwards = settings.direction === 'reverse' || settings.direction === 'alternate-reverse'
    onChange({ direction: on ? (backwards ? 'alternate-reverse' : 'alternate') : backwards ? 'reverse' : 'normal' })
  }

  return (
    <section className="settings" aria-label="Ajustes">
      <h2>Ajustes</h2>
      <NumberField label="Duração (s)" value={settings.duration} min={0.1} testId="duration" onChange={(duration, c) => onChange({ duration }, c)} />
      <NumberField label="Atraso (s)" value={settings.delay} min={0} testId="delay" onChange={(delay, c) => onChange({ delay }, c)} />
      <label className="field">
        <span>Direção</span>
        <select value={settings.direction} data-testid="direction" onChange={(e) => onChange({ direction: e.target.value as Direction })}>
          {DIRECTIONS.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </label>
      <label className="field check">
        <input type="checkbox" checked={pingPong} data-testid="pingpong" onChange={(e) => togglePingPong(e.target.checked)} />
        <span>Vai e volta</span>
      </label>
      <label className="field check">
        <input type="checkbox" checked={settings.infinite} data-testid="infinite" onChange={(e) => onChange({ infinite: e.target.checked })} />
        <span>Repetir sem parar</span>
      </label>
      <NumberField label="Vezes" value={settings.iterations} min={1} step={1} disabled={settings.infinite} testId="iterations" onChange={(iterations, c) => onChange({ iterations }, c)} />
      <label className="field">
        <span>Ao terminar</span>
        <select value={settings.fill} data-testid="fill" onChange={(e) => onChange({ fill: e.target.value as FillMode })}>
          {FILLS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <NumberField label="Espera no fim (peso)" value={settings.hold} min={0} step={0.1} testId="hold" onChange={(hold, c) => onChange({ hold }, c)} />
      <label className="field check" title="Pode casar o elemento errado se o desenho mudar de estrutura entre os quadros">
        <input type="checkbox" checked={settings.matchByPosition} data-testid="match-position" onChange={(e) => onChange({ matchByPosition: e.target.checked })} />
        <span>Casar elementos sem id pela posição</span>
      </label>

      <h3>Forma do path</h3>
      <label className="field">
        <span>Saída</span>
        <select value={settings.pathMode} data-testid="path-mode" onChange={(e) => onChange({ pathMode: e.target.value as PathMode })}>
          {PATH_MODES.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      </label>
      <p className="hint" data-testid="path-hint">
        {PATH_MODES.find((m) => m.value === settings.pathMode)?.hint}
      </p>
      <label className="field check" title="Um path que muda de estrutura entre os quadros (curva e reta, número de pontos) não se interpola sozinho: o app calcula os passos do meio">
        <input type="checkbox" checked={settings.morph} data-testid="morph" onChange={(e) => onChange({ morph: e.target.checked })} />
        <span>Interpolar paths de estruturas diferentes</span>
      </label>
      <NumberField label="Passos por trecho" value={settings.morphSteps} min={2} step={1} testId="morph-steps" onChange={(morphSteps, c) => onChange({ morphSteps: Math.min(100, Math.round(morphSteps)) }, c)} />

      <h3>Saída</h3>
      <label className="field check">
        <input type="checkbox" checked={settings.reducedMotion} data-testid="reduced-motion-option" onChange={(e) => onChange({ reducedMotion: e.target.checked })} />
        <span>Respeitar "reduzir movimento" do sistema</span>
      </label>
      <label className="field check">
        <input type="checkbox" checked={settings.compact} data-testid="compact" onChange={(e) => onChange({ compact: e.target.checked })} />
        <span>CSS compacto (uma linha)</span>
      </label>
    </section>
  )
}
