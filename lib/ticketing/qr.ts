// Fixed QR Model 2 version 3-L, byte mode, mask 0. Encodes only the 43-byte ticket token.
// ISO/IEC 18004: 55 data codewords, 15 Reed-Solomon codewords, 7 remainder bits.
export function ticketQr(token: string): boolean[][] {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new Error("Invalid ticket token");
  const bits: number[] = [];
  const append = (n: number, width: number) => { for (let i = width - 1; i >= 0; i--) bits.push((n >>> i) & 1); };
  append(4, 4); append(43, 8);
  for (const char of token) append(char.charCodeAt(0), 8);
  append(0, 4);
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((n, bit) => n * 2 + bit, 0));
  while (data.length < 55) data.push(data.length % 2 === 1 ? 0xec : 0x11);
  const mul = (a: number, b: number) => { let p = 0; for (let i = 0; i < 8; i++) { if (b & 1) p ^= a; b >>>= 1; a <<= 1; if (a & 0x100) a ^= 0x11d; } return p; };
  let gen = [1], root = 1;
  for (let i = 0; i < 15; i++) {
    const next = Array<number>(gen.length + 1).fill(0);
    gen.forEach((v, j) => { next[j] ^= v; next[j + 1] ^= mul(v, root); });
    gen = next; root = mul(root, 2);
  }
  const ecc = [...data, ...Array<number>(15).fill(0)];
  for (let i = 0; i < data.length; i++) { const factor = ecc[i]; gen.forEach((v, j) => { ecc[i + j] ^= mul(v, factor); }); }
  const stream = [...data, ...ecc.slice(55)].flatMap(n => Array.from({ length: 8 }, (_, i) => (n >>> (7 - i)) & 1));
  const size = 29;
  const matrix = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const reserved = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const set = (x: number, y: number, value: boolean) => { if (x >= 0 && y >= 0 && x < size && y < size) { matrix[y][x] = value; reserved[y][x] = true; } };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [25, 3], [3, 25]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, d !== 2 && d !== 4);
    }
  }
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(22 + dx, 22 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  const format = 0x77c4;
  const bit = (i: number) => Boolean((format >>> i) & 1);
  for (let i = 0; i <= 5; i++) set(8, i, bit(i));
  set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
  set(8, size - 8, true);
  let index = 0, up = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right--;
    for (let vert = 0; vert < size; vert++) {
      const y = up ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        if (!reserved[y][x]) matrix[y][x] = Boolean((stream[index++] ?? 0) ^ Number((x + y) % 2 === 0));
      }
    }
    up = !up;
  }
  return matrix;
}
