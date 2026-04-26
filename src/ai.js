const path = require('path');

/**
 * Generate AI prompt wrapper text.
 * @param {Object} stats { totalFiles, totalTokens, languages: { ext: count }, totalSizeFormatted, chunkIndex, totalChunks }
 * @param {string} mode 'debug' | 'review' | 'explain' | 'default'
 * @returns {string} The prompt header
 */
function generateAiHeader(stats, mode) {
  const { totalFiles, totalTokens, languages, totalSizeFormatted, chunkIndex, totalChunks } = stats;

  let header = `====== SYSTEM INSTRUCTIONS ======\n`;
  header += `You are an expert software engineer acting as an AI assistant. `;
  
  if (totalChunks > 1) {
    header += `This is part ${chunkIndex} of ${totalChunks} of the codebase context. `;
    if (chunkIndex === 1) {
      header += `Wait until all parts are provided before starting the main analysis, unless instructed otherwise. `;
    }
  }

  header += `\n\n--- Context Metadata ---\n`;
  header += `- Total Files Processed: ${totalFiles}\n`;
  header += `- Total Estimated Tokens: ~${totalTokens}\n`;
  header += `- Total Size: ${totalSizeFormatted}\n`;
  
  // Format language summary
  header += `- Languages Used:\n`;
  const totalLangCount = Object.values(languages).reduce((acc, curr) => acc + curr, 0);
  for (const [ext, count] of Object.entries(languages)) {
    const percentage = Math.round((count / totalLangCount) * 100);
    const langName = ext || 'plaintext';
    header += `  * ${langName} (${percentage}%)\n`;
  }
  
  header += `\n--- Task & Mode (${mode || 'default'}) ---\n`;
  
  switch (mode) {
    case 'debug':
      header += `Focus on finding bugs, edge cases, and error handling. Identify vulnerabilities or race conditions.\n`;
      break;
    case 'review':
      header += `Focus on code quality, architecture, best practices, and performance improvements. Look for DRY/SOLID violations.\n`;
      break;
    case 'explain':
      header += `Focus on clarity and teaching. Break down the architecture, identify key modules, and explain how data flows through the application.\n`;
      break;
    default:
      header += `Analyze the architecture, identify the core modules, and suggest general improvements.\n`;
      break;
  }

  header += `\nCRITICAL INSTRUCTION: Always focus on understanding the ENTRY POINTS (e.g., package.json, index, main) first to grasp the application flow.\n`;
  header += `=================================\n\n`;

  return header;
}

module.exports = {
  generateAiHeader
};
