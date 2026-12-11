import { useEffect, useId, useRef, useState } from 'react'
import argosEye from '@/assets/argos-login-icon.svg'
import { InterfaceIcon } from '@/components/atoms/InterfaceIcon'
import type { Connection, InitialState } from '@/services/participations'

const connectionLabels = {
  online: 'Conectado',
  offline: 'Desconectado',
  closed: 'Conexão encerrada',
}

function environmentRows(state: InitialState): [string, string[] | undefined][] {
  const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ')
  return [
    [
      'Programas',
      state.programs?.map((item) => join(item.name, item.original_name, item.signer, item.path)),
    ],
    [
      'Extensões do navegador',
      state.browser_extensions?.map((item) => join(item.browser, item.name, item.id)),
    ],
    ['Extensões do VS Code', state.vscode_extensions?.map((item) => join(item.name, item.id))],
    [
      'Monitores',
      state.monitors?.map(({ id, width, height, primary }) => {
        const dimensions =
          width !== undefined && height !== undefined
            ? `${width} × ${height}`
            : join(
                width === undefined ? undefined : `Largura ${width} px`,
                height === undefined ? undefined : `Altura ${height} px`,
              )
        return join(
          id,
          dimensions,
          primary === undefined ? undefined : primary ? 'Principal' : 'Secundário',
        )
      }),
    ],
    [
      'Rede',
      state.network?.interfaces?.map((item) =>
        join(
          item.name,
          item.type,
          item.connected === undefined ? undefined : item.connected ? 'Conectada' : 'Desconectada',
        ),
      ),
    ],
    [
      'Proxy',
      state.proxy &&
        [
          join(
            state.proxy.enabled === undefined
              ? undefined
              : state.proxy.enabled
                ? 'Ativo'
                : 'Inativo',
            state.proxy.server,
            state.proxy.auto_config_url,
          ),
        ].filter(Boolean),
    ],
  ]
}

export function ConnectionDetails({
  connection,
  onAuthorize,
  currentHostname,
  busy,
}: {
  connection: Connection
  onAuthorize?: () => void
  currentHostname?: string
  busy: boolean
}) {
  const [confirming, setConfirming] = useState(false)
  const [showEnvironment, setShowEnvironment] = useState(false)
  const environmentDialog = useRef<HTMLDialogElement>(null)
  const environmentHeading = useId()
  const authorizeButton = useRef<HTMLButtonElement>(null)
  const confirmButton = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)
  useEffect(() => {
    if (confirming) confirmButton.current?.focus()
    else if (restoreFocus.current) {
      restoreFocus.current = false
      authorizeButton.current?.focus()
    }
  }, [confirming])
  const awaiting = connection.awaiting_authorization === true && connection.status !== 'closed'
  return (
    <div className="connection-detail">
      <div className="connection-summary">
        <img src={argosEye} alt="" width="24" height="24" />
        <div>
          <strong>{connection.computer.hostname}</strong> · {connection.os}
          <p className="t17-muted">Conta Windows: {connection.windows_user}</p>
        </div>
      </div>
      <div className="connection-meta">
        <span
          className={`session-status ${awaiting ? 'connection-awaiting' : `connection-${connection.status}`}`}
        >
          {awaiting ? 'Aguardando autorização' : connectionLabels[connection.status]}
        </span>
        {connection.windows_user_mismatch && (
          <p className="t17-notice">Conta Windows diferente da matrícula do SUAP.</p>
        )}
        {connection.initial_state ? (
          <button
            type="button"
            className="t17-secondary initial-state-trigger"
            aria-haspopup="dialog"
            onClick={() => {
              setShowEnvironment(true)
              environmentDialog.current?.showModal()
            }}
          >
            Ver situação inicial
          </button>
        ) : (
          <p className="t17-muted">Situação inicial indisponível.</p>
        )}
      </div>
      {connection.initial_state && (
        <dialog
          className="calendar-dialog initial-state-dialog"
          ref={environmentDialog}
          aria-labelledby={environmentHeading}
          onClose={() => setShowEnvironment(false)}
        >
          <header>
            <div>
              <h3 id={environmentHeading}>Situação inicial</h3>
              <p>{connection.computer.hostname}</p>
            </div>
            <button
              type="button"
              className="calendar-trigger"
              aria-label="Fechar situação inicial"
              onClick={() => environmentDialog.current?.close()}
            >
              <InterfaceIcon name="close" />
            </button>
          </header>
          {showEnvironment && (
            <div
              className="initial-state-data"
              role="region"
              aria-label="Dados da situação inicial"
              tabIndex={0}
            >
              <dl className="detail-list">
                {environmentRows(connection.initial_state).map(([label, values]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>
                      {values?.length ? (
                        <ul>
                          {values.map((value, index) => (
                            <li key={index}>{value}</li>
                          ))}
                        </ul>
                      ) : values ? (
                        'Nenhum informado'
                      ) : (
                        'Indisponível'
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </dialog>
      )}
      {awaiting && onAuthorize && (
        <div className="connection-authorization">
          {confirming ? (
            <>
              <p>
                Computador atual: <strong>{currentHostname ?? 'Não informado'}</strong>
              </p>
              <p>
                Novo computador: <strong>{connection.computer.hostname}</strong>
              </p>
              <p className="t17-muted">Ao autorizar, a conexão anterior será encerrada.</p>
              <button
                ref={confirmButton}
                type="button"
                className="login-action"
                disabled={busy}
                onClick={() => {
                  setConfirming(false)
                  onAuthorize()
                }}
              >
                Confirmar autorização
              </button>
              <button
                type="button"
                className="t17-secondary"
                disabled={busy}
                onClick={() => {
                  restoreFocus.current = true
                  setConfirming(false)
                }}
              >
                Cancelar
              </button>
            </>
          ) : (
            <button
              ref={authorizeButton}
              type="button"
              className="login-action"
              disabled={busy}
              onClick={() => setConfirming(true)}
              aria-label={`Autorizar troca para ${connection.computer.hostname}`}
            >
              Autorizar troca
            </button>
          )}
        </div>
      )}
    </div>
  )
}
