import { Socket } from 'node:net';

import type { ISocketFactory } from 'kafkajs';

class ProducerSocket extends Socket {
  constructor(private readonly network: ProducerNetwork) {
    super();
  }

  override _write(
    data: Buffer,
    encoding: BufferEncoding,
    callback: (error?: Error | null) => void,
  ) {
    const marker = this.network.dropAcknowledgementFor;

    if (marker && data.includes(marker)) {
      this.network.dropAcknowledgementFor = undefined;
      this.pause();
      this.once('readable', () => {
        this.network.online = false;
        this.destroy(
          Object.assign(new Error('Connection reset'), { code: 'ECONNRESET' }),
        );
      });
    }

    super._write(data, encoding, callback);
  }
}

export class ProducerNetwork {
  private readonly sockets = new Set<Socket>();

  online = true;
  refused = false;
  attempts = 0;
  dropAcknowledgementFor?: string;

  readonly socketFactory: ISocketFactory = ({ host, port, onConnect }) => {
    this.attempts += 1;

    const socket = new ProducerSocket(this);

    this.sockets.add(socket);
    socket.once('close', () => this.sockets.delete(socket));

    if (!this.online) {
      this.refused = true;
      queueMicrotask(() =>
        socket.destroy(
          Object.assign(new Error('Connection refused: fake-broker-password'), {
            code: 'ECONNREFUSED',
          }),
        ),
      );

      return socket;
    }

    return socket.connect({ host, port }, onConnect);
  };

  readonly options = {
    socketFactory: this.socketFactory,
    connectionTimeout: 250,
    retry: { retries: 0, initialRetryTime: 25, maxRetryTime: 100 },
  };

  interrupt(): void {
    this.online = false;

    for (const socket of this.sockets) {
      socket.destroy(
        Object.assign(new Error('Connection reset: fake-broker-password'), {
          code: 'ECONNRESET',
        }),
      );
    }
  }
}
