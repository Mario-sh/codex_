/**
 * Archive ZIP minimale, sans compression (méthode « stockée »), pour quelques fichiers texte.
 * Assez pour télécharger ses solutions sans ajouter de bibliothèque au site.
 */

const TABLE_CRC = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(octets: Uint8Array): number {
  let crc = 0xffffffff;
  for (const o of octets) crc = TABLE_CRC[(crc ^ o) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Date et heure au format MS-DOS, comme le veut le format ZIP. */
function dateDos(d: Date): { heure: number; jour: number } {
  return {
    heure: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    jour: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

export function creerZip(fichiers: Record<string, string>, date = new Date()): Blob {
  const encodeur = new TextEncoder();
  const { heure, jour } = dateDos(date);
  const morceaux: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let position = 0;

  for (const [chemin, texte] of Object.entries(fichiers)) {
    const nom = encodeur.encode(chemin);
    const contenu = encodeur.encode(texte);
    const crc = crc32(contenu);

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // noms en UTF-8
    local.setUint16(8, 0, true); // stocké, sans compression
    local.setUint16(10, heure, true);
    local.setUint16(12, jour, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, contenu.length, true);
    local.setUint32(22, contenu.length, true);
    local.setUint16(26, nom.length, true);
    local.setUint16(28, 0, true);

    const entree = new DataView(new ArrayBuffer(46));
    entree.setUint32(0, 0x02014b50, true);
    entree.setUint16(4, 20, true);
    entree.setUint16(6, 20, true);
    entree.setUint16(8, 0x0800, true);
    entree.setUint16(10, 0, true);
    entree.setUint16(12, heure, true);
    entree.setUint16(14, jour, true);
    entree.setUint32(16, crc, true);
    entree.setUint32(20, contenu.length, true);
    entree.setUint32(24, contenu.length, true);
    entree.setUint16(28, nom.length, true);
    entree.setUint32(42, position, true);

    morceaux.push(new Uint8Array(local.buffer), nom, contenu);
    central.push(new Uint8Array(entree.buffer), nom);
    position += 30 + nom.length + contenu.length;
  }

  const tailleCentral = central.reduce((t, m) => t + m.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true);
  fin.setUint16(8, Object.keys(fichiers).length, true);
  fin.setUint16(10, Object.keys(fichiers).length, true);
  fin.setUint32(12, tailleCentral, true);
  fin.setUint32(16, position, true);

  return new Blob([...morceaux, ...central, new Uint8Array(fin.buffer)] as BlobPart[], { type: 'application/zip' });
}
