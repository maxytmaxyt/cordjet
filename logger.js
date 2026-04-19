/**
 * Simple Logger for clean and structured console output.
 */

 const colors = {
  reset: "\x1b[0m",
  bright: "\x1b[1m",
  dim: "\x1b[2m",
  blue: "\x1b[34m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  cyan: "\x1b[36m",
  magenta: "\x1b[35m"
};

const logger = {
  /**
   * Get the current timestamp in HH:mm:ss format
   */
  getTimestamp: () => {
    return new Date().toLocaleTimeString();
  },

  info: (message, context = "BOT") => {
    console.log(
      `${colors.dim}[${logger.getTimestamp()}]${colors.reset} ` +
      `${colors.bright}${colors.blue}[${context}]${colors.reset} ` +
      `${message}`
    );
  },

  success: (message, context = "SYSTEM") => {
    console.log(
      `${colors.dim}[${logger.getTimestamp()}]${colors.reset} ` +
      `${colors.bright}${colors.green}[${context}]${colors.reset} ` +
      `${message}`
    );
  },

  warn: (message, context = "WARN") => {
    console.warn(
      `${colors.dim}[${logger.getTimestamp()}]${colors.reset} ` +
      `${colors.bright}${colors.yellow}[${context}]${colors.reset} ` +
      `${message}`
    );
  },

  error: (message, context = "ERROR") => {
    console.error(
      `${colors.dim}[${logger.getTimestamp()}]${colors.reset} ` +
      `${colors.bright}${colors.red}[${context}]${colors.reset} ` +
      `${message}`
    );
  },

  divider: () => {
    console.log(`${colors.dim}--------------------------------------------------${colors.reset}`);
  }
};

module.exports = logger;