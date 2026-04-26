const path = require('path');

/**
 * Intelligent ordering of files.
 * Priorities:
 * 1. package.json
 * 2. Entry files (detected by walker)
 * 3. Inside src/
 * 4. Everything else
 * 
 * @param {Array<{fullPath: string, relPath: string, size: number, isEntry: boolean}>} files 
 * @returns {Array} sorted files
 */
function sortFiles(files) {
  return files.sort((a, b) => {
    const aScore = getFileScore(a);
    const bScore = getFileScore(b);
    
    if (aScore !== bScore) {
      return aScore - bScore; // Lower score comes first
    }
    
    // Alphabetical fallback
    return a.relPath.localeCompare(b.relPath);
  });
}

function getFileScore(file) {
  const relPath = file.relPath.replace(/\\/g, '/');
  
  // 1. package.json
  if (relPath === 'package.json') return 1;
  
  // 2. Entry points
  if (file.isEntry) return 2;
  
  // 3. src/ directory
  if (relPath.startsWith('src/')) return 3;
  
  // 4. Config files in root
  if (relPath.indexOf('/') === -1 && (relPath.endsWith('.config.js') || relPath.endsWith('.config.ts'))) {
    return 4;
  }
  
  // 5. Rest
  return 5;
}

module.exports = {
  sortFiles
};
