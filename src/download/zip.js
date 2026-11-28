(() => {
  "use strict";

  const encoder = new TextEncoder();
  const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
    for (let bit = 0; bit < 8; bit++) {
      value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
    }
    return value;
  });

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
    return (crc ^ 0xffffffff) >>> 0;
  }

  // The caller bounds file count and total size to fit standard ZIP (no ZIP64).
  function create(files) {
    const records = [];
    const directory = [];
    let offset = 0;
    let directorySize = 0;

    for (const { name, bytes } of files) {
      if (/[\\\0]/.test(name) || /^[A-Za-z]:/.test(name) ||
          name.split("/").some(part => !part || part === "." || part === "..")) {
        throw new Error("Cannot archive an unsafe file path.");
      }
      const fileName = encoder.encode(name);
      if (fileName.length > 0xffff) throw new Error("File path is too long for ZIP.");

      const local = new Uint8Array(30 + fileName.length);
      const header = new DataView(local.buffer);
      header.setUint32(0, 0x04034b50, true);
      header.setUint16(4, 20, true); // Version needed to extract: 2.0
      header.setUint16(6, 0x0800, true); // UTF-8 names
      // Method 0 stores the original bytes. Git trees do not provide file times.
      header.setUint16(12, 0x0021, true); // 1980-01-01, the first DOS date
      header.setUint32(14, crc32(bytes), true);
      header.setUint32(18, bytes.length, true);
      header.setUint32(22, bytes.length, true);
      header.setUint16(26, fileName.length, true);
      local.set(fileName, 30);
      records.push(local, bytes);

      const central = new Uint8Array(46 + fileName.length);
      const entry = new DataView(central.buffer);
      entry.setUint32(0, 0x02014b50, true);
      entry.setUint16(4, 20, true); // Created by ZIP 2.0, platform-neutral attributes
      central.set(local.subarray(4, 30), 6); // Shared version, flags, sizes and CRC
      entry.setUint32(42, offset, true);
      central.set(fileName, 46);
      directory.push(central);
      directorySize += central.length;
      offset += local.length + bytes.length;
    }

    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, directorySize, true);
    end.setUint32(16, offset, true);
    return new Blob([...records, ...directory, end], { type: "application/zip" });
  }

  globalThis.GHEZip = { create };
})();
