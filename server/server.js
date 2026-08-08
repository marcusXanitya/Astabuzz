const express = require('express')
const http = require('http')
const crypto = require('crypto')
const { Server } = require('socket.io')

const app = express()
const server = http.createServer(app)

const PORT =
  process.env.PORT || 3001

const CLIENT_URL =
  process.env.CLIENT_URL ||
  'http://localhost:5173'

const io = new Server(server, {
  cors: {
    origin: CLIENT_URL,
    methods: [
      'GET',
      'POST'
    ]
  }
})

const rooms = {}

const HOST_RECONNECT_GRACE_MS =
  15000

function generateRoomCode() {
  const words = [
    'LUNA',
    'TIGRE',
    'PANDA',
    'ROMA',
    'SOLE',
    'LUPO',
    'MARE'
  ]

  const randomWord =
    words[
      Math.floor(
        Math.random() *
          words.length
      )
    ]

  const randomNumber =
    Math.floor(
      Math.random() * 90
    ) + 10

  return (
    `${randomWord}` +
    `${randomNumber}`
  )
}

function generateSessionToken() {
  return crypto
    .randomBytes(16)
    .toString('hex')
}

function getRoomState(room) {
  return {
    started:
      room.started,

    players:
      room.players.map(
        (player) => ({
          id:
            player.id,

          name:
            player.name,

          color:
            player.color
        })
      ),

    queue:
      room.queue
  }
}

function getUsedColors(room) {
  return room.players.map(
    (player) =>
      player.color
  )
}

function clearHostDisconnectTimer(
  room
) {
  if (
    room.hostDisconnectTimer
  ) {
    clearTimeout(
      room.hostDisconnectTimer
    )

    room.hostDisconnectTimer =
      null
  }
}

// PAGINA DI CONTROLLO SERVER
app.get('/', (req, res) => {
  res.send(
    'Astabuzz server online'
  )
})

io.on(
  'connection',
  (socket) => {
    console.log(
      'Un dispositivo si è collegato:',
      socket.id
    )

    // CREA STANZA
    socket.on(
      'create-room',
      ({
        name,
        color,
        hostPlays
      }) => {
        let code =
          generateRoomCode()

        while (
          rooms[code]
        ) {
          code =
            generateRoomCode()
        }

        const cleanName =
          name?.trim() ||
          ''

        const sessionToken =
          generateSessionToken()

        rooms[code] = {
          hostId:
            socket.id,

          hostSessionToken:
            sessionToken,

          hostDisconnectTimer:
            null,

          players: [],
          queue: [],
          started: false
        }

        if (
          hostPlays &&
          cleanName &&
          color
        ) {
          rooms[
            code
          ].players.push({
            id:
              socket.id,

            sessionToken,

            name:
              cleanName,

            color
          })
        }

        socket.join(
          code
        )

        console.log(
          'Stanza creata:',
          code
        )

        socket.emit(
          'room-created',
          {
            code,
            hostPlays,
            name:
              cleanName,

            sessionToken
          }
        )

        io.to(
          code
        ).emit(
          'room-state',
          getRoomState(
            rooms[code]
          )
        )
      }
    )

    // ANTEPRIMA STANZA
    socket.on(
      'preview-room',
      (code) => {
        const cleanCode =
          code
            ?.toUpperCase()
            .trim()

        const room =
          rooms[
            cleanCode
          ]

        if (!room) {
          socket.emit(
            'room-preview',
            {
              code:
                cleanCode,

              exists:
                false,

              usedColors:
                []
            }
          )

          return
        }

        socket.emit(
          'room-preview',
          {
            code:
              cleanCode,

            exists:
              true,

            started:
              room.started,

            usedColors:
              getUsedColors(
                room
              )
          }
        )
      }
    )

    // ENTRA IN STANZA
    socket.on(
      'join-room',
      ({
        code,
        name,
        color
      }) => {
        const room =
          rooms[code]

        if (!room) {
          socket.emit(
            'join-error',
            'Stanza non trovata'
          )

          return
        }

        if (
          room.started
        ) {
          socket.emit(
            'join-error',
            'Asta già iniziata'
          )

          return
        }

        const cleanName =
          name.trim()

        if (
          !cleanName
        ) {
          socket.emit(
            'join-error',
            'Nome non valido'
          )

          return
        }

        const colorAlreadyUsed =
          room.players.some(
            (player) =>
              player.color ===
              color
          )

        if (
          colorAlreadyUsed
        ) {
          socket.emit(
            'join-error',
            'Questo colore è già stato scelto. Scegline un altro.'
          )

          socket.emit(
            'room-preview',
            {
              code,

              exists:
                true,

              started:
                room.started,

              usedColors:
                getUsedColors(
                  room
                )
            }
          )

          return
        }

        const sessionToken =
          generateSessionToken()

        room.players.push(
          {
            id:
              socket.id,

            sessionToken,

            name:
              cleanName,

            color
          }
        )

        socket.join(
          code
        )

        console.log(
          `${cleanName} è entrato nella stanza ${code}`
        )

        socket.emit(
          'joined-room',
          {
            code,

            player: {
              id:
                socket.id,

              name:
                cleanName,

              color
            },

            sessionToken
          }
        )

        io.to(
          code
        ).emit(
          'room-state',
          getRoomState(
            room
          )
        )
      }
    )

    // RIENTRO DOPO REFRESH
    socket.on(
      'resume-session',
      ({
        code,
        sessionToken
      }) => {
        const room =
          rooms[code]

        if (!room) {
          socket.emit(
            'resume-failed'
          )

          return
        }

        // HOST
        if (
          room.hostSessionToken ===
          sessionToken
        ) {
          clearHostDisconnectTimer(
            room
          )

          const oldHostId =
            room.hostId

          room.hostId =
            socket.id

          const hostPlayer =
            room.players.find(
              (player) =>
                player.sessionToken ===
                sessionToken
            )

          if (
            hostPlayer
          ) {
            hostPlayer.id =
              socket.id

            room.queue =
              room.queue.map(
                (
                  reservation
                ) => {
                  if (
                    reservation.playerId ===
                    oldHostId
                  ) {
                    return {
                      ...reservation,

                      playerId:
                        socket.id
                    }
                  }

                  return reservation
                }
              )
          }

          socket.join(
            code
          )

          socket.emit(
            'session-resumed',
            {
              code,

              isHost:
                true,

              hostPlays:
                Boolean(
                  hostPlayer
                ),

              name:
                hostPlayer
                  ?.name ||
                ''
            }
          )

          socket.emit(
            'room-state',
            getRoomState(
              room
            )
          )

          io.to(
            code
          ).emit(
            'room-state',
            getRoomState(
              room
            )
          )

          console.log(
            `Host rientrato nella stanza ${code}`
          )

          return
        }

        // GIOCATORE
        const player =
          room.players.find(
            (player) =>
              player.sessionToken ===
              sessionToken
          )

        if (!player) {
          socket.emit(
            'resume-failed'
          )

          return
        }

        const oldPlayerId =
          player.id

        player.id =
          socket.id

        room.queue =
          room.queue.map(
            (
              reservation
            ) => {
              if (
                reservation.playerId ===
                oldPlayerId
              ) {
                return {
                  ...reservation,

                  playerId:
                    socket.id
                }
              }

              return reservation
            }
          )

        socket.join(
          code
        )

        socket.emit(
          'session-resumed',
          {
            code,

            isHost:
              false,

            hostPlays:
              false,

            name:
              player.name
          }
        )

        socket.emit(
          'room-state',
          getRoomState(
            room
          )
        )

        io.to(
          code
        ).emit(
          'room-state',
          getRoomState(
            room
          )
        )

        console.log(
          `${player.name} è rientrato nella stanza ${code}`
        )
      }
    )

    // INIZIA ASTA
    socket.on(
      'start-auction',
      (code) => {
        const room =
          rooms[code]

        if (!room) {
          return
        }

        if (
          room.hostId !==
          socket.id
        ) {
          return
        }

        room.started =
          true

        console.log(
          `Asta iniziata nella stanza ${code}`
        )

        io.to(
          code
        ).emit(
          'auction-started'
        )

        io.to(
          code
        ).emit(
          'room-state',
          getRoomState(
            room
          )
        )
      }
    )

    // PRENOTAZIONE
    socket.on(
      'buzz',
      ({ code }) => {
        const room =
          rooms[code]

        if (!room) {
          return
        }

        if (
          !room.started
        ) {
          return
        }

        const player =
          room.players.find(
            (player) =>
              player.id ===
              socket.id
          )

        if (!player) {
          return
        }

        const lastReservation =
          room.queue[
            room.queue
              .length - 1
          ]

        if (
          lastReservation &&
          lastReservation.playerId ===
            socket.id
        ) {
          return
        }

        const reservation =
          {
            id:
              `${socket.id}-` +
              `${Date.now()}-` +
              `${Math.random()}`,

            playerId:
              socket.id,

            name:
              player.name,

            color:
              player.color,

            timestamp:
              Date.now()
          }

        room.queue.push(
          reservation
        )

        io.to(
          code
        ).emit(
          'room-state',
          getRoomState(
            room
          )
        )
      }
    )

    // AVANTI
    socket.on(
      'serve-next',
      (code) => {
        const room =
          rooms[code]

        if (
          !room ||
          room.hostId !==
            socket.id ||
          room.queue
            .length === 0
        ) {
          return
        }

        room.queue.shift()

        io.to(
          code
        ).emit(
          'room-state',
          getRoomState(
            room
          )
        )
      }
    )

    // UNDO
    socket.on(
      'undo-last',
      (code) => {
        const room =
          rooms[code]

        if (
          !room ||
          room.hostId !==
            socket.id ||
          room.queue
            .length === 0
        ) {
          return
        }

        room.queue.pop()

        io.to(
          code
        ).emit(
          'room-state',
          getRoomState(
            room
          )
        )
      }
    )

    // ELIMINA CHIAMATA
    socket.on(
      'remove-reservation',
      ({
        code,
        reservationId
      }) => {
        const room =
          rooms[code]

        if (
          !room ||
          room.hostId !==
            socket.id
        ) {
          return
        }

        room.queue =
          room.queue.filter(
            (item) =>
              item.id !==
              reservationId
          )

        io.to(
          code
        ).emit(
          'room-state',
          getRoomState(
            room
          )
        )
      }
    )

    // NUOVO
    socket.on(
      'clear-queue',
      (code) => {
        const room =
          rooms[code]

        if (
          !room ||
          room.hostId !==
            socket.id
        ) {
          return
        }

        room.queue = []

        io.to(
          code
        ).emit(
          'room-state',
          getRoomState(
            room
          )
        )
      }
    )

    // DISCONNESSIONE
    socket.on(
      'disconnect',
      () => {
        console.log(
          'Un dispositivo si è scollegato:',
          socket.id
        )

        for (
          const code in rooms
        ) {
          const room =
            rooms[code]

          if (
            room.hostId ===
            socket.id
          ) {
            clearHostDisconnectTimer(
              room
            )

            console.log(
              `Host disconnesso dalla stanza ${code}. Attendo riconnessione...`
            )

            room.hostDisconnectTimer =
              setTimeout(
                () => {
                  const currentRoom =
                    rooms[
                      code
                    ]

                  if (
                    !currentRoom
                  ) {
                    return
                  }

                  if (
                    currentRoom.hostId !==
                    socket.id
                  ) {
                    return
                  }

                  console.log(
                    `Host non rientrato: stanza ${code} eliminata`
                  )

                  io.to(
                    code
                  ).emit(
                    'room-closed'
                  )

                  delete rooms[
                    code
                  ]
                },

                HOST_RECONNECT_GRACE_MS
              )
          }
        }
      }
    )
  }
)

server.listen(
  PORT,
  '0.0.0.0',
  () => {
    console.log(
      `Server Astabuzz attivo sulla porta ${PORT}`
    )
  }
)