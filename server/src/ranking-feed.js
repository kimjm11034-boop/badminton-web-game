// The socket only signals that the public standings changed. Each viewer reads
// the board (including their own position) through the usual first-party API.
export function rankingFeed(env) {
  return env.RANKING_FEED.get(env.RANKING_FEED.idFromName('tournament'), {locationHint: 'apac'});
}

export async function notifyRankingChange(env) {
  if (!env.RANKING_FEED) return;
  try {
    await rankingFeed(env).fetch('https://ranking/changed', {method: 'POST'});
  } catch (error) {
    console.error('ranking notification:', error.message);
  }
}

export class RankingFeed {
  constructor(ctx) { this.ctx = ctx; }

  async fetch(request) {
    if (request.method === 'POST' && new URL(request.url).pathname === '/changed') {
      for (const socket of this.ctx.getWebSockets()) {
        try { socket.send('changed'); } catch {}
      }
      return new Response(null, {status: 204});
    }
    if (request.method !== 'GET' || request.headers.get('Upgrade') !== 'websocket') {
      return new Response(null, {status: 426});
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, {status: 101, webSocket: client});
  }

  webSocketMessage(socket) { socket.close(1008, 'read only'); }
  webSocketClose(socket) { socket.close(); }
  webSocketError(socket) { socket.close(); }
}
