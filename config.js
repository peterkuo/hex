'use strict';

// Per-app identity and configuration so app.js can be shared cleanly with hex-master.
const HexConfig = {
  id: 'hex',
  publicUrl: 'https://peterkuo.github.io/hex/',
  shortUrlLabel: 'peterkuo.github.io/hex',
  downloadPrefix: 'hex',
  levels: [1, 2, 3, 4, 5, 6],
  defaultLevel: 3,
  defaultSize: 11,
  sizes: [7, 9, 11],
  isMaster: false
};
if (typeof module !== 'undefined' && module.exports) module.exports = HexConfig;
