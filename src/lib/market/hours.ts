import { EXCHANGE, sessionOf, type Session, type SessionInfo } from './exchanges'

export type { Session }

/** The US session, kept as a shorthand; every exchange works the same way through `sessionOf`. */
export const usSession = (at: Date = new Date()): SessionInfo => sessionOf(EXCHANGE.US!, at)
