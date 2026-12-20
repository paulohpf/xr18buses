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

function oscString(value) {
  const length = Buffer.byteLength(value) + 1;
  const buffer = Buffer.alloc(Math.ceil(length / 4) * 4);
  buffer.write(value);
  return buffer;
}

function readOscString(buffer, offset) {
  const end = buffer.indexOf(0, offset);
  if (end < 0) return null;
  const next = Math.ceil((end + 1) / 4) * 4;
  if (next > buffer.length) return null;
  return { value: buffer.toString('utf8', offset, end), next };
}

// Reads normalized send values only. Missing responses remain null, never zero.
export function readBus(host, bus, { port = 10024, timeout = 2000 } = {}) {
  if (!Number.isInteger(bus) || bus < 1 || bus > 6) {
    return Promise.reject(new RangeError('Bus inválido'));
  }
  if (!host?.trim()) return Promise.resolve({ status: 'not_configured', channels: [] });

  const paths = Array.from({ length: 18 }, (_, index) =>
    `/ch/${String(index + 1).padStart(2, '0')}/mix/${String(bus).padStart(2, '0')}/level`);
  const channels = paths.map((_, index) => ({ number: index + 1, level: null }));

  return new Promise((resolve) => {
    const socket = dgram.createSocket('udp4');
    let finished = false;
    const timer = setTimeout(() => finish(), timeout);

    function finish() {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try {
        socket.close();
      } catch (error) {
        if (error.code !== 'ERR_SOCKET_DGRAM_NOT_RUNNING') throw error;
      }
      const received = channels.filter((channel) => channel.level !== null).length;
      resolve({ status: received === 18 ? 'complete' : received ? 'partial' : 'unreachable', channels });
    }

    socket.on('error', finish);
    socket.on('message', (message) => {
      const address = readOscString(message, 0);
      if (!address) return;
      const index = paths.indexOf(address.value);
      if (index < 0) return;
      const tags = readOscString(message, address.next);
      if (!tags || tags.value !== ',f' || tags.next + 4 > message.length) return;
      const level = message.readFloatBE(tags.next);
      if (!Number.isFinite(level) || level < 0 || level > 1) return;
      channels[index].level = level;
      if (channels.every((channel) => channel.level !== null)) finish();
    });
    socket.connect(port, host.trim(), () => {
      for (const path of paths) {
        socket.send(Buffer.concat([oscString(path), oscString(',')]), (error) => {
          if (error) finish();
        });
      }
    });
  });
}
