const path = require('path');

/**
 * Basic token estimation (1 token ≈ 4 characters)
 * @param {string} text 
 * @returns {number}
 */
function estimateTokens(text) {
  return Math.ceil(text.length / 4);
}

/**
 * Format bytes to readable string
 * @param {number} bytes 
 * @returns {string}
 */
function formatSize(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * Converts a size string like '50kb' or '2mb' to numeric KB.
 * Default is KB if no unit.
 * @param {string} sizeStr 
 * @returns {number|null} size in KB
 */
function parseSizeToKb(sizeStr) {
  if (!sizeStr) return null;
  const match = sizeStr.toString().toLowerCase().match(/^(\d+(?:\.\d+)?)([kmg]?b)?$/);
  if (!match) return null;
  
  const value = parseFloat(match[1]);
  const unit = match[2] || 'kb';
  
  switch (unit) {
    case 'b': return value / 1024;
    case 'kb': return value;
    case 'mb': return value * 1024;
    case 'gb': return value * 1024 * 1024;
    default: return value;
  }
}

/**
 * Simple binary file check.
 * Skips files with no extension, or checks for high non-ASCII content in buffer.
 * @param {string} filePath 
 * @param {Buffer} buffer 
 * @returns {boolean}
 */
function isBinary(filePath, buffer) {
  const ext = path.extname(filePath);
  
  // Allow extension-less files like Dockerfile or Makefile if they are known text files
  const knownTextNoExt = ['dockerfile', 'makefile', 'license', 'readme'];
  const basename = path.basename(filePath).toLowerCase();
  
  if (!ext && !knownTextNoExt.some(name => basename.includes(name))) {
    // If no extension and not a known text file, check buffer.
    return checkBufferIsBinary(buffer);
  }
  
  // Also check buffer for any file just in case.
  return checkBufferIsBinary(buffer);
}

function checkBufferIsBinary(buffer) {
  // Read first 8000 bytes max
  const len = Math.min(buffer.length, 8000);
  if (len === 0) return false;
  
  let nonAscii = 0;
  for (let i = 0; i < len; i++) {
    const byte = buffer[i];
    // NUL byte is a strong indicator of binary
    if (byte === 0) return true;
    
    // Outside printable ASCII and common whitespace
    if ((byte < 32 && byte !== 9 && byte !== 10 && byte !== 13) || byte > 126) {
      nonAscii++;
    }
  }
  
  // If more than 30% non-ASCII, treat as binary
  return (nonAscii / len) > 0.3;
}

module.exports = {
  estimateTokens,
  formatSize,
  parseSizeToKb,
  isBinary
};
