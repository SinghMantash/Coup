import { io } from 'socket.io-client'

export const socket = io({ autoConnect: true })

export const emit = (event, data) =>
  new Promise((resolve, reject) =>
    socket.emit(event, data, (res) => (res?.error ? reject(new Error(res.error)) : resolve(res))),
  )
