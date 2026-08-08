import {
  useEffect,
  useState
} from 'react'

import { io } from 'socket.io-client'

import './App.css'

const serverAddress =
  import.meta.env.VITE_SERVER_URL ||
  `http://${window.location.hostname}:3001`

const socket =
  io(serverAddress)

const COLORS = [
  {
    name: 'Rosso',
    value: '#ef4444'
  },
  {
    name: 'Giallo',
    value: '#facc15'
  },
  {
    name: 'Blu',
    value: '#2563eb'
  },
  {
    name: 'Azzurro',
    value: '#38bdf8'
  },
  {
    name: 'Nero',
    value: '#000000'
  },
  {
    name: 'Bianco',
    value: '#ffffff'
  },
  {
    name: 'Verde chiaro',
    value: '#86efac'
  },
  {
    name: 'Verde scuro',
    value: '#166534'
  },
  {
    name: 'Marrone',
    value: '#92400e'
  },
  {
    name: 'Viola',
    value: '#8b5cf6'
  },
  {
    name: 'Rosa',
    value: '#ec4899'
  },
  {
    name: 'Arancione',
    value: '#f97316'
  }
]

type Player = {
  id: string
  name: string
  color: string
}

type Reservation = {
  id: string
  playerId: string
  name: string
  color: string
  timestamp: number
}

const STORAGE_KEY =
  'astabuzz-session'

function App() {
  const [
    roomCode,
    setRoomCode
  ] =
    useState<string | null>(
      null
    )

  const [
    joinMode,
    setJoinMode
  ] =
    useState(false)

  const [
    createMode,
    setCreateMode
  ] =
    useState(false)

  const [
    isHost,
    setIsHost
  ] =
    useState(false)

  const [
    hostPlays,
    setHostPlays
  ] =
    useState(true)

  const [
    auctionStarted,
    setAuctionStarted
  ] =
    useState(false)

  const [
    name,
    setName
  ] =
    useState('')

  const [
    joinCode,
    setJoinCode
  ] =
    useState('')

  const [
    selectedColor,
    setSelectedColor
  ] =
    useState(
      COLORS[0].value
    )

  const [
    usedColors,
    setUsedColors
  ] =
    useState<string[]>(
      []
    )

  const [
    players,
    setPlayers
  ] =
    useState<Player[]>(
      []
    )

  const [
    queue,
    setQueue
  ] =
    useState<
      Reservation[]
    >([])

  const [
    restoringSession,
    setRestoringSession
  ] =
    useState(true)

  useEffect(() => {
    const saved =
      localStorage.getItem(
        STORAGE_KEY
      )

    if (!saved) {
      setRestoringSession(
        false
      )

      return
    }

    try {
      const session =
        JSON.parse(saved)

      socket.emit(
        'resume-session',
        session
      )
    } catch {
      localStorage.removeItem(
        STORAGE_KEY
      )

      setRestoringSession(
        false
      )
    }
  }, [])

  useEffect(() => {
    socket.on(
      'room-created',
      ({
        code,
        hostPlays,
        sessionToken
      }) => {
        setRoomCode(
          code
        )

        setIsHost(
          true
        )

        setHostPlays(
          hostPlays
        )

        setCreateMode(
          false
        )

        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            code,
            sessionToken
          })
        )
      }
    )

    socket.on(
      'joined-room',
      ({
        code,
        sessionToken
      }) => {
        setRoomCode(
          code
        )

        setIsHost(
          false
        )

        setJoinMode(
          false
        )

        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            code,
            sessionToken
          })
        )
      }
    )

    socket.on(
      'session-resumed',
      ({
        code,
        isHost,
        hostPlays,
        name
      }) => {
        setRoomCode(
          code
        )

        setIsHost(
          isHost
        )

        setHostPlays(
          hostPlays
        )

        setName(
          name
        )

        setRestoringSession(
          false
        )
      }
    )

    socket.on(
      'resume-failed',
      () => {
        localStorage.removeItem(
          STORAGE_KEY
        )

        setRestoringSession(
          false
        )
      }
    )

    socket.on(
      'room-state',
      (state) => {
        setPlayers(
          state.players
        )

        setQueue(
          state.queue
        )

        setAuctionStarted(
          state.started
        )

        setUsedColors(
          state.players.map(
            (
              player: Player
            ) =>
              player.color
          )
        )
      }
    )

    socket.on(
      'room-preview',
      (preview) => {
        if (
          !preview.exists
        ) {
          setUsedColors(
            []
          )

          return
        }

        setUsedColors(
          preview.usedColors
        )

        if (
          preview.usedColors.includes(
            selectedColor
          )
        ) {
          const firstAvailable =
            COLORS.find(
              (color) =>
                !preview.usedColors.includes(
                  color.value
                )
            )

          if (
            firstAvailable
          ) {
            setSelectedColor(
              firstAvailable.value
            )
          }
        }
      }
    )

    socket.on(
      'auction-started',
      () => {
        setAuctionStarted(
          true
        )
      }
    )

    socket.on(
      'join-error',
      (message) => {
        alert(
          message
        )
      }
    )

    socket.on(
      'room-closed',
      () => {
        alert(
          'La stanza è stata chiusa.'
        )

        resetLocalRoom()
      }
    )

    return () => {
      socket.off(
        'room-created'
      )

      socket.off(
        'joined-room'
      )

      socket.off(
        'session-resumed'
      )

      socket.off(
        'resume-failed'
      )

      socket.off(
        'room-state'
      )

      socket.off(
        'room-preview'
      )

      socket.off(
        'auction-started'
      )

      socket.off(
        'join-error'
      )

      socket.off(
        'room-closed'
      )
    }
  }, [selectedColor])

  useEffect(() => {
    if (!joinMode) {
      return
    }

    const code =
      joinCode
        .toUpperCase()
        .trim()

    if (
      code.length < 5
    ) {
      setUsedColors(
        []
      )

      return
    }

    const timer =
      setTimeout(() => {
        socket.emit(
          'preview-room',
          code
        )
      }, 250)

    return () => {
      clearTimeout(
        timer
      )
    }
  }, [
    joinCode,
    joinMode
  ])

  const lastReservation =
    queue.length > 0
      ? queue[
          queue.length - 1
        ]
      : null

  const waitingForAnotherPlayer =
    lastReservation
      ?.playerId ===
    socket.id

  useEffect(() => {
    function handleKeyDown(
      event: KeyboardEvent
    ) {
      if (
        !roomCode ||
        !auctionStarted
      ) {
        return
      }

      const target =
        event.target as
          HTMLElement

      const isTyping =
        target.tagName ===
          'INPUT' ||
        target.tagName ===
          'TEXTAREA'

      if (
        isTyping ||
        event.repeat
      ) {
        return
      }

      const canBuzz =
        (
          !isHost ||
          hostPlays
        ) &&
        !waitingForAnotherPlayer

      if (
        event.key ===
          'Enter' &&
        canBuzz
      ) {
        event.preventDefault()

        buzz()

        return
      }

      if (!isHost) {
        return
      }

      if (
        event.code ===
        'Space'
      ) {
        event.preventDefault()

        serveNext()

        return
      }

      if (
        event.key
          .toLowerCase() ===
        'u'
      ) {
        event.preventDefault()

        undoLast()

        return
      }

      if (
        event.shiftKey &&
        event.key
          .toLowerCase() ===
          'n'
      ) {
        event.preventDefault()

        clearQueue()
      }
    }

    window.addEventListener(
      'keydown',
      handleKeyDown
    )

    return () => {
      window.removeEventListener(
        'keydown',
        handleKeyDown
      )
    }
  }, [
    isHost,
    roomCode,
    auctionStarted,
    hostPlays,
    waitingForAnotherPlayer
  ])

  function goHome() {
    if (roomCode) {
      resetLocalRoom()
      return
    }

    setCreateMode(
      false
    )

    setJoinMode(
      false
    )
  }

  function createRoom() {
    if (
      hostPlays &&
      !name.trim()
    ) {
      alert(
        'Inserisci il tuo nome'
      )

      return
    }

    socket.emit(
      'create-room',
      {
        name:
          name.trim(),

        color:
          selectedColor,

        hostPlays
      }
    )
  }

  function joinRoom() {
    if (
      !name.trim()
    ) {
      alert(
        'Inserisci il tuo nome'
      )

      return
    }

    if (
      !joinCode.trim()
    ) {
      alert(
        'Inserisci il codice stanza'
      )

      return
    }

    if (
      usedColors.includes(
        selectedColor
      )
    ) {
      alert(
        'Questo colore è già occupato.'
      )

      return
    }

    socket.emit(
      'join-room',
      {
        code:
          joinCode
            .toUpperCase()
            .trim(),

        name:
          name.trim(),

        color:
          selectedColor
      }
    )
  }

  function startAuction() {
    if (!roomCode) {
      return
    }

    socket.emit(
      'start-auction',
      roomCode
    )
  }

  function buzz() {
    if (
      !roomCode ||
      waitingForAnotherPlayer
    ) {
      return
    }

    if (
      'vibrate' in
      navigator
    ) {
      navigator.vibrate(
        40
      )
    }

    socket.emit(
      'buzz',
      {
        code:
          roomCode
      }
    )
  }

  function serveNext() {
    if (!roomCode) {
      return
    }

    socket.emit(
      'serve-next',
      roomCode
    )
  }

  function undoLast() {
    if (!roomCode) {
      return
    }

    socket.emit(
      'undo-last',
      roomCode
    )
  }

  function clearQueue() {
    if (!roomCode) {
      return
    }

    socket.emit(
      'clear-queue',
      roomCode
    )
  }

  function removeReservation(
    reservationId:
      string
  ) {
    if (!roomCode) {
      return
    }

    socket.emit(
      'remove-reservation',
      {
        code:
          roomCode,

        reservationId
      }
    )
  }

  function resetLocalRoom() {
    localStorage.removeItem(
      STORAGE_KEY
    )

    setRoomCode(
      null
    )

    setIsHost(
      false
    )

    setAuctionStarted(
      false
    )

    setPlayers(
      []
    )

    setQueue(
      []
    )

    setUsedColors(
      []
    )

    setRestoringSession(
      false
    )
  }

  function renderLogo(
    className = ''
  ) {
    return (
      <button
        type="button"
        className={
          `app-logo ${className}`.trim()
        }
        onClick={
          goHome
        }
        aria-label="Torna alla home di Astabuzz"
        title="Torna alla home"
      >
        ASTABUZZ
      </button>
    )
  }

  function renderColorPicker() {
    return (
      <div className="color-picker">
        {COLORS.map(
          (color) => {
            const unavailable =
              usedColors.includes(
                color.value
              )

            const selected =
              selectedColor ===
                color.value &&
              !unavailable

            return (
              <button
                key={
                  color.value
                }
                type="button"
                title={
                  unavailable
                    ? `${color.name} — occupato`
                    : color.name
                }
                aria-label={
                  color.name
                }
                disabled={
                  unavailable
                }
                className={[
                  'color-dot',

                  selected
                    ? 'selected'
                    : '',

                  unavailable
                    ? 'unavailable'
                    : ''
                ]
                  .filter(
                    Boolean
                  )
                  .join(' ')}
                style={{
                  backgroundColor:
                    color.value
                }}
                onClick={() =>
                  setSelectedColor(
                    color.value
                  )
                }
              >
                {unavailable && (
                  <span className="color-x">
                    ×
                  </span>
                )}
              </button>
            )
          }
        )}
      </div>
    )
  }

  function renderQueue(
    visibleQueue:
      Reservation[],
    allowRemove:
      boolean
  ) {
    if (
      visibleQueue.length ===
      0
    ) {
      return (
        <p className="empty-state">
          Nessuna chiamata
        </p>
      )
    }

    return (
      <ol className="queue-list">
        {visibleQueue.map(
          (
            reservation,
            index
          ) => (
            <li
              key={
                reservation.id
              }
              className={
                index === 0
                  ? 'queue-item current'
                  : 'queue-item'
              }
            >
              <span className="queue-position">
                {index + 1}
              </span>

              <span
                className="queue-color"
                style={{
                  backgroundColor:
                    reservation.color
                }}
              />

              <span className="queue-name">
                {
                  reservation.name
                }
              </span>

              {allowRemove && (
                <button
                  className="remove-button"
                  onClick={() =>
                    removeReservation(
                      reservation.id
                    )
                  }
                  title="Elimina chiamata"
                >
                  ×
                </button>
              )}
            </li>
          )
        )}
      </ol>
    )
  }

  if (
    restoringSession
  ) {
    return (
      <main className="home-screen">
        <div className="home-card">
          {renderLogo()}

          <p className="home-subtitle">
            Riconnessione…
          </p>
        </div>
      </main>
    )
  }

  // LOBBY
  if (
    roomCode &&
    !auctionStarted
  ) {
    return (
      <main className="lobby">
        <header className="topbar">
          {renderLogo()}

          <span className="small-room-code">
            {roomCode}
          </span>
        </header>

        <section className="lobby-card">
          <p className="eyebrow">
            CODICE STANZA
          </p>

          <div className="room-code">
            {roomCode}
          </div>

          <p className="connected-count">
            {players.length}{' '}
            {players.length === 1
              ? 'giocatore connesso'
              : 'giocatori connessi'}
          </p>

          <div className="player-grid">
            {players.map(
              (player) => (
                <div
                  className="player-chip"
                  key={
                    player.id
                  }
                >
                  <span
                    className="player-dot"
                    style={{
                      backgroundColor:
                        player.color
                    }}
                  />

                  {
                    player.name
                  }
                </div>
              )
            )}
          </div>

          {isHost ? (
            <button
              className="primary-action"
              onClick={
                startAuction
              }
            >
              INIZIA ASTA
            </button>
          ) : (
            <p className="waiting-text">
              In attesa che
              l’host inizi
              l’asta…
            </p>
          )}
        </section>
      </main>
    )
  }

  // ASTA
  if (
    roomCode &&
    auctionStarted
  ) {
    const currentPlayer =
      queue.length > 0
        ? queue[0]
        : null

    const isMyTurn =
      currentPlayer
        ?.playerId ===
      socket.id

    if (isHost) {
      return (
        <main className="host-screen">
          <header className="auction-topbar">
            <div>
              {renderLogo()}

              <span className="role-label">
                HOST
                {hostPlays
                  ? ' + GIOCATORE'
                  : ''}
              </span>
            </div>

            <div className="room-badge">
              <span>
                STANZA
              </span>

              <strong>
                {roomCode}
              </strong>
            </div>
          </header>

          <div className="host-layout">
            <section className="host-main-column">
              <section
                className="host-current-turn"
                style={{
                  borderColor:
                    currentPlayer
                      ?.color ||
                    '#3a3a42'
                }}
              >
                <p className="eyebrow">
                  TOCCA A
                </p>

                <div
                  className="host-current-name"
                  style={{
                    color:
                      currentPlayer
                        ?.color ||
                      'white'
                  }}
                >
                  {currentPlayer
                    ? currentPlayer.name
                    : 'NESSUNO'}
                </div>
              </section>

              <section className="queue-section host-queue">
                <div className="section-heading">
                  <h2>
                    Coda
                  </h2>

                  <span className="queue-count">
                    {
                      queue.length
                    }
                  </span>
                </div>

                {renderQueue(
                  queue,
                  true
                )}
              </section>
            </section>

            <aside className="host-side-column">
              <section className="host-panel">
                <p className="panel-label">
                  CONTROLLI
                </p>

                <button
                  className="host-button next-button"
                  onClick={
                    serveNext
                  }
                  disabled={
                    queue.length ===
                    0
                  }
                >
                  <span>
                    AVANTI
                  </span>

                  <kbd>
                    SPAZIO
                  </kbd>
                </button>

                <button
                  className="host-button undo-button"
                  onClick={
                    undoLast
                  }
                  disabled={
                    queue.length ===
                    0
                  }
                >
                  <span>
                    ↶ UNDO
                  </span>

                  <kbd>
                    U
                  </kbd>
                </button>

                <button
                  className="host-button new-player-button"
                  onClick={
                    clearQueue
                  }
                  disabled={
                    queue.length ===
                    0
                  }
                >
                  <span>
                    NUOVO
                  </span>

                  <kbd>
                    ⇧ N
                  </kbd>
                </button>
              </section>

              {hostPlays && (
                <section className="host-buzzer-section">
                  <p className="panel-label">
                    LA TUA CHIAMATA
                  </p>

                  <button
                    className={
                      waitingForAnotherPlayer
                        ? 'host-buzz-button waiting'
                        : 'host-buzz-button'
                    }
                    onClick={
                      buzz
                    }
                    disabled={
                      waitingForAnotherPlayer
                    }
                  >
                    <span>
                      {waitingForAnotherPlayer
                        ? 'ATTENDI'
                        : 'PRENOTA'}
                    </span>

                    <kbd>
                      ENTER
                    </kbd>
                  </button>
                </section>
              )}

              <details className="players-details">
                <summary>
                  {players.length}{' '}
                  giocatori
                </summary>

                <div className="player-grid compact">
                  {players.map(
                    (player) => (
                      <div
                        className="player-chip"
                        key={
                          player.id
                        }
                      >
                        <span
                          className="player-dot"
                          style={{
                            backgroundColor:
                              player.color
                          }}
                        />

                        {
                          player.name
                        }
                      </div>
                    )
                  )}
                </div>
              </details>

              <button
                className="leave-button"
                onClick={
                  resetLocalRoom
                }
              >
                Esci dalla stanza
              </button>
            </aside>
          </div>
        </main>
      )
    }

    const playerQueue =
      queue.slice(0, 5)

    return (
      <main className="player-screen">
        <header className="player-topbar">
          {renderLogo()}

          <span className="small-room-code">
            {roomCode}
          </span>
        </header>

        <section
          className="player-current-turn"
          style={{
            borderColor:
              currentPlayer
                ?.color ||
              '#3a3a42'
          }}
        >
          <p className="eyebrow">
            TOCCA A
          </p>

          <div
            className="player-current-name"
            style={{
              color:
                currentPlayer
                  ?.color ||
              'white'
            }}
          >
            {currentPlayer
              ? currentPlayer.name
              : 'NESSUNO'}
          </div>
        </section>

        {isMyTurn && (
          <div
            className="my-turn-alert"
            style={{
              borderColor:
                currentPlayer
                  ?.color
            }}
          >
            TOCCA A TE
          </div>
        )}

        <section className="player-buzzer-area">
          <button
            className={
              waitingForAnotherPlayer
                ? 'player-buzz-button waiting'
                : 'player-buzz-button'
            }
            onClick={
              buzz
            }
            disabled={
              waitingForAnotherPlayer
            }
          >
            <span>
              {waitingForAnotherPlayer
                ? 'ATTENDI'
                : 'PRENOTA'}
            </span>

            <small>
              {waitingForAnotherPlayer
                ? 'Deve chiamare un altro giocatore'
                : 'TOCCA QUI · ENTER'}
            </small>
          </button>
        </section>

        <section className="player-queue-section">
          <div className="section-heading">
            <h2>
              Coda
            </h2>

            <span className="queue-count">
              {queue.length}
            </span>
          </div>

          {renderQueue(
            playerQueue,
            false
          )}

          {queue.length > 5 && (
            <p className="more-queue">
              +{' '}
              {queue.length - 5}{' '}
              altre chiamate
            </p>
          )}
        </section>

        <button
          className="leave-button player-leave"
          onClick={
            resetLocalRoom
          }
        >
          Esci dalla stanza
        </button>
      </main>
    )
  }

  // CREA STANZA
  if (createMode) {
    return (
      <main className="form-screen">
        {renderLogo(
          'form-logo'
        )}

        <div className="form-card">
          <h2>
            Crea stanza
          </h2>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={
                hostPlays
              }
              onChange={(
                e
              ) =>
                setHostPlays(
                  e.target
                    .checked
                )
              }
            />

            Partecipo anche
            come giocatore
          </label>

          {hostPlays && (
            <>
              <input
                type="text"
                placeholder="Il tuo nome"
                value={
                  name
                }
                onChange={(
                  e
                ) =>
                  setName(
                    e.target
                      .value
                  )
                }
              />

              <p className="field-label">
                Scegli il tuo
                colore
              </p>

              {renderColorPicker()}
            </>
          )}

          <button
            className="primary-action"
            onClick={
              createRoom
            }
          >
            Crea
          </button>

          <button
            className="secondary-action"
            onClick={() =>
              setCreateMode(
                false
              )
            }
          >
            Torna indietro
          </button>
        </div>
      </main>
    )
  }

  // ENTRA
  if (joinMode) {
    return (
      <main className="form-screen">
        {renderLogo(
          'form-logo'
        )}

        <div className="form-card">
          <h2>
            Entra in stanza
          </h2>

          <input
            type="text"
            placeholder="Il tuo nome"
            value={
              name
            }
            onChange={(
              e
            ) =>
              setName(
                e.target
                  .value
              )
            }
          />

          <input
            type="text"
            placeholder="Codice stanza"
            value={
              joinCode
            }
            onChange={(
              e
            ) =>
              setJoinCode(
                e.target
                  .value
              )
            }
          />

          <p className="field-label">
            Scegli il tuo
            colore
          </p>

          {renderColorPicker()}

          <button
            className="primary-action"
            onClick={
              joinRoom
            }
          >
            Entra
          </button>

          <button
            className="secondary-action"
            onClick={() =>
              setJoinMode(
                false
              )
            }
          >
            Torna indietro
          </button>
        </div>
      </main>
    )
  }

  // HOME
  return (
    <main className="home-screen">
      <div className="home-card">
        {renderLogo()}

        <p className="home-subtitle">
          Buzzer rapido
          per la tua asta
        </p>

        <button
          className="primary-action"
          onClick={() =>
            setCreateMode(
              true
            )
          }
        >
          Crea stanza
        </button>

        <button
          className="secondary-action"
          onClick={() =>
            setJoinMode(
              true
            )
          }
        >
          Entra in stanza
        </button>
      </div>
    </main>
  )
}

export default App