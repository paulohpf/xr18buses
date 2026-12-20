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

// Channel 17/18 are the two sides of the XR18 stereo auxiliary return.
export function readMixerLabels(host, { port = 10024, timeout = 2000 } = {}) {
  const channels = Array.from({ length: 18 }, (_, index) => ({ number: index + 1, name: null, color: null }));
  const buses = Array.from({ length: 6 }, (_, index) => ({ number: index + 1, name: null, color: null }));
  const targets = new Map();
  function add(base, items) {
    for (const field of ['name', 'color']) targets.set(`${base}/config/${field}`, { items, field });
  }
  channels.slice(0, 16).forEach((item) => add(`/ch/${String(item.number).padStart(2, '0')}`, [item]));
  add('/rtn/aux', channels.slice(16));
  buses.forEach((item) => add(`/bus/${item.number}`, [item]));
  if (!host?.trim()) return Promise.resolve({ status: 'not_configured', channels, buses });

  return new Promise((resolve) => {
    const socket = dgram.createSocket('udp4');
    const received = new Set();
    let finished = false;
    const timer = setTimeout(finish, timeout);
    function finish() {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try {
        socket.close();
      } catch (error) {
        if (error.code !== 'ERR_SOCKET_DGRAM_NOT_RUNNING') throw error;
      }
      resolve({ status: received.size === targets.size ? 'complete' : received.size ? 'partial' : 'unreachable', channels, buses });
    }
    socket.on('error', finish);
    socket.on('message', (message) => {
      const address = readOscString(message, 0);
      const target = address && targets.get(address.value);
      if (!target) return;
      const tags = readOscString(message, address.next);
      if (!tags) return;
      let value;
      if (target.field === 'name' && tags.value === ',s') {
        const name = readOscString(message, tags.next);
        if (!name) return;
        value = name.value;
      } else if (target.field === 'color' && tags.value === ',i' && tags.next + 4 <= message.length) {
        value = message.readInt32BE(tags.next);
        if (value < 0 || value > 15) return;
      } else return;
      for (const item of target.items) item[target.field] = value;
      received.add(address.value);
      if (received.size === targets.size) finish();
    });
    socket.connect(port, host.trim(), () => {
      for (const path of targets.keys()) {
        socket.send(Buffer.concat([oscString(path), oscString(',')]), (error) => {
          if (error) finish();
        });
      }
    });
  });
}

// A readback is an observation, not an acknowledgement that the write was applied.
export function setSendLevel(host, bus, channel, level, { port = 10024, timeout = 2000 } = {}) {
  if (!Number.isInteger(bus) || bus < 1 || bus > 6 ||
      !Number.isInteger(channel) || channel < 1 || channel > 18 ||
      typeof level !== 'number' || !Number.isFinite(level) || level < 0 || level > 1) {
    return Promise.reject(new RangeError('Envio inválido'));
  }
  if (!host?.trim()) return Promise.resolve({ status: 'not_configured' });
  const path = `/ch/${String(channel).padStart(2, '0')}/mix/${String(bus).padStart(2, '0')}/level`;
  const value = Buffer.alloc(4);
  value.writeFloatBE(level);
  const write = Buffer.concat([oscString(path), oscString(',f'), value]);
  const query = Buffer.concat([oscString(path), oscString(',')]);

  return new Promise((resolve) => {
    const socket = dgram.createSocket('udp4');
    let finished = false;
    const timer = setTimeout(() => finish({ status: 'unconfirmed' }), timeout);
    function finish(result) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try {
        socket.close();
      } catch (error) {
        if (error.code !== 'ERR_SOCKET_DGRAM_NOT_RUNNING') throw error;
      }
      resolve(result);
    }
    socket.on('error', () => finish({ status: 'unconfirmed' }));
    socket.on('message', (message) => {
      const address = readOscString(message, 0);
      if (!address || address.value !== path) return;
      const tags = readOscString(message, address.next);
      if (!tags || tags.value !== ',f' || tags.next + 4 > message.length) return;
      const observed = message.readFloatBE(tags.next);
      if (!Number.isFinite(observed) || observed < 0 || observed > 1) return;
      finish({ status: 'observed', level: observed });
    });
    socket.connect(port, host.trim(), () => {
      socket.send(write, (error) => {
        if (error) return finish({ status: 'unconfirmed' });
        socket.send(query, (queryError) => {
          if (queryError) finish({ status: 'unconfirmed' });
        });
      });
    });
  });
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
