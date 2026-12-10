export class AHXStream {
  public pos: number;
  public data: Uint8Array;

  constructor(uint8Array: Uint8Array) {
    this.data = uint8Array;
    this.pos = 0;
  }

  readByte() {
    return this.data[this.pos++] & 0xff;
  }

  readByteAt(p: number) {
    return this.data[p] & 0xff;
  }

  readShort() {
    const b1 = this.readByte();
    const b2 = this.readByte();
    return (b1 << 8) | b2;
  }

  readStringAt(p: number) {
    let str = "";
    let i = p;
    while (i < this.data.length && this.data[i] !== 0) {
      str += String.fromCharCode(this.data[i]);
      i++;
    }
    return str;
  }
}
