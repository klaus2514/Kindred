
const connectedSockets = new Map<string, Set<string>>();

export function addUserSocket(
  userId: string,
  socketId: string
): boolean {
  let sockets = connectedSockets.get(userId);

  if (!sockets) {
    sockets = new Set<string>();
    connectedSockets.set(userId, sockets);
  }

  const wasOffline = sockets.size === 0;

  sockets.add(socketId);

  return wasOffline;
}

export function removeUserSocket(
  userId: string,
  socketId: string
): boolean {
  const sockets = connectedSockets.get(userId);

  if (!sockets) return false;

  sockets.delete(socketId);

  if (sockets.size === 0) {
    connectedSockets.delete(userId);
    return true;
  }

  return false;
}

export function isUserOnline(userId: string): boolean {
  return (connectedSockets.get(userId)?.size ?? 0) > 0;
}
