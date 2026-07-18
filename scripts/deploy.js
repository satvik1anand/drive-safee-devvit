import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

/**
 * Runs a shell command and inherits standard input/output streams.
 * @param {string} command - Command name
 * @param {string[]} args - List of arguments
 */
function runCommand(command, args) {
  return new Promise((resolve, reject) => {
    console.log(`\n🚀 Running: ${command} ${args.join(' ')}...`);
    const isWindows = process.platform === 'win32';
    
    const child = spawn(command, args, {
      cwd: projectRoot,
      stdio: 'inherit',
      shell: isWindows,
    });

    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`Command "${command} ${args.join(' ')}" failed with exit code ${code}`));
      }
    });

    child.on('error', (err) => {
      reject(err);
    });
  });
}

async function main() {
  try {
    console.log('🏁 Starting Drive Safe Deployment Script...');

    // 1. Type Check
    console.log('\n🔍 [Step 1/3] Running TypeScript Type Check...');
    await runCommand('npm', ['run', 'type-check']);
    console.log('✅ Type check passed.');

    // 2. Lint Check
    console.log('\n🧹 [Step 2/3] Running ESLint Check...');
    await runCommand('npm', ['run', 'lint']);
    console.log('✅ Lint check passed.');

    // 3. Devvit Upload
    console.log('\n📦 [Step 3/3] Uploading to Devvit...');
    await runCommand('npx', ['devvit', 'upload']);
    console.log('\n🎉 Deployment successfully completed!');
  } catch (error) {
    console.error(`\n❌ Deployment failed: ${error.message}`);
    process.exit(1);
  }
}

main();
