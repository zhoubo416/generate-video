import type { H3Event } from 'h3'

export function createSSEStream(event: H3Event) {
  setHeader(event, 'Content-Type', 'text/event-stream')
  setHeader(event, 'Cache-Control', 'no-cache')
  setHeader(event, 'Connection', 'keep-alive')
  setHeader(event, 'X-Accel-Buffering', 'no')

  return {
    send(eventName: string, data: unknown) {
      event.node.res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`)
    },
  }
}
