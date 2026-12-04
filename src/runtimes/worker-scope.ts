/**
 * Typage minimal de la portée d'un worker (on évite la lib « webworker » de TypeScript,
 * incompatible avec la lib DOM dans un même projet).
 */
export interface PorteeWorker<Entrant, Sortant> {
  postMessage(message: Sortant, transfer?: Transferable[]): void;
  onmessage: ((event: MessageEvent<Entrant>) => void) | null;
}

export function porteeWorker<Entrant, Sortant>(): PorteeWorker<Entrant, Sortant> {
  return self as unknown as PorteeWorker<Entrant, Sortant>;
}
