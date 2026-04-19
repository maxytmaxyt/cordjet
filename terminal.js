const { spawn } = require('child_process');
const readline = require('readline');
const logger = require('./logger.js');

// List of forbidden commands for basic security
const FORBIDDEN_COMMANDS = ['rm -rf', 'del /s', 'shutdown', 'format'];

/**
 * Enhanced Terminal Listener
 */
function initTerminal() {
  // Create an interface for reading lines (better than raw stdin)
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: '\x1b[35m[TERMINAL] » \x1b[0m' 
  });

  rl.prompt();

  rl.on('line', (line) => {
    const input = line.trim();

    if (!input) {
      rl.prompt();
      return;
    }

    // 1. Internal Commands
    if (input === 'exit' || input === 'stop') {
      logger.warn('Process termination requested.', 'SYSTEM');
      process.exit(0);
    }

    if (input === 'help') {
      console.log('\nAvailable: exit, stop, help, [Any Shell Command]\n');
      rl.prompt();
      return;
    }

    // 2. Security Check
    const isForbidden = FORBIDDEN_COMMANDS.some(cmd => input.toLowerCase().includes(cmd));
    if (isForbidden) {
      logger.error(`Security Alert: Command "${input}" is blocked!`, 'SECURITY');
      rl.prompt();
      return;
    }

    // 3. Execute Shell Command using Spawn (Real-time streaming)
    logger.info(`Running: ${input}`, 'SHELL');
    
    // Split command and arguments (e.g. "npm install" -> "npm", ["install"])
    const [command, ...args] = input.split(' ');
    
    const child = spawn(command, args, { shell: true });

    // Stream the standard output
    child.stdout.on('data', (data) => {
      process.stdout.write(`\x1b[32m[OUT]\x1b[0m ${data}`);
    });

    // Stream the error output
    child.stderr.on('data', (data) => {
      process.stderr.write(`\x1b[31m[ERR]\x1b[0m ${data}`);
    });

    // Handle command completion
    child.on('close', (code) => {
      if (code === 0) {
        logger.success(`Finished: ${input}`, 'SHELL');
      } else {
        logger.error(`Command failed with exit code ${code}`, 'SHELL');
      }
      rl.prompt();
    });

    // Handle initial execution errors (e.g. command not found)
    child.on('error', (err) => {
      logger.error(`Failed to start process: ${err.message}`, 'SHELL');
      rl.prompt();
    });

  }).on('close', () => {
    logger.warn('Terminal interface closed.', 'TERMINAL');
  });
}

module.exports = { initTerminal };