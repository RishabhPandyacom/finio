import { handle } from '../server/market'

export const config = { runtime: 'edge' }

export default function handler(req: Request): Promise<Response> {
  return handle(new URL(req.url))
}
