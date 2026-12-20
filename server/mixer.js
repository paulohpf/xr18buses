import dgram from 'node:dgram';

// OSC strings are null-terminated and padded to a multiple of four bytes.
const INFO_REQUEST = Buffer.from('/info\0\0\0,\0\0\0');

export function checkMixer(host, { port = 10024, timeout = 2000 } = {}) {
  if (!host?.trim()) return Promise.resolve('not_configured');

  return new Promise((resolve) => {
    const socket = dgram.createSocket('udp4');
    let finished = false;
    const timer = setTimeout(() => finish('unreachable'), timeout);

    function finish(status) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try {
        socket.close();
      } catch (error) {
        if (error.code !== 'ERR_SOCKET_DGRAM_NOT_RUNNING') throw error;
      }
      resolve(status);
    }

    socket.on('error', () => finish('unreachable'));
    socket.on('message', (message) => {
      // Ignore unrelated OSC packets; a connected UDP socket filters the sender.
      if (message.length >= 12 && message.subarray(0, 8).equals(INFO_REQUEST.subarray(0, 8))
          && message[8] === 0x2c && message.indexOf(0, 8) !== -1) {
        finish('online');
      }
    });
    socket.connect(port, host.trim(), () => {
      socket.send(INFO_REQUEST, (error) => {
        if (error) finish('unreachable');
      });
    });
  });
}
